import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'

const DB_DIR  = path.join(process.cwd(), '.workflow-db')
const DB_PATH = path.join(DB_DIR, 'workflow.db')

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true })

const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

// ── migrations ────────────────────────────────────────────────────────────────

db.exec(`
CREATE TABLE IF NOT EXISTS workflow_templates (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  domain       TEXT NOT NULL,
  description  TEXT,
  trigger_type TEXT,
  graph        TEXT NOT NULL,
  tags         TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workflow_instances (
  id           TEXT PRIMARY KEY,
  status       TEXT NOT NULL DEFAULT 'context',
  context      TEXT,
  template_id  TEXT,
  graph        TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_checkpoints (
  id             TEXT PRIMARY KEY,
  instance_id    TEXT NOT NULL,
  agent          TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending',
  input          TEXT,
  output         TEXT,
  conversation   TEXT,
  human_feedback TEXT,
  retry_count    INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL
);
`)

// ── templates ─────────────────────────────────────────────────────────────────

export interface TemplateRow {
  id: string
  name: string
  domain: string
  description: string
  trigger_type: string
  graph: string
  tags: string
  created_at: string
}

export function getAllTemplates(): TemplateRow[] {
  return db.prepare('SELECT * FROM workflow_templates ORDER BY domain, name').all() as TemplateRow[]
}

export function getTemplate(id: string): TemplateRow | undefined {
  return db.prepare('SELECT * FROM workflow_templates WHERE id = ?').get(id) as TemplateRow | undefined
}

export function getTemplatesByDomain(domain: string): TemplateRow[] {
  return db.prepare('SELECT * FROM workflow_templates WHERE domain = ?').all(domain) as TemplateRow[]
}

export function upsertTemplate(t: TemplateRow) {
  db.prepare(`
    INSERT INTO workflow_templates (id,name,domain,description,trigger_type,graph,tags,created_at)
    VALUES (@id,@name,@domain,@description,@trigger_type,@graph,@tags,@created_at)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, domain=excluded.domain, description=excluded.description,
      trigger_type=excluded.trigger_type, graph=excluded.graph, tags=excluded.tags
  `).run(t)
}

export function templateCount(): number {
  return (db.prepare('SELECT COUNT(*) as n FROM workflow_templates').get() as { n: number }).n
}

// ── instances ─────────────────────────────────────────────────────────────────

export interface InstanceRow {
  id: string
  status: string
  context: string | null
  template_id: string | null
  graph: string | null
  created_at: string
  updated_at: string
}

export function getInstance(id: string): InstanceRow | undefined {
  return db.prepare('SELECT * FROM workflow_instances WHERE id = ?').get(id) as InstanceRow | undefined
}

export function createInstance(row: InstanceRow) {
  db.prepare(`
    INSERT INTO workflow_instances (id,status,context,template_id,graph,created_at,updated_at)
    VALUES (@id,@status,@context,@template_id,@graph,@created_at,@updated_at)
  `).run(row)
}

export function updateInstance(id: string, fields: Partial<Omit<InstanceRow, 'id' | 'created_at'>>) {
  const now = new Date().toISOString()
  const updates = { ...fields, updated_at: now }
  const cols = Object.keys(updates).map(k => `${k} = @${k}`).join(', ')
  db.prepare(`UPDATE workflow_instances SET ${cols} WHERE id = @id`).run({ ...updates, id })
}

// ── checkpoints ───────────────────────────────────────────────────────────────

export interface CheckpointRow {
  id: string
  instance_id: string
  agent: string
  status: string
  input: string | null
  output: string | null
  conversation: string | null
  human_feedback: string | null
  retry_count: number
  created_at: string
}

export function getCheckpoints(instance_id: string): CheckpointRow[] {
  return db.prepare('SELECT * FROM agent_checkpoints WHERE instance_id = ? ORDER BY created_at').all(instance_id) as CheckpointRow[]
}

export function getCheckpoint(instance_id: string, agent: string): CheckpointRow | undefined {
  return db.prepare('SELECT * FROM agent_checkpoints WHERE instance_id = ? AND agent = ?').get(instance_id, agent) as CheckpointRow | undefined
}

export function createCheckpoint(row: CheckpointRow) {
  db.prepare(`
    INSERT INTO agent_checkpoints (id,instance_id,agent,status,input,output,conversation,human_feedback,retry_count,created_at)
    VALUES (@id,@instance_id,@agent,@status,@input,@output,@conversation,@human_feedback,@retry_count,@created_at)
  `).run(row)
}

export function updateCheckpoint(id: string, fields: Partial<Omit<CheckpointRow, 'id' | 'created_at'>>) {
  const cols = Object.keys(fields).map(k => `${k} = @${k}`).join(', ')
  db.prepare(`UPDATE agent_checkpoints SET ${cols} WHERE id = @id`).run({ ...fields, id })
}

export default db
