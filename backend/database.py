import sqlite3
import os
import json
from datetime import datetime, timezone
from typing import Optional

DB_DIR  = os.path.join(os.path.dirname(__file__), ".workflow-db")
DB_PATH = os.path.join(DB_DIR, "workflow.db")

os.makedirs(DB_DIR, exist_ok=True)

def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn

def init_db():
    with _conn() as conn:
        conn.executescript("""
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
        """)


# ── templates ──────────────────────────────────────────────────────────────────

def template_count() -> int:
    with _conn() as conn:
        row = conn.execute("SELECT COUNT(*) as n FROM workflow_templates").fetchone()
        return row["n"]

def upsert_template(t: dict):
    with _conn() as conn:
        conn.execute("""
            INSERT INTO workflow_templates (id,name,domain,description,trigger_type,graph,tags,created_at)
            VALUES (:id,:name,:domain,:description,:trigger_type,:graph,:tags,:created_at)
            ON CONFLICT(id) DO UPDATE SET
                name=excluded.name, domain=excluded.domain,
                description=excluded.description, trigger_type=excluded.trigger_type,
                graph=excluded.graph, tags=excluded.tags
        """, t)

def get_all_templates() -> list[dict]:
    with _conn() as conn:
        rows = conn.execute("SELECT * FROM workflow_templates ORDER BY domain, name").fetchall()
        return [dict(r) for r in rows]


# ── instances ──────────────────────────────────────────────────────────────────

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def create_instance(instance_id: str, message: str, status: str = "context"):
    t = now_iso()
    with _conn() as conn:
        conn.execute("""
            INSERT INTO workflow_instances (id,status,context,template_id,graph,created_at,updated_at)
            VALUES (?,?,?,NULL,NULL,?,?)
        """, (instance_id, status, message, t, t))

def get_instance(instance_id: str) -> Optional[dict]:
    with _conn() as conn:
        row = conn.execute("SELECT * FROM workflow_instances WHERE id=?", (instance_id,)).fetchone()
        return dict(row) if row else None

def update_instance(instance_id: str, fields: dict):
    fields["updated_at"] = now_iso()
    cols = ", ".join(f"{k}=?" for k in fields)
    vals = list(fields.values()) + [instance_id]
    with _conn() as conn:
        conn.execute(f"UPDATE workflow_instances SET {cols} WHERE id=?", vals)


# ── checkpoints ────────────────────────────────────────────────────────────────

def get_checkpoints(instance_id: str) -> list[dict]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT * FROM agent_checkpoints WHERE instance_id=? ORDER BY created_at",
            (instance_id,)
        ).fetchall()
        return [dict(r) for r in rows]

def get_checkpoint(instance_id: str, agent: str) -> Optional[dict]:
    with _conn() as conn:
        row = conn.execute(
            "SELECT * FROM agent_checkpoints WHERE instance_id=? AND agent=?",
            (instance_id, agent)
        ).fetchone()
        return dict(row) if row else None

def create_checkpoint(cp: dict):
    with _conn() as conn:
        conn.execute("""
            INSERT INTO agent_checkpoints
                (id,instance_id,agent,status,input,output,conversation,human_feedback,retry_count,created_at)
            VALUES
                (:id,:instance_id,:agent,:status,:input,:output,:conversation,:human_feedback,:retry_count,:created_at)
        """, cp)

def update_checkpoint(checkpoint_id: str, fields: dict):
    cols = ", ".join(f"{k}=?" for k in fields)
    vals = list(fields.values()) + [checkpoint_id]
    with _conn() as conn:
        conn.execute(f"UPDATE agent_checkpoints SET {cols} WHERE id=?", vals)
