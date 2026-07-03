# NL2Flow — Product Specification

> **One-line pitch:** Describe any business process in plain English. Get a structured, interactive workflow diagram in minutes — no diagramming tools, no process consultants, no blank-page problem.

> **Status:** Working prototype. Templates cover HR, Finance, IT, and Product domains. Direct integrations with process mining tools and BPMN export are on the roadmap — the agent pipeline and diagram engine are already built for it.

---

## The Problem

Every organisation runs on processes. Almost none of them are documented.

The gap between how a process actually works and how it is written down (if it is written down at all) costs businesses in onboarding time, inconsistent execution, compliance risk, and knowledge lost when people leave. The people who know the process best — the ones doing the work — are the least likely to have the time or tools to document it.

Current approaches fail in predictable ways:

- **Visio / Lucidchart** require you to already know what the diagram should look like. You drag boxes, draw arrows, label everything manually. The tool is a drawing tool, not a thinking tool.
- **Process consultants** are expensive, slow, and often produce documentation that is out of date by the time it is delivered.
- **Internal wikis** accumulate half-finished process pages that nobody updates. The process in the wiki diverges from the process in practice within weeks.
- **Templates** are generic. A leave approval template does not know that your company routes requests above 10 days to the HR Director, not the line manager.

**The cost:** new hires take longer to become productive, processes are executed inconsistently across teams, audits surface undocumented workflows, and institutional knowledge leaves with every departing employee.

---

## Who This Is For

### Persona 1 — The Operations Manager
*"I know exactly how this process works. I just can't get it out of my head and into a diagram."*

**Profile:** Owns a set of business processes — onboarding, approvals, incident triage. Has been meaning to document them for months. Every time they sit down with a diagramming tool, they spend 20 minutes on boxes and arrows and give up. Currently relies on tribal knowledge and Slack messages to keep the team aligned.

**Challenges:**
- Diagramming tools require upfront structural thinking — you need to know the output before you start.
- The process feels obvious in conversation but is hard to externalise into a structured format.
- Any documentation that gets created goes out of date immediately with no easy way to update it.
- No consistent template for what a "good" process document looks like.

---

### Persona 2 — The HR / People Ops Lead
*"We have 15 HR processes. None of them are documented in the same format. Auditors are coming next month."*

**Profile:** Manages people processes across the employee lifecycle — onboarding, offboarding, leave, performance review. Responsible for compliance and consistency. Currently documents processes in Word, Notion, or not at all. Knows the process but struggles to translate it into a structured, repeatable format quickly.

**Challenges:**
- No standard format for process documentation across the team.
- Compliance audits require documented processes — producing them under time pressure is stressful.
- Processes change frequently (policy updates, org restructures) and documentation never keeps pace.
- Onboarding a new HR team member means explaining every process verbally from scratch.

---

### Persona 3 — The Finance / Procurement Lead
*"Our invoice approval process has six steps. Different people follow four different versions of it."*

**Profile:** Owns financial processes — invoice approval, expense reimbursement, budget requests. Acutely aware of the cost of inconsistency (duplicate payments, missed approvals, audit findings). Needs documented, approved processes that the whole team follows.

**Challenges:**
- Inconsistent process execution creates financial risk and audit exposure.
- Approval thresholds and escalation paths exist in people's heads, not in writing.
- Building a flowchart in a traditional tool takes longer than the process itself.
- Documentation needs to be shareable, updatable, and exportable for audit packs.

---

### Persona 4 — The IT / Engineering Lead
*"Every time someone joins the team I have to explain the access request process. Again."*

**Profile:** Manages IT and engineering processes — access requests, incident triage, change management, release checklists. Technically capable but time-poor. Knows that good process documentation would reduce interruptions but has never prioritised making it.

**Challenges:**
- Repetitive questions from new team members about process steps consume hours each week.
- Incident triage processes are implicit — when things go wrong, people improvise.
- Change management and release processes need sign-off documentation for compliance.
- No easy way to produce a process diagram quickly enough to be worth doing.

---

## The Proposition

### General
NL2Flow is the **plain-English interface to process design**. Describe a workflow in a few sentences. A three-agent pipeline — Context, Knowledge, Orchestrator — extracts your intent, finds the closest matching template from a built-in library, and generates a customised interactive workflow diagram. Every step requires your approval before proceeding. The result is a structured diagram you can edit node by node and export as JSON or a Markdown SOP.

