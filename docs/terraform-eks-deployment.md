# Terraform EKS Deployment Guide

## Overview

This guide covers the cloud-native DevSecOps Platform's Terraform-based AWS EKS infrastructure. The configuration deploys a production-ready Kubernetes cluster with security best practices, cost optimization, and GitOps readiness.

## Infrastructure Components

### VPC Module (terraform-aws-modules/vpc/aws v5.21.0)

- **CIDR**: 10.40.0.0/16
- **Subnets**: 2 Availability Zones (AZs)
  - Public subnets: 10.40.0.0/20, 10.40.16.0/20 (for ALB/ingress)
  - Private subnets: 10.40.32.0/20, 10.40.48.0/20 (for nodes)
- **NAT Gateway**: Single NAT gateway for high availability and cost efficiency
  - Provides outbound internet access for private subnets
  - Required for node package pulls, ECR pulls, and external API calls
- **DNS**: Enabled (required by EKS)
- **Public IP Assignment**: Disabled on launch (nodes are private, only NAT gateway is public)

### EKS Module (terraform-aws-modules/eks/aws v20.37.2)

- **Cluster Version**: 1.33 (default; supports 1.28–1.36)
- **Endpoint Access**:
  - Public: Enabled with CIDR restriction (requires `cluster_admin_cidrs`)
  - Private: Enabled (supports VPC endpoint access)
- **Admin Permissions**: Cluster creator has admin permissions
- **Managed Node Group**:
  - **Name**: `{project_name}-nodes`
  - **Instance Type**: t3.small (default; t3.micro or t3.medium available)
  - **Capacity**: ON_DEMAND (SPOT available for cost savings)
  - **Subnets**: Private (nodes are not exposed to internet)
  - **Scaling**: Min 1, Desired 1, Max 3 (cost-optimized defaults)
  - **IAM Permissions**:
    - `AmazonEC2ContainerRegistryReadOnly` — pull images from ECR
    - `AmazonSSMManagedInstanceCore` — Systems Manager access (debugging)

### Cluster Addons (Managed by AWS)

- **CoreDNS**: DNS resolution within cluster
- **kube-proxy**: Pod-to-pod networking
- **vpc-cni**: AWS VPC networking plugin for pod networking
- **eks-pod-identity-agent**: Pod Identity for IAM Roles for Service Accounts (IRSA)

### Security Posture

**Implemented**:
- Cluster creator has admin permissions for initial setup
- Nodes in private subnets (not directly exposed to internet)
- NAT gateway for outbound access only
- Public API endpoint restricted by CIDR (requires `cluster_admin_cidrs`)
- ECR and SSM permissions for nodes
- Default tags applied to all resources (Project, ManagedBy)

**Not Implemented (Future Enhancements)**:
- OIDC provider for external workload identity (ArgoCD, external-secrets-operator)
- KMS encryption for EKS control plane and EBS volumes
- Network policies (Calico/Cilium) for pod-to-pod security
- VPC Flow Logs for traffic monitoring
- Pod Security Policies / Pod Security Standards
- RBAC role bindings (beyond cluster-creator admin)

## Prerequisites

### Local Requirements

- Terraform >= 1.6.0, < 2.0.0
- AWS CLI v2 configured with credentials and default region
- `kubectl` for cluster access post-deployment
- `aws-iam-authenticator` (optional; AWS CLI v2 includes it)

### AWS Account Requirements

- Permissions to create:
  - EKS cluster and managed node groups
  - VPC, subnets, NAT gateway, security groups
  - IAM roles and policies
  - EC2 instances (nodes)
- Quota checks (defaults sufficient for t3.small with 1 node):
  - VPC: 5 (default 5) ✓
  - EKS clusters: 100 (default) ✓
  - EC2 on-demand instances: varies by region (usually sufficient) ✓

### Cost Estimates

**Monthly cost breakdown** (using default t3.small, 1 node):

| Component | Cost/Hour | Cost/Month |
|---|---|---|
| EKS control plane | $0.10 | ~$73 |
| EC2 t3.small (1 node) | $0.0208 | ~$15 |
| NAT gateway | $0.045 | ~$33 |
| Data transfer (NAT) | Varies | ~$5–$10 |
| EBS gp3 (20GB) | ~$0.10/month | ~$1–$2 |
| **Total** | | **~$127–$134/month** |

