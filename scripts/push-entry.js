// Source of public/push.js (bundled with esbuild, see scripts/build-push.sh).
// Loaded only when a reader turns notifications on (or changes language) in the installed app.
// It asks Firebase Cloud Messaging for this device's token, using our own service worker (sw.js shows
// the notification itself), and never loads Firebase Analytics.
import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, deleteToken, isSupported } from 'firebase/messaging';

const config = {
  apiKey: 'AIzaSyDVrE_YYdVPN3CGbVhIUwuo39ZLT_AsMEs',
  authDomain: 'ainews-e2450.firebaseapp.com',
  projectId: 'ainews-e2450',
  storageBucket: 'ainews-e2450.firebasestorage.app',
  messagingSenderId: '629118329957',
  appId: '1:629118329957:web:9a46f49a2689abe00a528c',
};

let messaging = null;
const ready = async () => {
  if (messaging) return messaging;
  if (!(await isSupported())) throw new Error('unsupported');
  messaging = getMessaging(initializeApp(config));
  return messaging;
};

window.aiPush = {
  async token(vapidKey) {
    const reg = await navigator.serviceWorker.ready;
    return getToken(await ready(), { vapidKey, serviceWorkerRegistration: reg });
  },
  async remove() {
    try { await deleteToken(await ready()); } catch (_) { /* already gone */ }
  },
};
