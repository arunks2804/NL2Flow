# NL2Flow

Convert natural language process descriptions into structured, visual workflow diagrams using a multi-agent AI pipeline.

Describe any business process in plain English — leave approval, invoice processing, IT access requests — and NL2Flow's three-agent system extracts intent, matches against built-in process templates, and generates an interactive workflow diagram with SOP export.

See [PRODUCT.md](PRODUCT.md) for the full product specification.

## Quick Start

### Prerequisites
- Node.js 18+
- One of: [Ollama](https://ollama.ai) running locally, an Anthropic API key, or an OpenAI API key

### Install

```bash
git clone https://github.com/arunks2804/NL2Flow.git
cd NL2Flow
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Configure AI Provider

Select your provider on the home screen:

| Provider | Model example | API Key |
|---|---|---|
| Ollama | `mistral` | None (runs locally) |
| Claude | `claude-sonnet-4-6` | Anthropic API key |
| OpenAI | `gpt-4o` | OpenAI API key |

API keys are stored in `localStorage` only — never sent to any server other than the provider's own API.

## How It Works

Three agents run in sequence, each requiring your approval before the next begins:

1. **Context Agent** — Extracts goal, trigger, domain, stakeholders, constraints, and edge cases from your description. Asks follow-up questions if anything is unclear.
2. **Knowledge Agent** — Scores 12 built-in workflow templates against your context and presents the top matches.
3. **Orchestrator Agent** — Uses the best-matching template as a starting point and generates a customised workflow graph using the LLM.

```
User Description → Context → Knowledge → Orchestrator → Interactive Diagram
                       ↑          ↑             ↑
                  Human approval at each checkpoint
```

## Project Structure

```
NL2Flow/
├── agents/
│   ├── context-agent.ts       # Extracts structured context from description
│   ├── knowledge-agent.ts     # Scores and matches workflow templates
│   └── orchestrator.ts        # Plans and generates the workflow graph
├── app/
│   ├── api/workflow/          # Next.js API routes
│   ├── page.tsx               # Home / input page
│   └── workflow/[id]/page.tsx # Session page (agent thread + diagram)
├── components/
│   ├── CheckpointCard.tsx     # Per-agent approval UI
│   └── WorkflowGraph.tsx      # React Flow diagram with dagre layout
├── db/
│   ├── client.ts              # SQLite wrapper (better-sqlite3)
│   └── seeds.ts               # 12 workflow templates
├── lib/
│   ├── models.ts              # Multi-provider LLM client
│   └── db-init.ts             # Seed runner
└── types/index.ts             # Shared TypeScript types
```

## Tech Stack

- **Framework** — Next.js 14 (App Router)
- **Database** — SQLite via better-sqlite3
- **Diagram** — React Flow + dagre layout
- **Validation** — Zod
- **AI** — Ollama / Anthropic Claude / OpenAI (configurable at runtime)

## License

MIT © Arun Srinivas
