'use strict';
/* =========================================================================
   Flèches Zigzag - casse-tête solo
   De longues flèches tortueuses remplissent un dessin. Toucher une flèche la
   fait partir droit devant sa pointe, le corps suit comme un serpent. Si une
   autre flèche lui barre la route, elle cogne et on perd un cœur.
   Pièges : miroirs (font tourner), glace (dégèle après N sorties), cadenas
   (s'ouvre quand la flèche à la clé est sortie).
   ========================================================================= */
const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1]; // 0 haut, 1 droite, 2 bas, 3 gauche
const TOURNE = { '/': [1, 0, 3, 2], '\\': [3, 2, 1, 0] }; // direction d'arrivée -> direction de départ
const VERSION = 2; // à augmenter si le générateur change (les parties en cours ne sont alors plus reprises)

const MODES = {
  facile: { nom: 'Facile', coeurs: 3, indices: 3, taille: [20, 30], geant: [34, 42], long: [3, 11], essais: 3, chaine: 0.8, visee: true },
  inter: { nom: 'Intermédiaire', coeurs: 2, indices: 2, taille: [28, 40], geant: [46, 56], long: [5, 20], essais: 4, chaine: 2, visee: false },
  pro: { nom: 'Pro', coeurs: 1, indices: 1, taille: [38, 52], geant: [60, 74], long: [7, 36], essais: 5, chaine: 4, visee: false },
};
const ORDRE_MODES = Object.keys(MODES);
const PETITES = FORMES.filter((f) => !f.g), GRANDES = FORMES.filter((f) => f.g);

/* ---------------- choix du dessin et des pièges ---------------- */
const estGeant = (niv) => niv % 5 === 0;
function choisirForme(cleMode, niv) {
  const im = ORDRE_MODES.indexOf(cleMode), liste = estGeant(niv) ? GRANDES : PETITES;
  const k = estGeant(niv) ? niv / 5 - 1 : niv - 1 - Math.floor(niv / 5);
  // chaque difficulté commence ailleurs dans la liste ; au tour suivant les dessins sont retournés
  return { forme: liste[(k + im * Math.round(liste.length / 3)) % liste.length], envers: Math.floor(k / liste.length) % 2 === 1 };
}
function pieges(cleMode, niv, rng) {
  const im = ORDRE_MODES.indexOf(cleMode), debut = [[4, 7, 11], [2, 3, 4], [1, 2, 3]][im], g = estGeant(niv) ? 1.7 : 1;
  const nb = (d, base, max) => (niv < d ? 0 : Math.round(Math.min(max, base + (niv - d) / 8) * g));
  const p = { miroirs: nb(debut[0], 2 + im * 2, 6 + im * 4), glaces: nb(debut[1], 1 + im, 3 + im * 2), cles: Math.min(4, nb(debut[2], 1 + im * 0.5, 2 + im)) };
  // un niveau sur trois environ met un seul piège en vedette, en plus grand nombre
  const r = rng();
  if (niv > debut[2] && r < 0.33) {
    const star = ['miroirs', 'glaces', 'cles'][Math.floor(r * 9)];
    for (const k in p) p[k] = k === star ? Math.ceil(p[k] * 1.8) : 0;
    p.cles = Math.min(4, p.cles);
  }
  return p;
}

/* ---------------- générateur ---------------- */
// pseudo-aléatoire à graine : même niveau = même grille pour tout le monde
function Hasard(graine) {
  let s = graine % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
}

function dansMorceau(p, x, y, mini) {
  if (p[1] === 'e') return ((x - p[2]) / p[4]) ** 2 + ((y - p[3]) / p[5]) ** 2 <= 1;
  if (p[1] === 'r') return x >= p[2] && x < p[2] + p[4] && y >= p[3] && y < p[3] + p[5];
  const t = p[2];
  if (p[1] === 'l') {
    const e = Math.max(p[3] / 2, mini);
    for (let i = 2; i < t.length; i += 2) {
      const ax = t[i - 2], ay = t[i - 1], dx = t[i] - ax, dy = t[i + 1] - ay;
      const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(x - ax - k * dx, y - ay - k * dy) <= e) return true;
    }
    return false;
  }
  let dedans = false;
  for (let i = 0, j = t.length - 2; i < t.length; j = i, i += 2) {
    if ((t[i + 1] > y) !== (t[j + 1] > y) && x < (t[j] - t[i]) * (y - t[i + 1]) / (t[j + 1] - t[i + 1]) + t[i]) dedans = !dedans;
  }
  return dedans;
}
// dessin -> cases : la couleur de chaque case, ou null en dehors
function dessiner(forme, N, envers) {
  const g = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = (c + 0.5) * 100 / N, y = (r + 0.5) * 100 / N;
    let coul = null;
    for (const p of forme.m) if (dansMorceau(p, envers ? 100 - x : x, y, 55 / N)) coul = p[0];
    g.push(coul);
  }
  return g;
}

// miroirs posés dans le dessin, jamais côte à côte
function poserMiroirs(couleurs, N, nb, rng) {
  const mir = {};
  for (let e = 0; e < nb * 40 && Object.keys(mir).length < nb; e++) {
    const r = 2 + Math.floor(rng() * (N - 4)), c = 2 + Math.floor(rng() * (N - 4)), i = r * N + c;
    if (![i, i - 1, i + 1, i - N, i + N].every((v) => couleurs[v] !== null)) continue;
    if (Object.keys(mir).some((m) => Math.abs(Math.floor(m / N) - r) + Math.abs((m % N) - c) < 5)) continue;
    mir[i] = rng() < 0.5 ? '/' : '\\';
  }
  return mir;
}

/* On « épluche » le dessin plein : à chaque étape on choisit une flèche dont la route (miroirs
   compris) mène dehors sans rencontrer aucune case pas encore attribuée. Vider la grille dans
   cet ordre marche donc toujours : chaque niveau est faisable par construction (et revérifié).
   La flèche est d'autant plus intéressante que sa route traverse des flèches déjà tracées. */
