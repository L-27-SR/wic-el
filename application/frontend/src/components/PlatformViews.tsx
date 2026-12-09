import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { PIPELINE_STAGES } from '../platformTypes'
import type { Simulation } from '../platformTypes'

type MetricSeries = { name: string; values: number[]; color?: string }

const TIME_LABELS = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00']
const REQUESTS = [42, 48, 45, 61, 58, 73, 66, 84]
const LATENCY = [182, 168, 195, 174, 211, 188, 176, 164]

function DemoTag({ children = 'SIMULATED' }: { children?: string }) {
  return <span className="demo-tag"><span />{children}</span>
}

function PageHeading({ eyebrow, title, description, action }: {
  eyebrow: string
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="page-heading-row">
      <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>
      {action && <div className="page-heading-action">{action}</div>}
    </div>
  )
}

function PanelTitle({ title, detail, right, id }: { title: string; detail?: string; right?: ReactNode; id?: string }) {
  return <div className="panel-title-row"><div><h2 id={id}>{title}</h2>{detail && <p>{detail}</p>}</div>{right}</div>
}

function MetricCard({ label, value, change, context, icon, tone = 'blue' }: {
  label: string
  value: string
  change: string
  context: string
  icon: string
  tone?: string
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon tone-${tone}`} aria-hidden="true">{icon}</div>
      <div className="metric-label">{label}</div>
      <div className="metric-value-row"><strong>{value}</strong><span className="metric-change">{change}</span></div>
      <div className="metric-context">{context}</div>
    </article>
  )
}

function LineChart({ title, description, labels = TIME_LABELS, series, suffix = '' }: {
  title: string
  description: string
  labels?: string[]
  series: MetricSeries[]
  suffix?: string
}) {
  const width = 660
  const height = 235
  const plot = { left: 46, right: 642, top: 18, bottom: 178 }
  const allValues = series.flatMap((item) => item.values)
  const max = Math.max(1, ...allValues) * 1.15
  const x = (index: number) => plot.left + (index * (plot.right - plot.left)) / Math.max(labels.length - 1, 1)
  const y = (value: number) => plot.bottom - (value / max) * (plot.bottom - plot.top)
  const ticks = [0, 0.33, 0.66, 1]

  return (
    <section className="panel chart-panel" aria-labelledby={`chart-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
      <PanelTitle title={title} id={`chart-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} detail={description} right={<DemoTag />} />
      <svg className="line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}, simulated chart. ${series.map((item) => `${item.name}: ${item.values[item.values.length - 1]}${suffix}`).join('. ')}`}>
        <title>{title} - simulated demo telemetry</title>
        {ticks.map((tick) => {
          const yPosition = plot.bottom - tick * (plot.bottom - plot.top)
          const valueLabel = Math.round((max * tick) / (Math.max(...allValues) * 1.15) * Math.max(...allValues))
          return <g key={tick}><line x1={plot.left} y1={yPosition} x2={plot.right} y2={yPosition} className="chart-grid-line" /><text x={plot.left - 10} y={yPosition + 4} textAnchor="end" className="chart-axis-label">{valueLabel}{suffix}</text></g>
        })}
        {series.map((item, seriesIndex) => {
          const points = item.values.map((value, index) => `${x(index)},${y(value)}`).join(' ')
          const colorClass = item.color ?? (seriesIndex === 0 ? 'series-one' : 'series-two')
          return <g key={item.name} className={colorClass}>
            <polyline points={points} className="chart-line" />
            {item.values.map((value, index) => <circle key={`${item.name}-${index}`} cx={x(index)} cy={y(value)} r="3.5" className="chart-point"><title>{`${item.name}: ${value}${suffix} at ${labels[index]}`}</title></circle>)}
          </g>
        })}
        {labels.map((label, index) => <text key={label} x={x(index)} y={height - 14} textAnchor="middle" className="chart-axis-label">{label}</text>)}
      </svg>
      <div className="chart-legend">{series.map((item, index) => <span key={item.name}><i className={item.color ?? (index === 0 ? 'series-one' : 'series-two')} />{item.name}</span>)}</div>
    </section>
  )
}

function StageBars({ title = 'Pipeline stage duration' }: { title?: string }) {
  const values = [14, 27, 22, 18, 34, 12]
  return (
    <section className="panel stage-bars-panel">
      <PanelTitle title={title} detail="Average duration by stage · simulated" right={<span className="unit-label">SECONDS</span>} />
      <div className="stage-bars" role="img" aria-label="Simulated pipeline stage durations: source 14 seconds, tests 27, security scan 22, gate 18, image build 34, release 12.">
        {PIPELINE_STAGES.map((stage, index) => <div className="stage-bar-row" key={stage}>
          <span className="stage-bar-name">{['Source', 'Tests', 'Scan', 'Gate', 'Build', 'Release'][index]}</span>
          <div className="stage-bar-track"><span className="stage-bar-fill" style={{ width: `${(values[index] / 36) * 100}%` }} /></div>
          <span className="stage-bar-value">{values[index]}s</span>
        </div>)}
      </div>
    </section>
  )
}

