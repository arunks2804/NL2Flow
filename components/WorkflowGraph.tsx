'use client'
import { useCallback, useEffect, useState } from 'react'
import ReactFlow, {
  Background, Controls,
  type NodeTypes, type Node as RFNode, type Edge as RFEdge,
  useNodesState, useEdgesState, useReactFlow, ReactFlowProvider,
} from 'reactflow'
import 'reactflow/dist/style.css'
import dagre from '@dagrejs/dagre'
import type { WorkflowGraph as WFGraph, WorkflowNode } from '@/types'

// ── dagre layout ─────────────────────────────────────────────────────────────
const NODE_W = 220
const NODE_H = 80

function applyDagreLayout(nodes: RFNode[], edges: RFEdge[]): RFNode[] {
  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({ rankdir: 'TB', nodesep: 60, ranksep: 80 })
  nodes.forEach(n => g.setNode(n.id, { width: NODE_W, height: NODE_H }))
  edges.forEach(e => g.setEdge(e.source, e.target))
  dagre.layout(g)
  return nodes.map(n => {
    const pos = g.node(n.id)
    return { ...n, position: { x: pos.x - NODE_W / 2, y: pos.y - NODE_H / 2 } }
  })
}

// ── node colours ──────────────────────────────────────────────────────────────
const NODE_STYLES: Record<string, { border: string; bg: string; icon: string }> = {
  'task':          { border: '#3b82f6', bg: '#1e3a5f', icon: '👤' },
  'decision':      { border: '#eab308', bg: '#3b2d00', icon: '◇' },
  'approval-gate': { border: '#f97316', bg: '#3b1d00', icon: '✓' },
  'parallel':      { border: '#6b7280', bg: '#1e2130', icon: '⇉' },
  'notification':  { border: '#a855f7', bg: '#2d1b4e', icon: '🔔' },
}

// ── custom node component ─────────────────────────────────────────────────────
function WorkflowNodeComponent({ data }: { data: WorkflowNode & { onClick: () => void } }) {
  const s = NODE_STYLES[data.type] ?? NODE_STYLES['task']
  const isDecision = data.type === 'decision'
  return (
    <div
      onClick={data.onClick}
      style={{ borderColor: s.border, background: s.bg }}
      className={`border-2 rounded-xl px-3 py-2 cursor-pointer w-[220px] transition-all hover:brightness-110 ${isDecision ? 'rounded-none rotate-0' : ''}`}
    >
      <div className="flex items-center gap-2 mb-1">
        <span className="text-base">{s.icon}</span>
        <span className="font-semibold text-sm text-white leading-tight">{data.label}</span>
      </div>
      <span className="text-xs text-slate-400 italic">{data.owner_role}</span>
    </div>
  )
}

const nodeTypes: NodeTypes = { workflow: WorkflowNodeComponent }

// ── node detail drawer ────────────────────────────────────────────────────────
interface DrawerProps {
  node: WorkflowNode | null
  onClose: () => void
  onSave:  (fields: Partial<WorkflowNode>) => void
}

function NodeDetailDrawer({ node, onClose, onSave }: DrawerProps) {
  const [label,       setLabel]       = useState('')
  const [ownerRole,   setOwnerRole]   = useState('')
  const [description, setDescription] = useState('')
  const [duration,    setDuration]    = useState('')

  useEffect(() => {
    if (node) {
      setLabel(node.label); setOwnerRole(node.owner_role)
      setDescription(node.description); setDuration(node.duration ?? '')
    }
  }, [node])

  if (!node) return null

  return (
    <div className="absolute top-0 right-0 h-full w-72 bg-[#1e2130] border-l border-[#2e3450] p-5 z-10 overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-slate-200">Edit Node</h3>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300 text-lg">✕</button>
      </div>
      <div className="space-y-4">
        {[
          { label: 'Label',       val: label,       set: setLabel },
          { label: 'Owner Role',  val: ownerRole,   set: setOwnerRole },
          { label: 'Description', val: description, set: setDescription, multiline: true },
          { label: 'Duration',    val: duration,    set: setDuration },
        ].map(f => (
          <div key={f.label}>
            <label className="block text-xs text-slate-500 mb-1">{f.label}</label>
            {f.multiline
              ? <textarea value={f.val} onChange={e => f.set(e.target.value)} rows={3}
                  className="w-full bg-[#252a3d] border border-[#2e3450] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500 resize-none" />
              : <input type="text" value={f.val} onChange={e => f.set(e.target.value)}
                  className="w-full bg-[#252a3d] border border-[#2e3450] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500" />}
          </div>
        ))}
        <button onClick={() => onSave({ label, owner_role: ownerRole, description, duration: duration || undefined })}
          className="w-full bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium py-2 rounded-lg">
          Save Changes
        </button>
      </div>
    </div>
  )
}

