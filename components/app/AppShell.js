'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { PanelLeftClose, PanelLeftOpen, Bell, CloudOff, RefreshCw, Ellipsis, Play, Trophy, Info } from 'lucide-react';
import { NAV, MOBILE_NAV, isActive } from './nav';
import { ProfileProvider, useProfile, useModeName } from './ProfileContext';
import LockScreenBridge from './LockScreenBridge';
import Avatar from './Avatar';
import CoachButton from '@/components/coach/CoachButton';
import { Modal } from '@/components/ui/Modal';
import { useApi } from '@/lib/client/useApi';
import { post } from '@/lib/client/api';
import { flushOutbox, outboxItems, subscribeOutbox } from '@/lib/client/outbox';
import { loadActive, subscribeActive } from '@/lib/client/activeWorkout';
import { fmtClock } from '@/lib/dates';
import styles from './AppShell.module.css';

const cx = (...c) => c.filter(Boolean).join(' ');
const SIDEBAR_KEY = 't666:sidebar-collapsed';

function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb);
      window.addEventListener('offline', cb);
      return () => {
        window.removeEventListener('online', cb);
        window.removeEventListener('offline', cb);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

function useOutboxCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(outboxItems().length);
    return subscribeOutbox((items) => setN(items.length));
  }, []);
  return n;
}

