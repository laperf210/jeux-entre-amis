'use strict';
/* =========================================================================
   Flèches Zigzag - casse-tête solo
   De longues flèches tortueuses remplissent un dessin. Toucher une flèche la
   fait partir droit devant sa pointe, le corps suit comme un serpent. Si une
   autre flèche lui barre la route, elle cogne et on perd un cœur.
   ========================================================================= */
const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1]; // 0 haut, 1 droite, 2 bas, 3 gauche

const MODES = {
  facile: { nom: 'Facile', ico: '🟢', coeurs: 3, indices: 3, taille: [13, 16], long: [3, 8], essais: 3, chaine: 0.6, visee: true },
  inter: { nom: 'Intermédiaire', ico: '🟠', coeurs: 2, indices: 2, taille: [18, 21], long: [5, 15], essais: 8, chaine: 2, visee: false },
  pro: { nom: 'Pro', ico: '🔴', coeurs: 1, indices: 1, taille: [23, 26], long: [7, 26], essais: 14, chaine: 4, visee: false },
};
const ORDRE_MODES = Object.keys(MODES);

/* ---------------- générateur ---------------- */
// pseudo-aléatoire à graine : même niveau = même grille pour tout le monde
function Hasard(graine) {
  let s = graine % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
}

function dansMorceau(p, x, y) {
  if (p[1] === 'e') return ((x - p[2]) / p[4]) ** 2 + ((y - p[3]) / p[5]) ** 2 <= 1;
  if (p[1] === 'r') return x >= p[2] && x < p[2] + p[4] && y >= p[3] && y < p[3] + p[5];
  const t = p[2]; let dedans = false;
  for (let i = 0, j = t.length - 2; i < t.length; j = i, i += 2) {
    if ((t[i + 1] > y) !== (t[j + 1] > y) && x < (t[j] - t[i]) * (y - t[i + 1]) / (t[j + 1] - t[i + 1]) + t[i]) dedans = !dedans;
  }
  return dedans;
}
// dessin -> cases : la couleur de chaque case, ou null en dehors
function dessiner(forme, N) {
  const g = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = (c + 0.5) * 100 / N, y = (r + 0.5) * 100 / N;
    let coul = null;
    for (const p of forme.m) if (dansMorceau(p, x, y)) coul = p[0];
    g.push(coul);
  }
  return g;
}

/* On « épluche » le dessin plein : à chaque étape on choisit une flèche dont la pointe voit
   le bord sans rencontrer aucune case pas encore attribuée. Vider la grille dans cet ordre
   marche donc toujours : chaque niveau est faisable par construction (et revérifié ensuite).
   La flèche est d'autant plus intéressante que sa route traverse des flèches déjà tracées :
   il faudra les sortir d'abord. */
function construire(couleurs, N, mode, rng) {
  const libre = couleurs.map((c) => c !== null);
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
  // profondeur de blocage de la route (0 = rien à traverser), ou -1 si elle touche une case restante
  const route = (i, d) => {
    let p = 0, v = i;
    while ((v = voisin(v, d)) >= 0) {
      if (libre[v]) return -1;
      if (qui[v] >= 0) p = Math.max(p, fleches[qui[v]].prof + 1);
    }
    return p;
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
    for (let k = 0; k < 14; k++) {
      const [tete, d, cou, prof] = cand[Math.floor(rng() * cand.length)];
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
        + mode.chaine * prof / (profMax + 1) - 0.6 * orphelins + rng() * 0.3;
      if (!mieux || note > mieux.note) mieux = { note, cases, d, prof };
    }
    const id = fleches.length;
    fleches.push({ cases: mieux.cases, d: mieux.d, prof: mieux.prof });
    profMax = Math.max(profMax, mieux.prof);
    for (const x of mieux.cases) { libre[x] = false; qui[x] = id; }
    ranger();
  }
  return fleches;
}

