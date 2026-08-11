/**
 * Cross-org / IDOR security checklist (manual + optional automation).
 *
 * Run against a live Nhost/Hasura environment after seeding Org A and Org B users.
 *
 * Expected outcomes are DENY / empty for every Org B attempt against Org A IDs.
 */

export const CROSS_ORG_TESTS = [
  {
    name: 'Org B cannot query Org A workflow by PK',
    as: 'org-b-owner',
    operation: 'query { workflows_by_pk(id: "<ORG_A_WORKFLOW_ID>") { id } }',
    expect: 'null',
  },
  {
    name: 'Org B cannot trigger Org A workflow',
    as: 'org-b-owner',
    operation: 'mutation { triggerWorkflowRun(workflow_id: "<ORG_A_WORKFLOW_ID>") { run_id } }',
    expect: 'DENIED / FORBIDDEN / WORKFLOW_NOT_FOUND',
  },
  {
    name: 'Org B cannot approve Org A paused step',
    as: 'org-b-owner',
    operation: 'mutation { approveStep(step_run_id: "<ORG_A_STEP_RUN_ID>") { run_id } }',
    expect: 'DENIED / ORG_ACCESS_DENIED',
  },
  {
    name: 'Org B cannot subscribe to Org A step_runs',
    as: 'org-b-owner',
    operation:
      'subscription { step_runs(where: { workflow_run_id: { _eq: "<ORG_A_RUN_ID>" } }) { id } }',
    expect: 'empty array',
  },
  {
    name: 'Editor cannot insert db_write step',
    as: 'org-a-editor',
    operation:
      'mutation { insert_workflow_steps_one(object: { workflow_id: "...", position: 99, name: "x", type: "db_write", config: {} }) { id } }',
    expect: 'permission error',
  },
  {
    name: 'Editor cannot insert webhook trigger',
    as: 'org-a-editor',
    operation:
      'mutation { insert_workflow_triggers_one(object: { workflow_id: "...", type: "webhook", config: { secret: "abcdefgh" }, enabled: true }) { id } }',
    expect: 'permission error',
  },
  {
    name: 'Viewer cannot trigger workflow',
    as: 'org-a-viewer',
    operation: 'mutation { triggerWorkflowRun(workflow_id: "...") { run_id } }',
    expect: 'FORBIDDEN',
  },
  {
    name: 'User cannot update approved_by via GraphQL',
    as: 'org-a-owner',
    operation:
      'mutation { update_step_runs_by_pk(pk_columns: { id: "..." }, _set: { approved_by: "..." }) { id } }',
    expect: 'no update permission / mutation not available',
  },
] as const;
