const SHELL_CACHE = 'studyvault-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/studyvault-icon.svg',
  '/icons/studyvault-192.png',
  '/icons/studyvault-512.png',
  '/backgrounds/starlight-minimal.png',
  '/backgrounds/galaxy-night.png',
  '/backgrounds/aurora-dream.png',
  '/backgrounds/nebula-pro.png',
  '/backgrounds/purple-horizon.png',
  '/backgrounds/cosmic-slate.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

function openShareDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('studyvault-db', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('shareHandoff')) {
        db.createObjectStore('shareHandoff', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeShareHandoff(formData) {
  const id = `share-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const rawFiles = formData.getAll('files');
  const files = [];

  for (const item of rawFiles) {
    if (item && typeof item.arrayBuffer === 'function') {
      const buffer = await item.arrayBuffer();
      const blob = new Blob([buffer], { type: item.type || 'application/octet-stream' });
      files.push({
        name: item.name || 'shared-file',
        type: item.type || 'application/octet-stream',
        blob,
      });
    }
  }

  const record = {
    id,
    title: formData.get('title')?.toString() || '',
    text: formData.get('text')?.toString() || '',
    url: formData.get('url')?.toString() || '',
    files,
    createdAt: Date.now(),
  };

  const db = await openShareDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('shareHandoff', 'readwrite');
    tx.objectStore('shareHandoff').put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return id;
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Handle Web Share Target POST requests
  if (url.origin === self.location.origin && url.pathname === '/share-target' && event.request.method === 'POST') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const handoffId = await storeShareHandoff(formData);
          return Response.redirect(`/share-target?handoff=${encodeURIComponent(handoffId)}`, 303);
        } catch {
          return Response.redirect('/share-target', 303);
        }
      })(),
    );
    return;
  }

  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // SPA navigation fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy));
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/'))),
    );
    return;
  }

  // Static asset cache-first with background refresh
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.ok && url.pathname.startsWith('/assets/')) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    }),
  );
});
