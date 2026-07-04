import { createRoot } from 'react-dom/client';
import MerchantApp from './MerchantApp';
import '../index.css';
import '../i18n';

document.documentElement.classList.add('dark');
document.documentElement.classList.remove('light');

createRoot(document.getElementById('root')!).render(<MerchantApp />);

// Register the offline-shell service worker (merchant PWA only).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/merchant-sw.js').catch(() => {});
  });
}
