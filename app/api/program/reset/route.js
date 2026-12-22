import { route } from '@/lib/api';
import { createDefaultProgram, getActiveProgram } from '@/lib/seed';

// Restores the default 666 Fitness programme (history and added schedule modes are kept).
export const POST = route(async ({ user }) => {
  const program = await createDefaultProgram(user._id, await getActiveProgram(user._id));
  return { program: program.toObject({ flattenMaps: true }) };
});
