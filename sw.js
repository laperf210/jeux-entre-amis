'use strict';
// Permet de jouer hors connexion une fois l'appli ouverte (mode un seul téléphone, GitHub Pages).
// Réseau d'abord (pour avoir toujours la dernière version), cache si pas de réseau.
const CACHE = 'jeux-v6';
const FICHIERS = [
  './', 'accueil.html', 'index.html', 'style.css', 'commun.js', 'icone.svg', 'app.webmanifest',
  'hote.html', 'hote.js', 'questions.js',
  'pilepoil/hote.html', 'pilepoil/hote.js', 'pilepoil/cartes.js', 'pilepoil/pilepoil.css', 'pilepoil/icone.svg',
  'vitemot/hote.html', 'vitemot/hote.js', 'vitemot/cartes.js', 'vitemot/vitemot.css', 'vitemot/icone.svg',
  'famille.js', 'famille.css',
  'commetous/hote.html', 'commetous/jeu.js', 'commetous/questions.js', 'commetous/icone.svg',
  'justechiffre/hote.html', 'justechiffre/jeu.js', 'justechiffre/questions.js', 'justechiffre/icone.svg',
  'sansledire/hote.html', 'sansledire/jeu.js', 'sansledire/mots.js', 'sansledire/icone.svg',
  'unelettre/hote.html', 'unelettre/jeu.js', 'unelettre/icone.svg',
  'empilo/hote.html', 'empilo/jeu.js', 'empilo/jeu.css', 'empilo/icone.svg',
  'fleches/hote.html', 'fleches/jeu.js', 'fleches/jeu.css', 'fleches/icone.svg',
  'zigzag/hote.html', 'zigzag/formes.js', 'zigzag/formes2.js', 'zigzag/jeu.js', 'zigzag/jeu.css', 'zigzag/icone.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).pathname.includes('/api/')) return;
  e.respondWith(
    // no-cache : on redemande toujours au serveur si le fichier a changé (sinon le navigateur garde jusqu'à 10 min l'ancienne version)
    fetch(req, { cache: 'no-cache' }).then((r) => {
      if (r.ok && new URL(req.url).origin === location.origin) { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(req, copie)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('accueil.html')))
  );
});
