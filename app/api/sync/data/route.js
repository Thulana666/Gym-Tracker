import { route } from '@/lib/api';
import { deleteSynced } from '@/lib/services/sync';

export const DELETE = route(async ({ user }) => deleteSynced(user._id));
