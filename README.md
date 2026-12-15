# lambda-auth-v1

Autenticación de Chapa Tu Venta en AWS Lambda + API Gateway. Reemplaza los endpoints `/api/auth/*` del backend Nest (fase 1 de la migración a serverless) con el **mismo contrato**: los clientes solo cambian la URL base.

## Endpoints

Todos son `POST` sobre `<api_auth_base_url>`:

| Ruta | Body | Éxito |
| --- | --- | --- |
| `/auth/register` | `email, password, firstName, lastName` | 201 · `data: { userSub }` |
| `/auth/confirm-registration` | `email, code` | 200 |
| `/auth/resend-code` | `email` | 200 |
| `/auth/login` | `email, password` | 200 · `data: { accessToken, refreshToken, expiresIn, tokenType }` |
| `/auth/refresh-token` | `refreshToken` | 200 · `data: { accessToken, expiresIn, tokenType }` |
| `/auth/logout` | header `Authorization: Bearer <accessToken>` | 200 |
| `/auth/forgot-password` | `email` | 200 |
| `/auth/reset-password` | `email, code, newPassword` | 200 |

Errores: `{ code, message, errors }` con los mismos códigos de negocio que el backend (15, 30, 31, 32, 40, 41, 50, 99).

## Desarrollo

```bash
npm ci
npm run typecheck && npm run lint && npm test
npm run build && npm run package   # genera http-auth.zip para Terraform

# Local (serverless-offline en http://localhost:3006)
export COGNITO_USER_POOL_ID=...   # /dev/ctv/cognito/user-pool-id
export COGNITO_CLIENT_ID=...      # /dev/ctv/cognito/app-client-id
npm run dev
```

## Despliegue

GitHub Actions (`.github/workflows/terraform.yml`): plan en cada PR y apply al hacer push a `develop` (dev), `staging` o `main` (prod). También se puede lanzar a mano con `workflow_dispatch`. La URL queda en el output `api_auth_base_url`.

Secrets necesarios en el repo: `AWS_ROLE_ARN`, `AWS_ROLE_ARN_PROD` y `TF_MODULES_TOKEN` (los mismos que `lambda-users-products-v1`).
