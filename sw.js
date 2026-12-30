// Service worker: cachea la app para que abra rápido y funcione sin conexión.
// Subí el número de versión cuando publiques cambios.
const VERSION = 'f7c-v344';
// Las pruebas marcan __F7C_TEST y no deben dejar este worker contra el proyecto real.
// Un partido con un solo viewer (el creador) también entra en la ficha.
// Destildar «Visible para los jugadores» tiene que quedar guardado.
const TRIAL = self.location.pathname.includes('/prueba/');
const CACHE = (TRIAL ? 'prueba-' : '') + VERSION;
const SHELL = [
  './', 'index.html', 'confirmar.html', 'c/index.html', 'autoservicio/', 'autoservicio/index.html', 'styles.css', 'config.js', 'manifest.webmanifest',
  'js/trial-boot.js', 'js/trial.js', 'js/theme.js', 'js/tap.js', 'js/shortcut.js', 'js/stats-range.js', 'js/roster-filters.js', 'js/sanction-pings.js', 'js/db-notice.js', 'js/save-step.js', 'js/guest-block.js', 'js/app.js', 'js/player-more.js', 'js/link-reset.js', 'js/store.js', 'js/backup.js', 'js/drive.js', 'js/parser.js', 'js/phone.js', 'js/dates.js', 'js/payments.js', 'js/waiting.js', 'js/reminders.js', 'js/confirm.js', 'js/roster.js', 'js/roster-cache.js', 'js/behavior.js', 'js/guests.js', 'js/similar-names.js', 'js/merge-roster.js', 'js/profile.js', 'js/organizers.js', 'js/venues.js', 'js/ledger.js', 'js/auth.js', 'js/text-size.js', 'js/prices.js', 'js/access.js', 'js/teams.js', 'js/privacy.js', 'js/short.js', 'js/short-go.js', 'js/edit-lock.js', 'js/credit.js', 'js/compensate.js', 'js/stats.js', 'js/log.js', 'js/notify.js', 'js/self-signup.js', 'js/self-guests.js', 'js/friends.js', 'js/push.js', 'js/match-time.js', 'js/overlap.js', 'js/org-colors.js', 'js/self-pay.js', 'js/player-notify.js', 'js/view-diff.js', 'js/usage.js', 'js/regulars.js', 'js/roster-load.js', 'js/expenses.js', 'js/settle.js', 'js/share.js', 'js/confirm-notice.js', 'js/phone-guard.js', 'js/auto-drop.js',
  'icons/favicon.png', 'icons/favicon-32.png', 'icons/favicon-48.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/maskable-512.png', 'icons/badge-mono.png',
];

function ownCache(key) {
  return TRIAL ? key.startsWith('prueba-') : !key.startsWith('prueba-');
}

