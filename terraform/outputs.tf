output "http_auth_lambda_name" {
  description = "Nombre de la Lambda http-auth"
  value       = module.http_auth.lambda_name
}

output "api_auth_base_url" {
  description = "URL base del API de auth (los clientes llaman a <base>/auth/login, etc.)"
  value       = aws_api_gateway_stage.this.invoke_url
}
