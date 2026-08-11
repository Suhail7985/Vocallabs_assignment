# Vocallabs Flow

Multi-tenant AI workflow builder — a production-minded take-home system similar to a simplified n8n, focused on **secure tenancy**, **approval gates**, **live GraphQL subscriptions**, and **real step execution** (LLM, HTTP, conditional, DB write).

## Overview

Users belong to organizations with roles (`owner`, `editor`, `viewer`). Organizations own workflows composed of ordered steps and triggers. Executions persist as `workflow_runs` + `step_runs`, stream live over subscriptions, can pause for human approval, and enforce monthly quotas atomically.

## Architecture

```text
Next.js (React/TS/Tailwind)
        │ GraphQL + Auth
        ▼
Nhost Auth ──► Hasura (permissions + Actions + Event Triggers)
                    │
                    ├── PostgreSQL
                    └── Serverless functions
                           └── WorkflowExecutor (LLM/HTTP/DB/Notify/Conditional/Approval)
```

See [docs/architecture.md](docs/architecture.md) for the one-page write-up.

## Features

- Multi-tenant isolation via `org_members`
- Role-based UI + **server-enforced** Hasura permissions
- Layer 2 restrictions: editors cannot create `db_write` / `notify` / `webhook`
- Manual + webhook triggers
- Steps: `llm_call`, `http_request`, `conditional_branch`, `approval_gate`, `db_write`, `notify`
- Approval Action (`approveStep`) with pause/resume
- Atomic monthly quota
- GraphQL subscriptions for live step progress
- Hasura Event Trigger delivery for notifications
- Seeded Org A / Org B demo data

## Repository layout

```text
apps/web                 Next.js frontend
backend/workflow-engine  Shared executor + authz + quota
functions/               Nhost functions (Actions + events)
nhost/migrations         PostgreSQL migrations
nhost/metadata           Hasura metadata (committed)
docs/                    Architecture, security, demo
tests/                   Unit + security checklist
scripts/seed-demo.ts     Demo user/membership seeder
```

## Local setup

### 1. Prerequisites

- Node.js 20+
- Docker (for Nhost local)
- Nhost CLI: `npm i -g nhost` (or use Nhost Cloud)

### 2. Install

```bash
npm install
```

### 3. Environment

```bash
cp .env.example .env.local
# also copy relevant keys into apps/web/.env.local for Next.js
```

Set at minimum:

- `NEXT_PUBLIC_NHOST_SUBDOMAIN` / `NEXT_PUBLIC_NHOST_REGION` **or** explicit GraphQL/Auth URLs
- `HASURA_GRAPHQL_ADMIN_SECRET` (server only)
- `LLM_PROVIDER` + `LLM_API_KEY` (or leave empty for stub LLM mode)

### 4. Start Nhost

```bash
cd nhost
nhost up
```

Migrations under `nhost/migrations` and metadata under `nhost/metadata` are applied by the CLI.

### 5. Seed demo users

```bash
npx tsx scripts/seed-demo.ts
```

### 6. Run the web app

```bash
npm run dev
```

Open http://localhost:3000

## Environment variables

| Variable | Client? | Purpose |
|---|---|---|
| `NEXT_PUBLIC_NHOST_SUBDOMAIN` | yes | Nhost project subdomain |
| `NEXT_PUBLIC_NHOST_REGION` | yes | Nhost region |
| `NEXT_PUBLIC_NHOST_GRAPHQL_URL` | yes | Override GraphQL HTTP endpoint |
| `NEXT_PUBLIC_NHOST_AUTH_URL` | yes | Override Auth endpoint |
| `NEXT_PUBLIC_NHOST_FUNCTIONS_URL` | yes | Functions base URL (webhook docs) |
| `NEXT_PUBLIC_APP_URL` | yes | App origin |
| `HASURA_GRAPHQL_ENDPOINT` | no | Admin GraphQL for executor |
| `HASURA_GRAPHQL_ADMIN_SECRET` | no | Admin secret |
| `LLM_PROVIDER` | no | `groq` \| `gemini` \| `openrouter` \| `stub` |
| `LLM_API_KEY` | no | Provider API key |
| `LLM_MODEL` | no | Model override |
| `LLM_TIMEOUT_MS` | no | LLM timeout |
| `SLACK_WEBHOOK_URL` | no | Notify delivery |
| `NHOST_WEBHOOK_SECRET` | no | Event trigger shared secret |
| `ACTION_BASE_URL` | no | Hasura Action handler base |
| `DEMO_PASSWORD` | no | Seed script password |

## Database migrations

Ordered under `nhost/migrations/default/`:

1. `…0001_init_schema` — tables, FKs, indexes, checks
2. `…0002_functions_and_views` — quota helpers + usage view
3. `…0003_seed_demo` — Org A/B + demo workflow skeleton

## Hasura metadata

Committed in `nhost/metadata`:

- Table tracking + relationships
- Row permissions (Layer 1 + Layer 2 checks)
- Actions: `triggerWorkflowRun`, `approveStep`, `webhookTrigger`
- Event trigger: `deliver_notification` on `notifications` insert
- Tracked SQL functions for quota

Apply via `nhost up` / `nhost deploy` or Hasura CLI metadata apply.

## Authentication

Nhost email/password Auth. JWT Hasura claims provide `X-Hasura-User-Id`. Application roles come from `org_members`.

## Running tests

```bash
npm run test
```

Unit tests cover authorization helpers, conditional branching, templates, and retries. Manual/cross-org checklist: `tests/security/cross-org-checklist.ts` and [docs/demo.md](docs/demo.md).

## Deployment

### Backend (Nhost Cloud)

1. Create a Nhost project
2. Connect this repo / push migrations + metadata
3. Set secrets: admin secret, `LLM_API_KEY`, `SLACK_WEBHOOK_URL`, `NHOST_WEBHOOK_SECRET`, `ACTION_BASE_URL`
4. Deploy functions from `/functions`

### Frontend (Vercel)

1. Import `apps/web` (or root with workspace build)
2. Set `NEXT_PUBLIC_*` to the Nhost project URLs
3. Deploy

`vercel.json` is included for the web app.

### Production checklist

See the assignment checklist in the prompt — verify auth, CRUD, manual + webhook runs, approval pause/resume, subscriptions, quota, viewer/editor restrictions, and cross-org UUID guessing.

## LLM

Default provider: **Groq**. If `LLM_API_KEY` is unset, the executor uses a documented **stub mode** (artificial delay + `APPROVED` text) so local demos still exercise the pipeline. Production should set a real key.

## Webhook

Owners can attach a webhook trigger with a per-workflow secret. POST to the `webhookTrigger` function with `workflow_id` + secret. Invalid secrets are rejected; runs are org-scoped via the workflow row.

## Final demo

Follow [docs/demo.md](docs/demo.md) exactly for the reviewer walkthrough.

## Known limitations

- **Live production URLs** require your Nhost Cloud + Vercel accounts. The repo includes full migrations, Hasura metadata, functions, frontend, and `docs/deployment.md` — deploy with your credentials to get the public URL.
- Scheduled / database-event triggers are schema-supported; the implemented second trigger for the demo is **webhook**.
- Notify delivery requires `SLACK_WEBHOOK_URL`; otherwise the event handler logs and marks delivery accordingly.
- Step reorder uses pairwise position swaps (correct, not drag-and-drop).
- Without `LLM_API_KEY`, LLM steps run in documented stub mode (still exercises pause/resume/subscriptions).

## License

Proprietary assignment submission.
