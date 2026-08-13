import { gql } from '@apollo/client';

export const CREATE_WORKFLOW = gql`
  mutation CreateWorkflow(
    $orgId: uuid!
    $name: String!
    $description: String!
    $status: String!
  ) {
    insert_workflows_one(
      object: {
        org_id: $orgId
        name: $name
        description: $description
        status: $status
      }
    ) {
      id
    }
  }
`;

export const UPDATE_WORKFLOW = gql`
  mutation UpdateWorkflow(
    $id: uuid!
    $name: String!
    $description: String!
    $status: String!
  ) {
    update_workflows_by_pk(
      pk_columns: { id: $id }
      _set: { name: $name, description: $description, status: $status }
    ) {
      id
    }
  }
`;

export const INSERT_STEP = gql`
  mutation InsertStep(
    $workflowId: uuid!
    $position: Int!
    $name: String!
    $type: String!
    $config: jsonb!
  ) {
    insert_workflow_steps_one(
      object: {
        workflow_id: $workflowId
        position: $position
        name: $name
        type: $type
        config: $config
      }
    ) {
      id
    }
  }
`;

export const UPDATE_STEP = gql`
  mutation UpdateStep(
    $id: uuid!
    $name: String!
    $type: String!
    $position: Int!
    $config: jsonb!
  ) {
    update_workflow_steps_by_pk(
      pk_columns: { id: $id }
      _set: { name: $name, type: $type, position: $position, config: $config }
    ) {
      id
    }
  }
`;

export const DELETE_STEP = gql`
  mutation DeleteStep($id: uuid!) {
    delete_workflow_steps_by_pk(id: $id) {
      id
    }
  }
`;

export const INSERT_TRIGGER = gql`
  mutation InsertTrigger(
    $workflowId: uuid!
    $type: String!
    $config: jsonb!
    $enabled: Boolean!
  ) {
    insert_workflow_triggers_one(
      object: {
        workflow_id: $workflowId
        type: $type
        config: $config
        enabled: $enabled
      }
    ) {
      id
    }
  }
`;

export const UPDATE_TRIGGER = gql`
  mutation UpdateTrigger(
    $id: uuid!
    $type: String!
    $config: jsonb!
    $enabled: Boolean!
  ) {
    update_workflow_triggers_by_pk(
      pk_columns: { id: $id }
      _set: { type: $type, config: $config, enabled: $enabled }
    ) {
      id
    }
  }
`;

export const DELETE_TRIGGER = gql`
  mutation DeleteTrigger($id: uuid!) {
    delete_workflow_triggers_by_pk(id: $id) {
      id
    }
  }
`;

export const TRIGGER_WORKFLOW_RUN = gql`
  mutation TriggerWorkflowRun($workflowId: uuid!, $input: jsonb) {
    triggerWorkflowRun(workflow_id: $workflowId, input: $input) {
      run_id
      status
    }
  }
`;

export const APPROVE_STEP = gql`
  mutation ApproveStep($stepRunId: uuid!) {
    approveStep(step_run_id: $stepRunId) {
      run_id
      status
    }
  }
`;
