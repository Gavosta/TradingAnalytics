import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Filter benign browser/ResizeObserver/HMR/WebSocket abort warnings in development & preview
if (typeof window !== 'undefined') {
  const originalError = console.error;
  const originalWarn = console.warn;

  console.error = (...args: any[]) => {
    const first = String(args[0] || '');
    if (
      first.includes('ResizeObserver loop') ||
      first.includes('WebSocket') ||
      first.includes('closed without opened') ||
      first.includes('failed to connect to websocket') ||
      first.includes('signal is aborted') ||
      first.includes('The user aborted a request')
    ) {
      return;
    }
    originalError.apply(console, args);
  };

  console.warn = (...args: any[]) => {
    const first = String(args[0] || '');
    if (
      first.includes('WebSocket') ||
      first.includes('closed without opened') ||
      first.includes('signal is aborted') ||
      first.includes('The user aborted a request') ||
      first.includes('Google Finance live RSS fallback')
    ) {
      return;
    }
    originalWarn.apply(console, args);
  };

  window.addEventListener('error', (event) => {
    const msg = String(event.message || '');
    if (
      msg.includes('ResizeObserver loop') ||
      msg.includes('Script error.') ||
      msg.includes('WebSocket') ||
      msg.includes('closed without opened') ||
      msg.includes('signal is aborted') ||
      msg.includes('aborted')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reasonStr = String(event.reason?.message || event.reason || '');
    if (
      reasonStr.includes('WebSocket') ||
      reasonStr.includes('closed without opened') ||
      reasonStr.includes('failed to connect') ||
      reasonStr.includes('signal is aborted') ||
      reasonStr.includes('AbortError') ||
      reasonStr.includes('The user aborted a request')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </ErrorBoundary>
  </StrictMode>,
);


