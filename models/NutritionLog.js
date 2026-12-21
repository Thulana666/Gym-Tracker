import { Schema, ObjectId, model, addClientIdIndex } from './_helpers.js';

const NutritionLogSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true },
    kind: { type: String, enum: ['food', 'water'], default: 'food' },
    meal: { type: String, default: 'snacks' },
    foodId: { type: ObjectId },
    name: { type: String, maxlength: 120 },
    grams: { type: Number, min: 0, max: 5000 },
    kcal: { type: Number, default: 0 },
    protein: { type: Number, default: 0 },
    carbs: { type: Number, default: 0 },
    fat: { type: Number, default: 0 },
    fibre: { type: Number, default: 0 },
    waterMl: { type: Number, min: 0, max: 5000 },
  },
  { timestamps: true }
);
addClientIdIndex(NutritionLogSchema);
NutritionLogSchema.index({ user: 1, dateKey: 1 });

export default model('NutritionLog', NutritionLogSchema);
