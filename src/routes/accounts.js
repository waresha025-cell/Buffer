import { z } from 'zod';
import { addAccount, listAccounts } from '../services/accountService.js';

const AddAccountBody = z.object({
  label: z.string().min(1),
  accessToken: z.string().min(10),
  organizationId: z.string().min(1),
});

export default async function accountRoutes(app) {
  app.get('/accounts', async () => listAccounts());

  app.post('/accounts', async (req, reply) => {
    const body = AddAccountBody.parse(req.body);
    const acct = await addAccount(body);
    reply.code(201);
    return acct;
  });
}
