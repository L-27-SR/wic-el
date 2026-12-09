import { useCallback, useEffect, useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import { api, errorMessage } from './api'
import ClusterCard from './components/ClusterCard'
import HealthBadge from './components/HealthBadge'
import NewTaskForm from './components/NewTaskForm'
import TaskCard from './components/TaskCard'
import {
  DashboardPage,
  DeploymentsPage,
  ObservabilityPage,
  PipelinesPage,
  PipelineWalkthroughPage,
  SecurityPage,
} from './components/PlatformViews'
import { PIPELINE_STAGES } from './platformTypes'
import type { Simulation } from './platformTypes'
import type { Health, Task, TaskInput, TaskStatus, TaskUpdate } from './types'
import { STATUS_LABELS, TASK_STATUSES } from './types'
import './styles.css'

type Page = 'overview' | 'pipelines' | 'walkthrough' | 'security' | 'deployments' | 'observability' | 'tasks'
type Filter = 'all' | TaskStatus

const FILTERS: Filter[] = ['all', ...TASK_STATUSES]
const NAVIGATION: { page: Page; label: string; path: string; icon: string }[] = [
  { page: 'overview', label: 'Overview', path: '/', icon: '◫' },
  { page: 'pipelines', label: 'Pipelines', path: '/pipelines', icon: '⌁' },
  { page: 'walkthrough', label: 'Live walkthrough', path: '/pipeline/run', icon: '▷' },
  { page: 'security', label: 'Security', path: '/security', icon: '⬡' },
  { page: 'deployments', label: 'Deployments', path: '/deployments', icon: '⇧' },
  { page: 'observability', label: 'Observability', path: '/observability', icon: '⌁' },
  { page: 'tasks', label: 'Task board', path: '/tasks', icon: '☷' },
]

const PAGE_BY_PATH: Record<string, Page> = Object.fromEntries(
  NAVIGATION.map(({ page, path }) => [path, page]),
) as Record<string, Page>

function pageForPath(path: string): Page {
  if (path.startsWith('/pipeline/')) return 'walkthrough'
  return PAGE_BY_PATH[path.replace(/\/$/, '') || '/'] ?? 'overview'
}

const PAGE_TITLES: Record<Page, string> = {
  overview: 'Platform overview',
  pipelines: 'Delivery pipelines',
  walkthrough: 'Live pipeline walkthrough',
  security: 'Security posture',
  deployments: 'Deployment environments',
  observability: 'Observability',
  tasks: 'Task board',
}

export default function App() {
  const [page, setPage] = useState<Page>(() => pageForPath(window.location.pathname))
  const [routePath, setRoutePath] = useState(window.location.pathname)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [creating, setCreating] = useState(false)
  const [busyTaskIds, setBusyTaskIds] = useState<ReadonlySet<string>>(new Set())
  const [health, setHealth] = useState<Health | null>(null)
  const [healthUnavailable, setHealthUnavailable] = useState(false)
  const [simulation, setSimulation] = useState<Simulation>({
    status: 'idle',
    currentStage: -1,
    releaseTag: '8f2d6a1',
    blocked: false,
  })

  const navigate = useCallback((event: MouseEvent<HTMLAnchorElement>, nextPage: Page, path: string) => {
    event.preventDefault()
    if (window.location.pathname !== path) window.history.pushState({}, '', path)
    setRoutePath(path)
    setPage(nextPage)
  }, [])

  useEffect(() => {
    const onPopState = () => {
      setRoutePath(window.location.pathname)
      setPage(pageForPath(window.location.pathname))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const loadTasks = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setTasks(await api.listTasks())
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function loadInitialTasks() {
      try {
        const tasksFromApi = await api.listTasks()
        if (active) setTasks(tasksFromApi)
      } catch (err) {
        if (active) setError(errorMessage(err))
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadInitialTasks()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    async function checkHealth() {
      try {
        const result = await api.health()
        if (active) {
          setHealth(result)
          setHealthUnavailable(false)
        }
      } catch {
        if (active) {
          setHealth(null)
          setHealthUnavailable(true)
        }
      }
    }
    void checkHealth()
    const interval = window.setInterval(() => void checkHealth(), 30_000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [])

  function setTaskBusy(id: string, busy: boolean) {
    setBusyTaskIds((previous) => {
      const next = new Set(previous)
      if (busy) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function handleCreate(input: TaskInput): Promise<boolean> {
    setCreating(true)
    setError(null)
    try {
      const created = await api.createTask(input)
      setTasks((previous) => [created, ...previous])
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setCreating(false)
    }
  }

  async function handleUpdate(id: string, patch: TaskUpdate): Promise<boolean> {
    setTaskBusy(id, true)
    setError(null)
    try {
      const updated = await api.updateTask(id, patch)
      setTasks((previous) => previous.map((task) => (task.id === id ? updated : task)))
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setTaskBusy(id, false)
    }
  }

  async function handleDelete(id: string): Promise<boolean> {
    setTaskBusy(id, true)
    setError(null)
    try {
      await api.deleteTask(id)
      setTasks((previous) => previous.filter((task) => task.id !== id))
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setTaskBusy(id, false)
    }
  }

  async function runPipeline(blockOnSecurityGate = false) {
    if (simulation.status === 'running') return
    const releaseTag = Math.random().toString(16).slice(2, 9)
    setSimulation({ status: 'running', currentStage: 0, releaseTag, blocked: false })
    for (let index = 0; index < PIPELINE_STAGES.length; index += 1) {
      setSimulation({ status: 'running', currentStage: index, releaseTag, blocked: false })
      await new Promise((resolve) => window.setTimeout(resolve, 1100))
      if (blockOnSecurityGate && index === 3) {
        setSimulation({ status: 'blocked', currentStage: index, releaseTag, blocked: true })
        return
      }
    }
    setSimulation({ status: 'passed', currentStage: PIPELINE_STAGES.length, releaseTag, blocked: false })
  }

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: tasks.length, todo: 0, 'in-progress': 0, done: 0 }
    for (const task of tasks) result[task.status] += 1
    return result
  }, [tasks])
  const visibleTasks = useMemo(
    () => (filter === 'all' ? tasks : tasks.filter((task) => task.status === filter)),
    [filter, tasks],
  )

  return (
    <div className="console-shell">
      <aside className="sidebar">
        <a className="console-brand" href="/" onClick={(event) => navigate(event, 'overview', '/')}>
          <span className="console-brand-mark" aria-hidden="true">S</span>
          <span><strong>SecureCloud</strong><small>DELIVERY PLATFORM</small></span>
        </a>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Platform pages">
          {NAVIGATION.map((item) => (
            <a
              key={item.page}
              href={item.path}
              className={`side-link${page === item.page ? ' is-active' : ''}`}
              aria-current={page === item.page ? 'page' : undefined}
              onClick={(event) => navigate(event, item.page, item.path)}
            >
              <span className="side-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.page === 'pipelines' && <span className="nav-live-dot" aria-label="Recent activity" />}
            </a>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <ClusterCard health={health} healthUnavailable={healthUnavailable} />
          <div className="sidebar-user"><span className="avatar">SD</span><span><strong>Student demo</strong><small>Platform operator</small></span><span className="user-menu">•••</span></div>
        </div>
      </aside>

      <main className="console-main">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-separator">/</span><strong>{PAGE_TITLES[page]}</strong></div>
          <div className="topbar-actions">
            <span className="simulation-chip" title="These pipeline demos are simulated for demonstration purposes; not connected to real CI/CD"><span /> SIMULATED DEMO</span>
            <HealthBadge health={health} unavailable={healthUnavailable} />
            <button className="icon-button notification-button" type="button" aria-label="Notifications">♧<i /></button>
          </div>
        </header>

        <div className="page-content">
          {error !== null && (
            <div className="alert" role="alert">
              <div><strong>Something went wrong.</strong><p>{error}</p></div>
              <button className="button button-ghost" type="button" onClick={() => void loadTasks()}>Retry</button>
            </div>
          )}
          {page === 'overview' && <DashboardPage simulation={simulation} onRun={() => void runPipeline()} onBlock={() => void runPipeline(true)} taskCount={counts.all} />}
          {page === 'pipelines' && <PipelinesPage simulation={simulation} onRun={() => void runPipeline()} onBlock={() => void runPipeline(true)} />}
          {page === 'walkthrough' && <PipelineWalkthroughPage simulation={simulation} onRun={() => void runPipeline()} path={routePath} />}
          {page === 'security' && <SecurityPage simulation={simulation} onBlock={() => void runPipeline(true)} />}
          {page === 'deployments' && <DeploymentsPage simulation={simulation} onRun={() => void runPipeline()} />}
          {page === 'observability' && <ObservabilityPage />}
          {page === 'tasks' && (
            <TaskBoardPage
              counts={counts}
              creating={creating}
              filter={filter}
              loading={loading}
              onCreate={handleCreate}
              onDelete={handleDelete}
              onFilter={setFilter}
              onUpdate={handleUpdate}
              tasks={visibleTasks}
              busyTaskIds={busyTaskIds}
            />
          )}
        </div>
        <footer className="console-footer"><span>SecureCloud DevSecOps Platform</span><span>Local application demo <b>•</b> AWS not connected</span></footer>
      </main>
    </div>
  )
}

interface TaskBoardPageProps {
  counts: Record<Filter, number>
  creating: boolean
  filter: Filter
  loading: boolean
  onCreate: (input: TaskInput) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
  onFilter: (filter: Filter) => void
  onUpdate: (id: string, patch: TaskUpdate) => Promise<boolean>
  tasks: Task[]
  busyTaskIds: ReadonlySet<string>
}

function TaskBoardPage({
  counts,
  creating,
  filter,
  loading,
  onCreate,
  onDelete,
  onFilter,
  onUpdate,
  tasks,
  busyTaskIds,
}: TaskBoardPageProps) {
  return (
    <section className="task-workspace" aria-labelledby="tasks-heading">
      <div className="page-heading-row">
        <div><p className="eyebrow">WORK MANAGEMENT</p><h1 id="tasks-heading">Task board</h1><p className="page-description">Plan delivery work and keep the next step visible.</p></div>
        <div className="page-heading-meta"><span className="surface-badge">REACT · FASTAPI · POSTGRESQL</span></div>
      </div>
      <div className="task-page-grid">
        <div>
          <NewTaskForm onCreate={onCreate} submitting={creating} />
          <div className="list-header">
            <div className="list-title"><h2>Your tasks</h2><span className="list-caption">{counts.all} items in this workspace</span></div>
            <div className="filters" role="group" aria-label="Filter tasks by status">
              {FILTERS.map((value) => (
                <button key={value} type="button" className={`filter${filter === value ? ' is-active' : ''}`} aria-pressed={filter === value} onClick={() => onFilter(value)}>
                  {value === 'all' ? 'All' : STATUS_LABELS[value]}<span className="count">{counts[value]}</span>
                </button>
              ))}
            </div>
          </div>
          {loading ? <div className="skeletons" aria-label="Loading tasks" role="status"><div className="skeleton" /><div className="skeleton" /></div> : tasks.length === 0 ? (
            <div className="empty"><p>{filter === 'all' ? 'No tasks yet.' : `No ${STATUS_LABELS[filter].toLowerCase()} tasks.`}</p><span>Add one above or change the current filter.</span></div>
          ) : (
            <ul className="task-list">{tasks.map((task) => <li key={task.id}><TaskCard task={task} busy={busyTaskIds.has(task.id)} onUpdate={onUpdate} onDelete={onDelete} /></li>)}</ul>
          )}
        </div>
        <aside className="task-side-summary">
          <div className="panel side-summary-card"><p className="eyebrow">WORKFLOW</p><h2>From plan to production</h2><p>Tasks help track the work behind each release, from code review to runtime checks.</p><ol className="mini-flow"><li><span>01</span> Plan and prioritize</li><li><span>02</span> Build and secure</li><li><span>03</span> Deploy and observe</li></ol></div>
          <div className="panel side-summary-card compact-summary"><span className="summary-icon">✓</span><div><strong>API health</strong><small>Checked every 30 seconds</small></div></div>
        </aside>
      </div>
    </section>
  )
}
