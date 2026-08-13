import { gql } from '@apollo/client';

export const GET_MY_MEMBERSHIPS = gql`
  query GetMyMemberships($userId: uuid!) {
    org_members(where: { user_id: { _eq: $userId } }, order_by: { created_at: asc }) {
      id
      role
      org_id
      organization {
        id
        name
        slug
        quota_limit
        quota_used
        usage_this_month {
          quota_limit
          quota_used
          quota_remaining
          completed_runs_this_month
        }
      }
    }
  }
`;

export const GET_WORKFLOWS = gql`
  query GetWorkflows($orgId: uuid!) {
    workflows(
      where: { org_id: { _eq: $orgId } }
      order_by: { created_at: desc }
    ) {
      id
      name
      description
      status
      created_at
      updated_at
      workflow_steps(order_by: { position: asc }) {
        id
        name
        type
        position
        config
      }
      workflow_triggers(order_by: { created_at: asc }) {
        id
        type
        enabled
        config
      }
      workflow_runs(limit: 1, order_by: { created_at: desc }) {
        id
        status
        started_at
        completed_at
        paused_at
        trigger_type
        error
      }
    }
  }
`;

export const GET_WORKFLOW = gql`
  query GetWorkflow($id: uuid!) {
    workflows_by_pk(id: $id) {
      id
      org_id
      name
      description
      status
      created_at
      updated_at
      workflow_steps(order_by: { position: asc }) {
        id
        name
        type
        position
        config
      }
      workflow_triggers(order_by: { created_at: asc }) {
        id
        type
        enabled
        config
      }
      workflow_runs(limit: 10, order_by: { created_at: desc }) {
        id
        status
        started_at
        completed_at
        paused_at
        trigger_type
        error
        created_at
      }
    }
  }
`;

export const GET_RUNS = gql`
  query GetRuns($orgId: uuid!) {
    workflow_runs(
      where: { org_id: { _eq: $orgId } }
      order_by: { created_at: desc }
      limit: 50
    ) {
      id
      status
      trigger_type
      started_at
      completed_at
      paused_at
      error
      created_at
      workflow {
        id
        name
      }
    }
  }
`;

export const GET_RUN = gql`
  query GetRun($id: uuid!) {
    workflow_runs_by_pk(id: $id) {
      id
      status
      trigger_type
      started_at
      completed_at
      paused_at
      error
      created_at
      workflow_id
      org_id
      workflow {
        id
        name
      }
      step_runs(order_by: { created_at: asc }) {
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
  }
`;