**Cost Optimization**:
- Use SPOT instances: `-var 'capacity_type=SPOT'` saves ~70%
- Use smaller instance: t3.micro ($0.0104/hr) saves ~50% on node
- Use 0 nodes + cluster autoscaler: Reduces to ~$105/month when idle
- Apply after hours: Stop nodes to save $400+/month in non-prod hours

**Free tier**: New AWS accounts get 750 hours/month of t2.micro EC2 (1 year), but EKS control plane still charges.

## Deployment Steps

### 1. Prepare Terraform Variables

```bash
cd terraform/eks

# Copy the example file
cp terraform.tfvars.example terraform.tfvars

# Edit with your IP address (find it with: curl https://ifconfig.me)
edit terraform.tfvars
```

**Required variables in `terraform.tfvars`**:
```hcl
cluster_admin_cidrs = ["YOUR_PUBLIC_IP/32"]
```

**Optional overrides**:
```hcl
aws_region          = "us-east-1"
project_name        = "devsecops-task-board"
cluster_version     = "1.33"
node_instance_types = ["t3.small"]  # or t3.micro, t3.medium
node_desired_size   = 1
```

### 2. Initialize Terraform

```bash
terraform init
# Output: Terraform has been successfully configured!
```

This downloads providers and initializes the backend (local by default).

### 3. Validate Configuration

```bash
terraform validate
# Output: Success! The configuration is valid.
```

This checks syntax and module references without AWS access.

### 4. Review the Plan

```bash
terraform plan -out=tfplan
# Output: Plan: XX to add, 0 to change, 0 to destroy.
```

This shows all resources Terraform will create. Review for expected components:
- 1 VPC with 4 subnets
- 1 NAT gateway
- 1 EKS cluster
- 1 managed node group (1 EC2 instance initially)
- Security groups, IAM roles, etc.

**WARNING**: Do not proceed if you see unexpected resources or high costs.

### 5. Apply Configuration (MANUAL APPROVAL REQUIRED)

```bash
terraform apply tfplan
# Deployment takes 10–15 minutes
# Outputs: cluster_name, cluster_endpoint, configure_kubectl command
```

**What happens**:
- VPC, subnets, NAT gateway created (~1 min)
- Security groups and IAM roles created (~1 min)
- EKS control plane created (~5 min, appears as "CREATE_IN_PROGRESS")
- Managed node group created (~2 min)
- Nodes bootstrap and join cluster (~3–5 min)
- Cluster becomes operational

### 6. Configure kubectl

```bash
# Use the output from terraform apply
aws eks update-kubeconfig --region us-east-1 --name devsecops-task-board

# Verify access
kubectl cluster-info
kubectl get nodes
# Should show 1 node (or more if desired_size > 1)
```

### 7. Deploy Application (Helm)

```bash
# Configure Helm values to point to GHCR or local images
cp helm/task-board/values.yaml helm/task-board/values-eks.yaml

# Update values-eks.yaml with GHCR image references:
# images.backend.repository: ghcr.io/divyz-2005/cloud-native-devsecops-platform/backend
# images.frontend.repository: ghcr.io/divyz-2005/cloud-native-devsecops-platform/frontend

# Deploy
helm upgrade --install task-board helm/task-board \
  --namespace task-board \
  --create-namespace \
  --values helm/task-board/values-eks.yaml
```

## Configuration Files

### Main Terraform Files

| File | Purpose |
|---|---|
| `versions.tf` | Provider versions and Terraform version constraints |
| `variables.tf` | Input variables (region, cluster version, admin CIDRs, etc.) |
| `main.tf` | VPC and EKS module configuration |
| `outputs.tf` | Outputs (cluster name, endpoint, kubectl command, security groups) |

### Input Variables (All in `variables.tf`)

| Variable | Type | Default | Description |
|---|---|---|---|
| `aws_region` | string | "us-east-1" | AWS region for deployment |
| `project_name` | string | "devsecops-task-board" | Resource naming prefix |
| `cluster_version` | string | "1.33" | Kubernetes version |
| `cluster_admin_cidrs` | list(string) | **(required)** | Allowed IPs for API access |
| `node_instance_types` | list(string) | ["t3.small"] | EC2 instance types |
| `node_desired_size` | number | 1 | Desired node count |
| `node_min_size` | number | 1 | Minimum node count |
| `node_max_size` | number | 3 | Maximum node count |

### Outputs

```bash
terraform output
```

Outputs available after `terraform apply`:

| Output | Use |
|---|---|
| `cluster_name` | kubectl context name |
| `cluster_endpoint` | Kubernetes API server URL |
| `cluster_ca_certificate` | kubeconfig CA data |
| `configure_kubectl` | Helper command to update kubeconfig |
| `vpc_id` | VPC ID (for custom security groups, etc.) |
| `eks_managed_node_group_id` | Node group ID (for autoscaling policies) |
| `cluster_security_group_id` | Cluster SG (for custom ingress/egress rules) |
| `node_security_group_id` | Node SG (for pod-to-pod networking) |

## Validation

### Pre-Deployment Checks

```bash
# Verify AWS credentials are configured
aws sts get-caller-identity
# Should output Account, UserId, Arn

# Verify IAM permissions (must have EKS, EC2, VPC, IAM permissions)
aws iam get-user
# Should output user/role details

# Verify region and quotas
aws ec2 describe-account-attributes \
  --attribute-names supported-platforms
```

### Post-Deployment Checks

```bash
# Verify cluster access
kubectl cluster-info

# Check nodes are ready
kubectl get nodes
# Should show STATUS: Ready

# Check system pods
kubectl get pods -n kube-system
# coredns, aws-node, kube-proxy should be Running

# Check EKS add-ons status
aws eks describe-addons --cluster-name devsecops-task-board --region us-east-1
# All addons should be ACTIVE

# Verify NAT gateway (internet access from nodes)
kubectl debug node/NODE_NAME -it --image=ubuntu
# Inside pod: curl https://ifconfig.me (should return NAT IP, not node IP)
```

## Troubleshooting

### Terraform Apply Hangs

**Symptom**: `terraform apply` appears stuck for >15 minutes during "aws_eks_cluster" creation.

**Cause**: Control plane creation is I/O bound; AWS can be slow.

**Solution**:
- Wait up to 20 minutes
- In another terminal, monitor: `aws eks describe-cluster --name devsecops-task-board --region us-east-1 | jq '.cluster.status'`
- If status is `CREATING`, let it continue
- If status is `FAILED`, check CloudFormation events: `aws cloudformation describe-stack-events --stack-name eks-...`

### Nodes Not Joining Cluster

**Symptom**: `kubectl get nodes` shows no nodes after 10 minutes.

**Causes**:
- NAT gateway still being created (wait 2–3 min)
- Security group rules blocking node communication
- Insufficient node IAM permissions

**Solution**:
```bash
# Check node group status
aws eks describe-nodegroup \
  --cluster-name devsecops-task-board \
  --nodegroup-name devsecops-task-board-nodes \
  --region us-east-1 | jq '.nodegroup.status'

# Check EC2 instances
aws ec2 describe-instances \
  --filters Name=tag:eks:nodegroup-name,Values=devsecops-task-board-nodes \
  --region us-east-1 | jq '.Reservations[].Instances[] | {InstanceId, State, PrivateIpAddress}'

# Check node logs (if instances exist but not joining)
aws ssm start-session --target INSTANCE_ID --region us-east-1
# Then: tail -n 50 /var/log/cloud-init-output.log
```

### kubectl: Unable to Connect to Server

**Symptom**: `kubectl cluster-info` or `kubectl get nodes` returns connection refused.

**Causes**:
- kubeconfig not updated
- API endpoint not in cluster_admin_cidrs

**Solution**:
```bash
# Re-run kubeconfig update
aws eks update-kubeconfig --region us-east-1 --name devsecops-task-board

# Verify your IP is in cluster_admin_cidrs
# Check via terraform: terraform output -json | jq '.cluster_admin_cidrs'
# Or check via AWS: aws eks describe-cluster --name devsecops-task-board | jq '.cluster.resourcesVpcConfig.publicAccessCidrs'

# If needed, update terraform.tfvars and re-apply
terraform apply
```

### High AWS Costs (Unexpected Charges)

**Symptom**: AWS bill significantly higher than estimated.

**Common causes**:
- Data transfer charges (NAT gateway egress: $0.045/GB)
- EBS volume snapshots
- Load balancer (if Ingress created with AWS ALB controller)
- Stopped/unattached EC2 instances

**Solution**:
```bash
# Check all resources
aws ec2 describe-instances --region us-east-1
aws ec2 describe-volumes --region us-east-1
aws ec2 describe-load-balancers --region us-east-1

# Destroy cluster if no longer needed
terraform destroy
```

## State Management

