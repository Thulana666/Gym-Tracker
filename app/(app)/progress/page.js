import { Suspense } from 'react';
import ProgressView from './ProgressView';

export const metadata = { title: 'Progress' };

export default function ProgressPage() {
  return (
    <Suspense>
      <ProgressView />
    </Suspense>
  );
}
