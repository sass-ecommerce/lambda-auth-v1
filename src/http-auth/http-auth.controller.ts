import {
  APIGatewayProxyEvent,
  APIGatewayProxyEventV2,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda';
import { errorResponse, successResponse } from '../common';
import { verifyAccessToken } from './access-token.verifier';
import { InvalidJsonBodyError, RouteNotFoundError, UnauthorizedError } from './auth.errors';
import {
  confirmRegistrationSchema,
  forgotPasswordSchema,
  loginSchema,
  parseBody,
  refreshTokenSchema,
  registerSchema,
  resendCodeSchema,
  resetPasswordSchema,
} from './auth.schemas';
import * as authService from './auth.service';

/** REST API (v1) en AWS; HTTP API (v2) con serverless-offline en local. */
export type AuthEvent = APIGatewayProxyEvent | APIGatewayProxyEventV2;
type AuthResult = APIGatewayProxyStructuredResultV2;
type RouteHandler = (event: AuthEvent) => Promise<AuthResult>;

const getRoute = (event: AuthEvent): { method: string; path: string } => {
  if ('httpMethod' in event) {
    return { method: event.httpMethod, path: event.resource };
  }
  const [method, path] = event.routeKey.split(' ');
  return { method, path };
};

const getBody = (event: AuthEvent): unknown => {
  if (!event.body) {
    return {};
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    throw new InvalidJsonBodyError();
  }
};

/** Mismo criterio que ExtractJwt.fromAuthHeaderAsBearerToken de passport-jwt. */
const getBearerToken = (event: AuthEvent): string | null => {
  const header = Object.entries(event.headers ?? {}).find(
    ([name]) => name.toLowerCase() === 'authorization',
  )?.[1];
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
};

// Mismas respuestas que backend-chapa-tu-venta/src/auth/auth.controller.ts.
const routes: Record<string, RouteHandler> = {
  'POST /auth/register': async (event) => {
    const data = await authService.register(parseBody(registerSchema, getBody(event)));
    return successResponse(201, data.message, { userSub: data.userSub });
  },

  'POST /auth/confirm-registration': async (event) => {
    const data = await authService.confirmRegistration(
      parseBody(confirmRegistrationSchema, getBody(event)),
    );
    return successResponse(200, data.message, null);
  },

  'POST /auth/resend-code': async (event) => {
    const data = await authService.resendCode(parseBody(resendCodeSchema, getBody(event)));
    return successResponse(200, data.message, null);
  },

  'POST /auth/login': async (event) => {
    const data = await authService.login(parseBody(loginSchema, getBody(event)));
    return successResponse(200, 'Login successful', data);
  },

  'POST /auth/refresh-token': async (event) => {
    const data = await authService.refreshToken(parseBody(refreshTokenSchema, getBody(event)));
    return successResponse(200, 'Token refreshed successfully', data);
  },

  'POST /auth/logout': async (event) => {
    const token = getBearerToken(event);
    if (!token) {
      throw new UnauthorizedError();
    }
    try {
      await verifyAccessToken(token);
    } catch (error) {
      console.warn(
        `Cognito JWT validation failed: ${error instanceof Error ? error.message : error}`,
      );
      throw new UnauthorizedError();
    }
    const data = await authService.logout(token);
    return successResponse(200, data.message, null);
  },

  'POST /auth/forgot-password': async (event) => {
    const data = await authService.forgotPassword(parseBody(forgotPasswordSchema, getBody(event)));
    return successResponse(200, data.message, null);
  },

  'POST /auth/reset-password': async (event) => {
    const data = await authService.resetPassword(parseBody(resetPasswordSchema, getBody(event)));
    return successResponse(200, data.message, null);
  },
};

export const httpAuth = async (event: AuthEvent): Promise<AuthResult> => {
  const { method, path } = getRoute(event);

  try {
    const handler = routes[`${method} ${path}`];
    if (!handler) {
      throw new RouteNotFoundError(method, path);
    }
    return await handler(event);
  } catch (error) {
    const response = errorResponse(error);
    const logMessage = `${method} ${path} - Status: ${response.statusCode}`;
    if ((response.statusCode ?? 500) >= 500) {
      console.error(logMessage, error);
    } else {
      console.warn(logMessage);
    }
    return response;
  }
};
