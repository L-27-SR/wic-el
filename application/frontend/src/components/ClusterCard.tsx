import type { Health } from '../types'

interface ClusterCardProps {
  health: Health | null
  healthUnavailable: boolean
}

export default function ClusterCard({ health, healthUnavailable }: ClusterCardProps) {
  const k8s = health?.kubernetes

  // Determine cluster status
  let clusterStatus = 'Unknown'
  let statusClass = 'cluster-status-unknown'

  if (healthUnavailable) {
    clusterStatus = 'API unavailable'
    statusClass = 'cluster-status-error'
  } else if (k8s) {
    if (k8s.connected) {
      if (k8s.error) {
        clusterStatus = `Connected (warning: ${k8s.error})`
        statusClass = 'cluster-status-warning'
      } else if (k8s.nodesReady > 0) {
        clusterStatus = `Connected (${k8s.nodesReady}/${k8s.nodesTotal} nodes ready)`
        statusClass = 'cluster-status-ok'
      } else {
        clusterStatus = 'Connected (no ready nodes)'
        statusClass = 'cluster-status-warning'
      }
    } else {
      clusterStatus = k8s.error || 'Not connected'
      statusClass = 'cluster-status-offline'
    }
  }

  // Build detailed info
  const details: string[] = []
  if (k8s?.version) {
    details.push(`Kubernetes ${k8s.version}`)
  }
  if (k8s?.namespace) {
    details.push(`Namespace: ${k8s.namespace}`)
  }
  if (k8s?.connected && k8s.podsTotal > 0) {
    details.push(`${k8s.podsRunning}/${k8s.podsTotal} pods running`)
  }

  const appStatus = health?.checks?.find((c) => c.name === 'database')?.status === 'ok' ? 'healthy' : 'degraded'

  return (
    <div className="cluster-card">
      <div className="cluster-card-head">
        <span className={`cluster-dot ${statusClass}`} />
        {k8s?.connected ? 'KUBERNETES CLUSTER' : 'LOCAL WORKSPACE'}
      </div>
      <strong>{k8s?.connected ? 'Production environment' : 'SQLite application demo'}</strong>
      <span className="cluster-caption">{clusterStatus}</span>
      {details.length > 0 && (
        <div className="cluster-details">
          {details.map((detail, i) => (
            <div key={i} className="cluster-detail-line">
              {detail}
            </div>
          ))}
        </div>
      )}
      <div className="cluster-health">
        <span className={appStatus === 'healthy' ? '' : 'cluster-status-warning'} />
        API {appStatus}
      </div>
    </div>
  )
}