// route devant la pointe : nombre de cases franchissables et flèche qui bloque (-1 = sortie libre)
function trajet(occ, N, f) {
  let r = Math.floor(f.cases[0] / N) + DR[f.d], c = (f.cases[0] % N) + DC[f.d], pas = 0;
  while (r >= 0 && c >= 0 && r < N && c < N) {
    if (occ[r * N + c] >= 0) return { pas, bloqueur: occ[r * N + c] };
    r += DR[f.d]; c += DC[f.d]; pas++;
  }
  return { pas, bloqueur: -1 };
}
function occupation(fleches, N) {
  const occ = new Array(N * N).fill(-1);
  fleches.forEach((f, k) => { if (f) f.cases.forEach((i) => { occ[i] = k; }); });
  return occ;
}
// retire toutes les flèches libres, tour après tour (retirer ne fait que libérer de la place)
function resoudre(fleches, N) {
  const reste = fleches.slice();
  let n = reste.length, tours = 0, libres0 = 0;
  while (n) {
    const occ = occupation(reste, N);
    const l = reste.map((f, k) => (f && trajet(occ, N, f).bloqueur < 0 ? k : -1)).filter((k) => k >= 0);
    if (!l.length) return { ok: false, tours, libres0 };
    if (!tours) libres0 = l.length;
    l.forEach((k) => { reste[k] = null; });
    n -= l.length; tours++;
  }
  return { ok: true, tours, libres0 };
}

function genererNiveau(cleMode, niv) {
  const mode = MODES[cleMode], im = ORDRE_MODES.indexOf(cleMode);
  // chaque difficulté parcourt les dessins dans un ordre décalé
  const forme = FORMES[(niv - 1 + im * 7) % FORMES.length];
  const N = Math.min(mode.taille[1], mode.taille[0] + Math.floor((niv - 1) / 4));
  const couleurs = dessiner(forme, N);
  let mieux = null;
  for (let e = 0; e < mode.essais; e++) {
    const rng = Hasard(niv * 7919 + im * 611953 + e * 104729 + 31);
    const fleches = construire(couleurs, N, mode, rng);
    const res = resoudre(fleches, N);
    if (!res.ok) continue;
    const note = res.tours / Math.sqrt(fleches.length) - 4 * res.libres0 / fleches.length;
    if (!mieux || note > mieux.note) mieux = { note, fleches, res };
  }
  const { fleches, res } = mieux;
  // cadre resserré sur le dessin (les routes hors du cadre sont vides, ça ne change rien au jeu)
  let r0 = N, r1 = 0, c0 = N, c1 = 0;
  couleurs.forEach((x, i) => { if (x === null) return; const r = Math.floor(i / N), c = i % N; r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); });
  teinter(fleches, couleurs, N);
  return { forme, N, couleurs, fleches, res, cadre: { x: c0 - 1, y: r0 - 1, l: c1 - c0 + 3, h: r1 - r0 + 3 } };
}

// couleur = celle du dessin (majoritaire), en variant la nuance entre flèches voisines
function melange(hex, vers, k) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return '#' + v.map((x) => Math.round(x + (vers - x) * k).toString(16).padStart(2, '0')).join('');
}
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
    f.coul = [f.base, melange(f.base, 255, 0.42), melange(f.base, 0, 0.27)][f.nuance];
  });
}

/* ---------------- progression ---------------- */
const CLE = 'zigzag-progression';
let prog = lire(CLE, null);
if (!prog || typeof prog !== 'object') prog = {};
if (!MODES[prog.mode]) prog.mode = 'facile';
for (const k of ORDRE_MODES) if (!prog[k] || !(prog[k].niveau >= 1)) prog[k] = { niveau: 1, parfaits: {} };
const sauver = () => ecrire(CLE, prog);
const cache = {};
const niveau = (mode, niv) => cache[mode + niv] || (cache[mode + niv] = genererNiveau(mode, niv));

/* ---------------- accueil ---------------- */
let partie = null;
function montrer(ecran) {
  $('#ecran-accueil').hidden = ecran !== 'accueil';
  $('#ecran-jeu').hidden = ecran !== 'jeu';
}
const coeursTxt = (n) => '♥'.repeat(n);
function rendreAccueil() {
  partie = null;
  const p = prog[prog.mode], im = ORDRE_MODES.indexOf(prog.mode);
  let nivs = '';
  for (let i = p.niveau; i >= 1; i--) {
    const fait = i < p.niveau;
    nivs += `<button class="niv${fait ? '' : ' courant'}" data-a="jouer" data-n="${i}"><b>${i}</b><span>${fait ? FORMES[(i - 1 + im * 7) % FORMES.length].ico : '❔'}</span><small>${fait ? (p.parfaits[i] ? '★' : '✓') : 'nouveau'}</small></button>`;
  }
  $('#ecran-accueil').innerHTML = `
    <div class="carte centre">
      <h1>Flèches Zigzag</h1>
      <p class="muted">De longues flèches cachent un dessin. Fais-les toutes sortir, dans le bon ordre, sans qu'elles se cognent.</p>
      <div class="modes" role="group" aria-label="Difficulté">${ORDRE_MODES.map((k) => `<button class="mode ${k}${k === prog.mode ? ' actif' : ''}" data-a="mode" data-m="${k}" aria-pressed="${k === prog.mode}"><b>${MODES[k].nom}</b><span class="c">${coeursTxt(MODES[k].coeurs)}</span><small>niveau ${prog[k].niveau}</small></button>`).join('')}</div>
      <button class="btn principal gros" data-a="jouer" data-n="${p.niveau}">▶ Jouer le niveau ${p.niveau}</button>
    </div>
    <div class="carte"><h2>Niveaux · ${MODES[prog.mode].nom}</h2><div class="niveaux">${nivs}</div></div>`;
  montrer('accueil');
}

