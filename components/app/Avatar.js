'use client';
import styles from './AppShell.module.css';

export function initials(name = '') {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase() || 'T'
  );
}

export default function Avatar({ fileId, name, size = 36, ring }) {
  return (
    <span className={`${styles.avatar} ${ring ? styles.avatarRing : ''}`} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {fileId ? (
         
        <img src={`/api/files/${fileId}`} alt="" width={size} height={size} />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
    </span>
  );
}
