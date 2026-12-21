import { Suspense } from 'react';
import NutritionView from './NutritionView';

export const metadata = { title: 'Nutrition' };

export default function NutritionPage() {
  return (
    <Suspense>
      <NutritionView />
    </Suspense>
  );
}
