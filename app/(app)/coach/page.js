import { Suspense } from 'react';
import CoachView from '@/components/coach/CoachView';

export const metadata = { title: '666 AI Coach' };

export default function CoachPage() {
  return (
    <Suspense>
      <CoachView />
    </Suspense>
  );
}
