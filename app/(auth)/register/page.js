import { Suspense } from 'react';
import RegisterForm from './RegisterForm';
import AuthHero from '../AuthHero';
import styles from '../auth.module.css';

export const metadata = { title: 'Create account' };

export default function RegisterPage() {
  return (
    <div className={styles.wrap}>
      <AuthHero />
      <div className={styles.panel}>
        <Suspense>
          <RegisterForm />
        </Suspense>
      </div>
    </div>
  );
}
