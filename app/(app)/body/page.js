import { Suspense } from 'react';
import BodyView from './BodyView';

export const metadata = { title: 'Body analytics' };

export default function BodyPage() {
  return (
    <Suspense>
      <BodyView />
    </Suspense>
  );
}
