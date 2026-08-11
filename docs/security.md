# Security notes

## Threat model highlights

| Attack | Mitigation |
|---|---|
| Guess Org A workflow UUID as Org B | Hasura select filter via `org_members` returns null |
| Trigger Org A workflow as Org B | `triggerWorkflowRun` Action verifies membership server-side |
| Approve Org A step as Org B | `approveStep` Action verifies membership + role + paused gate |
| Subscribe to Org A run as Org B | Subscription filtered through `workflow_run.organization.org_members` |
| Editor creates `db_write` via GraphQL | Insert `check` requires owner OR non-restricted type |
| Editor creates webhook trigger | Insert `check` requires owner OR `type != webhook` |
| Client sets `approved_by` | No user update permission on `step_runs` |
| Double-run quota bypass | Atomic `UPDATE … WHERE quota_used < quota_limit` |
| Arbitrary SQL in db_write | Allowlisted operations + parameterized inserts only |
| Webhook abuse | Per-trigger shared secret required |
| Secret leakage | LLM/Slack/admin secrets are server-only env vars |

## Conditional semantics

- Operators: `equals`, `not_equals`, `contains`, `not_contains`, `greater_than`, `less_than`, `exists`
- Compared against previous step output (`text` field preferred)
- `on_true` / `on_false`: `next` continues; `skip` marks all later steps `skipped`
- No user-supplied JavaScript evaluation

## Quota semantics

- Unit: one workflow execution reservation
- Reserved before run starts; counted in `usage_events` on successful completion
- Released once on failure/cancel if never completed
- Approval resume / step retry: no additional quota
