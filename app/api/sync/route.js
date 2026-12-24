import { route } from '@/lib/api';
import { syncStatus, createSyncCode } from '@/lib/services/sync';

// The 666 Sync phone app: which phones are linked, and a code to link another.
export const GET = route(async ({ user }) => syncStatus(user._id));
export const POST = route(async ({ user }) => createSyncCode(user._id));
