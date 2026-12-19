'use strict';
/* =========================================================================
   Empilo : des pièces de 1 à 5 cases tombent, on complète des lignes.
   Jeu solo sur un seul appareil (téléphone surtout, PC aussi).
   ========================================================================= */

const COLS = 10, RANGS = 18;
const CLE_RECORD = 'empilo-record';
const VERROU_MS = 450;       // temps au sol avant que la pièce se fige
const VERROU_MAX = 15;       // nombre de répits (bouger/tourner au sol) par pièce
const EFFACE_MS = 280;       // durée du flash des lignes complètes
const CHANCE_CADEAU = 0.09;  // environ une pièce sur 11 porte un bloc cadeau
const POINTS_LIGNES = [0, 100, 300, 600];
const NOMS_LIGNES = ['', 'Ligne !', 'Double !', 'Triple !'];
// décalages essayés quand une rotation coince (contre un mur, un bloc)
const DECALAGES = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]];

// formes maison, de 1 à 5 cases ; [x, y] avec y vers le bas
const FORMES = [
  { nom: 'Bille', coul: '#fcc419', cases: [[0, 0]] },
  { nom: 'Domino', coul: '#74c0fc', cases: [[0, 0], [1, 0]] },
  { nom: 'Bâton', coul: '#8ce99a', cases: [[0, 0], [1, 0], [2, 0]] },
  { nom: 'Coin', coul: '#ffa94d', cases: [[0, 0], [0, 1], [1, 1]] },
  { nom: 'Étoile', coul: '#ff6b6b', cases: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] },
  { nom: 'Fer à cheval', coul: '#da77f2', cases: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
  { nom: 'Grand L', coul: '#4dabf7', cases: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
  { nom: 'Marteau', coul: '#3bc9db', cases: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]] },
  { nom: 'Escalier', coul: '#f783ac', cases: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]] },
  { nom: 'Drapeau', coul: '#a9e34b', cases: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]] }
];

/* ---------------- état de la partie ---------------- */
let grille = [];            // grille[y][x] : 0 = vide, sinon n° de forme + 1 (+100 si cadeau)
let piece = null;           // { f, cases, x, y, cadeau (index de la case cadeau ou -1) }
let suivante = null, reserve = null, peutReserver = true;
let score = 0, lignes = 0, niveau = 1;
let etat = 'accueil';       // accueil | jeu | pause | fin
let chuteAcc = 0, verrouAcc = 0, verrouResets = 0;
let effacement = null;      // { rangs, cols, t } pendant le flash
let message = null;         // { texte, sous, t } annonce sur la grille
let record = Number(lire(CLE_RECORD, 0)) || 0, nouveauRecord = false;
let derniereForme = -1;

function rangVide() { const r = []; for (let x = 0; x < COLS; x++) r.push(0); return r; }
function grilleVide() { const g = []; for (let y = 0; y < RANGS; y++) g.push(rangVide()); return g; }
function copieCases(cases) { return cases.map(function (c) { return [c[0], c[1]]; }); }
function largeurDe(cases) { let m = 0; cases.forEach(function (c) { if (c[0] > m) m = c[0]; }); return m + 1; }
function hauteurDe(cases) { let m = 0; cases.forEach(function (c) { if (c[1] > m) m = c[1]; }); return m + 1; }
function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
function vibrer(motif) { try { if (navigator.vibrate) navigator.vibrate(motif); } catch (err) { /* pas de vibration */ } }
function annoncer(texte, sous) { message = { texte: texte, sous: sous || '', t: 0 }; }

