// CSS imports
import '../styles/styles.css';

import App from './pages/app';
import { registerServiceWorker, isServiceWorkerAvailable } from './utils';
import {
  isCurrentPushSubscriptionAvailable,
  subscribe,
  unsubscribe,
} from './utils/notification-helper';

document.addEventListener('DOMContentLoaded', async () => {
  const app = new App({
    content: document.querySelector('#main-content'),
    drawerButton: document.querySelector('#drawer-button'),
    navigationDrawer: document.querySelector('#navigation-drawer'),
  });
  await app.renderPage();

  await registerServiceWorker();

  window.addEventListener('hashchange', async () => {
    await app.renderPage();
  });

  let deferredPrompt = null;
  const installButton = document.createElement('button');
  installButton.id = 'install-button';
  installButton.className = 'btn btn-secondary';
  installButton.textContent = 'Install App';
  installButton.style.display = 'none';
  document.querySelector('.main-header')?.appendChild(installButton);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installButton.style.display = 'inline-block';
  });

  installButton.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      installButton.style.display = 'none';
      deferredPrompt = null;
    }
  });

  const notifToggle = document.createElement('button');
  notifToggle.id = 'notif-toggle';
  notifToggle.className = 'btn btn-secondary';
  notifToggle.textContent = 'Aktifkan Notifikasi';
  document.querySelector('.main-header')?.appendChild(notifToggle);

  async function updateToggleLabel() {
    if (!isServiceWorkerAvailable()) return;
    const isSubscribed = await isCurrentPushSubscriptionAvailable();
    notifToggle.textContent = isSubscribed ? 'Nonaktifkan Notifikasi' : 'Aktifkan Notifikasi';
  }

  notifToggle.addEventListener('click', async () => {
    const isSubscribed = await isCurrentPushSubscriptionAvailable();
    if (isSubscribed) {
      await unsubscribe();
    } else {
      await subscribe();
    }
    await updateToggleLabel();
  });

  if (isServiceWorkerAvailable()) {
    await updateToggleLabel();
  }
});
