import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Bind to 0.0.0.0 and use a fixed port for predictable dev experience.
  server: {
    host: 'localhost',
    port: 5173,
  },
});