/* ---------------- tirage des pièces ---------------- */
// petites pièces fréquentes au début, grosses de plus en plus souvent ensuite
function poidsForme(f, niv) {
  const n = f.cases.length, p = Math.min(niv - 1, 7);
  if (n <= 2) return Math.max(2, 8 - p);
  if (n === 3) return 9;
  return 3 + p;
}
function tirerForme(niv) {
  let total = 0;
  const poids = FORMES.map(function (f) { const p = poidsForme(f, niv); total += p; return p; });
  let r = Math.random() * total;
  for (let i = 0; i < poids.length; i++) { r -= poids[i]; if (r < 0) return i; }
  return poids.length - 1;
}
function creerPiece() {
  let f = tirerForme(niveau);
  if (f === derniereForme) f = tirerForme(niveau); // moins de répétitions
  derniereForme = f;
  const n = FORMES[f].cases.length;
  return { f: f, cases: copieCases(FORMES[f].cases), x: 0, y: 0, cadeau: Math.random() < CHANCE_CADEAU ? Math.floor(Math.random() * n) : -1 };
}

/* ---------------- mécanique ---------------- */
// au-dessus de la grille (y < 0) c'est libre ; murs et fond bloquent
function collision(cases, x, y) {
  for (let i = 0; i < cases.length; i++) {
    const gx = x + cases[i][0], gy = y + cases[i][1];
    if (gx < 0 || gx >= COLS || gy >= RANGS) return true;
    if (gy >= 0 && grille[gy][gx]) return true;
  }
  return false;
}
function auSol() { return collision(piece.cases, piece.x, piece.y + 1); }
function peutJouer() { return etat === 'jeu' && piece !== null && effacement === null; }

function entrerPiece(p) {
  p.cases = copieCases(FORMES[p.f].cases); // repart dans son sens d'origine (même ordre : le cadeau suit)
  p.x = Math.floor((COLS - largeurDe(p.cases)) / 2);
  p.y = 0;
  piece = p; chuteAcc = 0; verrouAcc = 0; verrouResets = 0;
  if (collision(p.cases, p.x, p.y)) finPartie();
}
function pieceSuivante() {
  const p = suivante;
  suivante = creerPiece();
  peutReserver = true;
  entrerPiece(p);
}

// au sol, bouger ou tourner redonne un peu de temps (limité)
function apresMouvement() {
  if (verrouAcc > 0 && verrouResets < VERROU_MAX) { verrouAcc = 0; verrouResets++; }
}
function deplacer(dx) {
  if (!peutJouer() || collision(piece.cases, piece.x + dx, piece.y)) return false;
  piece.x += dx;
  apresMouvement();
  return true;
}
// rotation d'un quart de tour (sens horaire) dans la boîte de la pièce
function rotation(cases) {
  const h = hauteurDe(cases);
  return cases.map(function (c) { return [h - 1 - c[1], c[0]]; });
}
function tourner() {
  if (!peutJouer()) return false;
  const nc = rotation(piece.cases);
  const w = largeurDe(piece.cases), h = hauteurDe(piece.cases);
  // garde la pièce centrée sur elle-même
  const bx = piece.x + Math.floor((w - h) / 2), by = piece.y + Math.floor((h - w) / 2);
  for (let i = 0; i < DECALAGES.length; i++) {
    const x = bx + DECALAGES[i][0], y = by + DECALAGES[i][1];
    if (!collision(nc, x, y)) {
      piece.cases = nc; piece.x = x; piece.y = y;
      apresMouvement();
      return true;
    }
  }
  return false;
}
function descendre(manuel) {
  if (!peutJouer() || auSol()) return false;
  piece.y++;
  if (manuel) { score += 1; chuteAcc = 0; }
  return true;
}
function chuteDirecte() {
  if (!peutJouer()) return;
  let n = 0;
  while (!auSol()) { piece.y++; n++; }
  score += 2 * n;
  verrouiller();
}
function reserver() {
  if (!peutJouer() || !peutReserver) return false;
  const p = piece;
  if (reserve) { const r = reserve; reserve = p; entrerPiece(r); }
  else { reserve = p; pieceSuivante(); }
  peutReserver = false;
  return true;
}
function yFantome() {
  let y = piece.y;
  while (!collision(piece.cases, piece.x, y + 1)) y++;
  return y;
}

