import { route } from '@/lib/api';
import { createDefaultProgram } from '@/lib/seed';

// Restores the default THULANA_666 programme (history is never touched).
export const POST = route(async ({ user }) => {
  const program = await createDefaultProgram(user._id);
  return { program: program.toObject() };
});
