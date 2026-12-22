'use client';
import styles from './Coach.module.css';

/** Shown until an AI key is set. Only the app's owner sees how to switch the coach on. */
export default function Setup({ owner }) {
  if (!owner)
    return (
      <section className={styles.setup}>
        <h2>The coach is not switched on yet</h2>
        <p className="muted small">Whoever runs this app needs to connect it to an AI service first. Your Smart Insights already work without it.</p>
      </section>
    );
  return (
    <section className={styles.setup}>
      <h2>Switch the coach on</h2>
      <p className="muted small">It needs one key from an AI service. The key stays on the server and is never sent to a browser. Only you, the first account, see this.</p>
      <ol>
        <li>
          Create a key in the <strong>Claude Console</strong> (platform.claude.com) or in <strong>Vercel → AI Gateway</strong>, and set a spending limit there.
        </li>
        <li>
          In Vercel, open this project’s <strong>Settings → Environment Variables</strong>. Add the key as <code>ANTHROPIC_API_KEY</code> or <code>AI_GATEWAY_API_KEY</code>. On your own computer, put it in <code>.env.local</code>.
        </li>
        <li>Redeploy, or restart the app, and open this page again.</li>
      </ol>
      <p className="muted small">Answers are billed to that key. Your Smart Insights work without it.</p>
    </section>
  );
}
