# Optional AWS EKS environment

This directory is an opt-in Terraform example. It creates a VPC, EKS control
plane, and managed EC2 node group; AWS charges apply while these resources
exist. The default supported project path remains local Docker Compose and
Minikube. No CI workflow runs `terraform apply`.

Before use, install Terraform and AWS CLI, configure an AWS identity with the
permissions required by the VPC and EKS modules, and review the current AWS
pricing for your region and instance choices. Do not commit credentials or
Terraform state. Keep state local for a personal demo or configure an encrypted,
access-controlled remote backend after deciding on its cost and access policy.
Plan for a VPN or other approved path into the VPC because the EKS API endpoint
is private-only.

```bash
terraform init
terraform validate
terraform plan -out=tfplan
# Review the plan and estimated charges before any apply.
terraform apply tfplan
aws eks update-kubeconfig --region us-east-1 --name devsecops-task-board
```

The EKS API endpoint is private-only. Use a VPN or another approved network path
into the VPC to run `kubectl`; the cluster is not reachable directly from the
public internet. Worker nodes use private subnets and a single NAT gateway for
outbound access. NAT gateway charges continue while the VPC exists, so include
them in the cost review. To remove the environment, run `terraform destroy` from
this directory and verify that EBS volumes and load balancers are removed.
The EKS cluster creator receives administrative access; replace that access
with a least-privilege role for shared use.
