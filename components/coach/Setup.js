'use client';
import styles from './Coach.module.css';

/** Shown when this account cannot use the chat. Only the app's owner sees how to switch it on. */
export default function Setup({ owner, reserved }) {
  if (!owner)
    return (
      <section className={styles.setup}>
        <h2>{reserved ? 'The chat is only on for this app’s owner' : 'The coach is not switched on yet'}</h2>
        <p className="muted small">
          {reserved
            ? 'It runs on a free AI service with a small daily limit, and that service may use what it is sent. Your records are not sent to it. Your Smart Insights work as usual.'
            : 'Whoever runs this app needs to connect it to an AI service first. Your Smart Insights already work without it.'}
        </p>
      </section>
    );
  return (
    <section className={styles.setup}>
      <h2>Switch the coach on</h2>
      <p className="muted small">It runs on the free tier of Google Gemini and needs one key. The key stays on the server. Only you, the first account, can see this page and use the chat.</p>
      <ol>
        <li>
          Open <strong>aistudio.google.com/apikey</strong>, sign in with your Google account and create a key. Google requires you to be 18 or older. Do not set up billing there: that ends the free tier.
        </li>
        <li>
          In Vercel, open this project’s <strong>Settings → Environment Variables</strong> and add the key as <code>GEMINI_API_KEY</code>. On your own computer, put it in <code>.env.local</code>.
        </li>
        <li>Redeploy, or restart the app, and open this page again.</li>
      </ol>
      <p className="muted small">
        Google gets your questions, workouts, records and plan. On the free tier it may use them to improve its products, and people there may read them. Your name, email, photos, body weight, measurements, food, cardio, check-ins and notes are not sent.
      </p>
    </section>
  );
}
