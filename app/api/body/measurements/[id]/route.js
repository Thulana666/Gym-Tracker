import { itemRoutes } from '@/lib/crud';
import { measurementSchema } from '@/lib/validators';
import BodyMeasurement from '@/models/BodyMeasurement';

export const { PUT, DELETE } = itemRoutes(BodyMeasurement, measurementSchema);
