const requireEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

/**
 * Se lee al cargar el módulo: si falta una variable, la Lambda falla en el
 * cold start (fail fast), igual que la validación Joi del backend Nest.
 */
export const authConfig = {
  region: process.env.REGION ?? process.env.AWS_REGION ?? 'us-east-1',
  userPoolId: requireEnv('COGNITO_USER_POOL_ID'),
  clientId: requireEnv('COGNITO_CLIENT_ID'),
};
