'use strict';
/* =========================================================================
   Flèches - casse-tête solo
   Toucher une flèche la fait glisser : si la voie est libre elle sort de la
   grille, sinon elle cogne et on perd un cœur. But : vider la grille.
   ========================================================================= */

// <generateur>
// (écrit en ES3 : cette partie est aussi testée telle quelle avec Windows Script Host)
var DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1]; // 0 haut, 1 droite, 2 bas, 3 gauche
var VIDE = -1, MUR = 4;

// générateur pseudo-aléatoire maison (Park-Miller), calcul exact en nombres flottants
function Hasard(graine) {
  var s = graine % 2147483647;
  if (s <= 0) s += 2147483646;
  this.suivant = function () { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
}

function parametres(niv) {
  var n = niv <= 3 ? 4 : niv <= 8 ? 5 : niv <= 15 ? 6 : niv <= 25 ? 7 : niv <= 40 ? 8 : 9;
  var dens = Math.min(0.9, 0.62 + 0.005 * niv);
  // variante : des murs fixes à partir du niveau 12
  var murs = niv < 12 ? 0 : Math.min(Math.floor(n * n * 0.1), 1 + Math.floor((niv - 12) / 5));
  // part minimale de flèches bloquées au départ (le générateur réessaie sinon)
  var minBloq = niv <= 2 ? 0.3 : niv <= 8 ? 0.45 : niv <= 25 ? 0.55 : 0.62;
  return { n: n, dens: dens, murs: murs, minBloq: minBloq };
}

// trajet de la flèche de la case i vers d : nombre de cases franchissables (pas),
// sortie possible (sort) et case de l'obstacle sinon (bloqueur)
function trajet(g, n, i, d) {
  var r = Math.floor(i / n) + DR[d], c = (i % n) + DC[d], pas = 0;
  while (r >= 0 && r < n && c >= 0 && c < n) {
    if (g[r * n + c] !== VIDE) return { pas: pas, sort: false, bloqueur: r * n + c };
    r += DR[d]; c += DC[d]; pas++;
  }
  return { pas: pas, sort: true, bloqueur: -1 };
}

function estFleche(v) { return v >= 0 && v <= 3; }

function flechesLibres(g, n) {
  var l = [], i;
  for (i = 0; i < g.length; i++) if (estFleche(g[i]) && trajet(g, n, i, g[i]).sort) l.push(i);
  return l;
}

// glouton : on retire toutes les flèches libres, tour après tour.
// Retirer une flèche ne fait que libérer de la place, donc si le glouton se bloque,
// le niveau est impossible.
function resoudre(g, n) {
  var t = g.slice(), total = 0, tours = 0, bloques = 0, i, j, libres;
  for (i = 0; i < t.length; i++) if (estFleche(t[i])) total++;
  var restants = total;
  while (restants > 0) {
    libres = flechesLibres(t, n);
    if (tours === 0) bloques = total - libres.length;
    if (!libres.length) return { ok: false, total: total, tours: tours, bloques: bloques };
    for (j = 0; j < libres.length; j++) t[libres[j]] = VIDE;
    restants -= libres.length;
    tours++;
  }
  return { ok: true, total: total, tours: tours, bloques: bloques };
}

// direction tirée parmi celles dont la voie est libre, de préférence les longues
// (elles seront plus souvent barrées par les flèches posées ensuite)
function choisirDirection(g, n, i, rng) {
  var poids = [], somme = 0, d, t, x;
  for (d = 0; d < 4; d++) {
    t = trajet(g, n, i, d);
    poids[d] = t.sort ? (t.pas + 1) * (t.pas + 1) : 0;
    somme += poids[d];
  }
  if (!somme) return -1;
  x = rng.suivant() * somme;
  for (d = 0; d < 4; d++) {
    if (poids[d] && x < poids[d]) return d;
    x -= poids[d];
  }
  for (d = 3; d >= 0; d--) if (poids[d]) return d;
  return -1;
}

// Construction à l'envers : chaque flèche est posée avec une voie libre à ce moment-là,
// donc les retirer dans l'ordre inverse de la pose vide la grille (solvable par construction,
// et vérifié quand même avec le glouton).
function genererNiveau(niv) {
  var p = parametres(niv), n = p.n, N = n * n, meilleur = null;
  var essai, rng, g, ordre, i, j, k, tmp, cible, poses, d, res, score;
  for (essai = 0; essai < 60; essai++) {
    rng = new Hasard(niv * 7919 + essai * 104729 + 17);
    g = []; ordre = [];
    for (i = 0; i < N; i++) { g.push(VIDE); ordre.push(i); }
    for (i = N - 1; i > 0; i--) {
      k = Math.floor(rng.suivant() * (i + 1));
      tmp = ordre[i]; ordre[i] = ordre[k]; ordre[k] = tmp;
    }
    for (j = 0; j < p.murs; j++) g[ordre[j]] = MUR;
    cible = Math.round((N - p.murs) * p.dens);
    poses = 0;
    for (j = p.murs; j < N && poses < cible; j++) {
      d = choisirDirection(g, n, ordre[j], rng);
      if (d >= 0) { g[ordre[j]] = d; poses++; }
    }
    res = resoudre(g, n);
    if (!res.ok || res.total < 4) continue;
    score = res.bloques / res.total + (res.tours >= 3 ? 1 : 0);
    if (!meilleur || score > meilleur.score) meilleur = { niv: niv, n: n, g: g, score: score, res: res, essai: essai };
    if (res.bloques / res.total >= p.minBloq && res.tours >= 3) break;
  }
  return meilleur;
}
// </generateur>

/* ---------------- progression ---------------- */
const CLE = 'fleches-progression';
let prog = lire(CLE, null);
if (!prog || typeof prog !== 'object') prog = {};
if (!(prog.niveau >= 1)) prog.niveau = 1;
if (!prog.etoiles || typeof prog.etoiles !== 'object') prog.etoiles = {};
const sauver = () => ecrire(CLE, prog);

const cache = {};
const niveau = (niv) => cache[niv] || (cache[niv] = genererNiveau(niv));

/* ---------------- état de la partie ---------------- */
let partie = null; // { niv, n, g, els, coeurs, indices, fini }
const COEURS = 3, INDICES = 3;
const FLECHE_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 80V24M28 44l22-22 22 22" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const NOMS_DIR = ['haut', 'droite', 'bas', 'gauche'];

function montrer(ecran) {
  $('#ecran-accueil').hidden = ecran !== 'accueil';
  $('#ecran-jeu').hidden = ecran !== 'jeu';
}

function etoilesTxt(e) { return '★'.repeat(e) + '☆'.repeat(3 - e); }

/* ---------------- écran d'accueil ---------------- */
function rendreAccueil() {
  partie = null;
  const total = Object.values(prog.etoiles).reduce((a, b) => a + (b | 0), 0);
  let boutons = '';
  for (let i = 1; i <= prog.niveau; i++) {
    const e = prog.etoiles[i] | 0;
    boutons += `<button class="niv${i === prog.niveau ? ' courant' : ''}" data-a="jouer" data-n="${i}">
      <b>${i}</b><small class="${e ? 'gagne' : ''}">${i === prog.niveau && !e ? 'nouveau' : etoilesTxt(e)}</small></button>`;
  }
  $('#ecran-accueil').innerHTML = `
    <div class="carte centre accueil-fl">
      <div class="deco" aria-hidden="true">${[1, 0, 2, 3].map((d) => `<i class="tuile-fl d${d}">${FLECHE_SVG.replace('<svg', `<svg style="transform:rotate(${d * 90}deg)"`)}</i>`).join('')}</div>
      <h1>Flèches</h1>
      <p class="muted">Touche les flèches pour les faire sortir de la grille, sans qu'elles se cognent.</p>
      <button class="btn principal gros" data-a="jouer" data-n="${prog.niveau}">▶ Continuer (niveau ${prog.niveau})</button>
      <p class="muted total-et">★ ${total} étoile${total > 1 ? 's' : ''} gagnée${total > 1 ? 's' : ''}</p>
    </div>
    <div class="carte">
      <h2>Niveaux</h2>
      <div class="niveaux">${boutons}</div>
    </div>`;
  montrer('accueil');
}

/* ---------------- partie ---------------- */
function lancer(niv) {
  const L = niveau(niv);
  partie = { niv, n: L.n, g: L.g.slice(), els: [], coeurs: COEURS, indices: INDICES, fini: false };
  const n = L.n, pc = 100 / n;
  const plateau = $('#plateau');
  plateau.style.setProperty('--n', n);
  let html = '';
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, v = partie.g[i];
    const pos = `left:${c * pc}%;top:${r * pc}%`;
    if (v === MUR) html += `<div class="case mur" style="${pos}"><i></i></div>`;
    else html += `<div class="case" style="${pos}"></div>`;
  }
  plateau.innerHTML = html;
  for (let i = 0; i < n * n; i++) {
    const v = partie.g[i];
    if (!estFleche(v)) continue;
    const el = document.createElement('button');
    el.className = 'fl d' + v;
    el.style.left = (i % n) * pc + '%';
    el.style.top = Math.floor(i / n) * pc + '%';
    el.dataset.i = i;
    el.setAttribute('aria-label', 'Flèche vers le ' + NOMS_DIR[v]);
    el.innerHTML = `<i class="tuile-fl d${v}">${FLECHE_SVG.replace('<svg', `<svg style="transform:rotate(${v * 90}deg)"`)}</i>`;
    plateau.appendChild(el);
    partie.els[i] = el;
  }
  $('#fin').hidden = true;
  $('#titre-niveau').textContent = 'Niveau ' + niv;
  majHud();
  montrer('jeu');
}

