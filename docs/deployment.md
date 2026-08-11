# Deployment

## Nhost (backend)

1. Create a project at https://nhost.io
2. Push this repository or run `nhost link` + `nhost deploy`
3. Apply migrations and metadata from `nhost/`
4. Deploy functions from `/functions`
5. Configure secrets in the Nhost dashboard:
   - `HASURA_GRAPHQL_ADMIN_SECRET`
   - `LLM_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL`
   - `SLACK_WEBHOOK_URL` (optional)
   - `NHOST_WEBHOOK_SECRET`
   - `ACTION_BASE_URL` → your functions base URL

## Vercel (frontend)

1. Import the GitHub repository
2. Set root or use `apps/web` as the project directory
3. Environment variables (all `NEXT_PUBLIC_*` from `.env.example`)
4. Deploy

After deploy, run `npx tsx scripts/seed-demo.ts` against the production Auth/GraphQL endpoints to create demo users.

## Live URLs

Fill in after you deploy:

- **Frontend:** `https://<your-vercel-app>.vercel.app`
- **Nhost GraphQL:** `https://<subdomain>.graphql.<region>.nhost.run/v1`
- **GitHub:** `https://github.com/<you>/Vocallabs_assignment`
