import {
  CodeMismatchException,
  ConfirmSignUpCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  InvalidPasswordException,
  LimitExceededException,
  NotAuthorizedException,
  SignUpCommand,
  UserNotConfirmedException,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { APIGatewayProxyEvent, APIGatewayProxyEventV2 } from 'aws-lambda';
import { verifyAccessToken } from '../../src/http-auth/access-token.verifier';
import { httpAuth } from '../../src/http-auth';
import { cognitoClient } from '../../src/http-auth/auth.service';

jest.mock('../../src/http-auth/access-token.verifier', () => ({
  verifyAccessToken: jest.fn(),
}));

const sendMock = jest.spyOn(cognitoClient, 'send') as unknown as jest.Mock;
const verifyMock = verifyAccessToken as jest.MockedFunction<typeof verifyAccessToken>;

const meta = { $metadata: {} };

/** Evento de API Gateway REST (v1), como llega en AWS. */
const restEvent = (
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): APIGatewayProxyEvent =>
  ({
    httpMethod: 'POST',
    resource: path,
    path,
    headers,
    body: body === undefined ? null : JSON.stringify(body),
    isBase64Encoded: false,
  }) as unknown as APIGatewayProxyEvent;

const parse = (result: Awaited<ReturnType<typeof httpAuth>>) => ({
  status: result.statusCode,
  body: JSON.parse(result.body as string),
});

const validRegister = {
  email: 'ana@test.com',
  password: 'Secret123!',
  firstName: 'Ana',
  lastName: 'Pérez',
};

beforeEach(() => {
  sendMock.mockReset();
  verifyMock.mockReset();
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('routing', () => {
  it('responde 404 con el formato de Nest para una ruta desconocida', async () => {
    const res = parse(await httpAuth(restEvent('/auth/unknown', {})));
    expect(res).toEqual({
      status: 404,
      body: { code: 404, message: 'Cannot POST /auth/unknown', errors: null },
    });
  });

  it('acepta eventos de HTTP API (v2) de serverless-offline', async () => {
    sendMock.mockResolvedValueOnce({ UserSub: 'sub-1' });
    const event = {
      routeKey: 'POST /auth/register',
      rawPath: '/auth/register',
      headers: {},
      body: JSON.stringify(validRegister),
      isBase64Encoded: false,
    } as unknown as APIGatewayProxyEventV2;

    expect(parse(await httpAuth(event)).status).toBe(201);
  });

  it('decodifica bodies en base64', async () => {
    sendMock.mockResolvedValueOnce({ UserSub: 'sub-1' });
    const event = restEvent('/auth/register');
    event.body = Buffer.from(JSON.stringify(validRegister)).toString('base64');
    event.isBase64Encoded = true;

    expect(parse(await httpAuth(event)).status).toBe(201);
  });

  it('responde 400 si el body no es JSON válido', async () => {
    const event = restEvent('/auth/login');
    event.body = '{not json';

    expect(parse(await httpAuth(event))).toEqual({
      status: 400,
      body: { code: 400, message: 'Invalid JSON body', errors: null },
    });
  });
});

describe('validación', () => {
  it('replica los mensajes del ValidationPipe de Nest', async () => {
    const res = parse(
      await httpAuth(restEvent('/auth/login', { email: 'no-es-email', password: '123' })),
    );
    expect(res).toEqual({
      status: 400,
      body: {
        code: 400,
        message: 'Validation failed',
        errors: ['email must be an email', 'password must be longer than or equal to 8 characters'],
      },
    });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rechaza propiedades no declaradas (forbidNonWhitelisted)', async () => {
    const res = parse(
      await httpAuth(restEvent('/auth/forgot-password', { email: 'a@b.com', role: 'admin' })),
    );
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual(['property role should not exist']);
  });

  it('rechaza un body vacío con los campos requeridos', async () => {
    const res = parse(await httpAuth(restEvent('/auth/refresh-token')));
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual(['refreshToken must be a string']);
  });

  it('exige código de confirmación de 6 caracteres', async () => {
    const res = parse(
      await httpAuth(
        restEvent('/auth/confirm-registration', { email: 'a@b.com', code: '1234567' }),
      ),
    );
    expect(res.body.errors).toEqual(['code must be shorter than or equal to 6 characters']);
  });
});

describe('POST /auth/register', () => {
  it('registra al usuario en Cognito y responde 201', async () => {
    sendMock.mockResolvedValueOnce({ UserSub: 'sub-123' });

    const res = parse(await httpAuth(restEvent('/auth/register', validRegister)));

    expect(res).toEqual({
      status: 201,
      body: {
        code: 201,
        message: 'Verification code sent to your email',
        data: { userSub: 'sub-123' },
      },
    });
    const command = sendMock.mock.calls[0][0];
    expect(command).toBeInstanceOf(SignUpCommand);
    expect(command.input).toMatchObject({
      ClientId: 'test-client-id',
      Username: 'ana@test.com',
      UserAttributes: expect.arrayContaining([{ Name: 'name', Value: 'Ana Pérez' }]),
    });
  });

  it('responde 409 (code 15) si el email ya existe', async () => {
    sendMock.mockRejectedValueOnce(new UsernameExistsException({ message: 'exists', ...meta }));

    const res = parse(await httpAuth(restEvent('/auth/register', validRegister)));

    expect(res).toEqual({
      status: 409,
      body: {
        code: 15,
        message: "User with email 'ana@test.com' already exists",
        errors: ['email: Email is already registered'],
      },
    });
  });

  it('propaga otros errores de Cognito como 500 (code 99) con su mensaje', async () => {
    sendMock.mockRejectedValueOnce(
      new InvalidPasswordException({ message: 'Password did not conform with policy', ...meta }),
    );

    const res = parse(await httpAuth(restEvent('/auth/register', validRegister)));

    expect(res).toEqual({
      status: 500,
      body: { code: 99, message: 'Password did not conform with policy', errors: null },
    });
  });
});

describe('POST /auth/confirm-registration', () => {
  it('responde 400 (code 30) con código inválido', async () => {
    sendMock.mockRejectedValueOnce(new CodeMismatchException({ message: 'bad', ...meta }));

    const res = parse(
      await httpAuth(restEvent('/auth/confirm-registration', { email: 'a@b.com', code: '123456' })),
    );

    expect(sendMock.mock.calls[0][0]).toBeInstanceOf(ConfirmSignUpCommand);
    expect(res).toEqual({
      status: 400,
      body: {
        code: 30,
        message: 'Invalid or expired confirmation code',
        errors: ['code: The confirmation code is invalid or has expired'],
      },
    });
  });
});

describe('POST /auth/resend-code', () => {
  it('responde 429 (code 32) cuando Cognito limita los reenvíos', async () => {
    sendMock.mockRejectedValueOnce(new LimitExceededException({ message: 'limit', ...meta }));

    const res = parse(await httpAuth(restEvent('/auth/resend-code', { email: 'a@b.com' })));

    expect(res.status).toBe(429);
    expect(res.body.code).toBe(32);
  });
});

describe('POST /auth/login', () => {
  const credentials = { email: 'a@b.com', password: 'Secret123!' };

  it('devuelve los tokens', async () => {
    sendMock.mockResolvedValueOnce({
      AuthenticationResult: {
        AccessToken: 'access',
        RefreshToken: 'refresh',
        ExpiresIn: 3600,
        TokenType: 'Bearer',
      },
    });

    const res = parse(await httpAuth(restEvent('/auth/login', credentials)));

    expect(res).toEqual({
      status: 200,
      body: {
        code: 200,
        message: 'Login successful',
        data: {
          accessToken: 'access',
          refreshToken: 'refresh',
          expiresIn: 3600,
          tokenType: 'Bearer',
        },
      },
    });
    const command = sendMock.mock.calls[0][0];
    expect(command).toBeInstanceOf(InitiateAuthCommand);
    expect(command.input.AuthFlow).toBe('USER_PASSWORD_AUTH');
  });

  it('responde 401 (code 40) con credenciales inválidas', async () => {
    sendMock.mockRejectedValueOnce(new NotAuthorizedException({ message: 'no', ...meta }));

    const res = parse(await httpAuth(restEvent('/auth/login', credentials)));

    expect(res).toEqual({
      status: 401,
      body: { code: 40, message: 'Invalid email or password', errors: null },
    });
  });

  it('responde 403 (code 31) si el usuario no confirmó su cuenta', async () => {
    sendMock.mockRejectedValueOnce(new UserNotConfirmedException({ message: 'no', ...meta }));

    const res = parse(await httpAuth(restEvent('/auth/login', credentials)));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe(31);
  });
});

describe('POST /auth/refresh-token', () => {
  it('devuelve un nuevo access token sin refresh token', async () => {
    sendMock.mockResolvedValueOnce({
      AuthenticationResult: { AccessToken: 'new-access', ExpiresIn: 3600, TokenType: 'Bearer' },
    });

    const res = parse(await httpAuth(restEvent('/auth/refresh-token', { refreshToken: 'r' })));

    expect(res.body).toEqual({
      code: 200,
      message: 'Token refreshed successfully',
      data: { accessToken: 'new-access', expiresIn: 3600, tokenType: 'Bearer' },
    });
    expect(sendMock.mock.calls[0][0].input.AuthFlow).toBe('REFRESH_TOKEN_AUTH');
  });

  it('responde 401 (code 41) con refresh token inválido', async () => {
    sendMock.mockRejectedValueOnce(new NotAuthorizedException({ message: 'no', ...meta }));

    const res = parse(await httpAuth(restEvent('/auth/refresh-token', { refreshToken: 'r' })));

    expect(res.status).toBe(401);
    expect(res.body.code).toBe(41);
  });
});

describe('POST /auth/logout', () => {
  it('responde 401 sin header Authorization', async () => {
    const res = parse(await httpAuth(restEvent('/auth/logout')));

    expect(res).toEqual({
      status: 401,
      body: { code: 401, message: 'Invalid or expired token', errors: null },
    });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('responde 401 si el token no pasa la verificación', async () => {
    verifyMock.mockRejectedValueOnce(new Error('Token expired'));

    const res = parse(
      await httpAuth(restEvent('/auth/logout', undefined, { Authorization: 'Bearer bad' })),
    );

    expect(res.status).toBe(401);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('cierra la sesión con un token válido (header en minúsculas, como HTTP API)', async () => {
    verifyMock.mockResolvedValueOnce(undefined);
    sendMock.mockResolvedValueOnce({});

    const res = parse(
      await httpAuth(restEvent('/auth/logout', undefined, { authorization: 'bearer good-token' })),
    );

    expect(verifyMock).toHaveBeenCalledWith('good-token');
    const command = sendMock.mock.calls[0][0];
    expect(command).toBeInstanceOf(GlobalSignOutCommand);
    expect(command.input).toEqual({ AccessToken: 'good-token' });
    expect(res).toEqual({
      status: 200,
      body: { code: 200, message: 'Logged out successfully', data: null },
    });
  });

  it('trata un token ya revocado en Cognito como logout exitoso', async () => {
    verifyMock.mockResolvedValueOnce(undefined);
    sendMock.mockRejectedValueOnce(new NotAuthorizedException({ message: 'revoked', ...meta }));

    const res = parse(
      await httpAuth(restEvent('/auth/logout', undefined, { Authorization: 'Bearer t' })),
    );

    expect(res.status).toBe(200);
  });
});

describe('recuperación de contraseña', () => {
  it('forgot-password envía el código', async () => {
    sendMock.mockResolvedValueOnce({});

    const res = parse(await httpAuth(restEvent('/auth/forgot-password', { email: 'a@b.com' })));

    expect(res.body).toEqual({
      code: 200,
      message: 'Password reset code sent to your email',
      data: null,
    });
  });

  it('reset-password responde 400 (code 50) con código inválido', async () => {
    sendMock.mockRejectedValueOnce(new CodeMismatchException({ message: 'bad', ...meta }));

    const res = parse(
      await httpAuth(
        restEvent('/auth/reset-password', {
          email: 'a@b.com',
          code: '123456',
          newPassword: 'NewSecret123!',
        }),
      ),
    );

    expect(res.status).toBe(400);
    expect(res.body.code).toBe(50);
    expect(res.body.errors).toEqual(['code: The reset code is invalid or has expired']);
  });
});

describe('errores inesperados', () => {
  it('convierte fallas no previstas de Cognito en code 99, igual que Nest', async () => {
    verifyMock.mockResolvedValueOnce(undefined);
    sendMock.mockImplementationOnce(() => {
      throw new TypeError('boom');
    });

    const res = parse(
      await httpAuth(restEvent('/auth/logout', undefined, { Authorization: 'Bearer t' })),
    );

    expect(res).toEqual({ status: 500, body: { code: 99, message: 'boom', errors: null } });
  });
});
