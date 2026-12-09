# Local Kubernetes Deployment (Minikube)

## Deployment Status: ✅ COMPLETE

The application has been successfully deployed to Minikube using Helm. All pods are running, services are accessible, and data persistence is verified.

## Infrastructure

- **Cluster**: Minikube (Docker driver)
- **Resources**: 2 CPUs, 4GB memory, 20GB disk
- **Kubernetes version**: 1.31
- **Helm version**: 3.15.4

## Deployed Components

### Namespace
- `task-board` — isolated namespace for the application

### Services
- `task-board-backend` (ClusterIP:8000) — FastAPI backend
- `task-board-frontend` (ClusterIP:8080) — React frontend (Nginx)
- `task-board-postgres` (ClusterIP:5432) — PostgreSQL 17 database

### Deployments
- `task-board-backend` (1 replica) — backend service
- `task-board-frontend` (1 replica) — frontend service
- `task-board-postgres` (1 replica) — database

### Persistent Storage
- `task-board-postgres-pvc` (1Gi) — PostgreSQL data directory

### Secrets
- `task-board-db` — PostgreSQL password

## Verification Results

### Pod Health
✅ All pods in Ready state (1/1)
- Backend: Running, readiness probe passing, liveness probe passing
- Frontend: Running, readiness probe passing
- PostgreSQL: Running, readiness probe passing

### Endpoints
✅ All service endpoints available
- Backend: 8000/TCP
- Frontend: 8080/TCP
- PostgreSQL: 5432/TCP

### API Functionality
✅ CRUD operations verified via smoke test
- POST /api/tasks — create task
- GET /api/tasks — list tasks
- GET /api/tasks/{id} — fetch specific task
- PATCH /api/tasks/{id} — update task
- DELETE /api/tasks/{id} — delete task
- GET /health, /ready, /live — health probes

### Frontend
✅ Frontend health check endpoint responding (8080/healthz)

### Data Persistence
✅ Verified — task created before pod restart was present after restart
- PostgreSQL data stored on PVC
- Pod restart does not lose data
- Database migrations applied successfully

## Accessing the Application Locally

### Port-forward to backend
```bash
kubectl -n task-board port-forward svc/task-board-backend 8000:8000
# Backend available at http://localhost:8000
# API docs at http://localhost:8000/docs
```

### Port-forward to frontend
```bash
kubectl -n task-board port-forward svc/task-board-frontend 8080:8080
# Frontend available at http://localhost:8080
```

### Access PostgreSQL directly
```bash
kubectl -n task-board port-forward svc/task-board-postgres 5432:5432
# Then connect: psql -h localhost -U postgres -d task_board
# Password: localpassword123 (from task-board-db secret)
```

## Testing Commands

### Create a task
```bash
curl -X POST http://localhost:8000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Test Task","description":"This is a test","status":"todo"}'
```

### List all tasks
```bash
curl http://localhost:8000/api/tasks
```

### Full smoke test
```bash
bash scripts/smoke-api.sh
# This runs against http://localhost:8000 by default
```

## Helm Chart Details

- **Chart location**: `helm/task-board/`
- **Values for Minikube**: `helm/task-board/values-local.yaml`
- **Release name**: task-board
- **Namespace**: task-board

### Key configuration overrides for local deployment
- Image pull policy: IfNotPresent (uses locally built images)
- Backend image: task-board-backend:latest (built locally)
- Frontend image: task-board-frontend:latest (built locally)
- Resource requests/limits reduced for local dev (128Mi min memory, 100m CPU)
- Ingress: disabled (use port-forward instead)
- Service type: ClusterIP (not LoadBalancer)

## Pod Resource Usage

- Backend: 128Mi request, 512Mi limit
- Frontend: 64Mi request, 256Mi limit
- PostgreSQL: 128Mi request, 512Mi limit
- **Total requested**: 320Mi (well within 4GB)

## Security Context

✅ All containers run with hardened security contexts:
- `runAsNonRoot: true` (non-root user)
- `readOnlyRootFilesystem: true` (read-only except mounted volumes)
- `allowPrivilegeEscalation: false`
- `securityContext.capabilities.drop: [ALL]`
- `securityContext.seccompProfile.type: RuntimeDefault`

## Helm Operations

### Check release status
```bash
helm status task-board -n task-board
```

### View deployed manifests
```bash
helm get manifest task-board -n task-board
```

### Upgrade release
```bash
helm upgrade task-board helm/task-board \
  --namespace task-board \
  --values helm/task-board/values-local.yaml
```

### Uninstall release
```bash
helm uninstall task-board -n task-board
```

## Troubleshooting

### Pod not ready
```bash
kubectl -n task-board describe pod <pod-name>
kubectl -n task-board logs <pod-name>
```

### Pod pending (waiting for image)
```bash
# Ensure images are built and in Minikube's Docker daemon
eval $(minikube docker-env)
docker images | grep task-board
```

### Database connection issues
```bash
# Check PostgreSQL pod
kubectl -n task-board logs task-board-postgres-<id>
# Check if secret exists
kubectl -n task-board get secret task-board-db
# Verify backend pod env variables
kubectl -n task-board exec task-board-backend-<id> -- env | grep POSTGRES
```

### PVC not bound
```bash
kubectl -n task-board describe pvc task-board-postgres-pvc
kubectl get storageclass
```

## Next Steps

### Transition to AWS EKS
1. Update `helm/task-board/values.yaml` with GHCR image references
2. Apply Terraform: `terraform -C terraform/eks apply`
3. Configure `kubeconfig` to point to EKS cluster
4. Deploy Helm chart with EKS-specific values
5. Set up ArgoCD for GitOps synchronization

### Monitoring and Observability
1. Install Prometheus and Grafana via Helm
2. Add backend `/metrics` endpoint (Milestone 6)
3. Configure ServiceMonitor and dashboards

### Production Hardening
1. Use Kubernetes network policies
2. Configure resource quotas and limits
3. Set up pod disruption budgets
4. Enable pod security policies
5. Use external secrets (not in-cluster)
6. Set up backup and disaster recovery

## Verification Checklist

- [x] Minikube cluster running
- [x] Helm chart validates (`helm lint`)
- [x] Manifests generate correctly (`helm template`)
- [x] Namespace created
- [x] PostgreSQL secret created
- [x] All pods deployed and Ready
- [x] All services have endpoints
- [x] Backend health checks passing
- [x] Frontend responding
- [x] CRUD operations verified
- [x] Data persistence verified (pod restart test)
- [x] Security contexts applied
- [x] Readiness probes functioning
- [x] Liveness probes functioning

## Deployment Completion

The application is now running on Kubernetes with:
- **Helm chart**: fully validated and deployed
- **Services**: all healthy and accessible
- **Data**: persistent across pod restarts
- **Security**: hardened with read-only filesystems and non-root containers
- **Monitoring**: ready for integration with Prometheus/Grafana

The next phase is EKS deployment on AWS using the Terraform configuration.
