import { z } from 'zod';
import { ValidationError } from './auth.errors';

// Réplica de los DTO de backend-chapa-tu-venta/src/auth/dto con los mismos
// mensajes de class-validator. strictObject equivale a whitelist +
// forbidNonWhitelisted del ValidationPipe de Nest.

const email = () => z.email({ error: 'email must be an email' });

const stringField = (field: string) => z.string({ error: `${field} must be a string` });

const minLength = (field: string, min: number) =>
  stringField(field).min(min, {
    error: `${field} must be longer than or equal to ${min} characters`,
  });

const notEmpty = (field: string) =>
  stringField(field).min(1, { error: `${field} should not be empty` });

export const registerSchema = z.strictObject({
  email: email(),
  password: minLength('password', 8),
  firstName: notEmpty('firstName'),
  lastName: notEmpty('lastName'),
});

export const confirmRegistrationSchema = z.strictObject({
  email: email(),
  code: minLength('code', 6).max(6, {
    error: 'code must be shorter than or equal to 6 characters',
  }),
});

export const resendCodeSchema = z.strictObject({ email: email() });

export const loginSchema = z.strictObject({
  email: email(),
  password: minLength('password', 8),
});

export const refreshTokenSchema = z.strictObject({
  refreshToken: notEmpty('refreshToken'),
});

export const forgotPasswordSchema = z.strictObject({ email: email() });

export const resetPasswordSchema = z.strictObject({
  email: email(),
  code: notEmpty('code'),
  newPassword: minLength('newPassword', 8),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type ConfirmRegistrationInput = z.infer<typeof confirmRegistrationSchema>;
export type ResendCodeInput = z.infer<typeof resendCodeSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Valida el body; si falla, lanza ValidationError con los mensajes estilo class-validator. */
export const parseBody = <T>(schema: z.ZodType<T>, body: unknown): T => {
  const result = schema.safeParse(body);
  if (result.success) {
    return result.data;
  }

  const messages = result.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => `property ${key} should not exist`)
      : [issue.message],
  );

  throw new ValidationError(messages);
};
