import { itemRoutes } from '@/lib/crud';
import { cardioSchema } from '@/lib/validators';
import CardioSession from '@/models/CardioSession';

export const { PUT, DELETE } = itemRoutes(CardioSession, cardioSchema);
