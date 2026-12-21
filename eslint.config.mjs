import coreWebVitals from 'eslint-config-next/core-web-vitals';
import globals from 'globals';

const config = [
  ...coreWebVitals,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // Plain JavaScript project: catch misspelt or missing variables at lint time.
      'no-undef': 'error',
      // Resetting form state when a modal opens and reading localStorage after mount are
      // deliberate here; keep the rule visible as a warning instead of failing the build.
      'react-hooks/set-state-in-effect': 'warn',
      // Sign-in, sign-up and session expiry use a full page load on purpose so no cached
      // data from a previous session survives in memory.
      '@next/next/no-location-assign-relative-destination': 'off',
      // Progress photos, avatars and reference images are private and served by an
      // authenticated route; they must not pass through the shared image optimiser.
      '@next/next/no-img-element': 'off',
    },
  },
  { ignores: ['.next/**', 'node_modules/**', 'public/sw.js'] },
];

export default config;
