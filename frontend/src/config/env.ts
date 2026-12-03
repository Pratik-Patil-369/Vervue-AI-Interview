const apiUrl = import.meta.env.VITE_API_URL?.trim();

/** Centralized API configuration. Override with VITE_API_URL in .env. */
export const config = {
  apiBaseUrl: (apiUrl || 'http://localhost:8000').replace(/\/$/, ''),
  appName: 'Vervue',
} as const;