function PipelineProgress({ simulation }: { simulation: Simulation }) {
  const statusAt = (index: number) => {
    if (simulation.status === 'idle') return index < 4 ? 'passed' : 'queued'
    if (simulation.status === 'blocked') {
      if (index < simulation.currentStage) return 'passed'
      return index === simulation.currentStage ? 'blocked' : 'queued'
    }
    if (simulation.status === 'passed') return 'passed'
    if (index < simulation.currentStage) return 'passed'
    if (index === simulation.currentStage) return 'running'
    return 'queued'
  }
  const stateLabels = { passed: 'Passed', running: 'In progress', blocked: 'Blocked by policy', queued: 'Queued' }
  return (
    <div className="pipeline-flow" aria-label="Pipeline stage status">
      {PIPELINE_STAGES.map((stage, index) => {
        const stageState = statusAt(index) as keyof typeof stateLabels
        return <div className={`pipeline-step state-${stageState}`} key={stage}>
          <div className="pipeline-step-connector" />
          <span className="pipeline-step-mark">{stageState === 'passed' ? '✓' : stageState === 'blocked' ? '!' : stageState === 'running' ? '↻' : String(index + 1).padStart(2, '0')}</span>
          <div className="pipeline-step-copy"><strong>{stage}</strong><span>{stateLabels[stageState]}</span></div>
        </div>
      })}
    </div>
  )
}

function SimulationControls({ onRun, onBlock, running }: { onRun: () => void; onBlock?: () => void; running: boolean }) {
  return <div className="simulation-controls">
    <button className="button button-primary" type="button" onClick={onRun} disabled={running}><span aria-hidden="true">▶</span>{running ? 'Simulation running…' : 'Run release simulation'}</button>
    {onBlock && <button className="button button-ghost" type="button" onClick={onBlock} disabled={running}>Simulate blocked release</button>}
  </div>
}

export function DashboardPage({ simulation, onRun, onBlock, taskCount }: {
  simulation: Simulation
  onRun: () => void
  onBlock: () => void
  taskCount: number
}) {
  return <>
    <PageHeading eyebrow="CONTROL PLANE / OVERVIEW" title="Platform overview" description="A single view of delivery health, security gates, and runtime signals." action={<SimulationControls onRun={onRun} onBlock={onBlock} running={simulation.status === 'running'} />} />
    <div className="telemetry-notice"><span className="notice-icon">i</span><span><strong>Interactive demo environment</strong> — application health is live; pipeline and infrastructure charts use simulated data.</span><DemoTag /></div>
    <div className="metrics-grid">
      <MetricCard label="Release success" value="96.8%" change="+2.4%" context="Simulated · last 30 builds" icon="↗" tone="green" />
      <MetricCard label="Median deploy" value="4m 18s" change="−38s" context="Simulated · rolling window" icon="◷" tone="purple" />
      <MetricCard label="Security gate" value={simulation.status === 'blocked' ? 'BLOCKED' : 'PASS'} change={simulation.status === 'blocked' ? 'Policy caught risk' : 'All required checks'} context="Trivy threshold · demo scenario" icon="⬡" tone={simulation.status === 'blocked' ? 'orange' : 'green'} />
      <MetricCard label="Tracked tasks" value={String(taskCount)} change="Local data" context="Persisted by the FastAPI app" icon="☷" tone="blue" />
    </div>
    <div className="dashboard-grid dashboard-grid-main">
      <LineChart title="API request volume" description="Requests per minute · last 8 intervals" series={[{ name: 'Requests / min', values: REQUESTS, color: 'series-one' }]} />
      <LineChart title="Response latency" description="p95 response time · milliseconds" series={[{ name: 'p95 latency', values: LATENCY, color: 'series-two' }]} suffix="ms" />
      <section className="panel release-panel">
        <PanelTitle title="Latest release" detail="Simulated delivery workflow" right={<DemoTag />} />
        <div className="release-build"><div className="build-icon">⌘</div><div><strong>Release #{simulation.releaseTag}</strong><span>main · task-board application</span></div><span className={`release-status status-${simulation.status}`}>{simulation.status === 'idle' ? 'LAST RUN PASSED' : simulation.status.toUpperCase()}</span></div>
        <PipelineProgress simulation={simulation} />
        <a className="text-link" href="/pipelines">Open pipeline details <span aria-hidden="true">→</span></a>
      </section>
      <StageBars />
      <section className="panel architecture-panel">
        <PanelTitle title="Application topology" detail="Current local demo path" right={<span className="surface-badge">CONNECTED</span>} />
        <div className="topology-flow">
          <TopologyNode title="React UI" subtitle="Vite · :5173" icon="◩" active />
          <span className="topology-arrow">→</span>
          <TopologyNode title="FastAPI" subtitle="REST API · :8000" icon="⌘" active />
          <span className="topology-arrow">→</span>
          <TopologyNode title="SQLite" subtitle="Local demo DB" icon="▤" active />
        </div>
        <div className="topology-footnote"><span className="live-dot" />Browser traffic is routed through the Vite API proxy.</div>
      </section>
    </div>
  </>
}