function verrouiller() {
  const p = piece;
  let dehors = false;
  p.cases.forEach(function (c, i) {
    const gx = p.x + c[0], gy = p.y + c[1];
    if (gy < 0) { dehors = true; return; }
    grille[gy][gx] = p.f + 1 + (i === p.cadeau ? 100 : 0);
  });
  piece = null;
  if (dehors) { finPartie(); return; }
  const rangs = [];
  for (let y = 0; y < RANGS; y++) {
    if (grille[y].every(function (v) { return v > 0; })) rangs.push(y);
  }
  if (!rangs.length) { pieceSuivante(); return; }
  // colonnes des cadeaux pris dans les lignes complètes
  const cols = [];
  rangs.forEach(function (y) {
    for (let x = 0; x < COLS; x++) if (grille[y][x] >= 100 && cols.indexOf(x) < 0) cols.push(x);
  });
  effacement = { rangs: rangs, cols: cols, t: 0 };
  vibrer(rangs.length > 1 || cols.length ? [40, 30, 70] : 40);
}

function finirEffacement() {
  const e = effacement;
  effacement = null;
  grille = grille.filter(function (r, y) { return e.rangs.indexOf(y) < 0; });
  while (grille.length < RANGS) grille.unshift(rangVide());
  let parCadeau = 0;
  e.cols.forEach(function (x) {
    for (let y = 0; y < RANGS; y++) if (grille[y][x]) { grille[y][x] = 0; parCadeau++; }
  });
  const n = e.rangs.length;
  let gain = POINTS_LIGNES[Math.min(n, POINTS_LIGNES.length - 1)] * niveau + parCadeau * 25 * niveau;
  let texte = NOMS_LIGNES[Math.min(n, NOMS_LIGNES.length - 1)];
  if (e.cols.length) texte = '🎁 Colonne' + (e.cols.length > 1 ? 's' : '') + ' cadeau !';
  if (grille.every(function (r) { return r.every(function (v) { return !v; }); })) {
    gain += 1000 * niveau;
    texte = '✨ Grille nette !';
  }
  score += gain;
  lignes += n;
  const niv = 1 + Math.floor(lignes / 10);
  if (niv > niveau) { niveau = niv; texte = '⭐ Niveau ' + niv + ' !'; }
  annoncer(texte, '+' + fmt(gain));
  pieceSuivante();
}

function intervalleChute() { return Math.max(70, Math.round(850 * Math.pow(0.82, niveau - 1))); }

function maj(dt) {
  if (message) { message.t += dt; if (message.t > 1400) message = null; }
  if (etat !== 'jeu') return;
  if (effacement) {
    effacement.t += dt;
    if (effacement.t >= EFFACE_MS) finirEffacement();
    return;
  }
  if (!piece) return;
  const iv = intervalleChute();
  chuteAcc += dt;
  while (chuteAcc >= iv) {
    chuteAcc -= iv;
    if (auSol()) { chuteAcc = 0; break; }
    piece.y++;
  }
  if (auSol()) {
    verrouAcc += dt;
    if (verrouAcc >= VERROU_MS) verrouiller();
  } else if (verrouResets < VERROU_MAX) verrouAcc = 0;
}

function nouvellePartie() {
  grille = grilleVide();
  score = 0; lignes = 0; niveau = 1;
  reserve = null; effacement = null; message = null; derniereForme = -1; nouveauRecord = false;
  suivante = creerPiece();
  etat = 'jeu';
  pieceSuivante();
  cacherVoile();
}
function finPartie() {
  etat = 'fin';
  lacherTout();
  nouveauRecord = score > record;
  if (nouveauRecord) { record = score; ecrire(CLE_RECORD, record); }
  vibrer([80, 60, 160]);
  afficherVoile('fin');
}
function basculerPause() {
  if (etat === 'jeu') { etat = 'pause'; lacherTout(); afficherVoile('pause'); }
  else if (etat === 'pause') { etat = 'jeu'; cacherVoile(); }
}