// ── inner graph (needs ReactFlowProvider context) ─────────────────────────────
interface InnerProps {
  graph:      WFGraph
  instanceId: string
  onNodeSave: (nodeId: string, fields: Partial<WorkflowNode>) => void
}

function InnerGraph({ graph, instanceId, onNodeSave }: InnerProps) {
  const { fitView } = useReactFlow()
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [selectedNode, setSelectedNode]  = useState<WorkflowNode | null>(null)

  const buildFlow = useCallback((g: WFGraph) => {
    const rfNodes: RFNode[] = g.nodes.map(n => ({
      id:       n.id,
      type:     'workflow',
      position: n.position ?? { x: 0, y: 0 },
      data:     { ...n, onClick: () => setSelectedNode(n) },
    }))
    const rfEdges: RFEdge[] = g.edges.map(e => ({
      id:     e.id,
      source: e.from,
      target: e.to,
      label:  e.label,
      style:  { stroke: '#4f9cf9', strokeWidth: 1.5 },
      labelStyle: { fill: '#94a3b8', fontSize: 11 },
      labelBgStyle: { fill: '#1e2130', fillOpacity: 0.8 },
    }))
    const laid = applyDagreLayout(rfNodes, rfEdges)
    setNodes(laid)
    setEdges(rfEdges)
    setTimeout(() => fitView({ padding: 0.15 }), 100)
  }, [fitView, setNodes, setEdges])

  useEffect(() => { if (graph?.nodes?.length) buildFlow(graph) }, [graph, buildFlow])

  function handleNodeSave(fields: Partial<WorkflowNode>) {
    if (!selectedNode) return
    onNodeSave(selectedNode.id, fields)
    setSelectedNode(null)
  }

  return (
    <div className="relative w-full h-full">
      <ReactFlow
        nodes={nodes} edges={edges}
        onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        nodesDraggable={false} elementsSelectable={true}
        fitView
        proOptions={{ hideAttribution: true }}
        style={{ background: '#0f1117' }}
      >
        <Background color="#2e3450" gap={20} />
        <Controls className="bg-[#1e2130] border border-[#2e3450] rounded-lg" />
      </ReactFlow>
      <NodeDetailDrawer node={selectedNode} onClose={() => setSelectedNode(null)} onSave={handleNodeSave} />
    </div>
  )
}

// ── exported component ────────────────────────────────────────────────────────
interface Props {
  graph:      WFGraph | null
  instanceId: string
  onNodeSave: (nodeId: string, fields: Partial<WorkflowNode>) => void
}

export default function WorkflowGraph({ graph, instanceId, onNodeSave }: Props) {
  if (!graph || graph.nodes.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-slate-500 text-sm">
        <div className="text-center">
          <div className="text-4xl mb-3 opacity-30">⚙️</div>
          <p>Your workflow will appear here once planning is complete.</p>
        </div>
      </div>
    )
  }
  return (
    <ReactFlowProvider>
      <InnerGraph graph={graph} instanceId={instanceId} onNodeSave={onNodeSave} />
    </ReactFlowProvider>
  )
}
