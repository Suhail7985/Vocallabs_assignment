import { gql } from '@apollo/client';

export const WORKFLOW_RUN_PROGRESS = gql`
  subscription WorkflowRunProgress($runId: uuid!) {
    step_runs(
      where: { workflow_run_id: { _eq: $runId } }
      order_by: { created_at: asc }
    ) {
      id
      workflow_step_id
      status
      input
      output
      error
      attempt_count
      approved_by
      approved_at
      started_at
      completed_at
      workflow_step {
        id
        name
        type
        position
      }
    }
  }
`;

export const WORKFLOW_RUN_STATUS = gql`
  subscription WorkflowRunStatus($runId: uuid!) {
    workflow_runs_by_pk(id: $runId) {
      id
      status
      started_at
      completed_at
      paused_at
      error
      trigger_type
    }
  }
`;