self.addEventListener('install', (e) => {
  // Pages manda max-age=600. addAll usaría esa caché HTTP y guardaría
  // archivos viejos en la caché nueva. reload pide cada uno al servidor.
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(SHELL.map(async (path) => {
      const url = new URL(path, self.location).href;
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res.ok) throw new Error(path);
      await cache.put(url, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => ownCache(key) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function openNotification(target) {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    // v298: la pestaña de esta app. El worker de /partidos/ no toma una de /partidos/prueba/ (otra base, otro proyecto).
    const scope = self.registration.scope;
    const open = clients.find((client) => client.url && client.url.startsWith(scope)
      && (TRIAL || !client.url.startsWith(`${scope}prueba/`)));
    if (open) {
      open.postMessage({ type: 'open', url: target });
      return open.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
    return undefined;
  });
}

// v297: el texto del aviso local al aceptar: «Confirmado correctamente Tavito · jue 10/12 · 21:00 · Polideportivo
// Colegiales». Sin datos (función vieja), queda «Aceptado». La fecha es el día de Buenos Aires (el ISO no es un instante).
const DIAS_CORTOS_SW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
function shortDaySw(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return `${DIAS_CORTOS_SW[day]} ${m[3]}/${m[2]}`;
}
function acceptedBody(info) {
  const row = info && typeof info === 'object' ? info : {};
  const time = /^\d{1,2}:\d{2}$/.test(String(row.time || '').trim()) ? String(row.time).trim() : '';
  const bits = [String(row.name || '').trim(), shortDaySw(row.date), time, String(row.venueName || '').trim()].filter(Boolean);
  return bits.length ? `Confirmado correctamente ${bits.join(' · ')}` : 'Aceptado';
}

// v297: Aceptar sobre alguien que ya estaba confirmado (409 con alreadyConfirmed): «Tavito ya estaba confirmado».
function alreadyConfirmedBody(info) {
  const name = String(info?.name || '').trim();
  return name ? `${name} ya estaba confirmado` : 'Ya estaba confirmado';
}

// v297: el armado del aviso, igual para el push con la app cerrada y para el que llega con la pestaña a la vista.
function pushNote(payload) {
  const data = (payload && payload.data) || {};
  const title = data.title || payload?.notification?.title || 'Mis Partidos';
  const body = data.body || payload?.notification?.body || '';
  const note = {
    body,
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-mono.png',
    data: {
      url: data.url || './',
      kind: data.kind || '',
      actionToken: data.actionToken || '',
      decideUrl: data.decideUrl || '',
      playerId: data.playerId || '',
      itemId: data.itemId || '',
      tag: data.tag || 'f7c-push',
    },
    tag: data.tag || 'f7c-push',
  };
  if (data.kind === 'alta' && data.actionToken && data.decideUrl) {
    note.actions = [
      { action: 'aceptar', title: 'Aceptar' },
      { action: 'rechazar', title: 'Rechazar' },
    ];
  }
  // v298: «Confirmá lo que anotó X»: los mismos ✅/❌ de «Tenés N pagos para confirmar».
  if (data.kind === 'pago' && data.playerId && data.itemId) {
    note.actions = [
      { action: 'confirmar', title: 'Confirmar' },
      { action: 'rechazar-pago', title: 'Rechazar' },
    ];
  }
  return { title, note };
}

// v298: la app abre en #/confirmar-pago/{jugador}/{pago}/{ok|no} y hace lo mismo que ✅/❌ en la app,
// con la sesión del organizador. Sin sesión, queda esperando hasta que entre.
function payDecisionUrl(data, action) {
  const base = String(data.url || './').split('#')[0];
  const verdict = action === 'confirmar' ? 'ok' : 'no';
  return `${base}#/confirmar-pago/${encodeURIComponent(data.playerId)}/${encodeURIComponent(data.itemId)}/${verdict}`;
}

// v297: con una pestaña de la app a la vista, Firebase no llama a onBackgroundMessage: avisa a la página. La página
// (js/push.js) nos lo devuelve acá y lo mostramos igual que con la app cerrada.
self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type !== 'f7c-show-push' || !msg.payload) return;
  const { title, note } = pushNote(msg.payload);
  event.waitUntil(self.registration.showNotification(title, note));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification?.data || {};
  const action = event.action || '';
  if ((action === 'aceptar' || action === 'rechazar') && data.actionToken && data.decideUrl) {
    event.waitUntil((async () => {
      let ok = false;
      let info = null;
      try {
        const res = await fetch(data.decideUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: data.actionToken, decision: action }),
        });
        ok = res.ok;
        if ((action === 'aceptar' && ok) || res.status === 409) info = await res.json().catch(() => null);
      } catch { ok = false; }
      const body = ok
        ? (action === 'aceptar' ? acceptedBody(info) : 'Rechazado')
        : info?.group === true
          // v339: el jugador tiene invitados; se responde en la app.
          ? (String(info.error || '').trim() || 'Tiene invitados. Abrí la app para responder por todo el grupo.')
          : (action === 'aceptar' && info?.alreadyConfirmed === true ? alreadyConfirmedBody(info) : 'No se pudo. Abrí Jugadores a confirmar.');
      await self.registration.showNotification('Mis Partidos', {
        body,
        icon: 'icons/icon-192.png',
        badge: 'icons/badge-mono.png',
        tag: data.tag || 'f7c-push',
        data: { url: !ok && info?.group === true ? String(data.url || './').split('#')[0] + '#/a-confirmar' : (data.url || './') },
      });
    })());
    return;
  }
  if ((action === 'confirmar' || action === 'rechazar-pago') && data.kind === 'pago' && data.playerId && data.itemId) {
    event.waitUntil(openNotification(payDecisionUrl(data, action)));
    return;
  }
  event.waitUntil(openNotification(data.url || './'));
});

// El worker no puede importar config.js. Copia los mismos campos.
// /prueba/ sigue en mis-partidos-prueba. La app publicada, en futbol-partidos.
const MESSAGING_CONFIG = TRIAL ? {
  apiKey: 'AIzaSyCRdic552hOtfmVnR2LIQVNZOi2dub_2DU',
  authDomain: 'mis-partidos-prueba.firebaseapp.com',
  projectId: 'mis-partidos-prueba',
  storageBucket: 'mis-partidos-prueba.firebasestorage.app',
  messagingSenderId: '131662006103',
  appId: '1:131662006103:web:37bdf25201ab3465742012',
} : {
  apiKey: 'AIzaSyBNtUZP4wxNmzCKtJPYUZPKoP9vV4CM_UY',
  authDomain: 'futbol-partidos.firebaseapp.com',
  projectId: 'futbol-partidos',
  storageBucket: 'futbol-partidos.firebasestorage.app',
  messagingSenderId: '187855618137',
  appId: '1:187855618137:web:71bb2d7b77e6ca886b3148',
};
try {
  importScripts('https://www.gstatic.com/firebasejs/13.0.0/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/13.0.0/firebase-messaging-compat.js');
  firebase.initializeApp(MESSAGING_CONFIG);
  firebase.messaging().onBackgroundMessage((payload) => {
    const { title, note } = pushNote(payload);
    return self.registration.showNotification(title, note);
  });
} catch (error) {
  // Sin el script de mensajería la app sigue. El aviso con la app cerrada no llega.
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!TRIAL && url.origin === self.location.origin && url.pathname.includes('/prueba/')) return;
  const sameOrigin = url.origin === self.location.origin;
  const firebaseSdk = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!sameOrigin && !firebaseSdk) return; // Firestore y demás: siempre a la red

  if (firebaseSdk) {
    // versión fija => cache-first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res;
    })));
    return;
  }
  // App propia: si ya está en la caché, se muestra al toque y se revalida atrás.
  // Sin caché, se espera al servidor. Sin red, queda lo guardado.
  const offline = () => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'));
  const refresh = () => fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
    return res;
  });
  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) {
      refresh().catch(() => {});
      return cached;
    }
    try {
      const res = await refresh();
      if (res.status === 304) return offline();
      return res;
    } catch {
      return offline();
    }
  })());
});
