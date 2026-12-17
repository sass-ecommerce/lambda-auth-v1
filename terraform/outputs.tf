# RETIRADO: lambda-auth-v1 no se usa (la app autentica directo con Cognito vía Amplify).
# Recursos comentados para que el pipeline los elimine (terraform apply sin recursos = destroy).

# output "http_auth_lambda_name" {
#   description = "Nombre de la Lambda http-auth"
#   value       = module.http_auth.lambda_name
# }
#
# output "api_auth_base_url" {
#   description = "URL base del API de auth (los clientes llaman a <base>/auth/login, etc.)"
#   value       = aws_api_gateway_stage.this.invoke_url
# }
