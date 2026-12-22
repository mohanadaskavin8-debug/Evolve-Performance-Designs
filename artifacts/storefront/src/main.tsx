import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { IS_CLAUDE_PREVIEW } from '@/lib/preview';

import './index.css';

function render() {
  createRoot(document.getElementById('root')!, {
    // Keeps caught errors off reportError(), which would raise the dev overlay.
    onCaughtError: (error, errorInfo) => {
      console.error(error, errorInfo.componentStack);
    },
  }).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
}

if (IS_CLAUDE_PREVIEW) {
  // Claude preview build only: serve products from the saved snapshot first.
  import('./preview/mockShop').then((m) => m.installMockShop()).then(render, render);
} else {
  render();
}