/* ---------------- dessin ---------------- */
let cvs = null, ctx = null, dpr = 1;
let T = 24; // taille d'une case en pixels CSS
const flocons = [];
for (let i = 0; i < 26; i++) {
  flocons.push({ x: Math.random(), y: Math.random(), v: 0.012 + Math.random() * 0.025, r: 0.6 + Math.random() * 1.5, d: Math.random() * 6 });
}

function rectArrondi(c, x, y, l, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + l, y, x + l, y + h, r);
  c.arcTo(x + l, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + l, y, r);
  c.closePath();
}

function dessinerBloc(c, x, y, t, coul, cadeau, alpha) {
  const m = Math.max(1, t * 0.06), r = t * 0.22, cote = t - 2 * m;
  c.globalAlpha = alpha === undefined ? 1 : alpha;
  rectArrondi(c, x + m, y + m, cote, cote, r);
  c.fillStyle = cadeau ? '#d6336c' : coul;
  c.fill();
  c.lineWidth = Math.max(1, m);
  c.strokeStyle = 'rgba(0,0,0,.28)';
  c.stroke();
  // reflet
  c.fillStyle = 'rgba(255,255,255,.3)';
  rectArrondi(c, x + m * 2.5, y + m * 2.5, cote - 3 * m, t * 0.2, r * 0.5);
  c.fill();
  if (cadeau) {
    // ruban doré en croix et petit nœud
    const b = t * 0.16, cx = x + t / 2, cy = y + t / 2;
    c.fillStyle = '#ffd43b';
    c.fillRect(cx - b / 2, y + m, b, cote);
    c.fillRect(x + m, cy - b / 2, cote, b);
    c.beginPath();
    c.arc(cx - b * 0.9, cy - b * 0.5, b * 0.7, 0, Math.PI * 2);
    c.moveTo(cx + b * 0.9 + b * 0.7, cy - b * 0.5);
    c.arc(cx + b * 0.9, cy - b * 0.5, b * 0.7, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

function dessiner(temps) {
  const c = ctx, L = COLS * T, H = RANGS * T;
  c.globalAlpha = 1;
  const fond = c.createLinearGradient(0, 0, 0, H);
  fond.addColorStop(0, '#181b3a');
  fond.addColorStop(1, '#0b0d1c');
  c.fillStyle = fond;
  c.fillRect(0, 0, L, H);
  // quadrillage discret
  c.strokeStyle = 'rgba(255,255,255,.05)';
  c.lineWidth = 1;
  c.beginPath();
  for (let x = 1; x < COLS; x++) { c.moveTo(x * T + 0.5, 0); c.lineTo(x * T + 0.5, H); }
  for (let y = 1; y < RANGS; y++) { c.moveTo(0, y * T + 0.5); c.lineTo(L, y * T + 0.5); }
  c.stroke();
  // neige qui tombe doucement
  c.fillStyle = 'rgba(255,255,255,.45)';
  flocons.forEach(function (f) {
    const fy = ((f.y + temps / 1000 * f.v) % 1) * H;
    const fx = (f.x * L + Math.sin(temps / 1600 + f.d) * T * 0.4 + L) % L;
    c.beginPath();
    c.arc(fx, fy, f.r, 0, Math.PI * 2);
    c.fill();
  });
  // blocs posés
  for (let y = 0; y < RANGS; y++) {
    for (let x = 0; x < COLS; x++) {
      const v = grille[y] ? grille[y][x] : 0;
      if (v) dessinerBloc(c, x * T, y * T, T, FORMES[(v % 100) - 1].coul, v >= 100);
    }
  }
  // flash des lignes (blanc) et des colonnes cadeau (doré)
  if (effacement) {
    c.globalAlpha = 0.3 + 0.55 * Math.abs(Math.sin(effacement.t / 45));
    c.fillStyle = '#ffffff';
    effacement.rangs.forEach(function (y) { c.fillRect(0, y * T, L, T); });
    c.fillStyle = '#ffd43b';
    effacement.cols.forEach(function (x) { c.fillRect(x * T, 0, T, H); });
    c.globalAlpha = 1;
  }
  // pièce en cours et son ombre d'arrivée
  if (piece) {
    const coul = FORMES[piece.f].coul;
    if (etat === 'jeu') {
      const yf = yFantome();
      if (yf !== piece.y) {
        piece.cases.forEach(function (k) {
          const gy = yf + k[1];
          if (gy < 0) return;
          rectArrondi(c, (piece.x + k[0]) * T + 2, gy * T + 2, T - 4, T - 4, T * 0.2);
          c.globalAlpha = 0.16;
          c.fillStyle = coul;
          c.fill();
          c.globalAlpha = 0.55;
          c.strokeStyle = coul;
          c.lineWidth = 1.5;
          c.stroke();
          c.globalAlpha = 1;
        });
      }
    }
    piece.cases.forEach(function (k, i) {
      const gy = piece.y + k[1];
      if (gy < 0) return;
      dessinerBloc(c, (piece.x + k[0]) * T, gy * T, T, coul, i === piece.cadeau);
    });
  }
  // annonce (lignes, niveau...)
  if (message) {
    const a = message.t < 1000 ? 1 : Math.max(0, 1 - (message.t - 1000) / 400);
    const ym = H * 0.3 - message.t / 40;
    c.globalAlpha = a;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.font = '900 ' + Math.round(T * 0.85) + 'px system-ui, sans-serif';
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(0,0,0,.65)';
    c.strokeText(message.texte, L / 2, ym, L - 12);
    c.fillStyle = '#ffd43b';
    c.fillText(message.texte, L / 2, ym, L - 12);
    if (message.sous) {
      c.font = '800 ' + Math.round(T * 0.65) + 'px system-ui, sans-serif';
      c.strokeText(message.sous, L / 2, ym + T, L - 12);
      c.fillStyle = '#ffffff';
      c.fillText(message.sous, L / 2, ym + T, L - 12);
    }
    c.globalAlpha = 1;
  }
}

// petites fenêtres « Suivante » et « Réserve »
let cacheMini = {};
function dessinerMini(cv, p, eteint) {
  const cle = (p ? p.f + '/' + p.cadeau : '-') + (eteint ? '/off' : '');
  if (cacheMini[cv.id] === cle) return;
  cacheMini[cv.id] = cle;
  const c = cv.getContext('2d'), l = cv.clientWidth || 76, h = cv.clientHeight || 52;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, l, h);
  if (!p) return;
  const cases = FORMES[p.f].cases, w = largeurDe(cases), ht = hauteurDe(cases);
  const t = Math.min(16, Math.floor(Math.min((l - 8) / w, (h - 8) / ht)));
  const ox = (l - w * t) / 2, oy = (h - ht * t) / 2;
  cases.forEach(function (k, i) {
    dessinerBloc(c, ox + k[0] * t, oy + k[1] * t, t, FORMES[p.f].coul, i === p.cadeau, eteint ? 0.45 : 1);
  });
}

const affiche = {};
function majTexte(id, v) {
  if (affiche[id] === v) return;
  affiche[id] = v;
  $('#' + id).textContent = v;
}
function majPanneau() {
  majTexte('v-score', fmt(score));
  majTexte('v-niveau', String(niveau));
  majTexte('v-lignes', String(lignes));
  majTexte('v-record', fmt(Math.max(record, score)));
  dessinerMini($('#c-suivante'), etat === 'accueil' ? null : suivante, false);
  dessinerMini($('#c-reserve'), reserve, !peutReserver);
  $('#case-reserve').classList.toggle('off', !peutReserver);
}

/* ---------------- écrans par-dessus la grille ---------------- */
function afficherVoile(type) {
  let html = '';
  if (type === 'accueil') {
    html = '<div class="titre-jeu">🎁 Empilo</div>'
      + '<p>Complète des lignes avec des pièces de 1 à 5 cases.<br>Un bloc cadeau pris dans une ligne efface aussi sa colonne !</p>'
      + (record ? '<p class="muted">Record : <b>' + fmt(record) + '</b></p>' : '')
      + '<button type="button" class="btn principal gros" data-a="jouer">▶ Jouer</button>'
      + '<p class="astuce">Glisse pour bouger, touche pour tourner, glisse vers le bas pour lâcher.<br>Clavier : ← → ↑ ↓, Espace, C, P</p>';
  } else if (type === 'pause') {
    html = '<div class="titre-jeu">⏸ Pause</div>'
      + '<button type="button" class="btn principal gros" data-a="reprendre">▶ Reprendre</button>'
      + '<button type="button" class="btn" data-a="jouer">↺ Recommencer</button>';
  } else {
    html = '<div class="titre-jeu">Partie terminée</div>'
      + '<div class="score-fin">' + fmt(score) + '</div>'
      + '<p>' + lignes + ' ligne' + (lignes > 1 ? 's' : '') + ' · niveau ' + niveau + '</p>'
      + (nouveauRecord ? '<p class="record-fin">🏆 Nouveau record !</p>' : '<p class="muted">Record : <b>' + fmt(record) + '</b></p>')
      + '<button type="button" class="btn principal gros" data-a="jouer">↺ Rejouer</button>';
  }
  const v = $('#voile');
  v.innerHTML = html;
  v.hidden = false;
}
function cacherVoile() {
  $('#voile').hidden = true;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

/* ---------------- commandes ---------------- */
function commande(cmd) {
  if (cmd === 'gauche') deplacer(-1);
  else if (cmd === 'droite') deplacer(1);
  else if (cmd === 'tourner') tourner();
  else if (cmd === 'bas') descendre(true);
  else if (cmd === 'chute') chuteDirecte();
  else if (cmd === 'reserve') reserver();
}
// boutons qui se répètent quand on les garde appuyés : [délai, intervalle]
const REPETE = { gauche: [170, 65], droite: [170, 65], bas: [110, 40] };
function lacher(b) { clearTimeout(b.minuterie); b.classList.remove('appuye'); }
function lacherTout() { document.querySelectorAll('.commandes button').forEach(lacher); }

function brancherCommandes() {
  document.querySelectorAll('.commandes button').forEach(function (b) {
    const cmd = b.getAttribute('data-cmd');
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      lacher(b);
      if (etat !== 'jeu') return;
      b.classList.add('appuye');
      commande(cmd);
      const r = REPETE[cmd];
      if (!r) return;
      const encore = function () { commande(cmd); b.minuterie = setTimeout(encore, r[1]); };
      b.minuterie = setTimeout(encore, r[0]);
    });
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(function (ev) {
      b.addEventListener(ev, function () { lacher(b); });
    });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });
}

// gestes sur la grille : glisser = bouger, toucher = tourner, glisser vers le bas = chute directe
let geste = null;
function brancherGestes() {
  cvs.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (etat !== 'jeu') return;
    geste = { id: e.pointerId, x0: e.clientX, y0: e.clientY, xr: e.clientX, t0: Date.now(), bouge: false, fini: false };
    try { cvs.setPointerCapture(e.pointerId); } catch (err) { /* sans capture */ }
  });
  cvs.addEventListener('pointermove', function (e) {
    if (!geste || e.pointerId !== geste.id || geste.fini) return;
    e.preventDefault();
    const dx = e.clientX - geste.x0, dy = e.clientY - geste.y0, pas = T * 0.85;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) geste.bouge = true;
    if (dy > T * 2.2 && dy > Math.abs(dx) * 1.4) { chuteDirecte(); geste.fini = true; return; }
    while (e.clientX - geste.xr >= pas) { geste.xr += pas; deplacer(1); }
    while (geste.xr - e.clientX >= pas) { geste.xr -= pas; deplacer(-1); }
  });
  const fin = function (e) {
    if (!geste || e.pointerId !== geste.id) return;
    if (e.type === 'pointerup' && !geste.bouge && Date.now() - geste.t0 < 400) tourner();
    geste = null;
  };
  cvs.addEventListener('pointerup', fin);
  cvs.addEventListener('pointercancel', fin);
  cvs.addEventListener('contextmenu', function (e) { e.preventDefault(); });
}

