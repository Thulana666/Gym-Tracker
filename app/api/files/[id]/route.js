import { route } from '@/lib/api';
import { imageResponse } from '@/lib/files';

export const GET = route(async ({ req, user, params }) => imageResponse(user._id, params.id, req));
