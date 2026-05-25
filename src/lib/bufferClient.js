import { GraphQLClient } from 'graphql-request';
import { env } from '../config/env.js';

/**
 * Returns a GraphQL client bound to a specific Buffer account's token.
 * Each of your 7 accounts has its own client instance (created on demand).
 */
export function bufferClient(accessToken) {
  return new GraphQLClient(env.BUFFER_GRAPHQL_URL, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
  });
}
