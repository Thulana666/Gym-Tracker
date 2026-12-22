import { route } from '@/lib/api';
import { registrationOpen } from '@/lib/services/account';
import { inviteWorks } from '@/lib/services/invites';
import User from '@/models/User';

/** Whether sign-up needs an invite and, when `?invite=` is sent, whether that code still works. */
export const GET = route(
  async ({ url }) => {
    const invite = url.searchParams.get('invite');
    const [open, accounts, works] = await Promise.all([registrationOpen(), User.estimatedDocumentCount(), invite ? inviteWorks(invite) : null]);
    return { registrationOpen: open, firstAccount: accounts === 0, ...(invite ? { inviteWorks: works } : {}) };
  },
  { auth: false }
);
