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

  // eslint-disable-next-line no-undef
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

bootstrap();