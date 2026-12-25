const CACHE = 'better90-v2.0';
const FILES = ['./', './index.html', './storage.js', './v2-migration.js', './legacy-logic.js', './tokens.css', './assets/fonts/red-hat-display-latin-wght-normal.woff2', './assets/fonts/red-hat-text-latin-wght-normal.woff2', './targets.js', './recovery.js', './cycles.js', './coach-targets.js', './coach-targets.example.json',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './assets/equipment/incline-chest-press.jpg', './assets/equipment/lat-pulldown.jpg',
  './assets/equipment/pec-deck.jpg', './assets/equipment/dual-adjustable-pulley.jpg',
  './assets/equipment/ez-curl-bar.jpg', './assets/equipment/leg-extension.jpg',
  './assets/equipment/dumbbell-rack.jpg', './assets/equipment/dumbbells-pair.jpg',
  './assets/equipment/leg-press.jpg', './assets/equipment/pull-up-station.jpg',
  './assets/equipment/flat-bench.jpg'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(key => (key.startsWith('better90-') && key !== CACHE) || key.startsWith('project90-')).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(response => response || fetch(event.request)));
});