No diagramming tool knowledge required. No blank page. No consultant.

---

### For the Operations Manager
Type the process the way you would explain it to a new hire. NL2Flow asks clarifying questions if anything is unclear — who triggers it, who approves it, what happens when it's rejected. Within a few exchanges, you have a structured diagram with the right roles, steps, and decision points. Edit any node directly on the canvas. Export as a Standard Operating Procedure in one click.

### For the HR / People Ops Lead
Document all 15 HR processes in an afternoon instead of a week. NL2Flow ships with pre-built templates for onboarding, offboarding, leave approval, and performance review — adapted to your specific roles and policies through the agent conversation. Export each one as a Markdown SOP for your compliance pack.

### For the Finance / Procurement Lead
Describe your approval chain once. NL2Flow maps it into a diagram with the right approval gates, thresholds, and escalation paths. Every team member sees the same process. Auditors get a clean, structured document. Process changes take minutes to update.

### For the IT / Engineering Lead
Turn verbal process knowledge into documented workflows before it walks out the door. Access request, incident triage, change management, release checklist — each one a five-minute conversation with NL2Flow. Share the diagram, export the SOP, stop answering the same questions.

---

## Features

### 1. Natural Language → Workflow Diagram (Core)

Describe any process in plain English. NL2Flow runs a three-agent pipeline and returns an interactive React Flow diagram:

1. **Context Agent** — Extracts goal, trigger, domain, stakeholders, constraints, and edge cases. Confidence-scores each field and asks targeted follow-up questions for anything below threshold. Max two clarification rounds before proceeding.

2. **Knowledge Agent** — Scores all 12 built-in templates against your context using domain matching (+3), trigger keyword matching (+2), and tag overlap (+1). Presents the top 3 matches with LLM-generated match reasons. You choose the closest one.

3. **Orchestrator Agent** — Takes your context and the chosen template graph. Calls the LLM to generate a customised workflow graph: actual stakeholder role names, real step descriptions, decision branches that reflect your scenario. Validates output against a strict Zod schema. Falls back to the template if the LLM output is malformed.

Every agent pauses for your approval before the next one runs.

---

### 2. Human-in-the-Loop Checkpoints

The pipeline is not a black box. At each of the three stages:

- **Approve** to continue to the next agent
- **Request a change** in plain English (e.g. "add a finance director approval for requests over £10k")
- **Answer a clarifying question** if the context agent needs more detail

The agent thread on the left panel of the session page shows every checkpoint, its status (pending / awaiting input / approved), and the extracted data so you can verify accuracy before proceeding.

---

### 3. 12 Built-in Workflow Templates

Pre-built templates across four domains, each with a full node and edge graph:

| Domain | Templates |
|---|---|
| **HR** | Employee Onboarding, Offboarding, Leave Approval, Performance Review |
| **Finance** | Invoice Approval, Expense Reimbursement, Budget Request |
| **IT** | Access Request, Incident Triage, Change Management |
| **Product** | Feature Request, Release Checklist |

Templates are starting points, not constraints. The orchestrator agent customises every node and edge to your specific scenario.

---

### 4. Interactive Diagram with Node Editing

The generated workflow renders in a React Flow canvas with dagre automatic layout:

**Five node types:**
| Type | Colour | Use |
|---|---|---|
| Task | Blue | Standard action step with an owner role |
| Decision | Yellow | Branch point with two outgoing conditions |
| Approval Gate | Orange | Sign-off required before proceeding |
| Parallel | Grey | Steps that run simultaneously |
| Notification | Purple | Automated notification or communication |

Click any node to open an edit drawer: change the label, owner role, description, or duration inline. Changes are saved to SQLite immediately.

---

### 5. Export — JSON and SOP Markdown

Two export formats available once the workflow is complete:

- **↓ JSON** — the full workflow graph as structured JSON. Use it to import into other tools, store in version control, or feed into downstream automation.
- **↓ SOP** — the LLM generates a professional Standard Operating Procedure in Markdown from the workflow graph and context. Includes purpose, scope, trigger, numbered procedure steps with owner roles, decision rules, and estimated duration. Ready to paste into Notion, Confluence, or a compliance pack.

