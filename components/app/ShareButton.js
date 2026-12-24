'use client';
import { useEffect, useMemo, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Segmented, Toggle } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { drawCard } from '@/lib/client/drawCard';
import styles from './ShareButton.module.css';

const SHAPES = [
  { value: 'story', label: 'Story', hint: 'Full screen, for WhatsApp Status, Instagram and Facebook stories.' },
  { value: 'post', label: 'Post', hint: 'For Instagram and Facebook posts, and for chats.' },
];

const fileName = (card) => `${['666-fitness', ...(card.file.filter(Boolean).join(' ').toLowerCase().match(/[a-z0-9]+/g) || [])].join('-')}.png`;
const altText = ({ title, date, headline: h }) => `${[title, date].filter(Boolean).join(', ')}${h ? `: ${h.value} ${h.unit} ${h.label}` : ''}`;

/** Computers often have no share menu, or one that takes links but not pictures. */
function sharesPictures() {
  try {
    return navigator.canShare({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

/**
 * A Share button and its window: a card from lib/calc/shareCards.js as a picture for WhatsApp,
 * Instagram, Facebook and so on. There is no button when `card` is null. When the records still
 * have to be fetched, `card` is an async function and `what` names them. `small` is an icon alone.
 */
export default function ShareButton({ card, what = card?.what, small, variant = small ? 'ghost' : 'glass', size = small ? 'sm' : undefined }) {
  const [shown, setShown] = useState(null); // what the window shows, fixed at the moment it opened
  const [open, setOpen] = useState(false);

  if (!card && !open) return null;
  const start = async () => {
    setOpen(true);
    if (typeof card !== 'function') return setShown({ card });
    setShown(null);
    try {
      const made = await card();
      setShown(made ? { card: made } : { failed: true });
    } catch {
      setShown({ failed: true });
    }
  };

  return (
    <>
      {small ? (
        <IconButton icon={Share2} label={`Share ${what}`} size={size} variant={variant} onClick={start} />
      ) : (
        <Button variant={variant} size={size} icon={Share2} onClick={start} aria-label={`Share ${what}`}>
          Share
        </Button>
      )}
      <ShareWindow open={open} onClose={() => setOpen(false)} what={what} card={shown?.card} failed={shown?.failed} />
    </>
  );
}

function ShareWindow({ open, onClose, what, card, failed }) {
  const toast = useToast();
  const [shape, setShape] = useState('story');
  const [choice, setChoice] = useState({});
  const [picture, setPicture] = useState(null);
  const [sending, setSending] = useState(false);
  const extra = card?.extra;
  const on = !extra || (choice.card === card ? choice.on : extra.on);
  const wanted = useMemo(() => card && { card: on ? card : { ...card, [extra.part]: undefined }, format: shape }, [card, on, extra, shape]);

  // Drawn as soon as the window opens: the share menu only opens straight after a tap.
  useEffect(() => {
    if (!open || !wanted) return;
    let live = true;
    drawCard(wanted.card, wanted)
      .then((blob) => live && setPicture({ wanted, url: URL.createObjectURL(blob), file: new File([blob], fileName(wanted.card), { type: 'image/png' }) }))
      .catch(() => live && setPicture({ wanted, failed: true }));
    return () => {
      live = false;
    };
  }, [open, wanted]);

  useEffect(() => () => picture?.url && URL.revokeObjectURL(picture.url), [picture]);

  // A picture of other records is never shown while the new one is being made.
  const mine = card && picture?.wanted.card.title === card.title && picture.wanted.card.date === card.date ? picture : null;
  const ready = !!mine && mine.wanted === wanted && !mine.failed;
  const broken = failed || mine?.failed;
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
    <Modal
      open={open}
      onClose={onClose}
      title={`Share ${card?.what || what}`}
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
        <div className={styles.stage} aria-busy={!ready && !broken}>
          {broken ? (
            <p className="small muted" role="alert">
              {failed ? 'These records could not be loaded. Check your connection and try again.' : 'The image could not be made on this device. Close this window and try again.'}
            </p>
          ) : (
            mine && <img src={mine.url} alt={altText(card)} className={ready ? '' : styles.stale} />
          )}
        </div>
        <div className={styles.shape}>
          <Segmented options={SHAPES} value={shape} onChange={setShape} ariaLabel="Image shape" block />
          <p className="xs muted">{SHAPES.find((s) => s.value === shape).hint}</p>
        </div>
        {extra && <Toggle checked={on} onChange={(v) => setChoice({ card, on: v })} label={extra.label} description={extra.description} />}
        {!canSend && <p className="xs muted">This browser cannot send images to other apps. Save the image, then add it to your post.</p>}
      </div>
    </Modal>
  );
}
