/**
 * Apply Hasura relationships + permissions to Nhost cloud.
 * Usage: node scripts/apply-hasura-metadata.mjs
 * Reads HASURA_GRAPHQL_ADMIN_SECRET from .env
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

function loadEnv() {
  const envPath = path.join(root, '.env');
  const text = fs.readFileSync(envPath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    const v = line.slice(i + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnv();

const ADMIN = process.env.HASURA_GRAPHQL_ADMIN_SECRET;
const META =
  'https://gnljtjxsuqjbqxunmyww.hasura.ap-south-1.nhost.run/v1/metadata';

if (!ADMIN || ADMIN.includes('PASTE_')) {
  throw new Error('Set HASURA_GRAPHQL_ADMIN_SECRET in .env');
}

async function meta(body) {
  const res = await fetch(META, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': ADMIN,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const msg = JSON.stringify(json);
    if (msg.includes('already exists')) return { ok: true, exists: true };
    throw new Error(msg);
  }
  return json;
}

const T = (name) => ({ schema: 'public', name });

async function main() {
  const rels = [
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('org_members'),
        name: 'organization',
        using: { foreign_key_constraint_on: 'org_id' },
      },
    },
    {
      type: 'pg_create_array_relationship',
      args: {
        source: 'default',
        table: T('organizations'),
        name: 'org_members',
        using: {
          foreign_key_constraint_on: {
            table: T('org_members'),
            column: 'org_id',
          },
        },
      },
    },
    {
      type: 'pg_create_array_relationship',
      args: {
        source: 'default',
        table: T('organizations'),
        name: 'workflows',
        using: {
          foreign_key_constraint_on: {
            table: T('workflows'),
            column: 'org_id',
          },
        },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('organizations'),
        name: 'usage_this_month',
        using: {
          manual_configuration: {
            remote_table: T('organization_usage_this_month'),
            column_mapping: { id: 'organization_id' },
          },
        },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('organization_usage_this_month'),
        name: 'organization',
        using: {
          manual_configuration: {
            remote_table: T('organizations'),
            column_mapping: { organization_id: 'id' },
          },
        },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('workflows'),
        name: 'organization',
        using: { foreign_key_constraint_on: 'org_id' },
      },
    },
    {
      type: 'pg_create_array_relationship',
      args: {
        source: 'default',
        table: T('workflows'),
        name: 'workflow_steps',
        using: {
          foreign_key_constraint_on: {
            table: T('workflow_steps'),
            column: 'workflow_id',
          },
        },
      },
    },
    {
      type: 'pg_create_array_relationship',
      args: {
        source: 'default',
        table: T('workflows'),
        name: 'workflow_triggers',
        using: {
          foreign_key_constraint_on: {
            table: T('workflow_triggers'),
            column: 'workflow_id',
          },
        },
      },
    },
    {
      type: 'pg_create_array_relationship',
      args: {
        source: 'default',
        table: T('workflows'),
        name: 'workflow_runs',
        using: {
          foreign_key_constraint_on: {
            table: T('workflow_runs'),
            column: 'workflow_id',
          },
        },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('workflow_steps'),
        name: 'workflow',
        using: { foreign_key_constraint_on: 'workflow_id' },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('workflow_triggers'),
        name: 'workflow',
        using: { foreign_key_constraint_on: 'workflow_id' },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('workflow_runs'),
        name: 'workflow',
        using: { foreign_key_constraint_on: 'workflow_id' },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('workflow_runs'),
        name: 'organization',
        using: { foreign_key_constraint_on: 'org_id' },
      },
    },
    {
      type: 'pg_create_array_relationship',
      args: {
        source: 'default',
        table: T('workflow_runs'),
        name: 'step_runs',
        using: {
          foreign_key_constraint_on: {
            table: T('step_runs'),
            column: 'workflow_run_id',
          },
        },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('step_runs'),
        name: 'workflow_run',
        using: { foreign_key_constraint_on: 'workflow_run_id' },
      },
    },
    {
      type: 'pg_create_object_relationship',
      args: {
        source: 'default',
        table: T('step_runs'),
        name: 'workflow_step',
        using: { foreign_key_constraint_on: 'workflow_step_id' },
      },
    },
  ];

  for (const r of rels) {
    try {
      await meta(r);
      console.log('rel', r.args.name, 'ok');
    } catch (e) {
      const msg = String(e.message || e);
      if (msg.includes('already exists')) console.log('rel', r.args.name, 'exists');
      else console.error('rel', r.args.name, msg.slice(0, 200));
    }
  }

  const memberFilter = {
    org_members: { user_id: { _eq: 'X-Hasura-User-Id' } },
  };
  const viaOrgMembers = {
    organization: { org_members: { user_id: { _eq: 'X-Hasura-User-Id' } } },
  };
  const viaWorkflowOrg = {
    workflow: {
      organization: { org_members: { user_id: { _eq: 'X-Hasura-User-Id' } } },
    },
  };
  const viaRunOrg = {
    organization: { org_members: { user_id: { _eq: 'X-Hasura-User-Id' } } },
  };
  const viaStepRunOrg = {
    workflow_run: {
      organization: { org_members: { user_id: { _eq: 'X-Hasura-User-Id' } } },
    },
  };

  const ownerEditor = {
    organization: {
      org_members: {
        _and: [
          { user_id: { _eq: 'X-Hasura-User-Id' } },
          { role: { _in: ['owner', 'editor'] } },
        ],
      },
    },
  };

  const perms = [
    // organizations select
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('organizations'),
        role: 'user',
        permission: {
          columns: [
            'id',
            'name',
            'slug',
            'quota_limit',
            'quota_used',
            'quota_period_start',
            'created_at',
            'updated_at',
          ],
          filter: memberFilter,
          allow_aggregations: true,
        },
      },
    },
    // org_members select
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('org_members'),
        role: 'user',
        permission: {
          columns: ['id', 'org_id', 'user_id', 'role', 'created_at', 'updated_at'],
          filter: {
            _or: [
              { user_id: { _eq: 'X-Hasura-User-Id' } },
              {
                organization: {
                  org_members: {
                    _and: [
                      { user_id: { _eq: 'X-Hasura-User-Id' } },
                      { role: { _eq: 'owner' } },
                    ],
                  },
                },
              },
            ],
          },
        },
      },
    },
    // usage view select
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('organization_usage_this_month'),
        role: 'user',
        permission: {
          columns: [
            'organization_id',
            'quota_limit',
            'quota_used',
            'quota_period_start',
            'quota_remaining',
            'completed_runs_this_month',
          ],
          filter: viaOrgMembers,
        },
      },
    },
    // workflows
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('workflows'),
        role: 'user',
        permission: {
          columns: [
            'id',
            'org_id',
            'name',
            'description',
            'status',
            'created_by',
            'created_at',
            'updated_at',
          ],
          filter: viaOrgMembers,
        },
      },
    },
    {
      type: 'pg_create_insert_permission',
      args: {
        source: 'default',
        table: T('workflows'),
        role: 'user',
        permission: {
          check: ownerEditor,
          columns: ['org_id', 'name', 'description', 'status', 'created_by'],
          set: { created_by: 'x-hasura-user-id' },
        },
      },
    },
    {
      type: 'pg_create_update_permission',
      args: {
        source: 'default',
        table: T('workflows'),
        role: 'user',
        permission: {
          columns: ['name', 'description', 'status'],
          filter: ownerEditor,
          check: ownerEditor,
        },
      },
    },
    // workflow_steps
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('workflow_steps'),
        role: 'user',
        permission: {
          columns: [
            'id',
            'workflow_id',
            'position',
            'name',
            'type',
            'config',
            'created_at',
            'updated_at',
          ],
          filter: viaWorkflowOrg,
        },
      },
    },
    {
      type: 'pg_create_insert_permission',
      args: {
        source: 'default',
        table: T('workflow_steps'),
        role: 'user',
        permission: {
          check: {
            _or: [
              {
                workflow: {
                  organization: {
                    org_members: {
                      _and: [
                        { user_id: { _eq: 'X-Hasura-User-Id' } },
                        { role: { _eq: 'owner' } },
                      ],
                    },
                  },
                },
              },
              {
                _and: [
                  { type: { _nin: ['db_write', 'notify'] } },
                  {
                    workflow: {
                      organization: {
                        org_members: {
                          _and: [
                            { user_id: { _eq: 'X-Hasura-User-Id' } },
                            { role: { _eq: 'editor' } },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            ],
          },
          columns: ['workflow_id', 'position', 'name', 'type', 'config'],
        },
      },
    },
    {
      type: 'pg_create_update_permission',
      args: {
        source: 'default',
        table: T('workflow_steps'),
        role: 'user',
        permission: {
          columns: ['position', 'name', 'type', 'config'],
          filter: {
            workflow: {
              organization: {
                org_members: {
                  _and: [
                    { user_id: { _eq: 'X-Hasura-User-Id' } },
                    { role: { _in: ['owner', 'editor'] } },
                  ],
                },
              },
            },
          },
          check: {
            _or: [
              {
                workflow: {
                  organization: {
                    org_members: {
                      _and: [
                        { user_id: { _eq: 'X-Hasura-User-Id' } },
                        { role: { _eq: 'owner' } },
                      ],
                    },
                  },
                },
              },
              {
                _and: [
                  { type: { _nin: ['db_write', 'notify'] } },
                  {
                    workflow: {
                      organization: {
                        org_members: {
                          _and: [
                            { user_id: { _eq: 'X-Hasura-User-Id' } },
                            { role: { _eq: 'editor' } },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            ],
          },
        },
      },
    },
    {
      type: 'pg_create_delete_permission',
      args: {
        source: 'default',
        table: T('workflow_steps'),
        role: 'user',
        permission: {
          filter: {
            workflow: {
              organization: {
                org_members: {
                  _and: [
                    { user_id: { _eq: 'X-Hasura-User-Id' } },
                    { role: { _in: ['owner', 'editor'] } },
                  ],
                },
              },
            },
          },
        },
      },
    },
    // triggers
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('workflow_triggers'),
        role: 'user',
        permission: {
          columns: [
            'id',
            'workflow_id',
            'type',
            'config',
            'enabled',
            'created_at',
            'updated_at',
          ],
          filter: viaWorkflowOrg,
        },
      },
    },
    {
      type: 'pg_create_insert_permission',
      args: {
        source: 'default',
        table: T('workflow_triggers'),
        role: 'user',
        permission: {
          check: {
            _or: [
              {
                workflow: {
                  organization: {
                    org_members: {
                      _and: [
                        { user_id: { _eq: 'X-Hasura-User-Id' } },
                        { role: { _eq: 'owner' } },
                      ],
                    },
                  },
                },
              },
              {
                _and: [
                  { type: { _neq: 'webhook' } },
                  {
                    workflow: {
                      organization: {
                        org_members: {
                          _and: [
                            { user_id: { _eq: 'X-Hasura-User-Id' } },
                            { role: { _eq: 'editor' } },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            ],
          },
          columns: ['workflow_id', 'type', 'config', 'enabled'],
        },
      },
    },
    {
      type: 'pg_create_update_permission',
      args: {
        source: 'default',
        table: T('workflow_triggers'),
        role: 'user',
        permission: {
          columns: ['type', 'config', 'enabled'],
          filter: {
            workflow: {
              organization: {
                org_members: {
                  _and: [
                    { user_id: { _eq: 'X-Hasura-User-Id' } },
                    { role: { _in: ['owner', 'editor'] } },
                  ],
                },
              },
            },
          },
          check: {
            _or: [
              {
                workflow: {
                  organization: {
                    org_members: {
                      _and: [
                        { user_id: { _eq: 'X-Hasura-User-Id' } },
                        { role: { _eq: 'owner' } },
                      ],
                    },
                  },
                },
              },
              {
                _and: [
                  { type: { _neq: 'webhook' } },
                  {
                    workflow: {
                      organization: {
                        org_members: {
                          _and: [
                            { user_id: { _eq: 'X-Hasura-User-Id' } },
                            { role: { _eq: 'editor' } },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            ],
          },
        },
      },
    },
    {
      type: 'pg_create_delete_permission',
      args: {
        source: 'default',
        table: T('workflow_triggers'),
        role: 'user',
        permission: {
          filter: {
            workflow: {
              organization: {
                org_members: {
                  _and: [
                    { user_id: { _eq: 'X-Hasura-User-Id' } },
                    { role: { _in: ['owner', 'editor'] } },
                  ],
                },
              },
            },
          },
        },
      },
    },
    // runs / step_runs select only
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('workflow_runs'),
        role: 'user',
        permission: {
          columns: [
            'id',
            'workflow_id',
            'org_id',
            'trigger_type',
            'status',
            'started_at',
            'completed_at',
            'paused_at',
            'error',
            'created_by',
            'quota_counted',
            'created_at',
            'updated_at',
          ],
          filter: viaRunOrg,
        },
      },
    },
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('step_runs'),
        role: 'user',
        permission: {
          columns: [
            'id',
            'workflow_run_id',
            'workflow_step_id',
            'status',
            'input',
            'output',
            'error',
            'attempt_count',
            'approved_by',
            'approved_at',
            'started_at',
            'completed_at',
            'created_at',
            'updated_at',
          ],
          filter: viaStepRunOrg,
        },
      },
    },
    {
      type: 'pg_create_select_permission',
      args: {
        source: 'default',
        table: T('db_write_results'),
        role: 'user',
        permission: {
          columns: [
            'id',
            'org_id',
            'workflow_run_id',
            'step_run_id',
            'operation',
            'payload',
            'created_at',
          ],
          filter: viaRunOrg,
        },
      },
    },
  ];

  for (const p of perms) {
    const label = `${p.type} ${p.args.table.name}`;
    try {
      await meta(p);
      console.log(label, 'ok');
    } catch (e) {
      const msg = String(e.message || e);
      if (msg.includes('already exists')) console.log(label, 'exists');
      else console.error(label, msg.slice(0, 300));
    }
  }

  console.log('Metadata apply finished');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