function restantes() { return partie.g.filter(estFleche).length; }

function majHud(perte) {
  let c = '';
  for (let i = 0; i < COEURS; i++) {
    const cl = i < partie.coeurs ? 'plein' : 'perdu' + (perte && i === partie.coeurs ? ' vient' : '');
    c += `<span class="${cl}">♥</span>`;
  }
  $('#coeurs').innerHTML = c;
  const r = restantes();
  $('#reste').textContent = r + (r > 1 ? ' flèches' : ' flèche');
  const bi = $('#b-indice');
  bi.textContent = `💡 Indice (${partie.indices})`;
  bi.disabled = partie.indices <= 0 || partie.fini;
}

const anime = (el, images, opts) => (el.animate ? el.animate(images, opts) : null);
const decal = (d, k) => `translate(${DC[d] * k}%,${DR[d] * k}%)`; // k en % de la taille d'une case

function toucher(el) {
  if (!partie || partie.fini || el.dataset.occupe) return;
  const i = +el.dataset.i, d = partie.g[i], n = partie.n;
  if (!estFleche(d)) return;
  const t = trajet(partie.g, n, i, d);
  el.classList.remove('indice');
  if (t.sort) {
    // la flèche s'en va
    partie.g[i] = VIDE;
    partie.els[i] = null;
    el.dataset.occupe = '1';
    el.disabled = true;
    const dist = (t.pas + 1.2) * 100, duree = 110 + 55 * (t.pas + 1);
    const a = anime(el, [
      { transform: 'translate(0,0)', opacity: 1 },
      { transform: decal(d, dist * 0.6), opacity: 1, offset: 0.6 },
      { transform: decal(d, dist), opacity: 0 },
    ], { duration: duree, easing: 'cubic-bezier(.45,0,.85,.55)', fill: 'forwards' });
    if (a) a.onfinish = () => el.remove(); else el.remove();
    if (restantes() === 0) {
      const p = partie;
      p.fini = true;
      setTimeout(() => { if (partie === p) gagner(); }, duree + 150);
    }
    majHud();
    return;
  }
  // la flèche cogne l'obstacle et revient
  el.dataset.occupe = '1';
  const k = t.pas * 100, aller = 60 + 55 * t.pas, choc = 260, tot = 2 * aller + choc;
  const o = (ms) => ms / tot;
  const px = DR[d] !== 0 ? 1 : 0, py = DR[d] !== 0 ? 0 : 1; // axe perpendiculaire pour la secousse
  const sec = (s) => `translate(${DC[d] * k + px * s}%,${DR[d] * k + py * s}%)`;
  // (l'adoucissement est donné par segment : celui d'un keyframe vaut jusqu'au suivant)
  const a = anime(el, [
    { transform: 'translate(0,0)', offset: 0, easing: 'ease-in' },
    { transform: decal(d, k + 14), offset: o(aller), easing: 'ease-out' },
    { transform: sec(-9), offset: o(aller + choc * 0.3) },
    { transform: sec(9), offset: o(aller + choc * 0.55) },
    { transform: sec(-5), offset: o(aller + choc * 0.8) },
    { transform: decal(d, k), offset: o(aller + choc), easing: 'ease-in-out' },
    { transform: 'translate(0,0)', offset: 1 },
  ], { duration: tot });
  const finir = () => { delete el.dataset.occupe; };
  if (a) a.onfinish = finir; else finir();
  const p = partie;
  setTimeout(() => {
    if (partie !== p) return;
    const cible = t.bloqueur < 0 ? null : (p.els[t.bloqueur] || $('#plateau').children[t.bloqueur]);
    if (cible) { cible.classList.remove('heurte'); void cible.offsetWidth; cible.classList.add('heurte'); }
    if (navigator.vibrate) { try { navigator.vibrate(70); } catch (e) { /* refusé */ } }
  }, aller);
  p.coeurs--;
  if (p.coeurs <= 0) {
    p.fini = true;
    setTimeout(() => { if (partie === p) perdre(); }, tot + 120);
  }
  majHud(true);
}