function TopologyNode({ title, subtitle, icon, active = false }: { title: string; subtitle: string; icon: string; active?: boolean }) {
  return <div className={`topology-node${active ? ' is-connected' : ''}`}><span className="topology-icon">{icon}</span><strong>{title}</strong><small>{subtitle}</small></div>
}

export function PipelinesPage({ simulation, onRun, onBlock }: { simulation: Simulation; onRun: () => void; onBlock: () => void }) {
  return <>
    <PageHeading eyebrow="DELIVERY / WORKFLOWS" title="Delivery pipelines" description="Trace a change from source validation through image publication and GitOps reconciliation." action={<SimulationControls onRun={onRun} onBlock={onBlock} running={simulation.status === 'running'} />} />
    <div className="telemetry-notice"><span className="notice-icon">i</span><span>The pipeline run below is an interactive simulation. It does not start a GitHub Actions run or publish an image.</span><DemoTag /></div>
    <div className="walkthrough-callout"><div><strong>Watch every pipeline action live</strong><span>Follow the run event by event, or open a dedicated page for any stage.</span></div><a className="button button-primary" href="/pipeline/run" onClick={(event) => { event.preventDefault(); window.history.pushState({}, '', '/pipeline/run'); window.dispatchEvent(new PopStateEvent('popstate')) }}>Open live walkthrough →</a></div>
    <div className="dashboard-grid pipeline-page-grid">
      <section className="panel release-panel pipeline-run-panel">
        <PanelTitle title={`Run ${simulation.releaseTag}`} detail="cloud-native-devsecops-platform · branch main" right={<span className={`release-status status-${simulation.status}`}>{simulation.status}</span>} />
        <PipelineProgress simulation={simulation} />
        <div className="run-summary-grid"><div><small>TRIGGER</small><strong>Manual demo</strong></div><div><small>COMMIT</small><strong>{simulation.releaseTag}</strong></div><div><small>DURATION</small><strong>{simulation.status === 'running' ? 'Running…' : simulation.status === 'idle' ? '4m 18s' : simulation.status === 'blocked' ? '2m 41s' : '3m 56s'}</strong></div><div><small>ARTIFACT</small><strong>Frontend + API</strong></div></div>
        {simulation.status === 'blocked' && <div className="gate-alert"><span>!</span><div><strong>Release stopped at the security gate</strong><p>Simulated critical finding exceeded the configured release threshold. No image was promoted.</p></div></div>}
        {simulation.status === 'passed' && <div className="gate-success"><span>✓</span><div><strong>All stages passed</strong><p>Demo run completed. GitOps reconciliation is represented here and did not contact a cluster.</p></div></div>}
      </section>
      <StageBars title="Stage timing" />
      <section className="panel workflow-definition">
        <PanelTitle title="Workflow definition" detail="Configured in this repository" right={<span className="surface-badge">GITHUB ACTIONS</span>} />
        <div className="workflow-file"><span className="file-icon">YML</span><div><strong>ci.yaml</strong><small>pull_request · push to main</small></div><span className="file-state">VALIDATION</span></div>
        <div className="workflow-file"><span className="file-icon">YML</span><div><strong>security-scan.yaml</strong><small>Trivy filesystem · misconfig · secrets</small></div><span className="file-state">SECURITY</span></div>
        <div className="workflow-file"><span className="file-icon">YML</span><div><strong>build-publish.yaml</strong><small>Trivy image gate · GHCR · SHA tags</small></div><span className="file-state">RELEASE</span></div>
      </section>
    </div>
  </>
}