function construire(couleurs, N, mir, mode, rng) {
  const libre = couleurs.map((c, i) => c !== null && !mir[i]);
  const qui = new Array(N * N).fill(-1);
  const fleches = [];
  const voisin = (i, d) => {
    const r = Math.floor(i / N) + DR[d], c = (i % N) + DC[d];
    return r < 0 || c < 0 || r >= N || c >= N ? -1 : r * N + c;
  };
  const degre = (i, sans) => {
    let n = 0;
    for (let d = 0; d < 4; d++) { const v = voisin(i, d); if (v >= 0 && libre[v] && !(sans && sans.has(v))) n++; }
    return n;
  };
  // mémoire des routes : gene = case qui bloquait au dernier calcul, prof = profondeur une fois la voie ouverte
  const gene = new Int32Array(N * N * 4).fill(-1), prof = new Int32Array(N * N * 4).fill(-1), devie = new Uint8Array(N * N * 4);
  const route = (i, d0) => {
    const k = i * 4 + d0;
    if (prof[k] >= 0) return prof[k];
    if (gene[k] >= 0 && libre[gene[k]]) return -1;
    let p = 0, v = i, d = d0, tours = 0;
    while ((v = voisin(v, d)) >= 0) {
      if (libre[v]) { gene[k] = v; return -1; }
      if (mir[v]) { d = TOURNE[mir[v]][d]; tours++; }
      if (qui[v] >= 0) p = Math.max(p, fleches[qui[v]].prof + 1);
    }
    devie[k] = tours ? 1 : 0;
    return (prof[k] = p);
  };
  // case isolée : on l'ajoute au bout d'une flèche voisine, sinon elle reste vide
  const ranger = () => {
    for (let i = 0; i < N * N; i++) {
      if (!libre[i] || degre(i)) continue;
      libre[i] = false;
      for (let d = 0; d < 4; d++) {
        const v = voisin(i, d);
        if (v < 0 || qui[v] < 0) continue;
        const f = fleches[qui[v]];
        if (f.cases[f.cases.length - 1] === v) { f.cases.push(i); qui[i] = qui[v]; break; }
      }
    }
  };
  ranger();
  let profMax = 0;
  for (;;) {
    const cand = [];
    for (let i = 0; i < N * N; i++) {
      if (!libre[i]) continue;
      for (let d = 0; d < 4; d++) {
        const cou = voisin(i, (d + 2) % 4);
        if (cou < 0 || !libre[cou]) continue;
        const p = route(i, d);
        if (p >= 0) cand.push([i, d, cou, p]);
      }
    }
    if (!cand.length) break;
    let mieux = null;
    for (let k = 0; k < 18; k++) {
      const [tete, d, cou, pr] = cand[Math.floor(rng() * cand.length)];
      const but = Math.round(mode.long[0] + rng() * (mode.long[1] - mode.long[0]));
      const cases = [tete, cou], pris = new Set(cases);
      let sens = (d + 2) % 4;
      while (cases.length < but) {
        const ici = cases[cases.length - 1];
        let choix = -1, note = 1e9, sensChoix = 0;
        for (let e = 0; e < 4; e++) {
          const v = voisin(ici, e);
          if (v < 0 || !libre[v] || pris.has(v)) continue;
          const autre = couleurs[v] !== couleurs[ici];
          if (autre && cases.length >= mode.long[0]) continue; // rester dans sa couleur
          const n = degre(v, pris) + rng() * 1.6 + (autre ? 6 : 0) - (e === sens ? 0.4 : 0);
          if (n < note) { note = n; choix = v; sensChoix = e; }
        }
        if (choix < 0) break;
        cases.push(choix); pris.add(choix); sens = sensChoix;
      }
      let orphelins = 0;
      for (const x of cases) for (let e = 0; e < 4; e++) {
        const v = voisin(x, e);
        if (v >= 0 && libre[v] && !pris.has(v) && !degre(v, pris)) orphelins++;
      }
      const note = 2.2 * Math.min(1, cases.length / mode.long[1] * 1.5) + (cases.length < 3 ? -1.2 : 0)
        + mode.chaine * pr / (profMax + 1) - 0.6 * orphelins + (devie[tete * 4 + d] ? 1.2 : 0) + rng() * 0.3;
      if (!mieux || note > mieux.note) mieux = { note, cases, d, prof: pr };
    }
    const id = fleches.length;
    fleches.push({ cases: mieux.cases, d: mieux.d, prof: mieux.prof });
    profMax = Math.max(profMax, mieux.prof);
    for (const x of mieux.cases) { libre[x] = false; qui[x] = id; }
    ranger();
  }
  return fleches;
}

// L'ordre de construction est une solution : une flèche gelée ou cadenassée reste possible tant que
// le nombre de sorties demandé, ou la flèche à la clé, vient avant elle dans cet ordre.
function pieger(fleches, p, rng) {
  const n = fleches.length, pris = new Set();
  const tirer = (a, b, ok = () => true) => {
    for (let e = 0; e < 40; e++) { const k = Math.floor(a + rng() * (b - a)); if (k < n && !pris.has(k) && ok(fleches[k])) { pris.add(k); return k; } }
    return -1;
  };
  for (let j = 0; j < p.cles; j++) {
    const b = tirer(n * 0.35, n * 0.95, (f) => f.cases.length > 4);
    if (b < 0) continue;
    const a = tirer(b * 0.35, b, (f) => f.cases.length > 3);
    if (a < 0) { pris.delete(b); continue; }
    fleches[a].cle = j; fleches[b].cadenas = a; fleches[b].serie = j;
  }
  for (let j = 0; j < p.glaces; j++) {
    const k = tirer(Math.max(3, n * 0.15), n * 0.9, (f) => f.cases.length > 4);
    if (k >= 0) fleches[k].glace = Math.max(2, Math.round(k * (0.35 + rng() * 0.5)));
  }
}

