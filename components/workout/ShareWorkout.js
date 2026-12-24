'use client';
import { useEffect, useMemo, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Segmented, Toggle } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { shareCard } from '@/lib/calc/shareCard';
import { drawCard } from '@/lib/client/drawCard';
import styles from './ShareWorkout.module.css';

const SHAPES = [
  { value: 'story', label: 'Story', hint: 'Full screen, for WhatsApp Status, Instagram and Facebook stories.' },
  { value: 'post', label: 'Post', hint: 'For Instagram and Facebook posts, and for chats.' },
];

const fileName = (session) => `${['666-fitness', ...(session.templateName || '').toLowerCase().match(/[a-z0-9]+/g) || [], session.dateKey].join('-')}.png`;

/** Computers often have no share menu, or one that takes links but not pictures. */
function sharesPictures() {
  try {
    return navigator.canShare({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

/** A Share button and its window: the workout as a picture for WhatsApp, Instagram, Facebook and so on. */
export default function ShareWorkout({ session, totals, prs, units }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [shape, setShape] = useState('story');
  const [details, setDetails] = useState(true);
  const [picture, setPicture] = useState(null);
  const [sending, setSending] = useState(false);
  const card = useMemo(() => shareCard({ session, totals, prs, units }), [session, totals, prs, units]);
  const wanted = useMemo(() => ({ card, format: shape, details }), [card, shape, details]);

  // Drawn as soon as the window opens: the share menu only opens straight after a tap.
  useEffect(() => {
    if (!open) return;
    let live = true;
    drawCard(wanted.card, wanted)
      .then((blob) => live && setPicture({ wanted, url: URL.createObjectURL(blob), file: new File([blob], fileName(session), { type: 'image/png' }) }))
      .catch(() => live && setPicture({ wanted, failed: true }));
    return () => {
      live = false;
    };
  }, [open, wanted, session]);

  useEffect(() => () => picture?.url && URL.revokeObjectURL(picture.url), [picture]);

  if (!card) return null;
  const ready = picture?.wanted === wanted && !picture.failed;
  const canSend = open && sharesPictures();

  const save = () => {
    const a = document.createElement('a');
    a.href = picture.url;
    a.download = picture.file.name;
    a.click();
    toast.info('Saving the image to your downloads.');
  };

  const send = async () => {
    setSending(true);
    try {
      // The picture alone: with text beside it some apps keep the text and drop the picture.
      await navigator.share({ files: [picture.file] });
    } catch (err) {
      // Closing the share menu is not an error.
      if (err?.name !== 'AbortError') toast.error('The share menu did not open. Save the image and add it from your gallery.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Button variant="glass" icon={Share2} onClick={() => setOpen(true)}>
        Share
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Share workout"
        size="sm"
        footer={
          <>
            <Button variant={canSend ? 'glass' : 'primary'} icon={Download} onClick={save} disabled={!ready}>
              Save image
            </Button>
            {canSend && (
              <Button variant="primary" icon={Share2} onClick={send} disabled={!ready} loading={sending}>
                Share
              </Button>
            )}
          </>
        }
      >
        <div className={styles.body}>
          <div className={styles.stage} aria-busy={!ready && !picture?.failed}>
            {picture?.failed ? (
              <p className="small muted" role="alert">
                The image could not be made on this device. Close this window and try again.
              </p>
            ) : (
              picture && <img src={picture.url} alt={`${card.title}, ${card.date}: ${card.headline.value} ${card.headline.unit} ${card.headline.label}`} className={ready ? '' : styles.stale} />
            )}
          </div>
          <div className={styles.shape}>
            <Segmented options={SHAPES} value={shape} onChange={setShape} ariaLabel="Image shape" block />
            <p className="xs muted">{SHAPES.find((s) => s.value === shape).hint}</p>
          </div>
          {card.rows.length > 0 && <Toggle checked={details} onChange={setDetails} label="List the exercises" description="Your sets and best set for each one." />}
          {!canSend && <p className="xs muted">This browser cannot send images to other apps. Save the image, then add it to your post.</p>}
        </div>
      </Modal>
    </>
  );
}