const WALKTHROUGH_STAGES = [
  { slug: 'checkout', name: 'Checkout source', purpose: 'Resolve the release request, fetch the repository revision, and record the exact source that every later job will use.', command: 'git fetch origin main && git checkout 8f2d6a1', output: ['Trigger accepted: manual walkthrough', 'Branch resolved: main', 'Revision pinned: $SHA', 'Source checkout complete'], icon: '⌘' },
  { slug: 'tests', name: 'Automated tests', purpose: 'Install locked dependencies, run lint and unit checks, then build the frontend and API artifacts.', command: 'npm ci && npm run lint && npm test && npm run build', output: ['Dependency lockfile verified', 'Lint checks passed', '6 unit tests passed', 'Production bundle generated'], icon: '✓' },
  { slug: 'scan', name: 'Code and dependency scan', purpose: 'Inspect repository files, dependencies, secrets, and infrastructure definitions before any image can be published.', command: 'trivy fs --scanners vuln,misconfig,secret .', output: ['Filesystem scan started', 'Dependency inventory collected', 'IaC and secret checks evaluated', 'No blocking finding in pass scenario'], icon: '⌕' },
  { slug: 'gate', name: 'Security gate', purpose: 'Compare scan results with release policy. Critical or high findings stop the simulated release before image publication.', command: 'evaluate policy: HIGH=block, CRITICAL=block', output: ['Policy loaded from release rules', 'Finding severity compared with threshold', 'Release decision recorded', 'No image promoted when blocked'], icon: '⬡' },
  { slug: 'build', name: 'Build container images', purpose: 'Build versioned frontend and API images and attach the source revision to each artifact for traceability.', command: 'docker buildx build --tag ghcr.io/demo/app:$SHA', output: ['Build context prepared', 'Frontend image assembled', 'API image assembled', 'SHA tag attached (simulated)'], icon: '▣' },
  { slug: 'reconcile', name: 'Publish and reconcile', purpose: 'Represent publishing the immutable artifacts and updating the GitOps desired state for a deployment controller.', command: 'update image digest → Argo CD sync (simulated)', output: ['Image publication step represented', 'GitOps revision prepared', 'Argo CD reconciliation represented', 'No registry or cluster contacted'], icon: '⇧' },
] as const