function SyncStatus() {
  const online = useOnline();
  const pending = useOutboxCount();
  const [busy, setBusy] = useState(false);
  if (online && !pending) return null;
  const retry = async () => {
    setBusy(true);
    await flushOutbox().catch(() => {});
    setBusy(false);
  };
  return (
    <button
      type="button"
      className={cx(styles.sync, !online && styles.syncOff)}
      onClick={retry}
      disabled={!online || busy}
      title={online ? 'Send queued changes now' : 'Changes are saved on this device and will sync when you are back online'}
    >
      {online ? <RefreshCw size={14} className={busy ? 'spin' : ''} aria-hidden /> : <CloudOff size={14} aria-hidden />}
      <span>{online ? `${pending} to sync` : pending ? `Offline · ${pending} queued` : 'Offline'}</span>
    </button>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const { data, reload } = useApi('/api/notifications');
  const unread = data?.unread || 0;
  const show = async () => {
    setOpen(true);
    if (unread) {
      await post('/api/notifications').catch(() => {});
      reload();
    }
  };
  return (
    <>
      <button type="button" className={styles.iconBtn} onClick={show} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
        <Bell size={18} aria-hidden />
        {unread > 0 && <span className={styles.badge}>{unread > 9 ? '9+' : unread}</span>}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Notifications" size="sm">
        {!data?.items?.length ? (
          <p className="muted small">Nothing yet. Achievements and personal records you earn will show up here.</p>
        ) : (
          <ul className="list">
            {data.items.map((n) => (
              <li key={n._id} className="list-item">
                <span className={styles.noteIcon}>{n.kind === 'achievement' || n.kind === 'pr' ? <Trophy size={16} /> : <Info size={16} />}</span>
                <div className="grow">
                  <strong className="small">{n.title}</strong>
                  {n.body && <p className="xs muted">{n.body}</p>}
                </div>
                <span className="xs faint">{new Date(n.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}

function elapsedOf(a) {
  if (!a?.startedAt) return 0;
  const end = a.pausedAt || Date.now();
  return Math.max(0, Math.floor((end - a.startedAt - (a.pausedMs || 0)) / 1000));
}

function ResumeBanner() {
  const pathname = usePathname();
  const [active, setActive] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => {
    setActive(loadActive());
    return subscribeActive(setActive);
  }, []);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
  const show = active && !pathname.startsWith('/workout/live');
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className={styles.resume}
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        >
          <Link href="/workout/live" className={styles.resumeLink}>
            <span className={styles.resumePulse} aria-hidden />
            <span className="grow truncate">
              <strong>{active.templateName || 'Workout'}</strong>
              <span className="xs muted"> {active.pausedAt ? 'paused' : 'in progress'}</span>
            </span>
            <span className="mono small">{fmtClock(elapsedOf(active))}</span>
            <span className={styles.resumeBtn}>
              <Play size={14} aria-hidden /> Resume
            </span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Sidebar({ collapsed, onToggle, pathname, profile }) {
  const modeName = useModeName();
  return (
    <aside className={cx(styles.sidebar, 'glass')} aria-label="Main navigation">
      <Link href="/dashboard" className={styles.brand}>
        <img className={styles.mark} src="/icons/mark-96.webp" alt="" width={36} height={36} />
        <span className={styles.brandText}>
          <strong>{profile?.brand || '666 Fitness'}</strong>
          <span>Performance system</span>
        </span>
      </Link>
      <nav className={styles.nav}>
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href} className={cx(styles.navItem, active && styles.navActive)} aria-current={active ? 'page' : undefined} title={label}>
              {active && <motion.span layoutId="nav-pill" className={styles.pill} transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <Icon size={19} aria-hidden className={styles.navIcon} />
              <span className={styles.label}>{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className={styles.sideFoot}>
        <Link href="/settings" className={styles.me} title="Profile and settings">
          <Avatar fileId={profile?.avatarFileId} name={profile?.name} size={34} />
          <span className={cx(styles.label, styles.meText)}>
            <strong className="truncate">{profile?.name || '—'}</strong>
            <span className="xs muted">{profile ? modeName(profile.scheduleMode, 'mode') : ''}</span>
          </span>
        </Link>
        <button type="button" className={cx(styles.iconBtn, styles.collapse)} onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
    </aside>
  );
}

function BottomNav({ pathname }) {
  const [more, setMore] = useState(false);
  const items = NAV.filter((n) => MOBILE_NAV.includes(n.href));
  const rest = NAV.filter((n) => !MOBILE_NAV.includes(n.href));
  const moreActive = rest.some((n) => isActive(pathname, n.href));
  useEffect(() => setMore(false), [pathname]);
  return (
    <>
      <nav className={cx(styles.bottom, 'glass')} aria-label="Main navigation">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href} className={cx(styles.bItem, active && styles.bActive)} aria-current={active ? 'page' : undefined}>
              {active && <motion.span layoutId="bnav-pill" className={styles.bPill} transition={{ type: 'spring', stiffness: 460, damping: 34 }} />}
              <Icon size={21} aria-hidden />
              <span>{label.replace('Exercise ', '')}</span>
            </Link>
          );
        })}
        <button type="button" className={cx(styles.bItem, moreActive && styles.bActive)} onClick={() => setMore(true)} aria-haspopup="dialog">
          {moreActive && <motion.span layoutId="bnav-pill" className={styles.bPill} />}
          <Ellipsis size={21} aria-hidden />
          <span>More</span>
        </button>
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="More" size="sm">
        <div className={styles.moreGrid}>
          {rest.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={cx(styles.moreItem, isActive(pathname, href) && styles.moreActive)}>
              <Icon size={22} aria-hidden />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </Modal>
    </>
  );
}

function Shell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile } = useProfile();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(SIDEBAR_KEY) === '1');
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1');
      return !c;
    });
  };

  useEffect(() => {
    if (profile && !profile.onboarded) router.replace('/onboarding');
  }, [profile, router]);

  const focus = pathname.startsWith('/workout/live');
  if (focus) return <div className={styles.focus}>{children}</div>;

  return (
    <div className={cx(styles.shell, collapsed && styles.collapsed)}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggle} pathname={pathname} profile={profile} />
      <div className={styles.main}>
        <header className={styles.topbar}>
          <Link href="/dashboard" className={styles.mobileBrand}>
            <img className={styles.mark} src="/icons/mark-96.webp" alt="" width={30} height={30} />
            <strong>{profile?.brand || '666 Fitness'}</strong>
          </Link>
          <div className={styles.topActions}>
            <SyncStatus />
            <Notifications />
            <Link href="/settings" className={cx(styles.topAvatar, pathname === '/dashboard' && styles.topAvatarDash)} aria-label="Settings">
              <Avatar fileId={profile?.avatarFileId} name={profile?.name} size={32} />
            </Link>
          </div>
        </header>
        <main id="main" className={styles.content}>
          {children}
        </main>
      </div>
      {pathname === '/dashboard' && <CoachButton />}
      <ResumeBanner />
      <BottomNav pathname={pathname} />
    </div>
  );
}

export default function AppShell({ children }) {
  return (
    <ProfileProvider>
      <LockScreenBridge />
      <Shell>{children}</Shell>
    </ProfileProvider>
  );
}
