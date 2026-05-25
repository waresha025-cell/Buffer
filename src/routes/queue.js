import { listQueue } from '../services/schedulerService.js';

export default async function queueRoutes(app) {
  app.get('/queue', async () => listQueue());
}