export function PipelineWalkthroughPage({ simulation, onRun, path }: { simulation: Simulation; onRun: () => void; path: string }) {
  const selectedSlug = path.split('/').filter(Boolean)[2]
  const selectedIndex = WALKTHROUGH_STAGES.findIndex((stage) => stage.slug === selectedSlug)
  const [ticks, setTicks] = useState<number[]>([21, 28, 25, 32, 29, 37, 34, 39])
  const index = selectedIndex < 0 ? Math.max(0, Math.min(simulation.currentStage, WALKTHROUGH_STAGES.length - 1)) : selectedIndex
  const active = WALKTHROUGH_STAGES[index]
  const running = simulation.status === 'running'
  const visibleSteps = simulation.status === 'idle' ? -1 : simulation.currentStage
  const entries = active.output.slice(0, simulation.status === 'idle' ? 0 : simulation.status === 'running' && index === simulation.currentStage ? Math.max(1, ticks.length % (active.output.length + 1)) : simulation.status === 'blocked' && index === simulation.currentStage ? 3 : active.output.length)

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setTicks((current) => [...current.slice(-9), 22 + Math.floor(Math.random() * 52)]), 550)
    return () => window.clearInterval(timer)
  }, [running])

  const chartPoints = ticks.map((value, point) => `${point * 44},${112 - value}`).join(' ')
  return <>
    <PageHeading eyebrow="DELIVERY / LIVE TRACE" title={selectedIndex < 0 ? 'Live pipeline walkthrough' : `Stage ${String(index + 1).padStart(2, '0')} · ${active.name}`} description="Watch the simulated release move through source, quality, security, build, and delivery, with each action explained." action={<SimulationControls onRun={onRun} running={running} />} />
    <div className="telemetry-notice"><span className="notice-icon">i</span><span>Live UI simulation only. Commands and logs are representative; no GitHub Actions runner, AWS account, registry, or Kubernetes cluster is accessed.</span><DemoTag>SIMULATION</DemoTag></div>
    <section className="panel live-run-strip"><div className="live-run-id"><span className={running ? 'live-dot' : 'idle-dot'} /> <div><small>RUN ID · {simulation.releaseTag}</small><strong>{simulation.status === 'idle' ? 'Ready to start' : simulation.status === 'running' ? `Executing ${WALKTHROUGH_STAGES[simulation.currentStage]?.name ?? 'pipeline'}` : simulation.status === 'blocked' ? 'Stopped by security policy' : 'Run completed'}</strong></div></div><div className="live-run-meta"><span>TRIGGER <b>Manual demo</b></span><span>BRANCH <b>main</b></span><span>REVISION <b>{simulation.releaseTag}</b></span><span>ENVIRONMENT <b>Local simulation</b></span></div></section>
    <section className="panel walkthrough-map"><PanelTitle title="End-to-end execution" detail="Select a step to open its dedicated walkthrough page" right={<span className="release-status status-running">{running ? 'LIVE' : simulation.status.toUpperCase()}</span>} />
      <div className="walkthrough-steps">{WALKTHROUGH_STAGES.map((stage, step) => {
        const state = simulation.status === 'idle' ? 'queued' : simulation.status === 'blocked' && step === simulation.currentStage ? 'blocked' : step < visibleSteps || simulation.status === 'passed' ? 'passed' : step === simulation.currentStage ? 'running' : 'queued'
        return <a key={stage.slug} className={`walkthrough-step ${state}${step === index ? ' selected' : ''}`} href={`/pipeline/stages/${stage.slug}`} aria-current={step === index ? 'step' : undefined} onClick={(event) => { event.preventDefault(); const target = `/pipeline/stages/${stage.slug}`; window.history.pushState({}, '', target); window.dispatchEvent(new PopStateEvent('popstate')) }}><span className="walkthrough-step-mark">{state === 'passed' ? '✓' : state === 'blocked' ? '!' : state === 'running' ? '↻' : String(step + 1).padStart(2, '0')}</span><strong>{stage.name}</strong><small>{state === 'running' ? 'Executing now' : state === 'passed' ? 'Completed' : state === 'blocked' ? 'Policy stopped run' : 'Waiting'}</small></a>
      })}</div>
      <div className="walkthrough-progress"><span style={{ width: `${simulation.status === 'passed' ? 100 : simulation.status === 'idle' ? 0 : Math.min(100, ((simulation.currentStage + (running ? 0.55 : simulation.status === 'blocked' ? 0 : 1)) / WALKTHROUGH_STAGES.length) * 100)}%` }} /></div>
    </section>
    <div className="dashboard-grid walkthrough-detail-grid">
      <section className="panel walkthrough-detail"><PanelTitle title={active.name} detail={`Stage ${index + 1} of ${WALKTHROUGH_STAGES.length} · ${active.purpose}`} right={<span className="stage-detail-icon">{active.icon}</span>} />
        <div className="stage-action-card"><small>WHAT THIS STAGE DOES</small><p>{active.purpose}</p><span>SIMULATED COMMAND</span><code>{active.command}</code></div>
        <div className="stage-page-nav"><a href={index === 0 ? '/pipeline/run' : `/pipeline/stages/${WALKTHROUGH_STAGES[index - 1].slug}`} onClick={(event) => { event.preventDefault(); const target = index === 0 ? '/pipeline/run' : `/pipeline/stages/${WALKTHROUGH_STAGES[index - 1].slug}`; window.history.pushState({}, '', target); window.dispatchEvent(new PopStateEvent('popstate')) }}>← Previous view</a><a href={index === WALKTHROUGH_STAGES.length - 1 ? '/pipeline/run' : `/pipeline/stages/${WALKTHROUGH_STAGES[index + 1].slug}`} onClick={(event) => { event.preventDefault(); const target = index === WALKTHROUGH_STAGES.length - 1 ? '/pipeline/run' : `/pipeline/stages/${WALKTHROUGH_STAGES[index + 1].slug}`; window.history.pushState({}, '', target); window.dispatchEvent(new PopStateEvent('popstate')) }}>Next stage →</a></div>
      </section>
      <section className="panel trace-panel"><PanelTitle title="Live execution trace" detail="Stage events update while the simulation runs" right={<DemoTag>DEMO LOG</DemoTag>} />{simulation.status === 'idle' ? <div className="trace-idle">Start a run to watch stage events appear here in real time.</div> : <div className="trace-events" aria-live="polite">{entries.map((entry, line) => <div className="trace-event" key={`${active.slug}-${line}`}><time>+{(line * 0.42 + index * 0.72).toFixed(1)}s</time><span className="trace-check">{line === entries.length - 1 && running && index === simulation.currentStage ? '›' : '✓'}</span><code>{entry.replace('$SHA', simulation.releaseTag)}</code></div>)}</div>}</section>
      <section className="panel activity-chart"><PanelTitle title="Stage activity" detail="Synthetic runner activity · updates every 550 ms" right={<span className="unit-label">CPU %</span>} /><svg viewBox="0 0 320 132" role="img" aria-label="Live simulated runner activity chart"><polyline points={chartPoints} /></svg><div className="activity-chart-caption"><span><i />runner activity</span><strong>{ticks[ticks.length - 1]}%</strong></div></section>
    </div>
  </>
}