/* ---------------- dessin des flèches (SVG, une unité = une case) ---------------- */
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (nom, attrs) => { const e = document.createElementNS(NS, nom); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const EPAIS = 0.44;

// ligne de la queue vers la pointe, prolongée tout droit devant ; on en affiche une fenêtre qui avance
function preparerRoute(f, N) {
  f.pts = f.cases.slice().reverse().map((i) => [(i % N) + 0.5, Math.floor(i / N) + 0.5]);
  f.lg = f.pts.length - 1;
}
function placer(f, avance) {
  const tete = f.pts[f.lg], dx = DC[f.d], dy = DR[f.d];
  const en = (s) => {
    if (s >= f.lg) return [tete[0] + dx * (s - f.lg), tete[1] + dy * (s - f.lg)];
    const k = Math.floor(s), a = f.pts[k], b = f.pts[k + 1], t = s - k;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const l = [en(avance)];
  for (let k = Math.floor(avance) + 1; k <= f.lg; k++) l.push(f.pts[k]);
  const p = en(f.lg + avance);
  l.push([p[0] - dx * 0.1, p[1] - dy * 0.1]); // le trait s'arrête sous la pointe
  const d = l.map((q) => q[0].toFixed(3) + ',' + q[1].toFixed(3)).join(' ');
  f.trait.setAttribute('points', d);
  f.halo.setAttribute('points', d);
  f.pointe.setAttribute('transform', `translate(${p[0]} ${p[1]}) rotate(${f.d * 90})`);
}

function lancer(niv) {
  const cleMode = prog.mode, mode = MODES[cleMode], L = niveau(cleMode, niv), N = L.N, K = L.cadre;
  partie = { cleMode, mode, niv, L, N, fleches: L.fleches.map((f) => ({ ...f })), coeurs: mode.coeurs, indices: mode.indices, fini: false };
  partie.occ = occupation(partie.fleches, N);
  const svg = $('#plateau');
  svg.setAttribute('viewBox', `${K.x} ${K.y} ${K.l} ${K.h}`);
  svg.innerHTML = '';
  $('.zone-plateau').style.setProperty('--ratio', K.l / K.h);
  $('.zone-plateau').style.aspectRatio = `${K.l} / ${K.h}`;
  const fond = svgEl('g', {});
  L.couleurs.forEach((c, i) => { if (c !== null) fond.appendChild(svgEl('circle', { cx: (i % N) + 0.5, cy: Math.floor(i / N) + 0.5, r: 0.09, fill: c, opacity: 0.45 })); });
  svg.appendChild(fond);
  partie.visee = svgEl('line', { class: 'visee', x1: 0, y1: 0, x2: 0, y2: 0 });
  svg.appendChild(partie.visee);
  partie.fleches.forEach((f) => {
    preparerRoute(f, N);
    f.g = svgEl('g', { class: 'fl', style: `--c:${f.coul}` });
    f.halo = svgEl('polyline', { class: 'halo' });
    f.trait = svgEl('polyline', { class: 'trait', 'stroke-width': EPAIS });
    f.pointe = svgEl('path', { class: 'pointe', d: 'M0 -0.5 L0.44 0.22 L-0.44 0.22 Z' });
    f.g.append(f.halo, f.trait, f.pointe);
    placer(f, 0);
    svg.appendChild(f.g);
  });
  $('#fin').hidden = true;
  $('#titre-niveau').textContent = 'Niveau ' + niv;
  $('#titre-mode').textContent = mode.nom;
  majHud();
  montrer('jeu');
}

const restantes = () => partie.fleches.filter(Boolean).length;
function majHud(perte) {
  let c = '';
  for (let i = 0; i < partie.mode.coeurs; i++) c += `<span class="${i < partie.coeurs ? 'plein' : 'perdu' + (perte && i === partie.coeurs ? ' vient' : '')}">♥</span>`;
  $('#coeurs').innerHTML = c;
  const r = restantes();
  $('#reste').textContent = r + (r > 1 ? ' flèches' : ' flèche');
  $('#b-indice').textContent = `💡 Indice (${partie.indices})`;
  $('#b-indice').disabled = partie.indices <= 0 || partie.fini;
}

// anime l'avance de la flèche ; « courbe » donne l'avance en cases pour t de 0 à 1
function animer(f, duree, courbe, fin) {
  const t0 = performance.now();
  const pas = (t) => {
    const x = Math.min(1, Math.max(0, (t - t0) / duree));
    placer(f, courbe(x));
    if (x < 1) requestAnimationFrame(pas); else if (fin) fin();
  };
  requestAnimationFrame(pas);
}

function jouerFleche(k) {
  const p = partie, f = p && p.fleches[k];
  if (!f || p.fini || f.occupe) return;
  const t = trajet(p.occ, p.N, f);
  f.g.classList.remove('indice');
  f.occupe = true;
  if (t.bloqueur < 0) {
    p.fleches[k] = null;
    f.cases.forEach((i) => { p.occ[i] = -1; });
    const dist = t.pas + f.lg + 2, duree = Math.min(1000, 260 + dist * 16);
    animer(f, duree, (x) => dist * x * x * (1.6 - 0.6 * x), () => f.g.remove());
    if (!restantes()) { p.fini = true; setTimeout(() => { if (partie === p) gagner(); }, duree + 150); }
    majHud();
    return;
  }
  // elle avance jusqu'à l'obstacle, cogne et revient
  const loin = t.pas + 0.3, aller = 110 + 28 * t.pas, tot = 2 * aller + 130, a = aller / tot, b = (aller + 130) / tot;
  p.coeurs--;
  if (p.coeurs <= 0) { p.fini = true; setTimeout(() => { if (partie === p) perdre(); }, tot + 250); }
  animer(f, tot, (x) => (x < a ? loin * (x / a) ** 2 : x < b ? loin - 0.15 * Math.abs(Math.sin((x - a) / (b - a) * Math.PI * 2)) : loin * (1 - (x - b) / (1 - b))),
    () => { f.occupe = false; });
  f.g.classList.add('rate');
  setTimeout(() => {
    if (partie !== p) return;
    const o = p.fleches[t.bloqueur];
    if (o) { o.g.classList.add('heurte'); setTimeout(() => o.g.classList.remove('heurte'), 500); }
    if (navigator.vibrate) { try { navigator.vibrate(70); } catch (e) { /* refusé */ } }
  }, aller);
  setTimeout(() => f.g.classList.remove('rate'), tot + 250);
  majHud(true);
}

function indice() {
  if (!partie || partie.fini || partie.indices <= 0) return;
  const l = partie.fleches.filter((f) => f && !f.occupe && trajet(partie.occ, partie.N, f).bloqueur < 0);
  if (!l.length) return;
  const f = l[Math.floor(Math.random() * l.length)];
  partie.indices--;
  f.g.classList.add('indice');
  setTimeout(() => f.g.classList.remove('indice'), 3000);
  majHud();
}

/* ---------------- fin de niveau ---------------- */
function gagner() {
  const { niv, cleMode, mode, L } = partie, p = prog[cleMode], parfait = partie.coeurs === mode.coeurs;
  if (parfait) p.parfaits[niv] = 1;
  p.niveau = Math.max(p.niveau, niv + 1);
  sauver();
  $('#fin').innerHTML = `<div class="boite-fin"><div class="gros-ico">${L.forme.ico}</div>
    <h2>Niveau ${niv} réussi !</h2><p>C'était ${L.forme.nom}. ${parfait ? '<b class="or">★ Sans faute</b>' : ''}</p>
    <div class="boutons"><button class="btn principal gros" data-a="jouer" data-n="${niv + 1}">Niveau ${niv + 1} ▶</button>
      <button class="btn" data-a="recommencer">🔄 Rejouer</button><button class="btn" data-a="niveaux">Niveaux</button></div></div>`;
  $('#fin').hidden = false;
}
function perdre() {
  const r = restantes();
  $('#fin').innerHTML = `<div class="boite-fin"><div class="gros-ico">💔</div>
    <h2>Plus de cœurs !</h2><p class="muted">Il restait ${r} flèche${r > 1 ? 's' : ''}.</p>
    <div class="boutons"><button class="btn principal gros" data-a="recommencer">🔄 Recommencer</button><button class="btn" data-a="niveaux">Niveaux</button></div></div>`;
  $('#fin').hidden = false;
}

/* ---------------- toucher : on vise en appuyant, la flèche part quand on relâche ---------------- */
let vise = -1;
function flecheSous(e) {
  const m = $('#plateau').getScreenCTM();
  if (!m || !partie) return -1;
  const x = (e.clientX - m.e) / m.a, y = (e.clientY - m.f) / m.d, N = partie.N;
  let mieux = -1, dmin = 1.3; // tolérance : la flèche la plus proche, à un peu plus d'une case
  for (let r = Math.floor(y) - 1; r <= Math.floor(y) + 1; r++) for (let c = Math.floor(x) - 1; c <= Math.floor(x) + 1; c++) {
    if (r < 0 || c < 0 || r >= N || c >= N || partie.occ[r * N + c] < 0) continue;
    const d = Math.hypot(x - c - 0.5, y - r - 0.5);
    if (d < dmin) { dmin = d; mieux = partie.occ[r * N + c]; }
  }
  return mieux;
}
function viser(k) {
  if (!partie || k === vise) return;
  if (vise >= 0 && partie.fleches[vise]) partie.fleches[vise].g.classList.remove('vise');
  vise = k;
  const f = k >= 0 ? partie.fleches[k] : null, v = partie.visee;
  v.classList.toggle('on', !!f && partie.mode.visee);
  if (!f) return;
  f.g.classList.add('vise');
  const t = f.pts[f.lg];
  v.setAttribute('x1', t[0]); v.setAttribute('y1', t[1]);
  v.setAttribute('x2', t[0] + DC[f.d] * partie.N); v.setAttribute('y2', t[1] + DR[f.d] * partie.N);
}
let appui = false;
const plateau = $('#plateau');
plateau.addEventListener('pointerdown', (e) => {
  if (!partie || partie.fini) return;
  if (!e.isPrimary) { appui = false; viser(-1); return; } // deux doigts = zoom
  appui = true;
  try { plateau.setPointerCapture(e.pointerId); } catch (err) { /* pointeur simulé */ }
  viser(flecheSous(e));
});
plateau.addEventListener('pointermove', (e) => { if (appui && e.isPrimary) viser(flecheSous(e)); });
plateau.addEventListener('pointerup', (e) => {
  if (!appui || !e.isPrimary) return;
  appui = false;
  const k = flecheSous(e);
  viser(-1);
  if (k >= 0) jouerFleche(k);
});
plateau.addEventListener('pointercancel', () => { appui = false; viser(-1); });

/* ---------------- règles et boutons ---------------- */
function ouvrirModale(html) {
  $('#modale .boite').innerHTML = `<button class="mini fermer" data-a="fermer" title="Fermer">✕</button>${html}`;
  $('#modale').hidden = false;
}
const fermerModale = () => { $('#modale').hidden = true; };
const REGLES = `<h2>📖 Règles : Flèches Zigzag</h2>
  <ol class="regles">
    <li>Touche une flèche : elle part <b>tout droit devant sa pointe</b>, et son corps la suit comme un serpent.</li>
    <li>Si une autre flèche est sur sa route, elle cogne et tu perds un cœur.</li>
    <li>Fais sortir toutes les flèches pour gagner.</li>
  </ol>
  <p><b>Facile</b> : 3 cœurs, 3 indices, et la route s'affiche en pointillés quand tu gardes le doigt appuyé.<br>
  <b>Intermédiaire</b> : 2 cœurs, 2 indices, flèches plus longues.<br>
  <b>Pro</b> : 1 seul cœur, 1 indice, très longues flèches.</p>
  <p class="muted">La flèche part quand tu <b>relâches</b> le doigt. Si tu t'es trompé, glisse vers une autre flèche ou hors du dessin avant de relâcher. Chaque niveau est faisable.</p>`;
const actions = {
  mode: (b) => { prog.mode = b.dataset.m; sauver(); rendreAccueil(); },
  jouer: (b) => { const n = +b.dataset.n; if (n >= 1 && n <= prog[prog.mode].niveau) { lancer(n); window.scrollTo(0, 0); } },
  niveaux: () => { rendreAccueil(); window.scrollTo(0, 0); },
  recommencer: () => { if (partie) lancer(partie.niv); },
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