// route devant la pointe : cases parcourues, direction finale et flèche qui bloque (-1 = sortie libre)
function trajet(occ, N, f, mir) {
  let r = Math.floor(f.cases[0] / N) + DR[f.d], c = (f.cases[0] % N) + DC[f.d], d = f.d;
  const voie = [];
  while (r >= 0 && c >= 0 && r < N && c < N && voie.length < 9 * N) {
    const i = r * N + c;
    if (occ[i] >= 0) return { voie, d, bloqueur: occ[i] };
    voie.push(i);
    if (mir[i]) d = TOURNE[mir[i]][d];
    r += DR[d]; c += DC[d];
  }
  return { voie, d, bloqueur: -1 };
}
function occupation(fleches, N) {
  const occ = new Array(N * N).fill(-1);
  fleches.forEach((f, k) => { if (f) f.cases.forEach((i) => { occ[i] = k; }); });
  return occ;
}
const retenue = (fleches, f, sortis) => (f.glace > sortis ? 'glace' : f.cadenas !== undefined && fleches[f.cadenas] ? 'cadenas' : '');
// retire toutes les flèches libres, tour après tour (retirer ne fait que libérer de la place)
function resoudre(fleches, N, mir) {
  const reste = fleches.slice();
  let n = reste.length, tours = 0, libres0 = 0;
  while (n) {
    const occ = occupation(reste, N), sortis = fleches.length - n;
    const l = reste.map((f, k) => (f && !retenue(reste, f, sortis) && trajet(occ, N, f, mir).bloqueur < 0 ? k : -1)).filter((k) => k >= 0);
    if (!l.length) return { ok: false, tours, libres0 };
    if (!tours) libres0 = l.length;
    l.forEach((k) => { reste[k] = null; });
    n -= l.length; tours++;
  }
  return { ok: true, tours, libres0 };
}

function genererNiveau(cleMode, niv) {
  const mode = MODES[cleMode], im = ORDRE_MODES.indexOf(cleMode), geant = estGeant(niv);
  const { forme, envers } = choisirForme(cleMode, niv), t = geant ? mode.geant : mode.taille;
  const N = Math.min(t[1], t[0] + Math.floor((niv - 1) / (geant ? 5 : 3)));
  const couleurs = dessiner(forme, N, envers);
  let mieux = null;
  for (let e = 0; e < (geant ? 2 : mode.essais); e++) {
    const rng = Hasard(niv * 7919 + im * 611953 + e * 104729 + 31);
    const p = pieges(cleMode, niv, rng), mir = poserMiroirs(couleurs, N, p.miroirs, rng);
    const fleches = construire(couleurs, N, mir, mode, rng);
    pieger(fleches, p, rng);
    const res = resoudre(fleches, N, mir);
    if (!res.ok) continue;
    const note = res.tours / Math.sqrt(fleches.length) - 4 * res.libres0 / fleches.length;
    if (!mieux || note > mieux.note) mieux = { note, fleches, res, mir };
  }
  const { fleches, res, mir } = mieux;
  let r0 = N, r1 = 0, c0 = N, c1 = 0;
  couleurs.forEach((x, i) => { if (x === null) return; const r = Math.floor(i / N), c = i % N; r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); });
  teinter(fleches, couleurs, N);
  return { forme, N, couleurs, fleches, res, mir, geant, cadre: { x: c0 - 1, y: r0 - 1, l: c1 - c0 + 3, h: r1 - r0 + 3 } };
}

// couleur = celle du dessin (majoritaire), en variant la nuance entre flèches voisines
const rvb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const melange = (hex, vers, k) => '#' + rvb(hex).map((x) => Math.round(x + (vers - x) * k).toString(16).padStart(2, '0')).join('');
function teinter(fleches, couleurs, N) {
  const occ = occupation(fleches, N);
  fleches.forEach((f, k) => {
    const n = {};
    f.cases.forEach((i) => { n[couleurs[i]] = (n[couleurs[i]] || 0) + 1; });
    f.base = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    const vus = [0, 0, 0];
    f.cases.forEach((i) => [i - N, i + N, i % N ? i - 1 : -1, i % N < N - 1 ? i + 1 : -1].forEach((v) => {
      const o = occ[v];
      if (o >= 0 && o < k && fleches[o].base === f.base) vus[fleches[o].nuance]++;
    }));
    f.nuance = vus.indexOf(Math.min(...vus));
    const [r, v, b] = rvb(f.base), sombre = 0.3 * r + 0.59 * v + 0.11 * b < 105; // couleurs foncées : on n'assombrit pas
    f.coul = (sombre ? [melange(f.base, 255, 0.2), melange(f.base, 255, 0.5), melange(f.base, 255, 0.34)]
      : [f.base, melange(f.base, 255, 0.42), melange(f.base, 0, 0.27)])[f.nuance];
  });
}

/* ---------------- progression ---------------- */
const CLE = 'zigzag-progression', AVANCE = 2; // niveaux ouverts d'avance, pour ne pas rester coincé
let prog = lire(CLE, null);
if (!prog || typeof prog !== 'object') prog = {};
if (!MODES[prog.mode]) prog.mode = 'facile';
if (!prog.vus) prog.vus = {};
for (const k of ORDRE_MODES) {
  if (!prog[k] || !(prog[k].niveau >= 1)) prog[k] = { niveau: 1, parfaits: {} };
  if (!prog[k].parfaits) prog[k].parfaits = {};
  if (!prog[k].faits) { prog[k].faits = {}; for (let i = 1; i < prog[k].niveau; i++) prog[k].faits[i] = 1; }
  if (prog[k].encours && prog[k].encours.v !== VERSION) delete prog[k].encours;
}
const sauver = () => ecrire(CLE, prog);
let cache = null; // un seul niveau gardé en mémoire
const niveau = (mode, niv) => (cache && cache.id === mode + niv ? cache.L : (cache = { id: mode + niv, L: genererNiveau(mode, niv) }).L);
const ouvert = (p) => p.niveau + AVANCE;
const aFaire = (p) => { let n = 1; while (p.faits[n]) n++; return n; };