const FINDINGS = [
  { severity: 'Medium', id: 'DEMO-001', title: 'Dependency update available', source: 'Filesystem scan', status: 'Review' },
  { severity: 'Low', id: 'DEMO-002', title: 'Container image metadata', source: 'Image scan', status: 'Accepted' },
  { severity: 'Low', id: 'DEMO-003', title: 'Public endpoint review', source: 'Terraform config', status: 'Review' },
]

export function SecurityPage({ simulation, onBlock }: { simulation: Simulation; onBlock: () => void }) {
  return <>
    <PageHeading eyebrow="RISK / POLICY" title="Security posture" description="Understand how source, dependency, configuration, and image checks protect a release." action={<button className="button button-ghost" type="button" onClick={onBlock} disabled={simulation.status === 'running'}>Run blocked-release demo</button>} />
    <div className="telemetry-notice"><span className="notice-icon">i</span><span>Findings and risk scores are sample data for this walkthrough, not the result of a live security scan.</span><DemoTag /></div>
    <div className="metrics-grid security-metrics">
      <MetricCard label="Risk score" value="18 / 100" change="Low" context="Illustrative score only" icon="⬡" tone="green" />
      <MetricCard label="Checks in release" value="4" change="Required" context="Tests · dependencies · filesystem · images" icon="✓" tone="blue" />
      <MetricCard label="Open findings" value="3" change="Sample data" context="None are from a current scan" icon="⌕" tone="orange" />
      <MetricCard label="Last release gate" value={simulation.status === 'blocked' ? 'BLOCKED' : 'PASSED'} change="Trivy threshold" context="Interactive policy scenario" icon="⛨" tone={simulation.status === 'blocked' ? 'orange' : 'green'} />
    </div>
    <div className="dashboard-grid security-grid">
      <section className="panel control-coverage-panel">
        <PanelTitle title="Control coverage" detail="Configured checks in the release workflow" right={<DemoTag />} />
        {[
          ['Source and configuration', 'Trivy filesystem · IaC findings', 82],
          ['Container image', 'Trivy image · HIGH / CRITICAL gate', 91],
          ['Automated quality', 'Lint · typecheck · unit tests', 100],
          ['Credential hygiene', 'Trivy secret scanning · repository', 88],
        ].map(([label, detail, value]) => <div className="coverage-row" key={String(label)}><div className="coverage-row-head"><div><strong>{label}</strong><small>{detail}</small></div><span>{value}%</span></div><div className="coverage-track"><span style={{ width: `${value}%` }} /></div></div>)}
        <p className="panel-footnote">Coverage values are illustrative and are not measured scan coverage.</p>
      </section>
      <section className="panel security-gate-panel">
        <PanelTitle title="Release policy" detail="Configured severity threshold" />
        <div className="policy-visual"><span className="policy-shield">✓</span><div><small>DEPLOYMENT GATE</small><strong>HIGH + CRITICAL</strong><span>Unfixed findings are currently ignored.</span></div></div>
        <div className="policy-rule"><span>Critical vulnerability</span><b className="rule-block">BLOCK</b></div>
        <div className="policy-rule"><span>High vulnerability</span><b className="rule-block">BLOCK</b></div>
        <div className="policy-rule"><span>Medium / low</span><b className="rule-review">REVIEW</b></div>
        <button className="button button-ghost full-button" type="button" onClick={onBlock} disabled={simulation.status === 'running'}>Simulate a critical finding <span>→</span></button>
      </section>
      <section className="panel findings-panel">
        <PanelTitle title="Recent findings" detail="Examples for the demo walkthrough" right={<span className="surface-badge">SAMPLE</span>} />
        <div className="table-wrap"><table className="data-table"><thead><tr><th>SEVERITY</th><th>FINDING</th><th>SOURCE</th><th>STATUS</th></tr></thead><tbody>{FINDINGS.map((finding) => <tr key={finding.id}><td><span className={`severity-pill severity-${finding.severity.toLowerCase()}`}>{finding.severity}</span></td><td><strong>{finding.title}</strong><small>{finding.id}</small></td><td>{finding.source}</td><td><span className="finding-status">{finding.status}</span></td></tr>)}</tbody></table></div>
      </section>
    </div>
  </>
}

