// Minimal GraphQL queries we'll hit on Buffer's API.
// Reference: https://developers.buffer.com/

export const ME_AND_CHANNELS = /* GraphQL */ `
  query MeAndChannels {
    currentUser {
      id
      organizations {
        id
        name
        channels {
          id
          service
          name
        }
      }
    }
  }
`;

export const LIST_POSTS = /* GraphQL */ `
  query ListPosts($organizationId: AccountId!) {
    posts(input: { organizationId: $organizationId }) {
      edges {
        node {
          id
          status
          dueAt
          channel { id service name }
        }
      }
    }
  }
`;
