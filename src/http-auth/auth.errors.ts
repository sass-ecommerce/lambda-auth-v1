import { ApiError } from '../common';

// Mismos códigos de negocio y status HTTP que
// backend-chapa-tu-venta/src/auth/exceptions/auth.exceptions.ts

export class UserAlreadyExistsError extends ApiError {
  constructor(email: string) {
    super(
      15,
      `User with email '${email}' already exists`,
      [{ code: 'user_already_exists', path: ['email'], message: 'Email is already registered' }],
      409,
    );
  }
}

export class InvalidConfirmationCodeError extends ApiError {
  constructor() {
    super(
      30,
      'Invalid or expired confirmation code',
      [
        {
          code: 'invalid_code',
          path: ['code'],
          message: 'The confirmation code is invalid or has expired',
        },
      ],
      400,
    );
  }
}

export class UserNotConfirmedError extends ApiError {
  constructor() {
    super(31, 'User account is not confirmed', null, 403);
  }
}

export class ResendCodeLimitExceededError extends ApiError {
  constructor() {
    super(32, 'Resend code limit exceeded. Please wait before requesting a new code', null, 429);
  }
}

export class InvalidCredentialsError extends ApiError {
  constructor() {
    super(40, 'Invalid email or password', null, 401);
  }
}

export class InvalidRefreshTokenError extends ApiError {
  constructor() {
    super(41, 'Invalid or expired refresh token', null, 401);
  }
}

export class InvalidResetCodeError extends ApiError {
  constructor() {
    super(
      50,
      'Invalid or expired password reset code',
      [
        {
          code: 'invalid_reset_code',
          path: ['code'],
          message: 'The reset code is invalid or has expired',
        },
      ],
      400,
    );
  }
}

export class CognitoError extends ApiError {
  constructor(message: string) {
    super(99, message, null, 500);
  }
}

/** Equivale al UnauthorizedException que lanza el CognitoJwtGuard de Nest. */
export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Invalid or expired token', null, 401);
  }
}

/** Equivale a la respuesta del ValidationPipe de Nest. */
export class ValidationError extends ApiError {
  constructor(messages: string[]) {
    super(400, 'Validation failed', messages, 400);
  }
}

export class InvalidJsonBodyError extends ApiError {
  constructor() {
    super(400, 'Invalid JSON body', null, 400);
  }
}

export class RouteNotFoundError extends ApiError {
  constructor(method: string, path: string) {
    super(404, `Cannot ${method} ${path}`, null, 404);
  }
}
