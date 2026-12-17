# RETIRADO: lambda-auth-v1 no se usa (la app autentica directo con Cognito vía Amplify).
# Recursos comentados para que el pipeline los elimine (terraform apply sin recursos = destroy).

# module "http_auth" {
#   source = "./http-auth"
#
#   project               = local.project
#   role_arn              = data.aws_ssm_parameter.lambda_role_arn.value
#   stage                 = local.stage
#   aws_region            = var.aws_region
#   cognito_user_pool_id  = data.aws_ssm_parameter.cognito_user_pool_id.value
#   cognito_app_client_id = data.aws_ssm_parameter.cognito_app_client_id.value
#   tags                  = local.tags
# }
