# Vercel Option B — deploy from repository root (not apps/web)

## Vercel project settings

1. Import GitHub repo
2. **Root Directory:** leave as **`.`** (repository root) — do NOT pick `apps` or `apps/web`
3. Vercel should read `/vercel.json` automatically
4. Leave **Output Directory** empty in the dashboard (Next.js manages this; do not set `apps/web/.next`)

## Expected build settings (from vercel.json)

| Setting | Value |
|---|---|
| Install Command | `npm install` |
| Build Command | `npm run build --workspace=web` |
| Framework | Next.js |
| Output Directory | *(empty / default)* |

## Environment variables (Vercel → Settings → Environment Variables)

```
NEXT_PUBLIC_NHOST_SUBDOMAIN=gnljtjxsuqjbqxunmyww
NEXT_PUBLIC_NHOST_REGION=ap-south-1
NEXT_PUBLIC_NHOST_GRAPHQL_URL=https://gnljtjxsuqjbqxunmyww.graphql.ap-south-1.nhost.run/v1
NEXT_PUBLIC_NHOST_AUTH_URL=https://gnljtjxsuqjbqxunmyww.auth.ap-south-1.nhost.run/v1
NEXT_PUBLIC_NHOST_FUNCTIONS_URL=https://gnljtjxsuqjbqxunmyww.functions.ap-south-1.nhost.run/v1
NEXT_PUBLIC_NHOST_STORAGE_URL=https://gnljtjxsuqjbqxunmyww.storage.ap-south-1.nhost.run/v1
NEXT_PUBLIC_APP_URL=https://YOUR-PROJECT.vercel.app

HASURA_GRAPHQL_ADMIN_SECRET=<your secret>
HASURA_GRAPHQL_ENDPOINT=https://gnljtjxsuqjbqxunmyww.graphql.ap-south-1.nhost.run/v1
LLM_PROVIDER=stub
LLM_API_KEY=
LLM_MODEL=llama-3.3-70b-versatile
```

After first deploy, update `NEXT_PUBLIC_APP_URL` to the real Vercel URL and redeploy.

## After deploy

1. **Nhost → Auth → Settings**
   - Client URL = `https://YOUR-PROJECT.vercel.app`
   - Add same URL to allowed redirects

2. **Register Hasura Actions** (optional — UI already calls `/api/actions/*` on Vercel):
   ```bash
   ACTION_BASE_URL=https://YOUR-PROJECT.vercel.app/api/actions node scripts/register-hasura-actions.mjs
   ```

3. Test login on the live URL

## Common failure: apps/web missing on GitHub

If the build says `Could not identify Next.js version` and `Failed to fetch one or more git submodules`, `apps/web` was committed as a nested git repo / submodule. It must be normal files in the monorepo (no `apps/web/.git`).
