'use client';
import { useRef, useState } from 'react';
import { Camera, Trash2, Save } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, NumberInput, Select } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import Avatar from '@/components/app/Avatar';
import { useProfile } from '@/components/app/ProfileContext';
import { post } from '@/lib/client/api';
import { compressImage } from '@/lib/client/media';
import { GOALS, EXPERIENCE } from '@/lib/constants';
import { kgToDisplay, displayToKg, round } from '@/lib/units';
import styles from './settings.module.css';

const SEX = [
  { value: 'unspecified', label: 'Prefer not to say' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];
const str = (v) => (v == null || v === '' ? '' : String(v));

function fromProfile(p) {
  const u = p.units || 'kg';
  const w = (kg) => (kg ? String(round(kgToDisplay(kg, u), 1)) : '');
  return {
    name: p.name || '',
    age: str(p.age),
    sex: p.sex || 'unspecified',
    heightCm: str(p.heightCm),
    startWeight: w(p.startWeightKg),
    targetWeight: w(p.targetWeightKg),
    goal: p.goal || 'lean_bulk',
    experience: p.experience || 'intermediate',
    trainingStyle: p.trainingStyle || '',
    trainingDays: p.trainingDays || '',
  };
}

function AvatarCard({ profile, update }) {
  const toast = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Choose an image file.');
    setBusy(true);
    try {
      const { blob } = await compressImage(file, { maxDim: 512, quality: 0.86 });
      const form = new FormData();
      form.append('kind', 'avatar');
      form.append('file', blob, 'avatar.jpg');
      const { fileId } = await post('/api/files', form);
      await update({ avatarFileId: fileId });
      toast.success('Profile picture updated.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await update({ avatarFileId: null });
      toast.success('Profile picture removed.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.avatarRow}>
      <Avatar fileId={profile.avatarFileId} name={profile.name} size={84} ring />
      <div className="stack-sm">
        <div className="row-wrap">
          <Button size="sm" variant="glass" icon={Camera} loading={busy} onClick={() => input.current?.click()}>
            {profile.avatarFileId ? 'Change picture' : 'Add picture'}
          </Button>
          {profile.avatarFileId && (
            <Button size="sm" variant="ghost" icon={Trash2} disabled={busy} onClick={remove}>
              Remove
            </Button>
          )}
        </div>
        <span className="xs muted">Resized to 512 px on this device before upload. Only you can see it.</span>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
    </div>
  );
}

export default function ProfileTab() {
  const toast = useToast();
  const { profile, email, update } = useProfile();
  const u = profile.units || 'kg';
  const [form, setForm] = useState(() => fromProfile(profile));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const base = fromProfile(profile);
  const dirty = Object.keys(base).some((k) => base[k] !== form[k]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));

  const save = async (e) => {
    e.preventDefault();
    const errs = {};
    const num = (k, min, max, label, required) => {
      if (form[k] === '') return required ? ((errs[k] = `${label} is required`), undefined) : null;
      const n = Number(form[k]);
      if (!Number.isFinite(n) || n < min || n > max) errs[k] = `Between ${min} and ${max}`;
      return n;
    };
    if (!form.name.trim()) errs.name = 'Name is required';
    const age = num('age', 10, 100, 'Age');
    const heightCm = num('heightCm', 100, 250, 'Height', true);
    const wMin = round(kgToDisplay(25, u), 0);
    const wMax = round(kgToDisplay(300, u), 0);
    const sw = num('startWeight', wMin, wMax, 'Start weight');
    const tw = num('targetWeight', wMin, wMax, 'Target weight');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await update({
        name: form.name.trim(),
        age,
        sex: form.sex,
        heightCm,
        startWeightKg: sw == null ? null : round(displayToKg(sw, u), 2),
        targetWeightKg: tw == null ? null : round(displayToKg(tw, u), 2),
        goal: form.goal,
        experience: form.experience,
        trainingStyle: form.trainingStyle.trim(),
        trainingDays: form.trainingDays.trim(),
      });
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack-lg" onSubmit={save} noValidate>
      <Card title="Athlete">
        <div className="stack">
          <AvatarCard profile={profile} update={update} />
          <div className={styles.grid}>
            <Input label="Name" value={form.name} onChange={set('name')} error={errors.name} maxLength={80} autoComplete="name" />
            <Input label="Email" value={email || ''} readOnly hint="Used to sign in. It cannot be changed here." />
            <NumberInput label="Age" value={form.age} onChange={set('age')} decimal={false} error={errors.age} hint="Used for the calorie estimate only" />
            <Select label="Sex" value={form.sex} onChange={set('sex')} options={SEX} hint="Used for the calorie estimate only" />
            <NumberInput label="Height" suffix="cm" value={form.heightCm} onChange={set('heightCm')} error={errors.heightCm} />
          </div>
        </div>
      </Card>
      <Card title="Goal">
        <div className={styles.grid}>
          <Select label="Current goal" value={form.goal} onChange={set('goal')} options={GOALS.map((g) => ({ value: g.key, label: g.label }))} />
          <Select label="Experience" value={form.experience} onChange={set('experience')} options={EXPERIENCE.map((g) => ({ value: g.key, label: g.label }))} />
          <NumberInput label="Start weight" suffix={u} value={form.startWeight} onChange={set('startWeight')} error={errors.startWeight} />
          <NumberInput label="Target weight" suffix={u} value={form.targetWeight} onChange={set('targetWeight')} error={errors.targetWeight} hint="Shown on the weight chart and used for the bodyweight badges" />
          <Input label="Training style" value={form.trainingStyle} onChange={set('trainingStyle')} maxLength={80} />
          <Input label="Training days" value={form.trainingDays} onChange={set('trainingDays')} maxLength={80} hint="A note for you; the schedule itself lives in My program" />
        </div>
      </Card>
      <div className={styles.saveBar}>
        {dirty && <span className="xs muted">Unsaved changes</span>}
        <Button type="button" variant="ghost" disabled={!dirty || busy} onClick={() => (setForm(base), setErrors({}))}>
          Reset
        </Button>
        <Button type="submit" variant="primary" icon={Save} loading={busy} disabled={!dirty}>
          Save profile
        </Button>
      </div>
    </form>
  );
}
