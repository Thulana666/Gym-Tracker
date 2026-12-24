import AppShell from '@/components/app/AppShell';
import LoadingScreen from '@/components/app/LoadingScreen';

export default function AppLayout({ children }) {
  return (
    <>
      <LoadingScreen />
      <AppShell>{children}</AppShell>
    </>
  );
}
