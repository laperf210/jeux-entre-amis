'use strict';
/* =========================================================================
   Quiz Party - code commun à l'écran animateur et à la page joueur
   ========================================================================= */

// catégories proposées par défaut (l'animateur peut en ajouter)
const CATS_DEFAUT = [
  { id: 'culture', nom: 'Culture générale', ico: '🧠', coul: '#4c6ef5' },
  { id: 'sport', nom: 'Sport', ico: '⚽', coul: '#f08c00' },
  { id: 'cinema', nom: 'Cinéma', ico: '🎬', coul: '#e03131' },
  { id: 'musique', nom: 'Musique', ico: '🎵', coul: '#ae3ec9' },
  { id: 'blindtest', nom: 'Blind test', ico: '🎧', coul: '#e64980' },
  { id: 'histoire', nom: 'Histoire-Géo', ico: '🌍', coul: '#2f9e44' },
  { id: 'sciences', nom: 'Sciences', ico: '🔬', coul: '#1098ad' },
];
// couleurs des équipes, puis des catégories ajoutées
const COULEURS = ['#e03131', '#1971c2', '#2f9e44', '#f08c00', '#9c36b5', '#0c8599'];
const COULEURS_PERSO = ['#fab005', '#74b816', '#7048e8', '#d6336c', '#15aabf', '#fd7e14', '#868e96'];

// Mode « un seul appareil » : tout se joue sur ce téléphone, sans serveur.
// Automatique hors du serveur du PC (ex. GitHub Pages) ; forçable avec ?local dans l'adresse.
// (les jeux « en famille » sont toujours sur un seul appareil : <html data-local>)
const MODE_LOCAL = location.protocol === 'file:' || /[?&]local\b/.test(location.search)
  || !/^(localhost|127\.0\.0\.1|\[::1\]|\d+\.\d+\.\d+\.\d+)$/.test(location.hostname)
  || document.documentElement.hasAttribute('data-local');
if (MODE_LOCAL) document.documentElement.classList.add('mode-local'); // masque ce qui sert aux téléphones des joueurs
if (MODE_LOCAL && /[?&]local\b/.test(location.search)) {
  // garde ?local sur les liens entre les pages
  document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('a[href$=".html"]').forEach((a) => { a.href += '?local'; }));
}

const $ = (s, r = document) => r.querySelector(s);
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const sansAccent = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const lire = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };
// Mode télé : le téléphone est projeté sur la télé (recopie d'écran), donc les réponses
// secrètes sont masquées (●●●) pendant qu'on les tape. Bouton 📺 dans la barre du haut.
const MODE_TELE = MODE_LOCAL && lire('mode-tele', false) === true;
if (MODE_TELE) document.documentElement.classList.add('mode-tele');
// champ de réponse secrète : masqué en mode télé (et sans suggestions du clavier, qui s'afficheraient sur la télé)
const champSecret = (attrs) => `<input ${attrs} type="${MODE_TELE ? 'password' : 'text'}" autocomplete="${MODE_TELE ? 'new-password' : 'off'}" autocorrect="off" autocapitalize="off" spellcheck="false">`;
if (MODE_LOCAL) {
  document.addEventListener('DOMContentLoaded', () => {
    const zone = document.querySelector('.barre .actions');
    if (!zone) return;
    const b = document.createElement('button');
    b.className = 'btn' + (MODE_TELE ? ' actif' : '');
    b.title = 'Mode télé : pour projeter le téléphone sur la télé, les réponses secrètes sont masquées';
    b.textContent = MODE_TELE ? '📺 Télé ✓' : '📺 Télé';
    b.onclick = () => {
      const oui = !MODE_TELE;
      if (oui && !confirm('Mode télé : les réponses secrètes seront masquées (●●●) pendant qu\'on les tape, pour projeter le téléphone sur la télé.\n\nActiver ?')) return;
      ecrire('mode-tele', oui);
      location.reload();
    };
    zone.insertBefore(b, zone.children[1] || null);
  });
}

function melanger(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// heure commune : celle du serveur (les chronos sont les mêmes sur tous les appareils)
let decalage = 0;
const majHeure = (now) => { if (now) decalage = now - Date.now(); };
const maintenant = () => Date.now() + decalage;

// camembert : une part par catégorie, pleine quand elle est gagnée
function camembert(cats, parts, taille = 40) {
  const n = cats.length, r = 46;
  if (!n) return '';
  let s = `<svg class="cam" viewBox="0 0 100 100" width="${taille}" height="${taille}" aria-hidden="true">`;
  cats.forEach((c, i) => {
    const op = parts.includes(c.id) ? 1 : 0.13;
    if (n === 1) { s += `<circle cx="50" cy="50" r="${r}" fill="${c.coul}" fill-opacity="${op}"/>`; return; }
    const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
    const p = (a) => `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
    s += `<path d="M50 50 L${p(a0)} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)} Z" fill="${c.coul}" fill-opacity="${op}" stroke="#12131f" stroke-width="2"/>`;
  });
  return s + `<circle cx="50" cy="50" r="${r + 2}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/></svg>`;
}