export function DeploymentsPage({ simulation, onRun }: { simulation: Simulation; onRun: () => void }) {
  const progress = simulation.status === 'passed' ? 100 : simulation.status === 'running' ? Math.min(90, simulation.currentStage * 16 + 16) : 0
  return <>
    <PageHeading eyebrow="RUNTIME / RELEASES" title="Deployment environments" description="Review the local application path and explore the planned cluster rollout." action={<button className="button button-primary" type="button" disabled={simulation.status === 'running'} onClick={onRun}>Simulate rollout</button>} />
    <div className="telemetry-notice"><span className="notice-icon">i</span><span>Local API health is live. Cluster resources and rollout progress shown below are not connected to Kubernetes.</span><DemoTag /></div>
    <div className="environment-grid">
      <section className="panel environment-card active-environment">
        <div className="environment-card-head"><div><span className="env-icon local-icon">⌂</span><div><small>ACTIVE WORKSPACE</small><h2>Local demo</h2></div></div><span className="env-state env-state-online"><i /> ONLINE</span></div>
        <p>Frontend, FastAPI service, and local SQLite database.</p>
        <div className="environment-resource-grid"><div><small>FRONTEND</small><strong>Vite · :5173</strong></div><div><small>API</small><strong>{'127.0.0.1:8000'}</strong></div><div><small>DATABASE</small><strong>SQLite · persistent</strong></div></div>
        <div className="environment-card-foot"><span><i className="live-dot" /> API health check responding</span><span className="env-state-text">Connected</span></div>
      </section>
      <section className="panel environment-card pending-environment">
        <div className="environment-card-head"><div><span className="env-icon cloud-icon">☁</span><div><small>PHASE 1 TARGET</small><h2>AWS EKS</h2></div></div><span className="env-state env-state-pending">NOT CONNECTED</span></div>
        <p>Terraform and Helm definitions are prepared. No AWS account or cluster is attached.</p>
        <div className="environment-resource-grid"><div><small>CLUSTER</small><strong>Not provisioned</strong></div><div><small>GITOPS</small><strong>Argo CD · pending</strong></div><div><small>ESTIMATED COST</small><strong>Review before apply</strong></div></div>
        <div className="environment-card-foot"><span>Waiting for account and budget approval</span><span className="env-state-text">Pending</span></div>
      </section>
    </div>
    <div className="dashboard-grid deployment-bottom-grid">
      <section className="panel rollout-panel">
        <PanelTitle title="Release rollout simulation" detail={`Build ${simulation.releaseTag} · local visual simulation only`} right={<span className={`release-status status-${simulation.status}`}>{simulation.status}</span>} />
        <div className="rollout-track"><div className="rollout-progress" style={{ width: `${progress}%` }} /><span className="rollout-marker" style={{ left: `${progress}%` }} /></div>
        <div className="rollout-meta"><span>Current revision</span><strong>{simulation.releaseTag}</strong><span>Rollout progress</span><strong>{progress}%</strong></div>
        <PipelineProgress simulation={simulation} />
      </section>
      <section className="panel cluster-capacity-panel">
        <PanelTitle title="Cluster readiness" detail="Illustrative target state" right={<DemoTag />} />
        <div className="capacity-score"><div className="capacity-ring"><span>—</span><small>NO CLUSTER</small></div><div><strong>Awaiting EKS provisioning</strong><p>Node readiness and pod health will appear here after a cluster is connected.</p></div></div>
        <div className="capacity-rows"><div><span>API replicas</span><span>Not deployed</span></div><div><span>Database volume</span><span>Helm PVC configured</span></div><div><span>Health probes</span><span>Chart configured</span></div></div>
      </section>
    </div>
  </>
}

type TimeRange = '15m' | '1h' | '24h'
const RANGE_LABELS: Record<TimeRange, string[]> = {
  '15m': ['−15m', '−13m', '−11m', '−9m', '−7m', '−5m', '−3m', 'now'],
  '1h': ['−60m', '−50m', '−40m', '−30m', '−20m', '−10m', '−5m', 'now'],
  '24h': ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '22:00', 'now'],
}

