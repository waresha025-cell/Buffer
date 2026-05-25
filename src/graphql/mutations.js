// Mutations for the scheduler. We mainly need createPost (custom-scheduled).
// Reference: https://developers.buffer.com/examples/create-scheduled-post.html

export const CREATE_SCHEDULED_POST = /* GraphQL */ `
  mutation CreateScheduledPost(
    $organizationId: AccountId!
    $channelIds: [AccountId!]!
    $text: String!
    $dueAt: DateTime!
  ) {
    createPost(
      input: {
        organizationId: $organizationId
        channels: $channelIds
        content: { text: $text }
        schedulingType: customScheduled
        dueAt: $dueAt
      }
    ) {
      __typename
      ... on PostActionSuccess {
        post { id status dueAt }
      }
      ... on MutationError {
        message
      }
    }
  }
`;

export const DELETE_POST = /* GraphQL */ `
  mutation DeletePost($postId: PostId!) {
    deletePost(input: { postId: $postId }) {
      __typename
      ... on PostActionSuccess { post { id status } }
      ... on MutationError { message }
    }
  }
`;
