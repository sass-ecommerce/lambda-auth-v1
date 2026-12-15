import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { authConfig } from './auth.config';

type AccessTokenVerifier = ReturnType<typeof createVerifier>;

const createVerifier = () =>
  CognitoJwtVerifier.create({
    userPoolId: authConfig.userPoolId,
    tokenUse: 'access',
    clientId: authConfig.clientId,
  });

// Se crea una vez por contenedor: el JWKS queda en caché entre invocaciones.
let verifier: AccessTokenVerifier | undefined;

/**
 * Valida firma, issuer, expiración, token_use=access y client_id: los mismos
 * chequeos que hacen CognitoJwtStrategy y CognitoJwtGuard en Nest.
 * Lanza si el token no es válido.
 */
export const verifyAccessToken = async (token: string): Promise<void> => {
  verifier ??= createVerifier();
  await verifier.verify(token);
};
