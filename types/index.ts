export interface WorkflowNode {
  id: string
  type: 'task' | 'decision' | 'approval-gate' | 'parallel' | 'notification'
  label: string
  owner_role: string
  description: string
  duration?: string
  position?: { x: number; y: number }
}

export interface WorkflowEdge {
  id: string
  from: string
  to: string
  label?: string
}

export interface WorkflowGraph {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

export interface WorkflowContext {
  goal: string
  trigger: string
  domain: string
  stakeholders: Array<{ role: string; responsibility: string }>
  constraints: string[]
  edge_cases: string[]
  confidence: number
}

export interface AgentResult {
  status: 'complete' | 'needs_input'
  output: Record<string, unknown>
  question?: string
  structured_fields?: Array<{
    key: string
    label: string
    current_value: string
    options?: string[]
  }>
  confidence: number
}

export interface TemplateMatch {
  template_id: string
  template_name: string
  domain: string
  match_reason: string
  score: number
  graph: WorkflowGraph
}