/* ---------------- accueil ---------------- */
let partie = null;
function montrer(ecran) {
  $('#ecran-accueil').hidden = ecran !== 'accueil';
  $('#ecran-jeu').hidden = ecran !== 'jeu';
}
function rendreAccueil() {
  partie = null;
  const p = prog[prog.mode], suite = aFaire(p), e = p.encours;
  let nivs = '';
  for (let i = ouvert(p); i >= 1; i--) {
    const fait = p.faits[i];
    nivs += `<button class="niv${i === suite ? ' courant' : ''}${estGeant(i) ? ' geant' : ''}" data-a="jouer" data-n="${i}"><b>${i}</b><span>${fait ? choisirForme(prog.mode, i).forme.ico : '❔'}</span><small>${fait ? (p.parfaits[i] ? '★' : '✓') : estGeant(i) ? 'géant' : 'nouveau'}</small></button>`;
  }
  $('#ecran-accueil').innerHTML = `
    <div class="carte centre">
      <h1>Flèches Zigzag</h1>
      <p class="muted">De longues flèches cachent un dessin. Fais-les toutes sortir, dans le bon ordre, sans qu'elles se cognent.</p>
      <div class="modes" role="group" aria-label="Difficulté">${ORDRE_MODES.map((k) => `<button class="mode ${k}${k === prog.mode ? ' actif' : ''}" data-a="mode" data-m="${k}" aria-pressed="${k === prog.mode}"><b>${MODES[k].nom}</b><span class="c">${'♥'.repeat(MODES[k].coeurs)}</span><small>${Object.keys(prog[k].faits).length} réussi${Object.keys(prog[k].faits).length > 1 ? 's' : ''}</small></button>`).join('')}</div>
      ${e ? `<button class="btn principal gros" data-a="reprendre">▶ Reprendre le niveau ${e.niv}</button>` : `<button class="btn principal gros" data-a="jouer" data-n="${suite}">▶ Jouer le niveau ${suite}</button>`}
    </div>
    <div class="carte"><h2>Niveaux · ${MODES[prog.mode].nom}</h2><div class="niveaux">${nivs}</div></div>`;
  montrer('accueil');
}

