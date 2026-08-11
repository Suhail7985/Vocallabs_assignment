# Architecture — Vocallabs Flow

Multi-tenant AI workflow automation on **Next.js → Nhost Auth → Hasura GraphQL → PostgreSQL**, with a server-side **WorkflowExecutor** behind Hasura Actions.

## Schema reasoning

Tables follow the tenancy tree: `organizations → org_members / workflows → steps & triggers → workflow_runs → step_runs`. Execution state is normalized into runs and step_runs so subscriptions can stream progress without coupling UI to in-memory workers. Supporting tables (`notifications`, `db_write_results`, `usage_events`, `webhook_logs`) isolate side effects and keep allowlisted writes out of arbitrary SQL.

## Layer 1 security (org + role)

Every user-facing select/insert/update/delete filter walks:

`resource → organization → org_members.user_id = X-Hasura-User-Id`

Role (`owner` | `editor` | `viewer`) is read from `org_members`, never from the browser. Viewers are read-only; editors/owners can mutate workflows; only owners manage membership.

## Layer 2 security (sensitive steps)

Restricted resources (`db_write`, `notify`, `webhook` triggers) use Hasura `check` expressions that require `role = owner`, or allow editors only when `type` is not restricted. Approval fields on `step_runs` have **no** user update permission; approval must go through the `approveStep` Action.

## Approval gate

When the executor hits `approval_gate`, it sets `step_runs.status = paused` and `workflow_runs.status = paused`, then stops. `approveStep` re-authenticates, verifies membership + role, verifies paused approval gate, writes `approved_by` / `approved_at`, resumes the executor, and continues subsequent steps.

## Quota

One reserved unit = one workflow execution. `try_reserve_quota` atomically increments `organizations.quota_used` only while `quota_used < quota_limit`. Completion records an idempotent `usage_events` row; failure releases the reservation once. Retries and approval resumes do not consume extra units.

## Subscriptions

Step and run status changes are committed to PostgreSQL first. The UI uses GraphQL subscriptions on `step_runs` / `workflow_runs`. Hasura row permissions ensure Org B cannot subscribe to Org A runs by guessing UUIDs—the subscription returns empty.

## Cross-org isolation

Actions derive identity from Hasura session variables, load the workflow/run from the database, then verify membership for that org. Direct GraphQL access is filtered through `org_members`. Guessing another org’s workflow, run, or step-run ID cannot bypass Layer 1 or Action checks.
