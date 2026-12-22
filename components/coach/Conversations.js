'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { deleteChat, renameChat } from '@/lib/client/coach';
import { addDays, toKey, todayKey } from '@/lib/dates';
import styles from './Coach.module.css';

function groupOf(at, today) {
  const day = toKey(new Date(at));
  return day >= today ? 'Today' : day >= addDays(today, -7) ? 'Last 7 days' : 'Earlier';
}

function Rename({ chat, onDone }) {
  const [title, setTitle] = useState(chat.title);
  const input = useRef(null);
  useEffect(() => input.current?.select(), []);
  const submit = (e) => {
    e.preventDefault();
    onDone(title.trim());
  };
  return (
    <form className={styles.rename} onSubmit={submit}>
      <input ref={input} autoFocus value={title} maxLength={80} aria-label="Conversation name" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onDone(null))} />
      <button type="submit" aria-label="Save name" disabled={!title.trim()}>
        <Check size={16} aria-hidden />
      </button>
    </form>
  );
}

/** Earlier conversations: open, rename, delete, or start a new one. */
export default function Conversations({ chats, current, onOpen, onNew, onChanged }) {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const today = todayKey();
  const rename = async (chat, title) => {
    setEditing(null);
    if (!title || title === chat.title) return;
    try {
      await renameChat(chat._id, title);
      onChanged({ renamed: chat._id, title });
    } catch (err) {
      toast.error(err);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await deleteChat(removing._id);
      onChanged({ deleted: removing._id });
      setRemoving(null);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.conversations}>
      <Button size="sm" icon={Plus} block onClick={onNew}>
        New conversation
      </Button>
      {chats && !chats.length && <p className={styles.none}>Your conversations are kept here so you can come back to them.</p>}
      <ul className={styles.chats}>
        <AnimatePresence initial={false}>
          {(chats || []).map((c, i) => {
            const group = groupOf(c.lastAt, today);
            const first = i === 0 || groupOf(chats[i - 1].lastAt, today) !== group;
            return (
              <motion.li key={c._id} layout="position" exit={{ opacity: 0, scale: 0.9, filter: 'blur(6px)' }} transition={{ duration: 0.24 }}>
                {first && <h3 className={styles.when}>{group}</h3>}
                {editing === c._id ? (
                  <Rename chat={c} onDone={(title) => rename(c, title)} />
                ) : (
                  <div className={`${styles.chat} ${c._id === current ? styles.current : ''}`}>
                    <button type="button" className={styles.open} onClick={() => onOpen(c._id)} aria-current={c._id === current ? 'true' : undefined}>
                      <span className="truncate">{c.title}</span>
                    </button>
                    <button type="button" className={styles.act} onClick={() => setEditing(c._id)} aria-label={`Rename ${c.title}`}>
                      <Pencil size={14} aria-hidden />
                    </button>
                    <button type="button" className={styles.act} onClick={() => setRemoving(c)} aria-label={`Delete ${c.title}`}>
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </div>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} onConfirm={remove} loading={busy} danger title="Delete this conversation?" message={removing ? `“${removing.title}” and its answers will be deleted for good. Your workouts and plan are not affected.` : ''} confirmLabel="Delete" />
    </div>
  );
}
