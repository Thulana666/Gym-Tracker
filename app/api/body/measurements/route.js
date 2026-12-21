import { collectionRoutes } from '@/lib/crud';
import { measurementSchema } from '@/lib/validators';
import BodyMeasurement from '@/models/BodyMeasurement';
import Profile from '@/models/Profile';

export const { GET, POST } = collectionRoutes(BodyMeasurement, measurementSchema, {
  // The first logged weight becomes the start weight if none was set during onboarding.
  afterCreate: async ({ user, item }) => {
    if (item.weightKg) await Profile.updateOne({ user: user._id, startWeightKg: null }, { $set: { startWeightKg: item.weightKg } });
    if (item.heightCm) await Profile.updateOne({ user: user._id }, { $set: { heightCm: item.heightCm } });
  },
});
