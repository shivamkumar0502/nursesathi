import { useSyncExternalStore } from 'react';
import { API_BASE, get, post } from './api';

// Installing the site as an app, and phone notifications.
const SYNC_KEY = 'ns_push_synced';
const WEEK = 7 * 24 * 60 * 60 * 1000;

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

let promptEvent = null;
let state = { canInstall: false, installed: false };
const listeners = new Set();
const update = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// Runs before React, because the browser offers the install only once, early on.
export function startApp() {
  state = { ...state, installed: standalone() };
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    promptEvent = e;
    update({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    update({ canInstall: false, installed: true });
  });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register(`/sw.js?api=${encodeURIComponent(API_BASE)}`)
        .then(resync)
        .catch((e) => console.warn('App features are off:', e.message));
    });
  }
}

export const useInstall = () => useSyncExternalStore(subscribe, () => state);

export async function install() {
  if (!promptEvent) return;
  const e = promptEvent;
  promptEvent = null; // the browser allows each offer to be used once
  update({ canInstall: false });
  await e.prompt();
}

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const currentSubscription = async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
};

const saveSubscription = async (sub) => {
  await post('/push/subscribe', { endpoint: sub.endpoint });
  try {
    localStorage.setItem(SYNC_KEY, String(Date.now()));
  } catch {
    /* storage not available */
  }
};

// Browsers change the address now and then: send the current one once a week.
async function resync() {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  let last = 0;
  try {
    last = Number(localStorage.getItem(SYNC_KEY) || 0);
  } catch {
    /* storage not available */
  }
  if (Date.now() - last < WEEK) return;
  const sub = await currentSubscription();
  if (sub) await saveSubscription(sub);
}

// 'on' | 'off' | 'blocked' | 'unavailable' | 'hidden' (server cannot send right now)
export async function pushStatus() {
  if (!pushSupported()) return 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return 'unavailable';
  if (Notification.permission === 'granted' && (await reg.pushManager.getSubscription())) return 'on';
  // Offer the button only when the server can really send.
  return get('/push/key').then(
    () => 'off',
    () => 'hidden'
  );
}

const keyBytes = (key) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function turnOnPush() {
  // Asked first, straight from the tap: Safari refuses the question after a network call.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const { publicKey } = await get('/push/key');
  const { pushManager } = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) };
  let sub;
  try {
    sub = await pushManager.subscribe(options);
  } catch (e) {
    // Subscribed earlier with another server key: replace it.
    const old = await pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe();
    sub = await pushManager.subscribe(options);
  }
  try {
    await saveSubscription(sub);
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
  return 'on';
}

export async function turnOffPush() {
  const sub = await currentSubscription();
  if (sub) {
    await sub.unsubscribe();
    // If this fails, the server drops the address the next time it sends.
    await post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  }
  return 'off';
}
