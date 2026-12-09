# ArgoCD GitOps Setup Guide

## Overview

ArgoCD provides declarative, GitOps-driven continuous deployment for the task-board application on Kubernetes. This guide covers installation, configuration, and deployment.

## Prerequisites

- Kubernetes cluster (EKS or Minikube)
- kubectl configured and cluster access verified
- Helm 3+ installed
- Git repository access (divyz-2005/cloud-native-devsecops-platform)

## Installation

### Step 1: Add ArgoCD Helm Repository

```bash
helm repo add argocd https://argoproj.github.io/argo-helm
helm repo update
```

### Step 2: Create Namespace

```bash
kubectl apply -f argocd/install/namespace.yaml
```

Verify:
```bash
kubectl get namespace argocd
```

### Step 3: Install ArgoCD

```bash
# Option A: Local/Development (Minikube)
helm install argocd argocd/argo-cd \
  --namespace argocd \
  --values argocd/install/helm-values.yaml

# Option B: Production (EKS)
# Update helm-values.yaml with:
#   - server.service.type: LoadBalancer (or use Ingress)
#   - Proper domain name
#   - Remove server.insecure: true
# Then:
helm install argocd argocd/argo-cd \
  --namespace argocd \
  --values argocd/install/helm-values.yaml
```

Verify installation:
```bash
kubectl get pods -n argocd
# Should show: argocd-application-controller, argocd-server, argocd-repo-server, argocd-redis
```

### Step 4: Access ArgoCD Server

#### Local (Port-forward):
```bash
kubectl port-forward svc/argocd-server -n argocd 8080:80
# Access: http://localhost:8080
```

#### Production (LoadBalancer/Ingress):
```bash
# Get LoadBalancer IP
kubectl get svc argocd-server -n argocd
# Or configure Ingress DNS
```

### Step 5: Retrieve Admin Password

```bash
# Local development
kubectl get secret argocd-initial-admin-secret -n argocd -o jsonpath="{.data.password}" | base64 -d

# Then login:
# Username: admin
# Password: (output from above)
```

Change password post-login via UI or CLI.

### Step 6: Create Application

Deploy the task-board application:

```bash
# Option A: Apply directly
kubectl apply -f argocd/applications/task-board.yaml

# Option B: Create via CLI
argocd app create task-board \
  --repo https://github.com/divyz-2005/cloud-native-devsecops-platform.git \
  --path helm/task-board \
  --dest-server https://kubernetes.default.svc \
  --dest-namespace task-board \
  --helm-values helm/task-board/values-local.yaml
```

### Step 7: Sync Application

```bash
# Manual sync
kubectl patch application task-board -n argocd -p '{"metadata":{"finalizers":["resources-finalizer.argocd.argoproj.io"]}}' --type merge
argocd app sync task-board

# Or via UI: Applications > task-board > SYNC

# Verify sync status
argocd app get task-board
kubectl get application task-board -n argocd
```

## Configuration

### Application Manifest (argocd/applications/task-board.yaml)

| Setting | Value | Purpose |
|---|---|---|
| `repoURL` | github.com/divyz-2005/cloud-native-devsecops-platform | Repository source |
| `targetRevision` | main | Branch to track |
| `path` | helm/task-board | Helm chart location |
| `valueFiles` | values-local.yaml | Environment-specific values |
| `destination.namespace` | task-board | Target namespace |
| `syncPolicy.automated.prune` | false | Prevent accidental deletion |
| `syncPolicy.automated.selfHeal` | true | Auto-sync on drift |
| `retry.limit` | 5 | Retry failed syncs |

### ArgoCD Helm Values (argocd/install/helm-values.yaml)

| Setting | Value | Purpose |
|---|---|---|
| `server.service.type` | ClusterIP (dev), LoadBalancer (prod) | Access method |
| `server.insecure` | true (dev only) | Skip HTTPS for local testing |
| `dex.enabled` | false | OIDC disabled for MVP |
| `postgres.enabled` | false | Use embedded SQLite for dev |

### Image Pull (Local vs. Remote)

**Local Development (Minikube)**:
- Uses local Docker images built in Minikube's daemon
- `values-local.yaml` with `pullPolicy: IfNotPresent`
- Images: `task-board-backend:latest`, `task-board-frontend:latest`

**Remote (EKS)**:
- Uses GHCR images from GitHub Container Registry
- `values.yaml` with `pullPolicy: IfNotPresent`
- Images: `ghcr.io/divyz-2005/cloud-native-devsecops-platform/{backend,frontend}`

## Verification

### Check ArgoCD Components

```bash
kubectl get pods -n argocd
kubectl get svc -n argocd
```

Expected pods:
- argocd-application-controller (running application reconciliation)
- argocd-server (UI and API)
- argocd-repo-server (Git cloning and Helm rendering)
- argocd-redis (caching)

