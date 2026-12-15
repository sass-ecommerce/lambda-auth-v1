import {
  CodeMismatchException,
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  UserNotConfirmedException as CognitoUserNotConfirmedException,
  ExpiredCodeException,
  ForgotPasswordCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  LimitExceededException,
  NotAuthorizedException,
  ResendConfirmationCodeCommand,
  SignUpCommand,
  TooManyRequestsException,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { authConfig } from './auth.config';
import {
  CognitoError,
  InvalidConfirmationCodeError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  InvalidResetCodeError,
  ResendCodeLimitExceededError,
  UserAlreadyExistsError,
  UserNotConfirmedError,
} from './auth.errors';
import {
  ConfirmRegistrationInput,
  ForgotPasswordInput,
  LoginInput,
  RefreshTokenInput,
  RegisterInput,
  ResendCodeInput,
  ResetPasswordInput,
} from './auth.schemas';

// Port 1:1 de backend-chapa-tu-venta/src/auth/auth.service.ts.

// Se crea una vez por contenedor y se reutiliza entre invocaciones.
export const cognitoClient = new CognitoIdentityProviderClient({ region: authConfig.region });

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const isRateLimited = (error: unknown): boolean =>
  error instanceof LimitExceededException || error instanceof TooManyRequestsException;

const isInvalidCode = (error: unknown): boolean =>
  error instanceof CodeMismatchException || error instanceof ExpiredCodeException;

export const register = async (input: RegisterInput) => {
  console.log(`Sign up attempt for email: ${input.email}`);
  try {
    const result = await cognitoClient.send(
      new SignUpCommand({
        ClientId: authConfig.clientId,
        Username: input.email,
        Password: input.password,
        UserAttributes: [
          { Name: 'email', Value: input.email },
          { Name: 'given_name', Value: input.firstName },
          { Name: 'family_name', Value: input.lastName },
          { Name: 'name', Value: `${input.firstName} ${input.lastName}` },
        ],
      }),
    );

    console.log(`Sign up succeeded for email: ${input.email} (userSub: ${result.UserSub})`);

    return { userSub: result.UserSub, message: 'Verification code sent to your email' };
  } catch (error) {
    console.error(`Sign up failed for email: ${input.email} - ${errorMessage(error)}`);
    if (error instanceof UsernameExistsException) {
      throw new UserAlreadyExistsError(input.email);
    }
    throw new CognitoError(errorMessage(error));
  }
};

export const confirmRegistration = async (input: ConfirmRegistrationInput) => {
  try {
    await cognitoClient.send(
      new ConfirmSignUpCommand({
        ClientId: authConfig.clientId,
        Username: input.email,
        ConfirmationCode: input.code,
      }),
    );

    return { message: 'Account confirmed successfully. You can now log in.' };
  } catch (error) {
    console.error(`Error confirming registration - ${errorMessage(error)}`);
    if (isInvalidCode(error)) {
      throw new InvalidConfirmationCodeError();
    }
    throw new CognitoError(errorMessage(error));
  }
};

export const resendCode = async (input: ResendCodeInput) => {
  try {
    await cognitoClient.send(
      new ResendConfirmationCodeCommand({
        ClientId: authConfig.clientId,
        Username: input.email,
      }),
    );

    return { message: 'Verification code resent to your email' };
  } catch (error) {
    console.error(`Error resending confirmation code - ${errorMessage(error)}`);
    if (isRateLimited(error)) {
      throw new ResendCodeLimitExceededError();
    }
    throw new CognitoError(errorMessage(error));
  }
};

export const login = async (input: LoginInput) => {
  console.log(`Sign in attempt for email: ${input.email}`);
  try {
    const result = await cognitoClient.send(
      new InitiateAuthCommand({
        AuthFlow: 'USER_PASSWORD_AUTH',
        ClientId: authConfig.clientId,
        AuthParameters: { USERNAME: input.email, PASSWORD: input.password },
      }),
    );

    const tokens = result.AuthenticationResult!;

    console.log(`Sign in succeeded for email: ${input.email}`);

    return {
      accessToken: tokens.AccessToken!,
      refreshToken: tokens.RefreshToken!,
      expiresIn: tokens.ExpiresIn!,
      tokenType: tokens.TokenType!,
    };
  } catch (error) {
    console.error(`Sign in failed for email: ${input.email} - ${errorMessage(error)}`);
    if (error instanceof NotAuthorizedException) {
      throw new InvalidCredentialsError();
    }
    if (error instanceof CognitoUserNotConfirmedException) {
      throw new UserNotConfirmedError();
    }
    throw new CognitoError(errorMessage(error));
  }
};

export const refreshToken = async (input: RefreshTokenInput) => {
  try {
    const result = await cognitoClient.send(
      new InitiateAuthCommand({
        AuthFlow: 'REFRESH_TOKEN_AUTH',
        ClientId: authConfig.clientId,
        AuthParameters: { REFRESH_TOKEN: input.refreshToken },
      }),
    );

    const tokens = result.AuthenticationResult!;
    return {
      accessToken: tokens.AccessToken!,
      expiresIn: tokens.ExpiresIn!,
      tokenType: tokens.TokenType!,
    };
  } catch (error) {
    console.error(`Error refreshing token - ${errorMessage(error)}`);
    if (error instanceof NotAuthorizedException) {
      throw new InvalidRefreshTokenError();
    }
    throw new CognitoError(errorMessage(error));
  }
};

export const logout = async (accessToken: string) => {
  try {
    await cognitoClient.send(new GlobalSignOutCommand({ AccessToken: accessToken }));
    return { message: 'Logged out successfully' };
  } catch (error) {
    if (error instanceof NotAuthorizedException) {
      // El token ya fue revocado/expiró en Cognito (p. ej. doble logout):
      // el resultado deseado (sin sesión activa) ya se cumplió.
      console.warn(
        'GlobalSignOut received an already invalid/expired access token; treating as already logged out',
      );
      return { message: 'Logged out successfully' };
    }
    console.error(`Error logging out user - ${errorMessage(error)}`);
    throw new CognitoError(errorMessage(error));
  }
};

export const forgotPassword = async (input: ForgotPasswordInput) => {
  try {
    await cognitoClient.send(
      new ForgotPasswordCommand({ ClientId: authConfig.clientId, Username: input.email }),
    );

    return { message: 'Password reset code sent to your email' };
  } catch (error) {
    console.error(`Error sending forgot password code - ${errorMessage(error)}`);
    if (isRateLimited(error)) {
      throw new ResendCodeLimitExceededError();
    }
    throw new CognitoError(errorMessage(error));
  }
};

export const resetPassword = async (input: ResetPasswordInput) => {
  try {
    await cognitoClient.send(
      new ConfirmForgotPasswordCommand({
        ClientId: authConfig.clientId,
        Username: input.email,
        ConfirmationCode: input.code,
        Password: input.newPassword,
      }),
    );

    return { message: 'Password reset successfully. You can now log in.' };
  } catch (error) {
    console.error(`Error resetting password - ${errorMessage(error)}`);
    if (isInvalidCode(error)) {
      throw new InvalidResetCodeError();
    }
    throw new CognitoError(errorMessage(error));
  }
};
