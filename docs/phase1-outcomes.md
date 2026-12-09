# Phase 1 outcome review

This review maps the presentation's Phase 1 outcomes to the existing project
and the implementation added alongside it. “Configured” means the repository
contains the implementation; it does not claim a hosted service or cluster has
run it successfully.

| Promised result | Current project result | Evidence / remaining proof |
|---|---|---|
| Automated CI/CD with security gates | Configured | `.github/workflows/ci.yaml`, `security-scan.yaml`, and `build-publish.yaml` run validation and Trivy filesystem/image gates before GHCR publishing; successful releases commit immutable image tags to Helm values. GitHub must run these successfully before this is complete. |
| Three-tier application live on EKS | App and deployment definitions exist; not live | Existing React + FastAPI + PostgreSQL application is retained. Helm chart and optional EKS Terraform are present. AWS resources have not been provisioned and the chart has not been installed. See `helm/task-board/README.md` for the required out-of-Git secret and image access setup. |
| Terraform-provisioned infrastructure | Configured; not applied | `terraform/eks` defines a VPC, EKS control plane, and managed node group. Applying creates billable AWS resources and requires AWS credentials plus VPN or another approved path into the VPC because the EKS API is private-only. |
| GitOps deployment with Argo CD | Configured; not synced | `argocd/applications/task-board.yaml` points to the repository Helm chart and enables automated sync/self-heal. Argo CD must be installed and a sync observed. |
| Automated tests in pipeline | Configured | Backend pytest and Ruff, frontend Vitest/Oxlint/build, and Compose config validation run in GitHub Actions. A successful hosted run remains to be observed. |

## Scope and technology alignment

The presentation diagrams mention React + Node.js + MongoDB, Jenkins, SonarQube,
OWASP Dependency-Check, and AWS EKS. The existing repository already has a
tested React + FastAPI + PostgreSQL app, uv-based Python dependencies, GitHub
Actions plans, and a no-paid-cloud default. This implementation extends that
working codebase rather than replacing it. GitHub Actions and Trivy provide the
current pipeline and security gate; they do not claim SonarQube or
Dependency-Check coverage.

The EKS module is opt-in. No Terraform apply, AWS resource creation, or GHCR
publishing was performed. EKS, EC2, EBS, and ingress resources can incur charges.
The repository keeps local Compose/Minikube as the free development path.

## Remaining evidence to call every outcome complete

1. Run the GitHub workflows and resolve any failing checks or scan findings.
2. Make GHCR packages pullable by the cluster and publish a SHA-tagged build.
   Set repository Actions permissions to allow the workflow's narrowly scoped
   contents/packages write permissions. Branch protection must also allow the
   automation commit to update Helm image tags, or that update step must be
   adapted to open a reviewed pull request.
3. Review Terraform costs and ensure an approved network path into the VPC is
   available before applying; the EKS API endpoint is private-only.
4. Install Argo CD, sync the chart, verify the app and PostgreSQL become Ready,
   then demonstrate a Git change and drift reconciliation.
5. Demonstrate rollback using a Git revert or previously published image tag.

Grafana dashboards/alerts, HPA, and secrets/IAM hardening are listed separately
as the presentation's Phase 2 plan and remain future work.
