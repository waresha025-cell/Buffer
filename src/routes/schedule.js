import { z } from 'zod';
import { schedulePost } from '../services/schedulerService.js';

const ScheduleBody = z.object({
  channelId: z.number().int().positive(),
  content: z.string().min(1),
  dueAt: z.string().datetime(),
});

export default async function scheduleRoutes(app) {
  app.post('/schedule', async (req, reply) => {
    const body = ScheduleBody.parse(req.body);
    const result = await schedulePost(body);
    if (!result.ok) reply.code(502);
    return result;
  });
}
