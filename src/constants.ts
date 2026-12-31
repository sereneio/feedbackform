export const GAME_URL = 'https://nun-game.onrender.com';

// Bootstrapped owner email allowed to access the private Confession Ledger
export const ADMIN_EMAIL = 'chatterjeeabhishek912@gmail.com';

// Optional: If you also want submissions forwarded to Formspree, paste your URL here.
// Leave empty to store confessions exclusively in the built-in Firebase database.
export const FORMSPREE_ENDPOINT: string = '';

export const RATING_LABELS = [
  'Barely flinched',
  'Uneasy glances',
  'Hands were shaking',
  'Looked behind me',
  "I'm never sleeping again",
] as const;

// Validation bounds synchronized verbatim with firebase-blueprint.json & firestore.rules
export const NAME_MIN_LENGTH = 1;
export const NAME_MAX_LENGTH = 80;
export const EMAIL_MAX_LENGTH = 254;
export const TEXT_MAX_LENGTH = 2000;
