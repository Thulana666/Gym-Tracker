import { route } from '@/lib/api';
import { registrationOpen } from '@/lib/services/account';

export const GET = route(async () => ({ registrationOpen: await registrationOpen() }), { auth: false });
