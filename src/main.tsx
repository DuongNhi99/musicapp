import '@/styles/index.css';
import { initialLanguage, loadLanguage } from '@/i18n';

// The app is imported only after the dictionary is in place: many modules resolve
// their text in top-level constants. If it can't be loaded, start in English.
void loadLanguage(initialLanguage())
  .catch((e) => console.warn('[i18n] dictionary unavailable, using English', e))
  .then(() => import('@/app/App'))
  .then(({ start }) => start());
