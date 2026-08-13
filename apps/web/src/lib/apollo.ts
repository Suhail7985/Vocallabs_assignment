'use client';

import { ApolloClient, HttpLink, InMemoryCache, split } from '@apollo/client';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { getMainDefinition } from '@apollo/client/utilities';
import { setContext } from '@apollo/client/link/context';
import { createClient } from 'graphql-ws';
import { nhost, nhostGraphqlUrl } from './nhost';

const graphqlHttp = nhostGraphqlUrl;

export function createApolloClient() {
  if (!graphqlHttp) {
    console.error('[apollo] Missing GraphQL URL — check apps/web/.env.local');
  }

  const httpLink = new HttpLink({
    uri: graphqlHttp,
  });

  const authLink = setContext(async (_, { headers }) => {
    const token = nhost.auth.getAccessToken();
    return {
      headers: {
        ...headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
  });

  const wsLink =
    typeof window !== 'undefined' && graphqlHttp
      ? new GraphQLWsLink(
          createClient({
            url: graphqlHttp.replace(/^http/, 'ws'),
            connectionParams: () => {
              const token = nhost.auth.getAccessToken();
              return token
                ? { headers: { Authorization: `Bearer ${token}` } }
                : {};
            },
            retryAttempts: 5,
            shouldRetry: () => true,
          })
        )
      : null;

  const link =
    typeof window !== 'undefined' && wsLink
      ? split(
          ({ query }) => {
            const definition = getMainDefinition(query);
            return (
              definition.kind === 'OperationDefinition' &&
              definition.operation === 'subscription'
            );
          },
          wsLink,
          authLink.concat(httpLink)
        )
      : authLink.concat(httpLink);

  return new ApolloClient({
    link,
    cache: new InMemoryCache(),
    defaultOptions: {
      watchQuery: { fetchPolicy: 'cache-and-network' },
      query: { fetchPolicy: 'network-only' },
    },
  });
}
