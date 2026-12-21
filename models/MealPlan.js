import { Schema, ObjectId, model } from './_helpers.js';

const SlotSchema = new Schema({ meal: String, savedMealId: ObjectId }, { _id: false });
const day = { type: [SlotSchema], default: [] };

// Weekly meal plan: saved meals assigned to each weekday.
const MealPlanSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, unique: true },
    days: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
  },
  { timestamps: true }
);

export default model('MealPlan', MealPlanSchema);
