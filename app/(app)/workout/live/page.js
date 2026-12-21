import { Suspense } from 'react';
import LiveWorkout from '@/components/workout/LiveWorkout';

export const metadata = { title: 'Workout in progress' };

export default function LivePage() {
  return (
    <Suspense>
      <LiveWorkout />
    </Suspense>
  );
}
