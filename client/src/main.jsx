import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { useAuthStore } from './stores/authStore.js';
import { useNotificationStore } from './stores/notificationStore.js';

/**
 * The API client clears token storage and emits this event when a silent
 * refresh fails. Nothing else listened for it, so the UI kept rendering as an
 * authenticated session until the next navigation. Tearing the session down
 * here lets RequireAuth/RequireRole redirect naturally.
 */
function handleSessionExpired() {
  useAuthStore.getState().clearSession();
  useNotificationStore.getState().resetUnread();
}

window.addEventListener('ui:session-expired', handleSessionExpired);

async function bootstrap() {
  await useAuthStore.getState().restoreSession();

  if (useAuthStore.getState().user) {
    useNotificationStore.getState().refreshUnread();
  }

  // StrictMode is intentionally kept — it helps surface side-effect bugs.
  // The double-mount in dev is expected React 18 behaviour; it does NOT
  // cause the flicker on production builds.
  // eslint-disable-next-line no-undef
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

bootstrap();
