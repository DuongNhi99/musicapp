import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { router } from '@/app/router/routes';
import { installAudioUnlock } from '@/stores/audioStore';
import { practiceTracker } from '@/services/practice/practiceTracker';
import '@/stores/settingsStore';
import '@/styles/index.css';

installAudioUnlock();
practiceTracker.init();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
