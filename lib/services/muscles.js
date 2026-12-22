import { factorMap } from '@/lib/calc/muscles';
import Exercise from '@/models/Exercise';

/** Contribution factors the athlete changed: { exerciseId: { muscle: factor } }. */
export async function exerciseFactors(userId) {
  return factorMap(await Exercise.find({ user: userId, 'involvement.0': { $exists: true } }).select('involvement').lean());
}
