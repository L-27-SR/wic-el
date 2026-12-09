export const PIPELINE_STAGES = [
  'Checkout source',
  'Automated tests',
  'Code and dependency scan',
  'Security gate',
  'Build container images',
  'Publish and reconcile',
] as const

export interface Simulation {
  status: 'idle' | 'running' | 'passed' | 'blocked'
  currentStage: number
  releaseTag: string
  blocked: boolean
}
