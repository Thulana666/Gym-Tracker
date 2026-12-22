'use client';
import { useState } from 'react';
import { UserPlus, Share2, Copy, X } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { useApi } from '@/lib/client/useApi';
import { post, del } from '@/lib/client/api';
import { INVITE_DAYS, INVITE_USES, inviteLink } from '@/lib/invites';
import styles from './settings.module.css';

const people = (n) => (n === 1 ? '1 person' : `${n} people`);
const until = (date) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Invite codes for new accounts. Only the owner of the app sees this card. */
export default function InvitesCard() {
  const toast = useToast();
  const { data, mutate } = useApi('/api/invites');
  const [note, setNote] = useState('');
  const [maxUses, setMaxUses] = useState(1);
  const [cancel, setCancel] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!data?.owner) return null;
  const canShare = typeof navigator.share === 'function';

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { invite } = await post('/api/invites', { note, maxUses });
      mutate((cur) => ({ ...cur, invites: [invite, ...cur.invites] }));
      setNote('');
      setMaxUses(1);
      toast.success(`Invite ${invite.code} is ready to send.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const send = async (invite) => {
    const url = inviteLink(window.location.origin, invite.code);
    try {
      if (canShare) await navigator.share({ title: '666 Fitness', text: `Create your 666 Fitness account with invite code ${invite.code}.`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Invite link copied.');
      }
    } catch (err) {
      // Closing the share sheet is not an error.
      if (err?.name !== 'AbortError') toast.error(`Could not share it. Send the code instead: ${invite.code}`);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await del(`/api/invites/${cancel._id}`);
      mutate((cur) => ({ ...cur, invites: cur.invites.filter((i) => i._id !== cancel._id) }));
      setCancel(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Invite people" icon={UserPlus}>
      <div className="stack">
        <p className="small muted">
          Nobody can sign up without an invite. Each person gets their own account, and you do not see each other&apos;s workouts, photos or progress in the app. An invite works for {INVITE_DAYS} days.
        </p>
        {data.invites.length > 0 && (
          <ul className={styles.invites}>
            {data.invites.map((i) => {
              const full = i.usedCount >= i.maxUses;
              return (
                <li key={i._id} className={styles.invite}>
                  <div className={styles.inviteText}>
                    <span className={`${styles.code} ${full ? 'faint' : ''}`}>{i.code}</span>
                    <span className="xs muted">
                      {i.note ? `${i.note} · ` : ''}
                      {full ? (i.maxUses === 1 ? 'Used' : `Used by all ${i.maxUses}`) : `${i.maxUses === 1 ? 'Not used yet' : `${i.usedCount} of ${i.maxUses} used`} · until ${until(i.expiresAt)}`}
                    </span>
                  </div>
                  {!full && (
                    <Button size="sm" variant="glass" icon={canShare ? Share2 : Copy} onClick={() => send(i)} aria-label={`${canShare ? 'Share' : 'Copy link for'} invite ${i.code}`}>
                      {canShare ? 'Share' : 'Copy link'}
                    </Button>
                  )}
                  <button type="button" className={styles.inviteX} aria-label={full ? `Remove ${i.code} from the list` : `Cancel invite ${i.code}`} onClick={() => setCancel(i)}>
                    <X size={16} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form className={styles.inviteForm} onSubmit={create}>
          <Input label="Who is it for? (optional)" placeholder="e.g. Gym partners" maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" />
          <Select label="Works for" value={maxUses} onChange={(e) => setMaxUses(Number(e.target.value))} options={INVITE_USES.map((n) => ({ value: n, label: people(n) }))} />
          <Button type="submit" variant="primary" icon={UserPlus} loading={busy && !cancel}>
            Create invite
          </Button>
        </form>
      </div>
      <ConfirmDialog
        open={!!cancel}
        onClose={() => setCancel(null)}
        onConfirm={remove}
        loading={busy}
        danger
        title={cancel && cancel.usedCount >= cancel.maxUses ? 'Remove from the list?' : `Cancel invite ${cancel?.code || ''}?`}
        message={cancel?.usedCount ? 'Accounts already created with it stay as they are.' : 'The code and its link stop working straight away.'}
        confirmLabel={cancel && cancel.usedCount >= cancel.maxUses ? 'Remove' : 'Cancel invite'}
      />
    </Card>
  );
}
