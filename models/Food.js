import { Schema, ObjectId, model } from './_helpers.js';

// user = null → built-in food (approximate values per 100 g). Otherwise a custom food.
const FoodSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', default: null },
    key: { type: String },
    name: { type: String, required: true, maxlength: 100, trim: true },
    category: { type: String, default: 'other' },
    per100: {
      kcal: { type: Number, default: 0, min: 0, max: 1000 },
      protein: { type: Number, default: 0, min: 0, max: 100 },
      carbs: { type: Number, default: 0, min: 0, max: 100 },
      fat: { type: Number, default: 0, min: 0, max: 100 },
      fibre: { type: Number, default: 0, min: 0, max: 100 },
    },
    servingG: { type: Number, min: 1, max: 2000 },
    servingLabel: { type: String, maxlength: 60 },
    favorite: { type: Boolean, default: false },
  },
  { timestamps: true }
);
FoodSchema.index({ user: 1, name: 1 });
FoodSchema.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });

export default model('Food', FoodSchema);
