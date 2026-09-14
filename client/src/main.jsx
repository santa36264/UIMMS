import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { useAuthStore } from './stores/authStore.js';
import { useNotificationStore } from './stores/notificationStore.js';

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