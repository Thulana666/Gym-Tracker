import { Suspense } from 'react';
import CardioView from './CardioView';

export const metadata = { title: 'Cardio' };

export default function CardioPage() {
  return (
    <Suspense>
      <CardioView />
    </Suspense>
  );
}