export function ObservabilityPage() {
  const [range, setRange] = useState<TimeRange>('1h')
  const [metrics, setMetrics] = useState<{ rate: number; latency: number; errors: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch('/api/observability/metrics?range_minutes=60')
        if (!response.ok) {
          setError('Failed to fetch metrics')
          return
        }
        const data = await response.json()
        if (data.status === 'success') {
          setMetrics({
            rate: Math.round(data.request_rate?.current || 0),
            latency: Math.round(data.latency_p95?.current || 0),
            errors: Math.round(data.error_rate?.current || 0),
          })
          setError(null)
        } else {
          setError(data.detail || 'Prometheus unavailable')
        }
      } catch (err) {
        setError('Monitoring service unavailable')
      }
    }
    fetchMetrics()
    const interval = window.setInterval(fetchMetrics, 30000) // Refresh every 30s
    return () => window.clearInterval(interval)
  }, [])

  const rangeFactor = range === '15m' ? 0.55 : range === '24h' ? 1.35 : 1
  const labels = RANGE_LABELS[range]
  const requests = useMemo(() => REQUESTS.map((value, index) => Math.round(value * rangeFactor + (index % 3) * 2)), [rangeFactor])
  const latency = useMemo(() => LATENCY.map((value, index) => Math.round(value * (range === '24h' && index === 5 ? 1.16 : 1))), [range])
  const cpu = useMemo(() => [28, 34, 31, 48, 52, 44, 57, 46].map((value, index) => Math.round(value * (range === '24h' && index === 5 ? 1.2 : rangeFactor))), [range, rangeFactor])

  const hasRealMetrics = metrics !== null && !error

  return <>
    <PageHeading eyebrow="OPERATE / SIGNALS" title="Observability" description="Explore request behavior, latency, and resource signals using a synthetic workload." action={<div className="range-control" role="group" aria-label="Select chart time range">{(['15m', '1h', '24h'] as TimeRange[]).map((value) => <button key={value} type="button" className={range === value ? 'is-selected' : ''} aria-pressed={range === value} onClick={() => setRange(value)}>{value}</button>)}</div>} />
    {hasRealMetrics && <div className="telemetry-notice" style={{backgroundColor: '#e8f5e9'}}><span className="notice-icon">✓</span><span>These metrics are <strong>live data from Prometheus</strong>. KPI cards show current values; charts show historical trends.</span></div>}
    {error && <div className="telemetry-notice" style={{backgroundColor: '#ffebee'}}><span className="notice-icon">!</span><span><strong>Monitoring unavailable:</strong> {error} Displaying historical simulation data for reference.</span></div>}
    {!hasRealMetrics && !error && <div className="telemetry-notice"><span className="notice-icon">i</span><span>Loading real Prometheus metrics...</span><DemoTag /></div>}
    <div className="metrics-grid observability-kpis">
      <MetricCard label="Request rate" value={`${metrics?.rate ?? requests[requests.length - 1]}/min`} change={hasRealMetrics ? "Live Prometheus" : error ? "Reference" : "Loading..."} context={hasRealMetrics ? "API requests · real" : error ? "API requests · simulated" : "Fetching..."} icon="↗" tone="blue" />
      <MetricCard label="P95 latency" value={`${metrics?.latency ?? latency[latency.length - 1]}ms`} change={hasRealMetrics ? "Live Prometheus" : error ? "Reference" : "Loading..."} context={hasRealMetrics ? "Real measurement" : error ? "Simulated data" : "Fetching..."} icon="◷" tone="purple" />
      <MetricCard label="Error rate" value={`${(metrics?.errors ?? 0.8).toFixed(1)}%`} change={hasRealMetrics ? "Live Prometheus" : error ? "Reference" : "Loading..."} context={hasRealMetrics ? "5xx responses · real" : error ? "Simulated 5xx responses" : "Fetching..."} icon="!" tone="orange" />
      <MetricCard label="CPU utilization" value={`${cpu[cpu.length - 1]}%`} change="Simulated" context="Target application pods" icon="▥" tone="green" />
    </div>
    <div className="dashboard-grid observability-grid">
      <LineChart title="Request rate" description={`API traffic · requests per minute · ${range}`} labels={labels} series={[{ name: 'Requests / min', values: requests }]} suffix="" />
      <LineChart title="Response latency" description={`P95 response time · milliseconds · ${range}`} labels={labels} series={[{ name: 'p95 latency', values: latency, color: 'series-two' }]} suffix="ms" />
      <LineChart title="Compute utilization" description={`CPU utilization · percent · ${range}`} labels={labels} series={[{ name: 'CPU', values: cpu, color: 'series-three' }, { name: 'Memory', values: [42, 43, 44, 45, 46, 47, 48, 49] }]} suffix="%" />
      <section className="panel alert-feed"><PanelTitle title="Alert activity" detail="Sample operator events" right={<DemoTag />} /><div className="alert-feed-item"><span className="alert-feed-icon alert-warn">!</span><div><strong>Replica count below target</strong><small>Deployment simulator · 14:02</small></div><span className="alert-severity">WARNING</span></div><div className="alert-feed-item"><span className="alert-feed-icon alert-ok">✓</span><div><strong>API health probe responding</strong><small>Local FastAPI · just now</small></div><span className="alert-severity severity-ok">RESOLVED</span></div><div className="alert-feed-item"><span className="alert-feed-icon alert-info">i</span><div><strong>Sample telemetry loaded</strong><small>Observability demo · today</small></div><span className="alert-severity">INFO</span></div></section>
    </div>
  </>
}
