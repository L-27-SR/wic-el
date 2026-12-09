variable "aws_region" {
  description = "AWS region for the optional EKS environment."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Short name used to tag and name project resources."
  type        = string
  default     = "devsecops-task-board"
}

variable "cluster_version" {
  description = "Kubernetes version supported by EKS in the selected region."
  type        = string
  default     = "1.33"
}

variable "cluster_admin_cidrs" {
  description = "Public IPv4 CIDRs allowed to reach the Kubernetes API. Set this to your current public IP /32. Required for security."
  type        = list(string)
  validation {
    condition     = length(var.cluster_admin_cidrs) > 0
    error_message = "cluster_admin_cidrs must not be empty. Provide your IP as [\"YOUR_IP/32\"]."
  }
}

variable "node_instance_types" {
  description = "EC2 instance types for the managed node group. Smaller instances reduce cost."
  type        = list(string)
  default     = ["t3.small"]
}

variable "node_desired_size" {
  description = "Desired number of nodes. Start with 1 for cost efficiency, scale up as needed."
  type        = number
  default     = 1
}

variable "node_min_size" {
  description = "Minimum number of nodes."
  type    = number
  default = 1
}

variable "node_max_size" {
  description = "Maximum number of nodes for autoscaling."
  type    = number
  default = 3
}
