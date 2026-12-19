import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Enable Ctrl/Cmd + mouse wheel zoom inside the Electron desktop app (matching browser behavior)
if (typeof window !== 'undefined' && window.chatlyDesktop?.zoomStep) {
  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        if (event.deltaY !== 0) {
          window.chatlyDesktop?.zoomStep?.(event.deltaY < 0 ? 1 : -1)?.catch?.(() => {});
        }
      }
    },
    { passive: false }
  );
}

createRoot(document.getElementById('root')!).render(<App />);
