#!/bin/bash
# ArgoCD Installation Script
# Usage: ./argocd/install.sh [local|eks]

set -e

ENVIRONMENT="${1:-local}"
ARGOCD_VERSION="7.0.0"  # Update as needed
ARGOCD_NAMESPACE="argocd"

echo "════════════════════════════════════════════════════════════════"
echo "Installing ArgoCD (Environment: $ENVIRONMENT)"
echo "════════════════════════════════════════════════════════════════"

# Step 1: Verify cluster access
echo ""
echo "Step 1: Verifying Kubernetes cluster access..."
if ! kubectl cluster-info &> /dev/null; then
    echo "❌ Kubernetes cluster not accessible. Please configure kubectl."
    exit 1
fi
echo "✅ Cluster access verified"

# Step 2: Check if ArgoCD already installed
echo ""
echo "Step 2: Checking if ArgoCD is already installed..."
if kubectl get namespace $ARGOCD_NAMESPACE &> /dev/null; then
    if kubectl get deployment argocd-server -n $ARGOCD_NAMESPACE &> /dev/null; then
        echo "⚠️  ArgoCD already installed in namespace $ARGOCD_NAMESPACE"
        read -p "Continue and upgrade? (y/n) " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            echo "Installation cancelled"
            exit 0
        fi
    fi
else
    echo "✅ ArgoCD namespace not found, will create"
fi

# Step 3: Add Helm repository
echo ""
echo "Step 3: Adding ArgoCD Helm repository..."
helm repo add argocd https://argoproj.github.io/argo-helm || true
helm repo update
echo "✅ Helm repository added"

# Step 4: Create namespace
echo ""
echo "Step 4: Creating ArgoCD namespace..."
kubectl apply -f - <<EOF
apiVersion: v1
kind: Namespace
metadata:
  name: $ARGOCD_NAMESPACE
  labels:
    app.kubernetes.io/name: argocd
    app.kubernetes.io/instance: argocd
EOF
echo "✅ Namespace created"

# Step 5: Install ArgoCD
echo ""
echo "Step 5: Installing ArgoCD Helm chart..."

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VALUES_FILE="$SCRIPT_DIR/install/helm-values.yaml"

if [ ! -f "$VALUES_FILE" ]; then
    echo "⚠️  Values file not found at $VALUES_FILE"
    echo "Creating minimal values file..."
    mkdir -p "$SCRIPT_DIR/install"
    cat > "$VALUES_FILE" <<'EOF'
global:
  domain: argocd.local

configs:
  params:
    server.insecure: true

server:
  service:
    type: ClusterIP

repoServer:
  resources:
    limits:
      cpu: 500m
      memory: 512Mi
    requests:
      cpu: 250m
      memory: 256Mi

controller:
  resources:
    limits:
      cpu: 500m
      memory: 512Mi
    requests:
      cpu: 250m
      memory: 256Mi

dex:
  enabled: false

redis:
  enabled: true
EOF
fi

helm upgrade --install argocd argocd/argo-cd \
  --namespace $ARGOCD_NAMESPACE \
  --values "$VALUES_FILE" \
  --set "argocd.server.insecure=true" \
  --version $ARGOCD_VERSION \
  --wait

echo "✅ ArgoCD installed successfully"

# Step 6: Wait for pods
echo ""
echo "Step 6: Waiting for ArgoCD pods to be ready..."
kubectl wait --for=condition=ready pod \
  -l app.kubernetes.io/name=argocd-server \
  -n $ARGOCD_NAMESPACE \
  --timeout=120s || true
echo "✅ Pods ready (or timed out; check status with 'kubectl get pods -n argocd')"

# Step 7: Retrieve initial password
echo ""
echo "Step 7: Retrieving initial admin password..."
ADMIN_PASSWORD=$(kubectl get secret argocd-initial-admin-secret -n $ARGOCD_NAMESPACE -o jsonpath="{.data.password}" 2>/dev/null | base64 -d || echo "(Error: secret not ready yet)")
echo "✅ Admin Password: $ADMIN_PASSWORD"

# Step 8: Display access instructions
echo ""
echo "════════════════════════════════════════════════════════════════"
echo "ArgoCD Installation Complete!"
echo "════════════════════════════════════════════════════════════════"
echo ""
echo "Access ArgoCD:"
echo ""
if [ "$ENVIRONMENT" = "local" ]; then
    echo "  Local (Minikube/Port-forward):"
    echo "    kubectl port-forward svc/argocd-server -n argocd 8080:80"
    echo "    Then access: http://localhost:8080"
    echo ""
else
    echo "  Production (LoadBalancer):"
    echo "    kubectl get svc argocd-server -n argocd"
    echo "    Access LoadBalancer endpoint"
    echo ""
fi

echo "Login Credentials:"
echo "  Username: admin"
echo "  Password: $ADMIN_PASSWORD"
echo ""
echo "Next steps:"
echo "  1. Access the UI: http://localhost:8080"
echo "  2. Apply the task-board application:"
echo "     kubectl apply -f argocd/applications/task-board.yaml"
echo "  3. Monitor sync status:"
echo "     argocd app wait task-board"
echo ""
echo "For more details, see: docs/argocd-setup.md"
echo "════════════════════════════════════════════════════════════════"
