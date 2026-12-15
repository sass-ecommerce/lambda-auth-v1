locals {
  function_name = "${var.project}-lambda-http-auth-${var.stage}-01"
}

module "lambda" {
  source = "sass-ecommerce/ctv-infraestructura-aws/modules/lambda"

  function_name      = local.function_name
  runtime            = "nodejs24.x"
  handler            = "index.httpAuth"
  role_arn           = var.role_arn
  filename           = "${path.module}/../../http-auth.zip"
  source_code_hash   = filebase64sha256("${path.module}/../../http-auth.zip")
  memory_size        = 256
  timeout            = 10
  log_retention_days = 7

  # Las APIs de Cognito que usa (SignUp, InitiateAuth, GlobalSignOut, ...)
  # son públicas del app client: no requieren permisos IAM extra en el rol.
  environment_variables = {
    STAGE                = var.stage
    REGION               = var.aws_region
    COGNITO_USER_POOL_ID = var.cognito_user_pool_id
    COGNITO_CLIENT_ID    = var.cognito_app_client_id
  }

  tags = var.tags
}
