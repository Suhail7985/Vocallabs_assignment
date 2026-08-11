# GraphQL Config & JWT claims notes for Nhost Auth

Nhost Auth JWTs include Hasura claims by default:

```json
{
  "https://hasura.io/jwt/claims": {
    "x-hasura-default-role": "user",
    "x-hasura-allowed-roles": ["user", "me"],
    "x-hasura-user-id": "<auth.users.id>"
  }
}
```

Application authorization never trusts a client-supplied role.
Org role (`owner` | `editor` | `viewer`) is always read from `org_members`.
