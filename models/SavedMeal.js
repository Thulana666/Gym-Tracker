import { Schema, ObjectId, model } from './_helpers.js';

const ItemSchema = new Schema(
  {
    foodId: ObjectId,
    name: String,
    grams: Number,
    kcal: Number,
    protein: Number,
    carbs: Number,
    fat: Number,
    fibre: Number,
  },
  { _id: false }
);

const SavedMealSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 80 },
    meal: { type: String, default: 'lunch' },
    items: [ItemSchema],
    favorite: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default model('SavedMeal', SavedMealSchema);
