# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Serverless replacement for the `/api/auth/*` endpoints of `backend-chapa-tu-venta` (NestJS). First phase of the backend → serverless migration. TypeScript, Node.js 24, esbuild, Terraform; same conventions as `lambda-users-products-v1`.

**Contract parity is the main rule:** every route must return exactly what the Nest `AuthController` returns — same paths, HTTP status, success envelope `{ code, message, data }`, error envelope `{ code, message, errors: string[] | null }`, business codes (15, 30, 31, 32, 40, 41, 50, 99) and validation messages (class-validator wording). Clients (the Expo app `app-chapa-tu-venta`) must only need a base URL change.

## Commands

Standard scripts are in `package.json` (`typecheck`, `lint`, `test`, `build`, `package`). Deploy goes through Terraform in CI, not `serverless deploy`: `npm run build` bundles to `.build/http-auth/`, `npm run package` zips it into `http-auth.zip` for Terraform. `npm run dev` runs serverless-offline on port 3006 (export `COGNITO_USER_POOL_ID` and `COGNITO_CLIENT_ID` first).

## Architecture

One Lambda, `src/http-auth/`, routes 8 `POST` paths internally (`http-auth.controller.ts`, keyed by `"<METHOD> <resource>"`):

| Path | Cognito call |
| --- | --- |
| `/auth/register` | `SignUp` |
| `/auth/confirm-registration` | `ConfirmSignUp` |
| `/auth/resend-code` | `ResendConfirmationCode` |
| `/auth/login` | `InitiateAuth` (`USER_PASSWORD_AUTH`) |
| `/auth/refresh-token` | `InitiateAuth` (`REFRESH_TOKEN_AUTH`) |
| `/auth/logout` | `GlobalSignOut` — needs `Authorization: Bearer <accessToken>`, verified with `aws-jwt-verify` (same checks as Nest's `CognitoJwtStrategy`) |
| `/auth/forgot-password` | `ForgotPassword` |
| `/auth/reset-password` | `ConfirmForgotPassword` |

- `auth.schemas.ts` — zod `strictObject` schemas mirroring the Nest DTOs (whitelist + forbidNonWhitelisted) with class-validator messages.
- `auth.errors.ts` — mirrors `backend-chapa-tu-venta/src/auth/exceptions/auth.exceptions.ts`.
- `auth.service.ts` — 1:1 port of the Nest `AuthService`.
- `src/common/` — `ApiError` and the Nest-compatible response helpers.
- Handles both REST API v1 events (AWS) and HTTP API v2 events (serverless-offline).

Environment: `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID` (required, fail fast on cold start), `REGION`, `STAGE`.

## Terraform

- `terraform/http-auth/` — Lambda via `sass-ecommerce/ctv-infraestructura-aws/modules/lambda` (rewritten to a git source in CI).
- `terraform/api-gateway.tf` + `api-gateway.yaml` — REST API `ctv-api-auth-<stage>` (OpenAPI body). Gateway-generated responses use the same error envelope. No request validators: the Lambda validates, so errors keep the backend format.
- `terraform/data.tf` — role ARN, user pool ID and app client ID come from SSM params published by `ctv-infraestructura-aws`.
- State key: `lambdas/auth/<env>/terraform.tfstate`.
- Local checks only: `terraform fmt -recursive`; `terraform validate` fails at the root because of the empty `s3` backend and the remote module source — that's expected, the real plan runs in CI.

## Conventions

- Tests under `test/`, matching `**/*.test.ts`; mock `cognitoClient.send` and `verifyAccessToken`, never call AWS.
- Prefix unused parameters with `_`.
- When the Nest auth contract changes, change it here too (and vice versa) until the Nest endpoints are removed.