### Check Application Sync Status

```bash
# CLI
argocd app get task-board
argocd app sync task-board
argocd app wait task-board

# kubectl
kubectl get application task-board -n argocd -o yaml
kubectl describe application task-board -n argocd

# Check task-board namespace
kubectl get pods -n task-board
kubectl get svc -n task-board
```

### Test Application Endpoints

```bash
# Backend API
kubectl -n task-board port-forward svc/task-board-backend 8000:8000
curl http://localhost:8000/health

# Frontend UI
kubectl -n task-board port-forward svc/task-board-frontend 8080:8080
curl http://localhost:8080/healthz
```

### View Sync History

```bash
# CLI
argocd app history task-board

# Web UI
# Applications > task-board > Sync tabs
```

## GitOps Workflow

### Automatic Sync
When manifests change in `main` branch (`helm/task-board`):
1. ArgoCD polls repository every 3 minutes (configurable)
2. Detects changes
3. Auto-syncs if `syncPolicy.automated` enabled
4. Updates cluster to match repository state

### Manual Sync
```bash
argocd app sync task-board
```

### Drift Detection
ArgoCD continuously monitors cluster state vs. repository source:
```bash
# Check drift
argocd app diff task-board
```

If drift detected and `selfHeal: true`, auto-corrects within reconciliation interval.

## Troubleshooting

### Application Stuck in "Progressing"

**Cause**: Helm rendering failure, missing secrets, or invalid manifests

**Solution**:
```bash
# Check application events
kubectl describe application task-board -n argocd

# Check repo-server logs
kubectl logs -n argocd -l app.kubernetes.io/name=argocd-repo-server -f

# Manual Helm dry-run
helm template task-board helm/task-board --values helm/task-board/values-local.yaml
```

### Sync Fails with "forbidden"

**Cause**: Repository is private; ArgoCD lacks authentication

**Solution**:
```bash
# Create repository secret
kubectl create secret generic github-credentials \
  --from-literal=password=$GITHUB_TOKEN \
  -n argocd

# Or configure via UI: Settings > Repositories > Connect Repo

# Use SSH if available
# Generate SSH key, add to GitHub deploy keys, configure in ArgoCD
```

### Pods Not Starting

**Cause**: Image pull failure, missing secrets, PVC issues

**Solution**:
```bash
# Check pod events
kubectl describe pod -n task-board

# Check image pull status
kubectl get pods -n task-board -o yaml | grep -A 5 "ImagePull"

# For PostgreSQL secret
kubectl get secret task-board-db -n task-board
```

### Delete Application (Cascading Cleanup)

```bash
# Delete with finalizer (removes all resources)
kubectl delete application task-board -n argocd

# Or via CLI
argocd app delete task-board --cascade
```

## Security Considerations

### For Development

- ✅ `server.insecure: true` acceptable (local only)
- ✅ Default admin password acceptable (change after setup)
- ✅ No OIDC (Dex disabled)

### For Production

- 🔒 Enable HTTPS (use Ingress with TLS)
- 🔒 Change admin password
- 🔒 Configure OIDC (Dex) for SSO
- 🔒 Use private repository with SSH keys or tokens
- 🔒 Enable RBAC policies
- 🔒 Audit logging
- 🔒 Use separate namespace for each application/team

### Repository Access

If repository is private:

**Option 1: Personal Access Token (PAT)**
```bash
argocd repo add https://github.com/divyz-2005/cloud-native-devsecops-platform.git \
  --username username \
  --password $GITHUB_PAT
```

**Option 2: SSH Key**
```bash
# Generate key
ssh-keygen -t ed25519 -f ~/.ssh/argocd -N ""

# Add to GitHub deploy keys

# Configure in ArgoCD
argocd repo add git@github.com:divyz-2005/cloud-native-devsecops-platform.git \
  --ssh-private-key-path ~/.ssh/argocd
```

## Uninstall

```bash
# Delete applications first
kubectl delete application task-board -n argocd

# Uninstall ArgoCD
helm uninstall argocd -n argocd

# Delete namespace
kubectl delete namespace argocd
```

## Next Steps

### Immediate
1. Install ArgoCD on Minikube/EKS
2. Deploy task-board application
3. Verify sync status and pod health

### Short-term
1. Configure repository authentication (if private)
2. Set up HTTPS for production
3. Configure OIDC/SSO

### Long-term
1. Set up monitoring (ArgoCD metrics)
2. Implement RBAC policies
3. Add multi-environment support (dev/staging/prod)
4. Enable auto-cleanup of deleted applications

## References

- ArgoCD Documentation: https://argo-cd.readthedocs.io/
- ArgoCD Helm Chart: https://github.com/argoproj/argo-helm/tree/main/charts/argo-cd
- Application CRD: https://argo-cd.readthedocs.io/en/stable/declarative-setup/
