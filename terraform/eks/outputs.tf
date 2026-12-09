output "cluster_name" {
  value       = module.eks.cluster_name
  description = "EKS cluster name for kubectl context configuration."
}

output "cluster_endpoint" {
  value       = module.eks.cluster_endpoint
  description = "EKS Kubernetes API endpoint."
}

output "cluster_ca_certificate" {
  value       = base64decode(module.eks.cluster_certificate_authority_data)
  description = "Base64 decoded cluster CA certificate for kubeconfig."
  sensitive   = true
}

output "configure_kubectl" {
  value       = "aws eks update-kubeconfig --region ${var.aws_region} --name ${module.eks.cluster_name}"
  description = "Command to add this cluster to the current kubeconfig."
}

output "vpc_id" {
  value       = module.vpc.vpc_id
  description = "VPC ID where EKS cluster is deployed."
}

output "eks_managed_node_group_id" {
  value       = module.eks.eks_managed_node_groups["application"].id
  description = "EKS managed node group ID for the application tier."
}

output "cluster_security_group_id" {
  value       = module.eks.cluster_security_group_id
  description = "EKS cluster security group ID."
}

output "node_security_group_id" {
  value       = module.eks.node_security_group_id
  description = "EKS node security group ID."
}
