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

```bash
terraform init
terraform validate
terraform plan -out=tfplan
# Review the plan and estimated charges before any apply.
terraform apply tfplan
aws eks update-kubeconfig --region us-east-1 --name devsecops-task-board
```

This module intentionally omits NAT gateways to limit recurring cost. Worker
nodes use public subnets to get outbound access without NAT; they do not need
inbound application ports open. Review their security groups and subnet route
tables before applying. To remove the environment, run `terraform destroy` from
this directory and verify that EBS volumes and load balancers are removed.

The public Kubernetes API endpoint is enabled for the demo. `cluster_admin_cidrs`
has no permissive default; provide your current public IP in CIDR notation
(usually `/32`) before planning or applying.
The EKS cluster creator receives administrative access; replace that access
with a least-privilege role for shared use.
