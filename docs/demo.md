# Demo walkthrough

## Prerequisites

1. Nhost project with migrations + metadata applied
2. Environment variables set (see `.env.example`)
3. Demo users seeded (`npx tsx scripts/seed-demo.ts`)
4. Frontend deployed or running locally (`npm run dev`)

## Demo credentials (local only)

| Email | Org | Role |
|---|---|---|
| owner-a@demo.local | Org A | owner |
| editor-a@demo.local | Org A | editor |
| viewer-a@demo.local | Org A | viewer |
| owner-b@demo.local | Org B | owner |
| editor-b@demo.local | Org B | editor |
| viewer-b@demo.local | Org B | viewer |

Password: value of `DEMO_PASSWORD` (default `ChangeMe123!`)

## Scenario A — Org A manual run + approval

1. Sign in as `owner-a@demo.local`
2. Confirm organization **Organization A** and role **owner**
3. Open **AI Content Analyzer** (or create via Workflows → Create with demo seed)
4. Verify steps: LLM → HTTP → Conditional → Approval → DB Write
5. Click **Run Workflow**
6. Live run page updates without refresh:
   - LLM running → completed
   - HTTP running → completed
   - Conditional running → completed
   - Approval paused (**PAUSED — AWAITING APPROVAL**)
7. Click **Approve**
8. Observe DB Write running → completed, workflow **completed**

## Scenario B — Webhook trigger (no Run button)

```bash
curl -X POST "$NEXT_PUBLIC_NHOST_FUNCTIONS_URL/webhookTrigger" \
  -H "content-type: application/json" \
  -H "x-webhook-secret: <secret-from-trigger-config>" \
  -d '{"workflow_id":"<workflow-uuid>","secret":"<same-secret>","input":{"text":"Webhook content"}}'
```

A new run appears under Runs / workflow recent runs.

## Scenario C — Cross-org isolation

1. Copy an Org A workflow ID and a paused step_run ID
2. Sign in as `owner-b@demo.local`
3. Org A workflows are not listed
4. Open `/workflows/<org-a-id>` → not found / empty
5. Attempt `triggerWorkflowRun` / `approveStep` with Org A IDs → denied
6. Subscribe to Org A `run_id` → empty step_runs
