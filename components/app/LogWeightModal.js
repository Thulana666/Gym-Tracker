'use client';
import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, NumberInput } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { post } from '@/lib/client/api';
import { invalidate } from '@/lib/client/useApi';
import { newClientId } from '@/lib/client/ids';
import { todayKey } from '@/lib/dates';
import { displayToKg, round } from '@/lib/units';

/** Quick bodyweight entry. Queues offline and syncs later. */
export default function LogWeightModal({ open, onClose, units = 'kg', onSaved }) {
  const toast = useToast();
  const [value, setValue] = useState('');
  const [date, setDate] = useState(todayKey());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setValue('');
      setDate(todayKey());
      setError('');
    }
  }, [open]);

  const save = async (e) => {
    e?.preventDefault();
    const kg = displayToKg(value, units);
    if (!kg || kg < 25 || kg > 300) return setError('Enter a realistic bodyweight.');
    if (date > todayKey()) return setError('The date cannot be in the future.');
    setBusy(true);
    try {
      const res = await post('/api/body/measurements', { clientId: newClientId(), dateKey: date, weightKg: round(kg, 2) }, { offline: true });
      if (res.queued) toast.offline('Saved on this device. It will sync when you are online.');
      else toast.success('Bodyweight saved');
      invalidate('/api/dashboard');
      invalidate('/api/body');
      invalidate('/api/analytics');
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log bodyweight"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="stack">
        <NumberInput label="Bodyweight" suffix={units} value={value} onChange={setValue} autoFocus error={error} />
        <Input label="Date" type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} />
        <p className="xs muted">Weigh in at a similar time each day, ideally after waking. Daily readings move around; the 7-day average is the number to watch.</p>
      </form>
    </Modal>
  );
}
