import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import type { Health, Task, TaskInput } from './types'

const HEALTH: Health = {
  status: 'ok',
  service: 'DevOps Task Board API',
  version: '0.1.0',
  environment: 'test',
  checks: [{ name: 'database', status: 'ok' }],
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Write CI pipeline',
    description: 'Lint, test, build, scan',
    status: 'todo',
    createdAt: '2026-11-11T10:00:00Z',
    updatedAt: '2026-11-11T10:00:00Z',
    ...overrides,
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

interface MockApiOptions {
  tasks?: Task[]
  failListTimes?: number
}

function mockApi({ tasks = [], failListTimes = 0 }: MockApiOptions = {}) {
  let remainingListFailures = failListTimes

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input)
      const method = init?.method ?? 'GET'

      if (url.endsWith('/health')) {
        return jsonResponse(HEALTH)
      }

      if (url.endsWith('/tasks') && method === 'GET') {
        if (remainingListFailures > 0) {
          remainingListFailures -= 1
          throw new TypeError('network unavailable')
        }
        return jsonResponse(tasks)
      }

      if (url.endsWith('/tasks') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as TaskInput
        return jsonResponse(
          makeTask({
            id: 'created-task',
            title: body.title,
            description: body.description ?? null,
            status: body.status ?? 'todo',
          }),
          201,
        )
      }

      return jsonResponse({ detail: 'Not found' }, 404)
    },
  )

  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function openTaskBoard(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('link', { name: 'Task board' }))
}

describe('DevOps Task Board', () => {
  it('navigates the platform views and changes the observability range', async () => {
    const user = userEvent.setup()
    mockApi()
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Platform overview' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Observability' }))
    expect(screen.getByRole('heading', { name: 'Observability' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '15m' }))
    expect(screen.getByText('API traffic · requests per minute · 15m')).toBeInTheDocument()
    expect(await screen.findByText(/Monitoring unavailable:/)).toBeInTheDocument()
    expect(screen.getByText('API requests · simulated')).toBeInTheDocument()
    expect(screen.getByText('Simulated data')).toBeInTheDocument()
  })

  it('simulates a security gate blocking a release', async () => {
    const user = userEvent.setup()
    mockApi()
    render(<App />)

    await user.click(screen.getByRole('link', { name: /Pipelines/ }))
    await user.click(screen.getByRole('button', { name: 'Simulate blocked release' }))

    expect(await screen.findByText('Release stopped at the security gate', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByText('blocked', { exact: true })).toBeInTheDocument()
  })

  it('opens the pipeline walkthrough and individual stage pages', async () => {
    const user = userEvent.setup()
    mockApi()
    render(<App />)

    await user.click(screen.getByRole('link', { name: /Live walkthrough/ }))
    expect(screen.getByRole('heading', { name: 'Live pipeline walkthrough' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /Checkout source/ }))
    expect(screen.getByRole('heading', { name: 'Stage 01 · Checkout source' })).toBeInTheDocument()
    expect(screen.getByText(/git fetch origin main/)).toBeInTheDocument()
  })

  it('renders tasks and reports API health', async () => {
    mockApi({
      tasks: [
        makeTask(),
        makeTask({ id: 'task-2', title: 'Deploy to Minikube', status: 'done' }),
      ],
    })

    render(<App />)
    await openTaskBoard(userEvent.setup())

    expect(await screen.findByRole('heading', { name: 'Write CI pipeline' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Deploy to Minikube' })).toBeInTheDocument()
    expect(await screen.findByText('API online')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /All/ })).toHaveTextContent('2')
  })

  it('filters tasks by status', async () => {
    const user = userEvent.setup()
    mockApi({
      tasks: [
        makeTask(),
        makeTask({ id: 'task-2', title: 'Deploy to Minikube', status: 'done' }),
      ],
    })

    render(<App />)
    await openTaskBoard(user)
    await screen.findByRole('heading', { name: 'Write CI pipeline' })

    await user.click(screen.getByRole('button', { name: /In progress/ }))
    expect(screen.queryByRole('heading', { name: 'Write CI pipeline' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Deploy to Minikube' })).not.toBeInTheDocument()
    expect(screen.getByText('No in progress tasks.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Done/ }))
    expect(screen.getByRole('heading', { name: 'Deploy to Minikube' })).toBeInTheDocument()
  })

  it('creates a task through the API', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi()

    render(<App />)
    await openTaskBoard(user)
    await screen.findByText('No tasks yet.')

    await user.type(screen.getByLabelText('Title'), 'Deploy to Minikube')
    await user.click(screen.getByRole('button', { name: 'Add task' }))

    expect(await screen.findByRole('heading', { name: 'Deploy to Minikube' })).toBeInTheDocument()

    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(postCall).toBeDefined()
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      title: 'Deploy to Minikube',
      status: 'todo',
    })
    expect(screen.getByLabelText('Title')).toHaveValue('')
  })

  it('shows an error state and can retry loading tasks', async () => {
    const user = userEvent.setup()
    mockApi({ tasks: [makeTask()], failListTimes: 1 })

    render(<App />)
    await openTaskBoard(user)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Cannot reach the API. Is the backend running?')

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('heading', { name: 'Write CI pipeline' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
