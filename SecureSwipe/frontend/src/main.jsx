import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// Import global styles
import './styles/styles.css';

// Global fetch override to support external API backend on Render
const originalFetch = window.fetch;
window.fetch = async (input, init) => {
  const rawApiUrl = import.meta.env.VITE_API_URL;
  const apiBase = (rawApiUrl && rawApiUrl !== 'undefined' && rawApiUrl !== 'null') ? rawApiUrl : '';
  let url = input;
  
  if (apiBase) {
    if (typeof input === 'string') {
      if (input.startsWith('/api/') || input.startsWith('/static/')) {
        url = `${apiBase.replace(/\/$/, '')}${input}`;
      }
    } else if (input instanceof URL) {
      if (input.pathname.startsWith('/api/') || input.pathname.startsWith('/static/')) {
        url = new URL(input.pathname + input.search + input.hash, apiBase);
      }
    } else if (input && typeof input === 'object' && 'url' in input) {
      if (input.url.startsWith('/api/') || input.url.startsWith('/static/')) {
        const newUrl = `${apiBase.replace(/\/$/, '')}${input.url}`;
        input = new Request(newUrl, input);
        url = input;
      }
    }
  }

  // Ensure cookies (sessions) are included when fetching from the cross-origin backend
  const isBackendCall = (typeof url === 'string' && (url.startsWith('/api/') || (apiBase && url.startsWith(apiBase)))) ||
                        (url instanceof URL && (url.pathname.startsWith('/api/') || (apiBase && url.origin === new URL(apiBase).origin))) ||
                        (url instanceof Request && (url.url.startsWith('/api/') || (apiBase && url.url.startsWith(apiBase))));

  if (isBackendCall) {
    init = init || {};
    init.credentials = 'include';
  }

  return originalFetch(url, init);
};
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

