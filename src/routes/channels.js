import { listChannels, syncChannelsForAccount } from '../services/channelService.js';

export default async function channelRoutes(app) {
  app.get('/channels', async () => listChannels());

  app.post('/channels/sync/:accountId', async (req) => {
    const accountId = Number(req.params.accountId);
    return syncChannelsForAccount(accountId);
  });
}
