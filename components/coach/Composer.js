'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUp, Square } from 'lucide-react';
import styles from './Coach.module.css';

const MAX = 2000;

/** The message box. Enter sends with a keyboard; on touch screens Enter starts a new line. */
export default function Composer({ busy, disabled, reserved, trainingOnly, left, onSend, onStop }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [text]);
  const send = async (e) => {
    e?.preventDefault();
    const value = text.trim();
    if (!value || busy || disabled) return;
    setText('');
    setProblem('');
    const { refused } = await onSend(value);
    if (refused) {
      // Nothing typed is lost when a question is not accepted.
      setText((now) => now || value);
      setProblem(refused);
    }
  };
  const onKey = (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia('(pointer: coarse)').matches) return;
    send(e);
  };
  const near = text.length > MAX - 200;
  return (
    <form className={styles.composer} onSubmit={send}>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.field}>
        <label htmlFor="coach-question" className="sr-only">
          Ask the coach
        </label>
        <textarea id="coach-question" ref={box} rows={1} value={text} maxLength={MAX} disabled={disabled} placeholder={reserved ? 'The chat is not on for this account' : disabled ? 'The coach is not switched on yet' : 'Ask about your training'} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
        {busy ? (
          <motion.button key="stop" type="button" className={styles.stop} onClick={onStop} aria-label="Stop the answer" whileTap={{ scale: 0.92 }} initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
            <Square size={14} fill="currentColor" aria-hidden />
          </motion.button>
        ) : (
          <motion.button key="send" type="submit" className={styles.send} disabled={!text.trim() || disabled} aria-label="Send" whileTap={{ scale: 0.92 }} initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
            <ArrowUp size={19} aria-hidden />
          </motion.button>
        )}
      </div>
      <p className={styles.small}>
        {near
          ? `${text.length} of ${MAX} characters`
          : left != null && left <= 10
            ? `${left} ${left === 1 ? 'question' : 'questions'} left today`
            : disabled
              ? 'Your Smart Insights work without the chat.'
              : trainingOnly
                ? 'The coach can be wrong. Google may use what you ask here, so leave out private details.'
                : 'The coach can be wrong. Your records go to the AI without your name or email.'}
      </p>
    </form>
  );
}
