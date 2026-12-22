import { route } from '@/lib/api';
import { deleteInvite } from '@/lib/services/invites';

export const DELETE = route(async ({ user, params }) => deleteInvite(user._id, params.id));
