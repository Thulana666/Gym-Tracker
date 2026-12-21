// Built-in food database. Values are approximate per 100 g (edible portion), based on
// standard food-composition tables (mostly USDA FoodData Central). Packaged products vary:
// check labels and add custom foods for anything mixed (curries, roti, hoppers, kottu…).
// [kcal, protein, carbs, fat, fibre]

const f = (key, name, category, v, serving) => ({
  key,
  name,
  category,
  per100: { kcal: v[0], protein: v[1], carbs: v[2], fat: v[3], fibre: v[4] },
  ...(serving ? { servingG: serving[0], servingLabel: serving[1] } : {}),
});

export const FOODS = [
  // Protein
  f('chicken-breast-cooked', 'Chicken breast, skinless, cooked', 'protein', [165, 31, 0, 3.6, 0], [150, '1 portion']),
  f('chicken-breast-raw', 'Chicken breast, skinless, raw', 'protein', [120, 22.5, 0, 2.6, 0]),
  f('chicken-thigh-cooked', 'Chicken thigh, skinless, cooked', 'protein', [209, 26, 0, 10.9, 0], [120, '1 thigh']),
  f('egg-whole', 'Egg, whole, boiled', 'protein', [155, 12.6, 1.1, 10.6, 0], [50, '1 large egg']),
  f('egg-white', 'Egg white', 'protein', [52, 10.9, 0.7, 0.2, 0], [33, '1 egg white']),
  f('tuna-canned-water', 'Tuna, canned in water, drained', 'protein', [116, 25.5, 0, 0.8, 0]),
  f('mackerel-canned', 'Mackerel, canned, drained', 'protein', [156, 23.2, 0, 6.3, 0], [125, 'half can']),
  f('sardines-canned', 'Sardines, canned in oil, drained', 'protein', [208, 24.6, 0, 11.5, 0]),
  f('seer-fish-cooked', 'Seer fish (thora), cooked', 'protein', [134, 26, 0, 2.6, 0], [120, '1 piece']),
  f('tilapia-cooked', 'Tilapia, cooked', 'protein', [128, 26.2, 0, 2.7, 0]),
  f('prawns-cooked', 'Prawns, cooked', 'protein', [99, 24, 0.2, 0.3, 0]),
  f('soya-meat-dry', 'Soya meat (TVP), dry', 'protein', [345, 52, 33, 0.5, 13], [50, '½ cup dry']),
  f('whey-protein', 'Whey protein powder (generic — check label)', 'protein', [400, 80, 8, 6, 0], [30, '1 scoop']),

  // Dairy
  f('milk-full-cream', 'Milk, full cream', 'dairy', [61, 3.2, 4.8, 3.3, 0], [250, '1 glass']),
  f('milk-powder-full', 'Milk powder, full cream', 'dairy', [496, 26.3, 38.4, 26.7, 0], [25, '2 tbsp']),
  f('curd-buffalo', 'Curd (buffalo milk)', 'dairy', [97, 3.8, 5.2, 6.9, 0], [100, '1 cup']),
  f('yoghurt-plain', 'Yoghurt, plain, set', 'dairy', [61, 3.5, 4.7, 3.3, 0], [80, '1 cup']),
  f('greek-yoghurt-nonfat', 'Greek yoghurt, plain, non-fat', 'dairy', [59, 10.2, 3.6, 0.4, 0]),
  f('cheddar', 'Cheddar cheese', 'dairy', [403, 24.9, 1.3, 33.1, 0], [20, '1 slice']),

  // Carbs / grains
  f('rice-white-cooked', 'White rice, cooked', 'carbs', [130, 2.7, 28.2, 0.3, 0.4], [200, '1 cup']),
  f('rice-red-cooked', 'Red / brown rice, cooked', 'carbs', [112, 2.3, 23.5, 0.8, 1.8], [200, '1 cup']),
  f('rice-white-raw', 'White rice, raw', 'carbs', [365, 7.1, 80, 0.7, 1.3]),
  f('rice-red-raw', 'Red / brown rice, raw', 'carbs', [370, 7.9, 77.2, 2.9, 3.5]),
  f('oats-rolled', 'Rolled oats, dry', 'carbs', [379, 13.2, 67.7, 6.5, 10.1], [40, '½ cup']),
  f('bread-white', 'Bread, white', 'carbs', [265, 9, 49, 3.2, 2.7], [30, '1 slice']),
  f('bread-wholewheat', 'Bread, whole wheat', 'carbs', [247, 13, 41, 3.4, 7], [32, '1 slice']),
  f('sweet-potato-boiled', 'Sweet potato, boiled', 'carbs', [76, 1.4, 17.7, 0.1, 2.5]),
  f('potato-boiled', 'Potato, boiled', 'carbs', [87, 1.9, 20.1, 0.1, 1.8]),
  f('cassava-raw', 'Cassava (manioc), raw weight', 'carbs', [160, 1.4, 38.1, 0.3, 1.8]),

  // Legumes
  f('dhal-boiled', 'Red lentils (dhal), boiled, no coconut milk', 'legumes', [116, 9, 20.1, 0.4, 7.9], [150, '1 cup']),
  f('chickpeas-boiled', 'Chickpeas (kadala), boiled', 'legumes', [164, 8.9, 27.4, 2.6, 7.6]),
  f('mung-boiled', 'Mung beans (green gram), boiled', 'legumes', [105, 7, 19.2, 0.4, 7.6]),
  f('cowpea-boiled', 'Cowpea, boiled', 'legumes', [116, 7.7, 20.8, 0.5, 6.5]),

  // Fruit
  f('banana', 'Banana', 'fruit', [89, 1.1, 22.8, 0.3, 2.6], [120, '1 medium']),
  f('papaya', 'Papaya', 'fruit', [43, 0.5, 10.8, 0.3, 1.7]),
  f('mango', 'Mango', 'fruit', [60, 0.8, 15, 0.4, 1.6]),
  f('pineapple', 'Pineapple', 'fruit', [50, 0.5, 13.1, 0.1, 1.4]),
  f('avocado', 'Avocado', 'fruit', [160, 2, 8.5, 14.7, 6.7]),
  f('apple', 'Apple', 'fruit', [52, 0.3, 13.8, 0.2, 2.4], [180, '1 medium']),
  f('orange', 'Orange', 'fruit', [47, 0.9, 11.8, 0.1, 2.4], [140, '1 medium']),
  f('jackfruit-ripe', 'Jackfruit, ripe', 'fruit', [95, 1.7, 23.2, 0.6, 1.5]),
  f('dates', 'Dates, dried', 'fruit', [282, 2.5, 75, 0.4, 8], [8, '1 date']),

  // Vegetables
  f('carrot', 'Carrot, raw', 'vegetables', [41, 0.9, 9.6, 0.2, 2.8]),
  f('green-beans-boiled', 'Green beans, boiled', 'vegetables', [35, 1.9, 7.9, 0.3, 3.2]),
  f('cabbage', 'Cabbage, raw', 'vegetables', [25, 1.3, 5.8, 0.1, 2.5]),
  f('leeks', 'Leeks, raw', 'vegetables', [61, 1.5, 14.2, 0.3, 1.8]),
  f('pumpkin-boiled', 'Pumpkin, boiled', 'vegetables', [20, 0.7, 4.9, 0.1, 1.1]),
  f('brinjal-cooked', 'Brinjal (eggplant), cooked', 'vegetables', [35, 0.8, 8.7, 0.2, 2.5]),
  f('beetroot-boiled', 'Beetroot, boiled', 'vegetables', [44, 1.7, 10, 0.2, 2]),
  f('spinach', 'Spinach, raw', 'vegetables', [23, 2.9, 3.6, 0.4, 2.2]),
  f('broccoli', 'Broccoli, raw', 'vegetables', [34, 2.8, 6.6, 0.4, 2.6]),
  f('cucumber', 'Cucumber', 'vegetables', [15, 0.7, 3.6, 0.1, 0.5]),
  f('tomato', 'Tomato', 'vegetables', [18, 0.9, 3.9, 0.2, 1.2]),

  // Fats, nuts, other
  f('coconut-scraped', 'Coconut, fresh, scraped', 'fats', [354, 3.3, 15.2, 33.5, 9]),
  f('coconut-milk', 'Coconut milk (thick)', 'fats', [230, 2.3, 5.5, 23.8, 2.2]),
  f('coconut-oil', 'Coconut oil', 'fats', [892, 0, 0, 99.1, 0], [14, '1 tbsp']),
  f('peanuts-roasted', 'Peanuts, dry roasted', 'fats', [585, 24.4, 21.3, 49.7, 8.4], [30, 'handful']),
  f('peanut-butter', 'Peanut butter', 'fats', [588, 25, 20, 50, 6], [16, '1 tbsp']),
  f('cashews', 'Cashew nuts', 'fats', [553, 18.2, 30.2, 43.9, 3.3], [30, 'handful']),
  f('almonds', 'Almonds', 'fats', [579, 21.2, 21.6, 49.9, 12.5], [30, 'handful']),
  f('butter', 'Butter', 'fats', [717, 0.9, 0.1, 81.1, 0], [10, '1 pat']),
  f('honey', 'Honey', 'other', [304, 0.3, 82.4, 0, 0.2], [21, '1 tbsp']),
  f('sugar', 'Sugar', 'other', [387, 0, 100, 0, 0], [4, '1 tsp']),
];