function brancherClavier() {
  document.addEventListener('keydown', function (e) {
    const k = e.key;
    if (!$('#modale').hidden) { if (k === 'Escape') fermerRegles(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (etat === 'accueil' || etat === 'fin') {
      if (k === 'Enter' || k === ' ') { e.preventDefault(); nouvellePartie(); }
      return;
    }
    if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); basculerPause(); return; }
    if (etat === 'pause') {
      if (k === 'Enter' || k === ' ') { e.preventDefault(); basculerPause(); }
      return;
    }
    let fait = true;
    if (k === 'ArrowLeft') deplacer(-1);
    else if (k === 'ArrowRight') deplacer(1);
    else if (k === 'ArrowUp' || k === 'x' || k === 'X') tourner();
    else if (k === 'ArrowDown') descendre(true);
    else if (k === ' ' || k === 'Spacebar') { if (!e.repeat) chuteDirecte(); }
    else if (k === 'c' || k === 'C') reserver();
    else fait = false;
    if (fait) e.preventDefault();
  });
}

/* ---------------- règles ---------------- */
function ouvrirRegles() {
  if (etat === 'jeu') basculerPause();
  $('#modale').hidden = false;
}
function fermerRegles() { $('#modale').hidden = true; }

/* ---------------- taille et boucle ---------------- */
function dimensionner() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  const larg = $('#zone').clientWidth - $('.panneau').offsetWidth - 10;
  const haut = window.innerHeight - $('.barre').offsetHeight - $('.commandes').offsetHeight - 40;
  T = Math.max(12, Math.min(40, Math.floor(Math.min(larg / COLS, haut / RANGS))));
  cvs.style.width = T * COLS + 'px';
  cvs.style.height = T * RANGS + 'px';
  cvs.width = Math.round(T * COLS * dpr);
  cvs.height = Math.round(T * RANGS * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ['#c-suivante', '#c-reserve'].forEach(function (s) {
    const m = $(s);
    m.width = Math.round((m.clientWidth || 76) * dpr);
    m.height = Math.round((m.clientHeight || 52) * dpr);
  });
  cacheMini = {};
}