function indice() {
  if (!partie || partie.fini || partie.indices <= 0) return;
  const libres = flechesLibres(partie.g, partie.n);
  if (!libres.length) return;
  const i = libres[Math.floor(Math.random() * libres.length)];
  const el = partie.els[i];
  if (!el) return;
  partie.indices--;
  partie.els.forEach((e) => e && e.classList.remove('indice'));
  void el.offsetWidth;
  el.classList.add('indice');
  setTimeout(() => el.classList.remove('indice'), 2600);
  majHud();
}

function gagner() {
  if (!partie) return;
  const niv = partie.niv, e = partie.coeurs;
  prog.etoiles[niv] = Math.max(prog.etoiles[niv] | 0, e);
  prog.niveau = Math.max(prog.niveau, niv + 1);
  sauver();
  const mots = ['', 'Ouf, de justesse !', 'Bien joué !', 'Parfait, sans une égratignure !'];
  const fin = $('#fin');
  fin.innerHTML = `<div class="boite-fin">
    <div class="et-fin">${[0, 1, 2].map((x) => `<span class="${x < e ? 'gagne' : ''}" style="animation-delay:${0.15 + x * 0.18}s">★</span>`).join('')}</div>
    <h2>Niveau ${niv} réussi</h2><p>${mots[e]}</p>
    <div class="boutons">
      <button class="btn principal gros" data-a="jouer" data-n="${niv + 1}">Niveau ${niv + 1} ▶</button>
      <button class="btn" data-a="recommencer">🔄 Rejouer</button>
      <button class="btn" data-a="niveaux">Niveaux</button>
    </div></div>`;
  fin.hidden = false;
  majHud();
}

