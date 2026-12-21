import { Suspense } from 'react';
import LoginForm from './LoginForm';
import AuthHero from '../AuthHero';
import styles from '../auth.module.css';

export const metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <div className={styles.wrap}>
      <AuthHero />
      <div className={styles.panel}>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
