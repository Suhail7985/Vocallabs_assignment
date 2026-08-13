# Vercel deploy — monorepo (`apps/web`)

Next.js lives in `apps/web`. Vercel must use that folder as the project root, or it looks for `.next` in the wrong place.

## Required Vercel project settings

1. **Settings → General → Root Directory** → set to **`apps/web`** (not `.`)
2. **Output Directory** → leave **empty**
3. Framework → Next.js (auto)

`apps/web/vercel.json` then runs install/build from the monorepo root so `@vocallabs/workflow-engine` resolves.

| Setting | Value |
|---|---|
| Root Directory | `apps/web` |
| Install Command | `cd ../.. && npm install` |
| Build Command | `cd ../.. && npm run build --workspace=web` |
| Output Directory | *(empty)* |

After changing Root Directory, click **Redeploy**.

## Environment variables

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
LLM_PROVIDER=groq
LLM_API_KEY=<your key>
LLM_MODEL=llama-3.3-70b-versatile
LLM_TIMEOUT_MS=30000
```

## After deploy

1. **Nhost → Auth → Settings** — Client URL + allowed redirects = your Vercel URL  
2. Update `NEXT_PUBLIC_APP_URL` to the real URL and redeploy once  

## Common errors

| Error | Fix |
|---|---|
| `.next` was not found at `/vercel/path0/.next` | Set Root Directory to `apps/web` |
| Could not identify Next.js version / submodule | Ensure `apps/web` is real files in git (no nested `.git`) |
| Login network / redirect errors | Set Nhost Auth URLs to the Vercel domain |
