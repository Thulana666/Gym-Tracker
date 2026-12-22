'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LayoutGroup, motion } from 'motion/react';
import { ChartNoAxesColumn, History, Plus } from 'lucide-react';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { createCoach } from '@/lib/client/coach';
import { loadActive, subscribeActive } from '@/lib/client/activeWorkout';
import { useApi } from '@/lib/client/useApi';
import Barbell from './Barbell';
import Composer from './Composer';
import Conversations from './Conversations';
import InsightCards from './InsightCards';
import Setup from './Setup';
import Thread from './Thread';
import styles from './Coach.module.css';

const useActiveWorkout = () => useSyncExternalStore(subscribeActive, () => !!loadActive(), () => false);

/** Fits the chat between the top bar and whatever covers the bottom: the menu or a phone keyboard. */
function useFit(ref) {
  useEffect(() => {
    const el = ref.current;
    const view = window.visualViewport;
    const fit = () => {
      let top = 0;
      for (let n = el; n; n = n.offsetParent) top += n.offsetTop;
      el.style.setProperty('--coach-top', `${top}px`);
      const typing = view && window.matchMedia('(pointer: coarse)').matches && window.innerHeight - view.height > 140;
      if (typing) el.style.setProperty('--coach-h', `${Math.max(220, view.height + view.offsetTop - top + window.scrollY - 6)}px`);
      else el.style.removeProperty('--coach-h');
      el.toggleAttribute('data-typing', !!typing);
    };
    fit();
    window.addEventListener('resize', fit);
    view?.addEventListener('resize', fit);
    view?.addEventListener('scroll', fit);
    return () => {
      window.removeEventListener('resize', fit);
      view?.removeEventListener('resize', fit);
      view?.removeEventListener('scroll', fit);
    };
  }, [ref]);
}

const FIRST_ASKS = ['How is my progress this week?', 'What should I train next according to my schedule?', 'Which muscle groups am I training the least?', 'How much has my strength improved?'];

