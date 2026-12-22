// Invite codes: how they are written, typed and shared. Used by both the server and the screens.

/** No 0/O, 1/I/L: a code has to survive being read out or typed from a photo. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 10;
export const INVITE_DAYS = 30;
export const INVITE_USES = [1, 5, 10];

/** "abcde-23456 " → "ABCDE23456": what is stored and compared. */
export const normaliseCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);

/** "ABCDE23456" → "ABCDE-23456": what people see. */
export const formatCode = (code) => normaliseCode(code).replace(/^(.{5})(?=.)/, '$1-');

export const inviteLink = (origin, code) => `${origin}/register?invite=${formatCode(code)}`;