### Local State (Default)

Terraform stores state in `terraform.tfstate` (local directory). This is acceptable for development but has risks:
- **Loss**: If file is deleted, Terraform cannot track resources (manual cleanup needed)
- **Collaboration**: Multiple users cannot safely apply changes
- **Security**: Sensitive data (database passwords, API keys) stored in plaintext

**For single-developer development**: Local state is acceptable.

### Remote State (Recommended for Teams)

To use S3 for state storage:

```bash
# Create S3 bucket
aws s3 mb s3://devsecops-terraform-state-$(aws sts get-caller-identity --query Account --output text)

# Create backend configuration (backend.tf)
cat > backend.tf <<EOF
terraform {
  backend "s3" {
    bucket         = "devsecops-terraform-state-123456789"
    key            = "eks/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "terraform-locks"
  }
}
EOF

# Create DynamoDB table for locking
aws dynamodb create-table \
  --table-name terraform-locks \
  --attribute-definitions AttributeName=LockID,AttributeType=S \
  --key-schema AttributeName=LockID,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

# Migrate state
terraform init -migrate-state
```

## Next Steps

### Post-Deployment (Immediate)

1. **Deploy the application**:
   ```bash
   helm upgrade --install task-board helm/task-board \
     --namespace task-board --create-namespace \
     --values helm/task-board/values-eks.yaml
   ```

2. **Verify application health**:
   ```bash
   kubectl -n task-board get pods
   kubectl -n task-board logs -l app=task-board-backend
   ```

3. **Set up ingress** (optional):
   - Install AWS Load Balancer Controller
   - Create Ingress manifest pointing to backend/frontend services
   - Point DNS to ALB

### Advanced (Milestone 5–6)

1. **Enable IRSA for external secrets**:
   - Create OIDC provider
   - Configure external-secrets-operator
   - Store secrets in AWS Secrets Manager

2. **Enable logging and monitoring**:
   - EKS control plane logs to CloudWatch
   - Prometheus for metrics
   - Grafana for dashboards

3. **GitOps with ArgoCD**:
   - Deploy ArgoCD to cluster
   - Point to this repository's `argocd/applications/` directory
   - Enable auto-sync for continuous deployment

4. **Cost optimization**:
   - Implement cluster autoscaler
   - Use SPOT instances for non-critical workloads
   - Set up pod autoscaling (HPA)

## Appendix: Terraform Commands Reference

```bash
# Initialize backend
terraform init

# Validate syntax
terraform validate

# Format code
terraform fmt

# Plan changes
terraform plan -out=tfplan

# Apply changes
terraform apply tfplan

# Destroy all resources
terraform destroy

# View outputs
terraform output

# View specific output
terraform output cluster_name

# Refresh state
terraform refresh

# Import existing resource (advanced)
terraform import aws_eks_cluster.main devsecops-task-board

# Debug mode (verbose logs)
TF_LOG=DEBUG terraform plan
```

## Security Considerations

### API Endpoint Access

The cluster API is public but restricted by `cluster_admin_cidrs`. To allow additional users:

```hcl
# In terraform.tfvars
cluster_admin_cidrs = [
  "203.0.113.0/32",    # Your home IP
  "198.51.100.0/24",   # Office network
  "192.0.2.0/32"       # VPN endpoint
]
```

### Node Access

Nodes are in private subnets and cannot be accessed directly from the internet. To debug:

```bash
# Option 1: Use Systems Manager Session Manager (IAM permitting)
aws ssm start-session --target INSTANCE_ID

# Option 2: Create a bastion host in public subnet
# Option 3: Use kubectl debug
kubectl debug node/NODE_NAME -it --image=ubuntu
```

### Secrets Management

Do NOT store secrets in `terraform.tfvars` or Terraform state. Use:
- AWS Secrets Manager / Parameter Store
- Kubernetes Secrets (with encryption at rest)
- external-secrets-operator (Milestone 5)

## Support & Documentation

- **Terraform AWS Provider**: https://registry.terraform.io/providers/hashicorp/aws/latest/docs
- **Terraform EKS Module**: https://registry.terraform.io/modules/terraform-aws-modules/eks/aws/latest
- **Terraform VPC Module**: https://registry.terraform.io/modules/terraform-aws-modules/vpc/aws/latest
- **AWS EKS Documentation**: https://docs.aws.amazon.com/eks/
- **Kubernetes Documentation**: https://kubernetes.io/docs/

