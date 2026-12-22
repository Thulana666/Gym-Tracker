'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, Check, Copy, RotateCcw } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { plainText } from '@/lib/coach/markdown';
import Answer from './Answer';
import Barbell from './Barbell';
import Proposal from './Proposal';
import Sources from './Sources';
import styles from './Thread.module.css';

/** What the coach is doing right now, before the first word of the answer. */
function Working({ sources = [], doing = [], phase }) {
  const status = doing.length ? `${doing[0]}${doing.length > 1 ? ` and ${doing.length - 1} more` : ''}` : phase === 'waiting' ? 'Still writing your answer' : sources.length ? 'Working out the answer' : 'Thinking about your question';
  return (
    <div className={styles.working}>
      <Barbell plates={sources.length} lifting />
      <div className={styles.status}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={status} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
            {status}
          </motion.span>
        </AnimatePresence>
      </div>
      {sources.length > 0 && (
        <ul className={styles.read}>
          {sources.map((s) => (
            <motion.li key={s.title} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}>
              <Check size={13} aria-hidden /> {s.title}
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Tools({ text, onAgain }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plainText(text));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('Copying is blocked in this browser.');
    }
  };
  return (
    <div className={styles.tools}>
      {text && (
        <button type="button" onClick={copy}>
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? 'Copied' : 'Copy'}
        </button>
      )}
      {onAgain && (
        <button type="button" onClick={onAgain}>
          <RotateCcw size={14} aria-hidden /> {text ? 'Answer again' : 'Try again'}
        </button>
      )}
    </div>
  );
}

function Message({ m, chatId, onAgain, onDecided }) {
  const isNew = String(m._id).startsWith('new-');
  if (m.role === 'user')
    return (
      <motion.div className={styles.question} layoutId={isNew ? `ask:${m.text}` : undefined} initial={isNew ? { opacity: 0, y: 10 } : false} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 32 }}>
        <span className="sr-only">You asked: </span>
        {m.text}
      </motion.div>
    );
  return (
    <article className={styles.answer} aria-label="Coach">
      <Sources sources={m.sources} />
      {m.text && <Answer text={m.text} />}
      {m.proposals?.map((p) => (
        <Proposal key={p._id} chatId={chatId} proposal={p} onDecided={onDecided} />
      ))}
      {(m.error || m.status === 'stopped') && (
        <p className={m.status === 'failed' ? styles.failed : styles.note} role={m.status === 'failed' ? 'alert' : undefined}>
          {m.error || 'You stopped this answer.'}
        </p>
      )}
      {/* An answer whose change was approved stays, so the record of that decision does too. */}
      <Tools text={m.text} onAgain={m.proposals?.some((p) => p.status === 'applied') ? undefined : onAgain} />
    </article>
  );
}

/** The conversation. It follows the newest text unless the athlete scrolls up to read. */
export default function Thread({ chat, live, onAgain, onDecided }) {
  const box = useRef(null);
  const follow = useRef(true);
  const [away, setAway] = useState(false);
  const { messages } = chat;
  const asked = messages.filter((m) => m.role === 'user').length;
  const busy = !!live || !!chat.writing;

  useEffect(() => {
    follow.current = true;
  }, [asked, chat._id]);
  useLayoutEffect(() => {
    if (follow.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages, live, chat.writing]);
  // Keep the newest text in view when the panel itself changes size, such as with a phone keyboard.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight;
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const onScroll = () => {
    const el = box.current;
    const far = el.scrollHeight - el.scrollTop - el.clientHeight;
    follow.current = far < 90;
    if (far > 260 !== away) setAway(far > 260);
  };
  const jump = () => {
    follow.current = true;
    const calm = document.documentElement.dataset.motion !== 'full' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.current.scrollTo({ top: box.current.scrollHeight, behavior: calm ? 'auto' : 'smooth' });
  };
  const last = messages[messages.length - 1];

  return (
    <div className={styles.wrap}>
      <motion.div ref={box} className={styles.thread} onScroll={onScroll} layoutScroll role="region" aria-label="Conversation" tabIndex={0}>
        <div className={styles.inner}>
          {messages.map((m) => (
            <Message key={m._id} m={m} chatId={chat._id} onDecided={onDecided} onAgain={!busy && m === last && m.role === 'assistant' ? onAgain : undefined} />
          ))}
          {live && (
            <article className={styles.answer} aria-busy="true" aria-label="Coach">
              {live.phase === 'writing' && live.text ? (
                <>
                  <Sources sources={live.sources} />
                  <Answer text={live.text} streaming />
                </>
              ) : (
                <Working sources={live.sources} doing={live.doing} phase={live.phase} />
              )}
            </article>
          )}
          {!live && chat.writing && <Working phase="waiting" />}
          {!busy && last?.role === 'user' && (
            <article className={styles.answer}>
              <p className={styles.note}>This question was not answered.</p>
              <Tools onAgain={onAgain} />
            </article>
          )}
        </div>
      </motion.div>
      <AnimatePresence>
        {away && (
          <motion.button type="button" className={styles.jump} onClick={jump} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
            <ArrowDown size={16} aria-hidden /> Newest
          </motion.button>
        )}
      </AnimatePresence>
      <p className="sr-only" role="status">
        {live ? (live.phase === 'writing' ? 'The coach is writing.' : live.doing[0] || 'The coach is thinking.') : last?.role === 'assistant' ? 'Answer ready.' : ''}
      </p>
    </div>
  );
}
