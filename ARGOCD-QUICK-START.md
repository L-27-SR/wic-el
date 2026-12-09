# ArgoCD Quick Start Guide

**Status**: ✅ Configuration Complete
**Prerequisites**: Kubernetes cluster + kubectl + Helm + Git repository pushed to GitHub

---

## Critical Blocker

**Repository commits not pushed to GitHub** ⚠️

ArgoCD requires a remote Git source (GitHub, GitLab, etc.). **Local-only commits will not work.**

```bash
# REQUIRED: Push commits to GitHub first
git push -u origin main

# Then verify repository is accessible
curl https://api.github.com/repos/divyz-2005/cloud-native-devsecops-platform
```

---

## Quick Deployment (5 minutes)

### 1. Prepare Cluster & Secrets

```bash
# Start Minikube (if local)
minikube start --driver=docker --cpus=2 --memory=4096

# Or connect to EKS
aws eks update-kubeconfig --region us-east-1 --name devsecops-task-board

# Verify cluster access
kubectl cluster-info
```

### 2. Create PostgreSQL Secret

```bash
kubectl create namespace task-board
kubectl -n task-board create secret generic task-board-db \
  --from-literal=POSTGRES_PASSWORD='secure-password'
```

### 3. Install ArgoCD

```bash
# Option A: Automated script
bash argocd/install.sh local

# Option B: Manual Helm
helm repo add argocd https://argoproj.github.io/argo-helm
helm repo update
helm install argocd argocd/argo-cd \
  --namespace argocd \
  --values argocd/install/helm-values.yaml

# Verify ArgoCD pods
kubectl get pods -n argocd -w
```

### 4. Access ArgoCD UI

```bash
# Port-forward (Minikube)
kubectl port-forward svc/argocd-server -n argocd 8080:80

# Get admin password
kubectl get secret argocd-initial-admin-secret -n argocd \
  -o jsonpath="{.data.password}" | base64 -d

# Access: http://localhost:8080
# Username: admin
# Password: (from above)
```

### 5. Deploy Application

```bash
# Apply ArgoCD Application manifest
kubectl apply -f argocd/applications/task-board.yaml

# Monitor sync (wait 1–2 minutes)
kubectl get application task-board -n argocd -w

# Or via CLI
argocd app wait task-board
```

### 6. Verify Deployment

```bash
# Check pods
kubectl get pods -n task-board

# Check services
kubectl get svc -n task-board

# Test backend
kubectl -n task-board port-forward svc/task-board-backend 8000:8000
curl http://localhost:8000/health

# Test frontend
kubectl -n task-board port-forward svc/task-board-frontend 8080:8080
curl http://localhost:8080/healthz
```

---

## Troubleshooting

### "Application stuck in Progressing"

```bash
# Check application status
kubectl describe application task-board -n argocd

# Check repo-server logs
kubectl logs -n argocd -l app.kubernetes.io/name=argocd-repo-server
```

**Common causes**:
- Repository not pushed to GitHub (commits still local)
- Helm chart path invalid
- Missing values file (values-local.yaml)

### "Repository not found"

```bash
# Verify repository is public and accessible
curl https://github.com/divyz-2005/cloud-native-devsecops-platform

# Check ArgoCD can access repository
kubectl exec -n argocd deployment/argocd-repo-server -- \
  git clone https://github.com/divyz-2005/cloud-native-devsecops-platform.git /tmp/repo
```

**Solution**: Push commits to GitHub

### "Pods pending (ImagePullBackOff)"

**Local (Minikube)**:
```bash
# Build images in Minikube's Docker
eval $(minikube docker-env)
docker build -t task-board-backend:latest -f application/backend/Dockerfile application/backend
docker build -t task-board-frontend:latest -f application/frontend/Dockerfile application/frontend

# Restart ArgoCD sync
argocd app sync task-board
```

**Production (EKS)**:
- Verify images are published to GHCR
- Check GitHub Actions workflow ran successfully

### "PostgreSQL secret not found"

```bash
# Create secret if missing
kubectl -n task-board create secret generic task-board-db \
  --from-literal=POSTGRES_PASSWORD='your-password'

# Restart pods to pick up secret
kubectl rollout restart deployment/task-board-postgres -n task-board
```

---

## GitOps Workflow

### How ArgoCD Keeps Your Cluster in Sync

```
Every 3 minutes:
  1. ArgoCD polls GitHub (main branch)
  2. Fetches helm/task-board configuration
  3. Renders Helm templates with values-local.yaml
  4. Compares with current cluster state
  5. If drift detected → Apply changes automatically
```

### Make Changes via GitOps

**Step 1**: Modify helm/task-board values
```bash
# Edit Helm values (e.g., increase replicas)
vim helm/task-board/values-local.yaml

# Commit and push
git add helm/task-board/values-local.yaml
git commit -m "chore: scale backend to 2 replicas"
git push origin main
```

**Step 2**: ArgoCD detects and applies changes
```bash
# Within 3 minutes, ArgoCD will:
# 1. Detect the change
# 2. Update the Helm release
# 3. Scale backend to 2 replicas

# Monitor sync
kubectl get application task-board -n argocd -w
kubectl get pods -n task-board -w
```

---

## Important Settings

### Sync Policy (Safe by Default)

```yaml
syncPolicy:
  automated:
    prune: false         # ✅ Prevents deletion of persistent data
    selfHeal: true       # ✅ Auto-corrects drift
    allowEmpty: false    # ✅ Prevents empty syncs
  retry:
    limit: 5             # ✅ Retry on transient failures
```

### Image Configuration

**Local (Minikube)**:
```yaml
images:
  backend:
    repository: task-board-backend  # Local image
    pullPolicy: IfNotPresent         # Don't pull (use local)
```

**Production (EKS)**:
```yaml
images:
  backend:
    repository: ghcr.io/divyz-2005/cloud-native-devsecops-platform/backend
    pullPolicy: IfNotPresent         # Pull from GHCR if not present
```

---

## Next Steps

1. **Push commits to GitHub** (critical blocker)
2. **Deploy ArgoCD** using quick start above
3. **Verify application health** via ArgoCD UI
4. **Monitor GitOps workflow** as changes sync automatically

---

## Security Notes

### For Development ✅
- Insecure mode (HTTP): OK
- Default passwords: OK (change after setup)
- No OIDC: OK

### For Production 🔒
- Enable HTTPS (Ingress + TLS)
- Change all passwords
- Configure OIDC (Dex) for SSO
- Use SSH keys for private repos
- Enable RBAC policies
- Set up audit logging

---

## Detailed Documentation

- Full setup guide: `docs/argocd-setup.md`
- Validation report: `docs/argocd-validation.md`
- Helm charts: `helm/task-board/`

---

**Configuration Status**: ✅ Ready
**Deployment Blocker**: ⚠️ Commits not pushed to GitHub
**Next Step**: Push commits, then deploy ArgoCD