/* ---------------- vue : zoom et déplacement (une unité = une case) ---------------- */
const plateau = $('#plateau');
const vue = { cx: 0, cy: 0, z: 1, u: 1, l: 1, h: 1, anim: 0 };
const echelle = () => vue.u * vue.z; // pixels par case
const zMax = () => Math.max(1, 52 / vue.u);
function cadrer() {
  if (!partie) return;
  const K = partie.L.cadre, e = echelle(), vl = vue.l / e, vh = vue.h / e;
  const borne = (c, a, t, v) => (v >= t ? a + t / 2 : Math.min(a + t - v / 2, Math.max(a + v / 2, c)));
  vue.cx = borne(vue.cx, K.x, K.l, vl); vue.cy = borne(vue.cy, K.y, K.h, vh);
  plateau.setAttribute('viewBox', `${vue.cx - vl / 2} ${vue.cy - vh / 2} ${vl} ${vh}`);
}
function mesurer() {
  if (!partie || !plateau.clientWidth) return;
  const K = partie.L.cadre;
  vue.l = plateau.clientWidth; vue.h = plateau.clientHeight;
  vue.u = Math.min(vue.l / K.l, vue.h / K.h);
  vue.z = Math.min(zMax(), Math.max(1, vue.z));
  cadrer();
}
new ResizeObserver(mesurer).observe(plateau);
function enCase(x, y) {
  const b = plateau.getBoundingClientRect(), e = echelle();
  return [vue.cx + (x - b.left - vue.l / 2) / e, vue.cy + (y - b.top - vue.h / 2) / e];
}
// zoome en gardant sous le doigt le point (x, y) de l'écran
function zoomer(z, x, y) {
  const [a, b] = enCase(x, y);
  vue.z = Math.min(zMax(), Math.max(1, z));
  const [c, d] = enCase(x, y);
  vue.cx += a - c; vue.cy += b - d;
  cadrer();
}
function zoomDoux(z, x, y) {
  const b = plateau.getBoundingClientRect();
  if (x === undefined) { x = b.left + b.width / 2; y = b.top + b.height / 2; }
  const z0 = vue.z, z1 = Math.min(zMax(), Math.max(1, z)), t0 = performance.now(), moi = ++vue.anim;
  const pas = (t) => {
    if (moi !== vue.anim || !partie) return;
    const k = Math.min(1, Math.max(0, (t - t0) / 220));
    zoomer(z0 * (z1 / z0) ** (1 - (1 - k) ** 2), x, y);
    if (k < 1) requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}

/* ---------------- dessin des flèches (SVG) ---------------- */
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (nom, attrs) => { const e = document.createElementNS(NS, nom); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const EPAIS = 0.44, SERIES = ['#ffd43b', '#ff8787', '#69db7c', '#da77f2'];
const centre = (i, N) => [(i % N) + 0.5, Math.floor(i / N) + 0.5];

// f.pts va de la queue à la pointe (indice f.lg) puis suit la route ; on en affiche une fenêtre qui avance
function placer(f, avance) {
  const fin = f.pts.length - 1;
  const en = (s) => {
    const k = Math.min(fin - 1, Math.max(0, Math.floor(s))), a = f.pts[k], b = f.pts[k + 1], t = s - k;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const bout = Math.min(fin, f.lg + avance), l = [en(avance)];
  for (let k = Math.floor(avance) + 1; k < bout - 0.1; k++) l.push(f.pts[k]);
  l.push(en(bout - 0.1)); // le trait s'arrête sous la pointe
  const d = l.map((q) => q[0].toFixed(3) + ',' + q[1].toFixed(3)).join(' ');
  f.trait.setAttribute('points', d);
  f.halo.setAttribute('points', d);
  const p = en(bout), k = Math.min(fin - 1, Math.ceil(bout) - 1), dx = f.pts[k + 1][0] - f.pts[k][0], dy = f.pts[k + 1][1] - f.pts[k][1];
  f.pointe.setAttribute('transform', `translate(${p[0]} ${p[1]}) rotate(${Math.round(Math.atan2(dx, -dy) * 180 / Math.PI)})`);
  if (f.badge) { const m = en(avance + f.lg * 0.45); f.badge.setAttribute('transform', `translate(${m[0]} ${m[1]})`); }
}
function tracerRoute(f, t, N) {
  f.pts.length = f.lg + 1;
  t.voie.forEach((i) => f.pts.push(centre(i, N)));
  const b = f.pts[f.pts.length - 1], n = t.bloqueur < 0 ? f.lg + 3 : 1;
  for (let k = 1; k <= n; k++) f.pts.push([b[0] + DC[t.d] * k, b[1] + DR[t.d] * k]);
}
function faireBadge(f) {
  const g = svgEl('g', { class: 'badge' });
  if (f.glace) {
    g.append(svgEl('circle', { r: 0.72, fill: '#e7f5ff', stroke: '#228be6', 'stroke-width': 0.12 }));
    const t = svgEl('text', { transform: 'scale(.085)', 'text-anchor': 'middle', y: 3.8, 'font-size': 10.5, 'font-weight': 700, fill: '#1864ab' });
    f.texte = t; g.append(t);
  } else {
    const c = SERIES[f.cle !== undefined ? f.cle : f.serie];
    g.append(svgEl('circle', { r: 0.76, fill: '#12131f', stroke: c, 'stroke-width': 0.13 }));
    g.append(f.cle !== undefined
      ? svgEl('path', { d: 'M-.44 0a.19 .19 0 1 0 .38 0a.19 .19 0 1 0-.38 0M-.06 0H.46V.22M.24 0V.18', fill: 'none', stroke: c, 'stroke-width': 0.14, 'stroke-linecap': 'round' })
      : svgEl('path', { d: 'M-.36-.06H.36V.44H-.36ZM-.2-.08V-.24a.2 .2 0 0 1 .4 0V-.08', fill: c, 'fill-rule': 'evenodd', stroke: c, 'stroke-width': 0.1, 'stroke-linejoin': 'round' }));
    if (f.cle === undefined) g.lastChild.setAttribute('d', 'M-.36-.02H.36V.42H-.36Z'), g.append(svgEl('path', { d: 'M-.21-.02V-.22a.21 .21 0 0 1 .42 0V-.02', fill: 'none', stroke: c, 'stroke-width': 0.13 }));
  }
  return g;
}

// reprise = { sortis: [...], coeurs, indices, aide }
function lancer(niv, reprise) {
  const cleMode = prog.mode, mode = MODES[cleMode], L = niveau(cleMode, niv), N = L.N;
  partie = { cleMode, mode, niv, L, N, mir: L.mir, fleches: L.fleches.map((f) => ({ ...f })), sortis: [], coeurs: mode.coeurs, indices: mode.indices, aide: false, jalon: null, fini: false };
  if (reprise) {
    Object.assign(partie, { sortis: reprise.sortis.slice(), coeurs: reprise.coeurs, indices: reprise.indices, aide: !!reprise.aide, jalon: reprise.jalon || null });
    partie.sortis.forEach((k) => { partie.fleches[k] = null; });
  }
  partie.occ = occupation(partie.fleches, N);
  plateau.innerHTML = '';
  // fond : un point par case (un seul tracé par couleur), qui se remplit à la fin pour montrer l'image
  const parCoul = {};
  L.couleurs.forEach((c, i) => { if (c !== null) (parCoul[c] = parCoul[c] || []).push(`M${(i % N) + 0.5} ${Math.floor(i / N) + 0.5}h.001`); });
  const fond = svgEl('g', { class: 'fond' });
  for (const c in parCoul) fond.append(svgEl('path', { d: parCoul[c].join(''), stroke: c }));
  plateau.append(fond);
  for (const i in L.mir) {
    const [x, y] = centre(+i, N), g = svgEl('g', { class: 'miroir', transform: `translate(${x} ${y})` }), s = L.mir[i] === '/' ? 1 : -1;
    g.append(svgEl('rect', { x: -0.46, y: -0.46, width: 0.92, height: 0.92, rx: 0.2 }), svgEl('line', { x1: -0.28, y1: 0.28 * s, x2: 0.28, y2: -0.28 * s }));
    plateau.append(g);
  }
  partie.visee = svgEl('polyline', { class: 'visee' });
  plateau.append(partie.visee);
  partie.fleches.forEach((f) => {
    if (!f) return;
    f.pts = f.cases.slice().reverse().map((i) => centre(i, N));
    f.lg = f.pts.length - 1;
    f.g = svgEl('g', { class: 'fl', style: `--c:${f.coul}` });
    f.halo = svgEl('polyline', { class: 'halo' });
    f.trait = svgEl('polyline', { class: 'trait', 'stroke-width': EPAIS });
    f.pointe = svgEl('path', { class: 'pointe', d: 'M0 -0.5 L0.44 0.22 L-0.44 0.22 Z' });
    f.g.append(f.halo, f.trait, f.pointe);
    if (f.glace || f.cle !== undefined || f.cadenas !== undefined) { f.badge = faireBadge(f); f.g.append(f.badge); }
    placer(f, 0);
    plateau.append(f.g);
  });
  $('#fin').hidden = true;
  dire('');
  $('#titre-niveau').textContent = 'Niveau ' + niv;
  $('#titre-mode').textContent = mode.nom + (L.geant ? ' · géant' : '');
  majPieges();
  majHud();
  montrer('jeu');
  vue.z = 1; vue.anim++;
  mesurer();
  expliquer(L);
}
// la génération prend un instant sur les grandes grilles : on l'annonce
function preparer(niv, reprise) {
  if (cache && cache.id === prog.mode + niv) { lancer(niv, reprise); return; }
  $('#attente').hidden = false;
  setTimeout(() => { try { lancer(niv, reprise); } finally { $('#attente').hidden = true; } }, 40);
}

const restantes = () => partie.fleches.filter(Boolean).length;
function majHud(perte) {
  let c = '';
  for (let i = 0; i < partie.mode.coeurs; i++) c += `<span class="${i < partie.coeurs ? 'plein' : 'perdu' + (perte && i === partie.coeurs ? ' vient' : '')}">♥</span>`;
  $('#coeurs').innerHTML = c;
  const r = restantes();
  $('#reste').textContent = (partie.jalon ? '🚩 ' : '') + r + (r > 1 ? ' flèches' : ' flèche');
  $('#b-indice').textContent = `💡 Indice (${partie.indices})`;
  $('#b-indice').disabled = partie.indices <= 0 || partie.fini;
}
// glace et cadenas : met à jour les compteurs et libère ce qui peut l'être
function majPieges() {
  const n = partie.sortis.length;
  for (const f of partie.fleches) {
    if (!f || !f.badge) continue;
    const r = retenue(partie.fleches, f, n);
    f.g.classList.toggle('gelee', r === 'glace');
    f.g.classList.toggle('fermee', r === 'cadenas');
    if (r === 'glace') f.texte.textContent = f.glace - n;
    else if (!r && f.cle === undefined) { f.badge.remove(); f.badge = null; }
  }
}
let minuteDire = 0;
function dire(txt) {
  const i = $('#info');
  clearTimeout(minuteDire);
  i.textContent = txt; i.hidden = !txt;
  if (txt) minuteDire = setTimeout(() => { i.hidden = true; }, 2600);
}
const photo = () => ({ sortis: partie.sortis.slice(), coeurs: partie.coeurs, indices: partie.indices, aide: partie.aide });
function garder() {
  const p = prog[partie.cleMode];
  if (partie.fini) delete p.encours;
  else if (partie.sortis.length || partie.coeurs < partie.mode.coeurs) p.encours = { v: VERSION, niv: partie.niv, ...photo(), jalon: partie.jalon };
  sauver();
}

// anime l'avance de la flèche ; « courbe » donne l'avance en cases pour t de 0 à 1
function animer(f, duree, courbe, fin, fondu) {
  const t0 = performance.now();
  const pas = (t) => {
    const x = Math.min(1, Math.max(0, (t - t0) / duree));
    placer(f, courbe(x));
    if (fondu) f.g.style.opacity = x < 0.7 ? 1 : (1 - x) / 0.3;
    if (x < 1) requestAnimationFrame(pas); else if (fin) fin();
  };
  requestAnimationFrame(pas);
}
function marquer(f, classe, ms) { f.g.classList.add(classe); setTimeout(() => f.g.classList.remove(classe), ms); }

function jouerFleche(k) {
  const p = partie, f = p && p.fleches[k];
  if (!f || p.fini || f.occupe) return;
  f.g.classList.remove('indice');
  const r = retenue(p.fleches, f, p.sortis.length);
  if (r) { // gelée ou cadenassée : rien ne se passe, aucun cœur perdu
    marquer(f, 'secoue', 400);
    if (r === 'glace') { const n = f.glace - p.sortis.length; dire(`❄️ Gelée : encore ${n} sortie${n > 1 ? 's' : ''} avant le dégel`); }
    else { dire('🔒 Fais d\'abord sortir la flèche à la clé de la même couleur'); marquer(p.fleches[f.cadenas], 'indice', 2000); }
    return;
  }
  const t = trajet(p.occ, p.N, f, p.mir);
  tracerRoute(f, t, p.N);
  f.occupe = true;
  if (t.bloqueur < 0) {
    p.fleches[k] = null;
    p.sortis.push(k);
    f.cases.forEach((i) => { p.occ[i] = -1; });
    plateau.append(f.g); // passe au-dessus des autres
    const dist = t.voie.length + f.lg + 2, duree = Math.min(1100, 260 + dist * 14);
    animer(f, duree, (x) => dist * x * x * (1.6 - 0.6 * x), () => f.g.remove(), true);
    if (f.cle !== undefined) dire('🔓 Cadenas ouvert !');
    majPieges();
    const total = p.fleches.length, n = p.sortis.length;
    if (total >= 45 && n < total && (n === Math.round(total / 3) || n === Math.round(total * 2 / 3))) {
      p.jalon = { sortis: p.sortis.slice() };
      dire('🚩 Drapeau atteint : tu pourras repartir d\'ici');
    }
    if (n === total) { p.fini = true; setTimeout(() => { if (partie === p) gagner(); }, duree + 100); }
    garder();
    majHud();
    return;
  }
  // elle avance jusqu'à l'obstacle, cogne et revient
  const pas = t.voie.length, loin = pas + 0.3, aller = 110 + Math.min(700, 24 * pas), tot = 2 * aller + 130, a = aller / tot, b = (aller + 130) / tot;
  p.coeurs--;
  if (p.coeurs <= 0) { p.fini = true; setTimeout(() => { if (partie === p) perdre(); }, tot + 250); }
  animer(f, tot, (x) => (x < a ? loin * (x / a) ** 2 : x < b ? loin - 0.15 * Math.abs(Math.sin((x - a) / (b - a) * Math.PI * 2)) : loin * (1 - (x - b) / (1 - b))),
    () => { f.occupe = false; });
  marquer(f, 'rate', tot + 250);
  setTimeout(() => {
    if (partie !== p) return;
    const o = p.fleches[t.bloqueur];
    if (o) marquer(o, 'heurte', 500);
    if (navigator.vibrate) { try { navigator.vibrate(70); } catch (e) { /* refusé */ } }
  }, aller);
  garder();
  majHud(true);
}

function indice() {
  if (!partie || partie.fini || partie.indices <= 0) return;
  const l = partie.fleches.filter((f) => f && !f.occupe && !retenue(partie.fleches, f, partie.sortis.length) && trajet(partie.occ, partie.N, f, partie.mir).bloqueur < 0);
  if (!l.length) return;
  const f = l[Math.floor(Math.random() * l.length)];
  partie.indices--;
  marquer(f, 'indice', 3000);
  if (vue.z > 1) { const t = f.pts[f.lg]; vue.anim++; vue.cx = t[0]; vue.cy = t[1]; cadrer(); }
  garder();
  majHud();
}

/* ---------------- fin de niveau ---------------- */
function gagner() {
  const moi = partie, { niv, cleMode, mode, L } = partie, p = prog[cleMode], parfait = partie.coeurs === mode.coeurs && !partie.aide;
  if (parfait) p.parfaits[niv] = 1;
  p.faits[niv] = 1;
  p.niveau = Math.max(p.niveau, niv + 1);
  sauver();
  zoomDoux(1);
  $('.fond', plateau).classList.add('revele'); // l'image apparaît en entier
  setTimeout(() => {
    if (partie !== moi) return;
    $('#fin').innerHTML = `<div class="boite-fin"><div class="gros-ico">${L.forme.ico}</div>
      <h2>Niveau ${niv} réussi !</h2><p>C'était ${L.forme.nom}. ${parfait ? '<b class="or">★ Sans faute</b>' : ''}</p>
      <div class="boutons"><button class="btn principal gros" data-a="jouer" data-n="${niv + 1}">Niveau ${niv + 1} ▶</button>
        <button class="btn" data-a="recommencer">🔄 Rejouer</button><button class="btn" data-a="niveaux">Niveaux</button></div></div>`;
    $('#fin').hidden = false;
  }, 1900);
}
function perdre() {
  const r = restantes();
  prog[partie.cleMode].encours = undefined;
  sauver();
  $('#fin').innerHTML = `<div class="boite-fin"><div class="gros-ico">💔</div>
    <h2>Plus de cœurs !</h2><p class="muted">Il restait ${r} flèche${r > 1 ? 's' : ''}.</p>
    <div class="boutons">${partie.jalon ? '<button class="btn principal gros" data-a="drapeau">🚩 Repartir du drapeau</button>' : ''}
      <button class="btn${partie.jalon ? '' : ' principal gros'}" data-a="recommencer">🔄 Recommencer</button><button class="btn" data-a="niveaux">Niveaux</button></div></div>`;
  $('#fin').hidden = false;
}

/* ---------------- doigts : toucher = jouer, glisser = se déplacer, pincer = zoomer ---------------- */
function flecheSous(x, y) {
  if (!partie) return -1;
  const [a, b] = enCase(x, y), N = partie.N;
  let mieux = -1, dmin = 1.3; // tolérance : la flèche la plus proche, à un peu plus d'une case
  for (let r = Math.floor(b) - 1; r <= Math.floor(b) + 1; r++) for (let c = Math.floor(a) - 1; c <= Math.floor(a) + 1; c++) {
    if (r < 0 || c < 0 || r >= N || c >= N || partie.occ[r * N + c] < 0) continue;
    const d = Math.hypot(a - c - 0.5, b - r - 0.5);
    if (d < dmin) { dmin = d; mieux = partie.occ[r * N + c]; }
  }
  return mieux;
}
let vise = null;
function viser(k) {
  const f = partie && k >= 0 ? partie.fleches[k] : null;
  if (f === vise) return;
  if (vise) vise.g.classList.remove('vise');
  vise = f;
  if (!partie) return;
  const v = partie.visee, on = !!f && partie.mode.visee;
  v.classList.toggle('on', on);
  if (!f) return;
  f.g.classList.add('vise');
  if (!on) return;
  // la route complète en pointillés, miroirs compris (sans dire si elle est libre)
  const t = trajet(new Array(partie.N ** 2).fill(-1), partie.N, f, partie.mir);
  v.setAttribute('points', [f.pts[f.lg], ...t.voie.map((i) => centre(i, partie.N))].map((q) => q.join(',')).join(' '));
}
const doigts = new Map();
let geste = null; // { x, y, bouge, petit } pour un doigt ; { d, mx, my } pour deux
const deux = () => { const [a, b] = [...doigts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
plateau.addEventListener('pointerdown', (e) => {
  if (!partie || (e.pointerType === 'mouse' && e.button)) return;
  vue.anim++;
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { plateau.setPointerCapture(e.pointerId); } catch (err) { /* pointeur simulé */ }
  if (doigts.size === 1) {
    // cases trop petites pour viser : le premier toucher zoome au lieu de jouer
    geste = { x: e.clientX, y: e.clientY, bouge: false, petit: echelle() < (e.pointerType === 'mouse' ? 7 : 11) };
    if (!partie.fini && !geste.petit) viser(flecheSous(e.clientX, e.clientY));
  } else if (doigts.size === 2) { viser(-1); geste = deux(); }
});
plateau.addEventListener('pointermove', (e) => {
  const d = doigts.get(e.pointerId);
  if (!d || !geste || !partie) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (doigts.size === 2) {
    d.x = e.clientX; d.y = e.clientY;
    const n = deux();
    vue.cx -= (n.mx - geste.mx) / echelle(); vue.cy -= (n.my - geste.my) / echelle();
    zoomer(vue.z * n.d / geste.d, n.mx, n.my);
    geste = n;
    return;
  }
  if (!geste.bouge) {
    if (Math.hypot(e.clientX - geste.x, e.clientY - geste.y) < 10) return;
    geste.bouge = true; viser(-1);
  }
  d.x = e.clientX; d.y = e.clientY;
  vue.cx -= dx / echelle(); vue.cy -= dy / echelle();
  cadrer();
});
plateau.addEventListener('pointerup', (e) => {
  if (!doigts.delete(e.pointerId)) return;
  if (doigts.size) { geste = { x: 0, y: 0, bouge: true }; return; } // fin d'un pincement : le doigt restant déplace
  const g = geste;
  geste = null;
  viser(-1);
  if (!g || g.bouge || g.d || !partie || partie.fini) return;
  if (g.petit) { zoomDoux(24 / vue.u, e.clientX, e.clientY); return; }
  const k = flecheSous(e.clientX, e.clientY);
  if (k >= 0) jouerFleche(k);
});
plateau.addEventListener('pointercancel', (e) => { doigts.delete(e.pointerId); geste = doigts.size ? { x: 0, y: 0, bouge: true } : null; viser(-1); });
plateau.addEventListener('wheel', (e) => { if (!partie) return; e.preventDefault(); vue.anim++; zoomer(vue.z * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX, e.clientY); }, { passive: false });

/* ---------------- règles et boutons ---------------- */
function ouvrirModale(html) {
  $('#modale .boite').innerHTML = `<button class="mini fermer" data-a="fermer" title="Fermer">✕</button>${html}`;
  $('#modale').hidden = false;
}
const fermerModale = () => { $('#modale').hidden = true; };
const PIEGES = {
  miroir: '<p>↗️ <b>Miroir</b> : la flèche qui passe dessus <b>tourne</b> et continue dans l\'autre sens.</p>',
  glace: '<p>❄️ <b>Flèche gelée</b> : elle est bloquée tant que le nombre affiché n\'est pas tombé à zéro. Chaque flèche sortie le fait baisser de 1.</p>',
  cadenas: '<p>🔒 <b>Cadenas</b> : la flèche s\'ouvre quand celle qui porte la <b>clé de la même couleur</b> est sortie.</p>',
  zoom: '<p>🔍 <b>Grand dessin</b> : pince avec deux doigts pour zoomer, glisse avec un doigt pour te déplacer. Un toucher sur le dessin vu de loin zoome aussi.</p>',
};
function expliquer(L) {
  const a = [];
  if (vue.u < 11) a.push('zoom');
  if (Object.keys(L.mir).length) a.push('miroir');
  if (L.fleches.some((f) => f.glace)) a.push('glace');
  if (L.fleches.some((f) => f.cadenas !== undefined)) a.push('cadenas');
  const neuf = a.filter((k) => !prog.vus[k]);
  if (!neuf.length) return;
  neuf.forEach((k) => { prog.vus[k] = 1; });
  sauver();
  ouvrirModale(`<h2>✨ Nouveau</h2>${neuf.map((k) => PIEGES[k]).join('')}<div class="boutons centre"><button class="btn principal" data-a="fermer">C'est parti</button></div>`);
}
const REGLES = `<h2>📖 Règles : Flèches Zigzag</h2>
  <ol class="regles">
    <li>Touche une flèche : elle part <b>tout droit devant sa pointe</b>, et son corps la suit comme un serpent.</li>
    <li>Si une autre flèche est sur sa route, elle cogne et tu perds un cœur.</li>
    <li>Fais sortir toutes les flèches pour révéler l'image.</li>
  </ol>
  <h3>Les pièges</h3>${PIEGES.miroir}${PIEGES.glace}${PIEGES.cadenas}
  <p class="muted">Toucher une flèche gelée ou cadenassée ne coûte pas de cœur.</p>
  <h3>Se déplacer</h3>${PIEGES.zoom}
  <p>La flèche part quand tu <b>relâches</b> le doigt : si tu t'es trompé, fais glisser le doigt avant de relâcher.</p>
  <h3>Les difficultés</h3>
  <p><b>Facile</b> : 3 cœurs, 3 indices, et la route s'affiche en pointillés quand tu gardes le doigt appuyé.<br>
  <b>Intermédiaire</b> : 2 cœurs, 2 indices. <b>Pro</b> : 1 cœur, 1 indice.</p>
  <p>Tous les 5 niveaux, un <b>tableau géant</b>. Sur les grands dessins, des 🚩 drapeaux permettent de repartir en cours de route (mais sans l'étoile). La partie en cours est gardée si tu quittes.</p>
  <p class="muted">Chaque niveau est faisable.</p>`;
const actions = {
  mode: (b) => { prog.mode = b.dataset.m; sauver(); rendreAccueil(); },
  jouer: (b) => {
    const n = +b.dataset.n, p = prog[prog.mode];
    if (!(n >= 1 && n <= ouvert(p))) return;
    preparer(n, p.encours && p.encours.niv === n ? p.encours : null);
    window.scrollTo(0, 0);
  },
  reprendre: () => { const e = prog[prog.mode].encours; if (e) preparer(e.niv, e); window.scrollTo(0, 0); },
  drapeau: () => { if (partie && partie.jalon) lancer(partie.niv, { sortis: partie.jalon.sortis, coeurs: partie.mode.coeurs, indices: partie.indices, aide: true, jalon: partie.jalon }); },
  niveaux: () => { rendreAccueil(); window.scrollTo(0, 0); },
  recommencer: () => {
    if (!partie) return;
    if (!partie.fini && partie.sortis.length > 15 && !confirm('Recommencer ce niveau depuis le début ?')) return;
    delete prog[partie.cleMode].encours; sauver();
    lancer(partie.niv);
  },
  plus: () => zoomDoux(vue.z * 1.7),
  moins: () => zoomDoux(vue.z / 1.7),
  tout: () => zoomDoux(1),
  indice,
  fermer: fermerModale,
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b && actions[b.dataset.a]) actions[b.dataset.a](b);
});
$('#modale').addEventListener('click', (e) => { if (e.target.id === 'modale') fermerModale(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerModale(); });
$('#b-regles').onclick = () => ouvrirModale(REGLES);
// le bouton « 📺 Télé » de commun.js ne sert à rien ici (pas de réponse secrète)
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.barre .actions .btn').forEach((b) => { if (b.textContent.includes('📺')) b.remove(); });
});

rendreAccueil();