function Welcome({ insights, failed, trainingOnly, onAsk }) {
  const week = insights?.week;
  const asks = insights?.questions || (failed ? FIRST_ASKS : null);
  return (
    <div className={styles.welcome}>
      <div className={styles.lift}>
        <Barbell plates={week?.done || 0} width={230} />
        {week && (
          <p className="xs muted">
            {week.done ? `${week.done} ${week.done === 1 ? 'workout' : 'workouts'} on the bar this week` : 'An empty bar. This week’s first workout puts a plate on it.'}
          </p>
        )}
      </div>
      <h2>Ask about your training</h2>
      <p className="muted small">
        The coach looks up your workouts, records{trainingOnly ? ' and plan' : ', plan and check-ins'} before it answers, and shows you what it read.
        {trainingOnly && ' It does not get your body weight, food, cardio, check-ins or notes.'}
      </p>
      <ul className={styles.asks} aria-busy={!asks || undefined}>
        {!asks &&
          [0, 1, 2, 3].map((i) => (
            <li key={i}>
              <Skeleton h={58} r={16} />
            </li>
          ))}
        {(asks || []).map((q, i) => (
          <motion.li key={q} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <motion.button type="button" layoutId={`ask:${q}`} onClick={() => onAsk(q)} whileTap={{ scale: 0.98 }}>
              {q}
            </motion.button>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

export default function CoachView() {
  const router = useRouter();
  const toast = useToast();
  const asked = useSearchParams().get('c');
  const id = /^[a-f0-9]{24}$/i.test(asked || '') ? asked : null;
  const root = useRef(null);
  const [sheet, setSheet] = useState(null);
  const { data, error, reload, mutate } = useApi('/api/coach');
  const insights = useApi('/api/coach/insights');
  const training = useActiveWorkout();
  useFit(root);

  // The conversation outlives renders, not the page: leaving stops reading, the server keeps writing.
  const [coach] = useState(createCoach);
  useEffect(() => {
    coach.listen({
      start: (chat) => {
        window.history.replaceState(null, '', `/coach?c=${chat._id}`);
        mutate((d) => ({ ...d, chats: [chat, ...(d?.chats || []).filter((c) => c._id !== chat._id)] }));
      },
      settled: (use) => (use ? mutate((d) => ({ ...d, ...use })) : reload()),
    });
  }, [coach, mutate, reload]);
  const state = useSyncExternalStore(coach.subscribe, coach.get, coach.initial);
  useEffect(() => coach.open(id), [coach, id]);
  useEffect(() => () => coach.close(), [coach]);

  const ready = data?.ready;
  const busy = !!state.live || !!state.chat?.writing;
  const left = data?.limit ? Math.max(0, data.limit - data.used) : null;
  const go = (chatId) => {
    setSheet(null);
    if (chatId !== state.id) router.push(chatId ? `/coach?c=${chatId}` : '/coach', { scroll: false });
  };
  const ask = async (text) => {
    setSheet(null);
    const res = await coach.ask({ text });
    if (res.refused) toast.error(res.refused);
  };
  const again = async () => {
    const res = await coach.ask({ again: true });
    if (res.refused) toast.error(res.refused);
  };
  const changed = ({ deleted, renamed, title }) => {
    mutate((d) => ({ ...d, chats: deleted ? d.chats.filter((c) => c._id !== deleted) : d.chats.map((c) => (c._id === renamed ? { ...c, title } : c)) }));
    if (deleted && deleted === state.id) go(null);
    if (renamed && renamed === state.id) coach.rename(title);
  };

  const list = <Conversations chats={data?.chats} current={state.id} onOpen={go} onNew={() => go(null)} onChanged={changed} />;
  const cards = <InsightCards data={insights.data} error={insights.error} onRetry={insights.reload} onAsk={ask} canAsk={!!ready && !busy} />;
  const chat = state.chat;

  return (
    <div className={styles.root} ref={root} data-training={training || undefined}>
      <div className={styles.columns}>
        <aside className={styles.side} aria-label="Conversations">
          {list}
        </aside>

        <section className={styles.main} data-busy={busy || undefined}>
          <header className={styles.bar}>
            <button type="button" className={`${styles.tool} ${styles.onlySmall}`} onClick={() => setSheet('chats')} aria-label="Conversations">
              <History size={19} aria-hidden />
            </button>
            <div className={styles.name}>
              <h1>666 AI Coach</h1>
              <p className="truncate">{chat?.title || 'New conversation'}</p>
            </div>
            <button type="button" className={`${styles.tool} ${styles.onlySmall}`} onClick={() => go(null)} aria-label="New conversation">
              <Plus size={20} aria-hidden />
            </button>
            <button type="button" className={`${styles.tool} ${styles.noPanel}`} onClick={() => setSheet('insights')} aria-label="Smart Insights">
              <ChartNoAxesColumn size={19} aria-hidden />
            </button>
          </header>

          <LayoutGroup id="coach">
            {state.error ? (
              <div className={styles.center}>
                {state.error.status === 404 ? (
                  <div className={styles.setup}>
                    <h2>This conversation is gone</h2>
                    <p className="muted small">It was deleted, or it belongs to another account.</p>
                  </div>
                ) : (
                  <ErrorState error={state.error} onRetry={coach.reload} />
                )}
              </div>
            ) : state.loading ? (
              <div className={styles.loading} aria-busy="true" aria-label="Loading the conversation">
                <Skeleton h={44} w="58%" r={18} style={{ marginLeft: 'auto' }} />
                <Skeleton h={16} w="92%" />
                <Skeleton h={16} w="84%" />
                <Skeleton h={16} w="66%" />
              </div>
            ) : chat ? (
              <Thread chat={chat} live={state.live} onAgain={again} onDecided={coach.decided} />
            ) : ready === false ? (
              <div className={styles.center}>
                <Setup owner={data.owner} reserved={data.reserved} />
              </div>
            ) : error && !data ? (
              <div className={styles.center}>
                <ErrorState error={error} onRetry={reload} />
              </div>
            ) : (
              <Welcome insights={insights.data} failed={!!insights.error} trainingOnly={data?.trainingOnly} onAsk={ask} />
            )}
          </LayoutGroup>

          <Composer busy={busy} disabled={ready === false} reserved={data?.reserved} trainingOnly={data?.trainingOnly} left={ready ? left : null} onSend={(text) => coach.ask({ text })} onStop={coach.stop} />
        </section>

        <aside className={styles.insights} aria-label="Smart Insights">
          <h2 className={styles.panelTitle}>Smart Insights</h2>
          {cards}
        </aside>
      </div>

      <Modal open={sheet === 'chats'} onClose={() => setSheet(null)} title="Conversations" size="sm" quietOnTouch>
        {list}
      </Modal>
      <Modal open={sheet === 'insights'} onClose={() => setSheet(null)} title="Smart Insights" size="sm" quietOnTouch>
        {cards}
      </Modal>
    </div>
  );
}
