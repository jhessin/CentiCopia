/**
 * Entry point. Inputs: the static index.html shell and public/pages/*.html.
 * Output: page fragments mounted, then the UI wired by src/ui/setup.ts.
 * Depends on browser fetch, the service worker, and loadPages.
 */

import './styles/main.css';

import { loadPages } from './ui/pageLoader';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Offline support is optional; the app still works online.
  });
}

/**
 * Mount the per-page HTML fragments before loading UI modules, because
 * src/ui/dom.ts looks up static elements as soon as it is imported.
 * Inputs: none. Output: resolves once startup has begun.
 * Side effects: fills #page-container and reports a failure in #status.
 */
async function bootstrap(): Promise<void> {
  try {
    await loadPages();
    const { startApp } = await import('./ui/setup');
    startApp();
  } catch (error: unknown) {
    const status = document.querySelector<HTMLElement>('#status');
    if (status !== null) {
      const message = error instanceof Error ? error.message : String(error);
      status.textContent = `Could not load app pages: ${message}`;
    }
  }
}

void bootstrap();