---

### 6. Multi-Provider AI — Zero Lock-in

Works with three LLM providers, selected on the home screen:

| Provider | Model example | Cost |
|---|---|---|
| **Ollama** (local) | `mistral`, `llama3` | Free — runs on your machine |
| **Claude** | `claude-sonnet-4-6` | Paid |
| **OpenAI** | `gpt-4o` | Paid |

API keys stored only in browser `localStorage` — never sent to the NL2Flow server. The same key is used for all three agents and for SOP generation.

---

### 7. SQLite Persistence

Every workflow session is stored in a local SQLite database (`.workflow-db/workflow.db`):

- **Instances** — one row per workflow session with status, extracted context, and final graph
- **Checkpoints** — one row per agent per session with input, output, conversation history, human feedback, and retry count
- **Templates** — the 12 built-in templates, seeded on first startup

Sessions survive server restarts. You can return to a completed workflow, view its diagram, and re-export at any time.

---

## User Workflows

> **For engineers setting up the app:** see [README.md](README.md) for installation and startup instructions.

---

### Workflow 1 — Documenting a process from scratch
*Primary persona: Operations Manager / HR Lead*

1. Open NL2Flow at `http://localhost:3000`.
2. Select your AI provider and enter credentials if needed.
3. Type your process description in the text box. Be specific about who starts it, who approves it, and what happens when something is rejected. Example: *"We need a process for approving employee leave requests. The employee submits a request, their line manager approves it within 2 days, anything over 10 days goes to the HR Director, then HR updates the system and notifies the employee."*
4. Click **Build Workflow**.
5. The Context agent runs. Review the extracted fields in the checkpoint card — goal, trigger, domain, stakeholders, constraints. If anything is wrong, type a correction. Click **Approve** when it looks right.
6. The Knowledge agent presents 3 template matches. Click the one that feels closest to your process. Click **Use this pattern**.
7. The Orchestrator agent generates the diagram. Review the workflow graph on the right panel — check node labels, owner roles, and decision branches. Click **Looks good** to finalise.
8. The diagram is complete. Click **↓ SOP** to download a Markdown Standard Operating Procedure.

---

### Workflow 2 — Editing a generated workflow node
*Primary persona: Any*

1. After the orchestrator checkpoint is approved, the workflow diagram is visible on the right panel.
2. Click any node on the canvas.
3. An edit drawer opens on the right side of the diagram.
4. Change the label, owner role, description, or duration.
5. Click **Save Changes**. The node updates immediately in the canvas and in the database.
6. Export the updated workflow as JSON or SOP.

---

### Workflow 3 — Using an example to get started
*Primary persona: First-time user*

1. On the home screen, click one of the four example buttons: **Leave approval**, **Invoice approval**, **IT access request**, or **Feature request**.
2. The text box fills with a pre-written description.
3. Click **Build Workflow** to run the pipeline on the example.
4. Use the result as a reference for how to phrase your own process description.

---

### Workflow 4 — Requesting a change mid-pipeline
*Primary persona: Operations Manager*

1. After the Context agent runs, review the extracted stakeholders.
2. If a key role is missing, type it in the freeform input on the checkpoint card: *"Add a department head as a secondary approver for requests involving budget impact."*
3. Click **Send**. The context agent incorporates the feedback.
4. Continue through the Knowledge and Orchestrator agents as normal.
5. The generated diagram reflects the additional stakeholder.

---

## What's Not in v1

| Feature | Status |
|---|---|
| Python backend (FastAPI) for agent logic | **Next up** |
| LangGraph orchestration with proper StateGraph | Next up |
| Prompt files in Markdown (not embedded in code) | Next up |
| LangSmith tracing for every agent run | Roadmap |
| BPMN 2.0 export | Roadmap |
| Versioning — save multiple iterations of a workflow | Roadmap |
| Team collaboration — shared workflow library | Roadmap |
| Direct Notion / Confluence publish | Roadmap |
| Process simulation — estimate end-to-end duration | Roadmap |
| Import from existing Visio / Lucidchart diagrams | Roadmap |
| Natural language diff — "what changed between v1 and v2?" | Roadmap |
