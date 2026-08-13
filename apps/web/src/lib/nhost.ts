import { NhostClient } from '@nhost/nhost-js';

const subdomain = process.env.NEXT_PUBLIC_NHOST_SUBDOMAIN || '';
const region = process.env.NEXT_PUBLIC_NHOST_REGION || '';

const graphqlUrl = process.env.NEXT_PUBLIC_NHOST_GRAPHQL_URL;
const authUrl = process.env.NEXT_PUBLIC_NHOST_AUTH_URL;
const functionsUrl = process.env.NEXT_PUBLIC_NHOST_FUNCTIONS_URL;
const storageUrl = process.env.NEXT_PUBLIC_NHOST_STORAGE_URL;

if (!graphqlUrl || !authUrl) {
  if (!subdomain || !region) {
    console.error(
      '[nhost] Missing NEXT_PUBLIC_NHOST_SUBDOMAIN/REGION or explicit AUTH/GRAPHQL URLs in apps/web/.env.local'
    );
  }
}

export const nhost =
  graphqlUrl && authUrl
    ? new NhostClient({
        authUrl,
        graphqlUrl,
        functionsUrl: functionsUrl || undefined,
        storageUrl:
          storageUrl ||
          graphqlUrl.replace('.graphql.', '.storage.').replace(/\/v1\/?$/, '/v1'),
      })
    : new NhostClient({
        subdomain: subdomain || 'local',
        region: region || undefined,
      });

export const nhostGraphqlUrl =
  graphqlUrl ||
  (subdomain && region
    ? `https://${subdomain}.graphql.${region}.nhost.run/v1`
    : '');
