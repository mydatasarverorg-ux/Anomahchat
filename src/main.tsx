import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const MessengerApp = lazy(() => import('./App.tsx'));
const StandaloneRoyaleApp = lazy(
  () => import('./games/standalone/StandaloneRoyaleApp.tsx')
);

const isStandaloneEdition =
  import.meta.env.VITE_APP_EDITION === 'royale' ||
  (typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'royale');

createRoot(document.getElementById('root')!).render(
  <Suspense
    fallback={
      <div className="min-h-screen w-full bg-[#0b1120] text-slate-300 flex items-center justify-center text-sm font-semibold">
        Loading...
      </div>
    }
  >
    {isStandaloneEdition ? <StandaloneRoyaleApp /> : <MessengerApp />}
  </Suspense>
);