let dernier = 0;
function boucle(temps) {
  const dt = dernier ? Math.min(100, temps - dernier) : 16;
  dernier = temps;
  maj(dt);
  dessiner(temps);
  majPanneau();
  requestAnimationFrame(boucle);
}

function demarrer() {
  cvs = $('#plateau');
  ctx = cvs.getContext('2d');
  grille = grilleVide();
  dimensionner();
  window.addEventListener('resize', dimensionner);
  brancherCommandes();
  brancherGestes();
  brancherClavier();
  // pas de défilement ni de zoom de la page pendant la partie
  $('#jeu').addEventListener('touchmove', function (e) { if (etat === 'jeu') e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  $('#b-regles').addEventListener('click', ouvrirRegles);
  $('#b-fermer').addEventListener('click', fermerRegles);
  $('#modale').addEventListener('click', function (e) { if (e.target.id === 'modale') fermerRegles(); });
  $('#b-pause').addEventListener('click', basculerPause);
  $('#case-reserve').addEventListener('click', function () { reserver(); });
  $('#voile').addEventListener('click', function (e) {
    const b = e.target.closest ? e.target.closest('[data-a]') : null;
    if (!b) return;
    if (b.getAttribute('data-a') === 'jouer') nouvellePartie();
    else if (b.getAttribute('data-a') === 'reprendre') basculerPause();
  });
  // on met en pause si l'appli passe en arrière-plan
  document.addEventListener('visibilitychange', function () { if (document.hidden && etat === 'jeu') basculerPause(); });
  window.addEventListener('blur', function () { if (etat === 'jeu') basculerPause(); });
  afficherVoile('accueil');
  requestAnimationFrame(boucle);
}

demarrer();