function perdre() {
  if (!partie) return;
  const fin = $('#fin');
  fin.innerHTML = `<div class="boite-fin">
    <div class="gros-ico">💔</div>
    <h2>Plus de cœurs !</h2><p class="muted">Une flèche ne sort que si rien ne lui barre la route jusqu'au bord.</p>
    <div class="boutons">
      <button class="btn principal gros" data-a="recommencer">🔄 Recommencer le niveau</button>
      <button class="btn" data-a="niveaux">Niveaux</button>
    </div></div>`;
  fin.hidden = false;
  majHud();
}

/* ---------------- règles ---------------- */
function ouvrirModale(html) {
  const m = $('#modale');
  $('.boite', m).innerHTML = `<button class="mini fermer" data-a="fermer" title="Fermer">✕</button>${html}`;
  m.hidden = false;
}
const fermerModale = () => { $('#modale').hidden = true; };
const REGLES = `<h2>📖 Règles : Flèches</h2>
  <ol class="regles">
    <li>Touche une flèche : elle glisse tout droit dans le sens qu'elle indique.</li>
    <li>Si rien ne lui barre la route jusqu'au bord, elle sort de la grille.</li>
    <li>Sinon elle cogne l'obstacle, revient à sa place… et tu perds un <span class="rouge-c">♥</span>. À 0 cœur, on recommence le niveau.</li>
    <li>Vide toute la grille pour gagner. ★★★ si tu n'as perdu aucun cœur.</li>
    <li>Plus loin apparaissent des <b>murs</b> : ils ne bougent jamais et bloquent les flèches.</li>
    <li>💡 Coincé ? Un indice fait clignoter une flèche qui peut sortir (3 par niveau).</li>
  </ol>
  <p class="muted">Chaque niveau peut toujours être vidé.</p>`;

/* ---------------- évènements ---------------- */
const actions = {
  jouer: (b) => { const n = +b.dataset.n; if (n >= 1 && n <= prog.niveau) { lancer(n); window.scrollTo(0, 0); } },
  niveaux: () => { rendreAccueil(); window.scrollTo(0, 0); },
  recommencer: () => { if (partie) lancer(partie.niv); },
  indice,
  fermer: fermerModale,
};
document.addEventListener('click', (e) => {
  const fl = e.target.closest('.fl');
  if (fl && fl.parentNode && fl.parentNode.id === 'plateau') { toucher(fl); return; }
  const b = e.target.closest('[data-a]');
  if (b && actions[b.dataset.a]) actions[b.dataset.a](b);
});
$('#modale').addEventListener('click', (e) => { if (e.target.id === 'modale') fermerModale(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerModale(); });
$('#b-regles').onclick = () => ouvrirModale(REGLES);
// le bouton « 📺 Télé » ajouté par commun.js ne sert à rien ici (pas de réponse secrète)
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.barre .actions .btn').forEach((b) => { if (b.textContent.includes('📺')) b.remove(); });
});

rendreAccueil();
