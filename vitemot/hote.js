'use strict';
/* =========================================================================
   Vite un mot ! - écran animateur
   À chaque manche, une carte de contraintes apparaît sur tous les écrans
   (après 3-2-1). Chacun tape au plus vite un mot qui la respecte.
   Le dernier à trouver ramasse la pile (autant de cartes que de lettres sur la carte) ; un mot refusé
   par l'animateur (inventé, hors thème) fait ramasser son auteur.
   À la fin, celui qui a ramassé le moins de cartes gagne.
   ========================================================================= */
const JEU = 'vitemot';
const CLE = 'vitemot-partie', CLE_CONFIG = 'vitemot-config';
const EN_LIGNE = 8, DECOMPTE = 3000;

let partie = lire(CLE, null);
let config = Object.assign({ manches: 15, duree: 30, contraintes: 2 }, lire(CLE_CONFIG, {}));
let enConfig = !partie;
const surServeur = !MODE_LOCAL && /^https?:$/.test(location.protocol);
let vus = {}, info = null, serveurOk = null, enPause = false;
let versionLocale = 1, versionEnvoyee = 0, enCours = false;
const instance = uid();

const joueur = (id) => partie.joueurs.find((j) => j.id === id);
const enLigne = (j) => j.tel && vus[j.id] != null && vus[j.id] < EN_LIGNE;
const nomJ = (id) => joueur(id)?.nom || '?';

function sauver() { ecrire(CLE, partie); versionLocale++; rendre(); synchroBientot(); }

/* ---------------- déroulement ---------------- */
// ex-aequo pour la victoire (le moins de cartes) : ids, ou null s'il y a un seul gagnant
// « apres » = cartes ajoutées par la manche en cours (pour savoir à l'avance s'il faudra départager)
function exAequo(apres = {}) {
  const J = partie.joueurs.map((j) => ({ id: j.id, c: j.cartes + (apres[j.id] || 0) }));
  if (J.length < 2) return null;
  const min = Math.min(...J.map((j) => j.c));
  const t = J.filter((j) => j.c === min).map((j) => j.id);
  return t.length > 1 ? t : null;
}
const ajoutsManche = (m) => { const a = {}; if (m && m.phase === 'fin') for (const p of perdants(m)) a[p] = m.pile; return a; };
function nouvelleManche(compter = true, departage = null) {
  const actifs = departage || partie.joueurs.filter((j) => MODE_LOCAL || !j.tel || enLigne(j)).map((j) => j.id);
  if (!actifs.length) { alert('Aucun joueur connecté pour l\'instant.'); return; }
  if (compter) partie.numero++;
  const carte = nouvelleCarte(partie.contraintes ?? 2);
  const duree = carte.eclair ? Math.max(8, Math.round(partie.duree / 2)) : partie.duree;
  const debut = maintenant() + DECOMPTE;
  partie.n++;
  partie.manche = { n: partie.n, numero: partie.numero, carte, phase: 'decompte', debut, duree, fin: debut + duree * 1000,
    actifs, pile: nbLettres(carte), trouves: [], refuses: [], timeout: false, departage: !!departage };
  sauver();
}
const valides = (m) => m.trouves.filter((t) => !m.refuses.includes(t.pid));
function perdants(m) {
  if (m.refuses.length) return [m.refuses[0]];            // le premier mot refusé fait ramasser son auteur
  if (m.actifs.length < 2) return [];
  const ok = new Set(valides(m).map((t) => t.pid));
  if (!ok.size) return [];                                   // carte impossible : personne ne ramasse
  return m.actifs.filter((p) => !ok.has(p) && joueur(p));   // le dernier (ou ceux qui n'ont pas trouvé à temps)
}
function verifierFin() {
  const m = partie?.manche;
  if (!m || partie.fini) return;
  if (m.phase === 'decompte' && maintenant() >= m.debut) { m.phase = 'jeu'; sauver(); return; }
  if (m.phase !== 'jeu') return;
  const nb = valides(m).length;
  const temps = !m.pause && maintenant() >= m.fin;
  if (m.refuses.length || (m.actifs.length >= 2 && nb >= m.actifs.length - 1) || (m.actifs.length === 1 && nb === 1) || temps) {
    m.phase = 'fin';
    m.timeout = temps && !m.refuses.length && nb < m.actifs.length - 1;
    sauver();
  }
}
function suivante() {
  const m = partie.manche;
  if (m && m.phase === 'fin') {
    for (const p of perdants(m)) { const j = joueur(p); if (j) j.cartes += m.pile; }
    partie.historique.push({ numero: m.numero, perdants: perdants(m), pile: m.pile });
  }
  if (partie.numero >= partie.manches) {
    // ex-aequo en tête : tour de départage entre eux seuls, jusqu'à ce qu'il n'en reste qu'un
    const t = exAequo();
    if (t) { nouvelleManche(true, t); return; }
    partie.fini = true; partie.manche = null; sauver(); return;
  }
  nouvelleManche();
}
function refuser(pid) {
  const m = partie.manche;
  if (!m || !['jeu', 'fin'].includes(m.phase) || m.refuses.includes(pid)) return;
  m.refuses.push(pid);
  if (m.phase === 'jeu') verifierFin(); else sauver();
}
function accepter(pid) {
  const m = partie.manche;
  if (!m) return;
  m.refuses = m.refuses.filter((p) => p !== pid);
  sauver();
}
// joueur sans téléphone : il crie son mot, l'animateur valide
function trouveOral(pid) {
  const m = partie.manche;
  if (!m || !(m.phase === 'jeu' || (MODE_LOCAL && m.phase === 'fin')) || m.trouves.some((t) => t.pid === pid)) return;
  m.trouves.push({ pid, mot: MODE_LOCAL ? '✓' : '🗣 à l\'oral', norm: '' });
  sauver();
  verifierFin();
}

// un seul téléphone : un bouton par joueur, gris -> vert (a trouvé) -> gris ; ✗ rouge = s'est trompé, il ramasse
function basculer(pid) {
  const m = partie.manche;
  if (!m || !['jeu', 'fin'].includes(m.phase)) return;
  if (m.refuses.includes(pid)) { accepter(pid); return; }
  if (m.trouves.some((t) => t.pid === pid)) { m.trouves = m.trouves.filter((t) => t.pid !== pid); sauver(); return; }
  trouveOral(pid);
}
const croix = (pid) => { const m = partie.manche; if (m && m.refuses.includes(pid)) accepter(pid); else refuser(pid); };
// pause du chrono : on note l'heure de la pause ; à la reprise, la fin est repoussée d'autant
function pause() {
  const m = partie.manche;
  if (!m || m.phase !== 'jeu') return;
  if (m.pause) { m.fin += maintenant() - m.pause; m.pause = null; } else m.pause = maintenant();
  sauver();
}
// tous les boutons prénoms prennent la largeur du plus long
function egaliserPrenoms() {
  const bs = [...document.querySelectorAll('.suivi [data-a="basculer"]')];
  bs.forEach((b) => { b.style.width = ''; });
  const max = Math.max(0, ...bs.map((b) => b.getBoundingClientRect().width));
  if (max) bs.forEach((b) => { b.style.width = Math.ceil(max) + 'px'; });
}
addEventListener('resize', () => egaliserPrenoms());
function htmlSuivi(m) {
  const ok = new Set(m.trouves.map((t) => t.pid));
  const alpha = m.actifs.filter(joueur).sort((a, b) => nomJ(a).localeCompare(nomJ(b), 'fr', { sensitivity: 'base' }));
  return '<div class="suivi">' + alpha.map((p) => {
    const ref = m.refuses.includes(p), tr = ok.has(p);
    return `<span class="suivi-j"><button class="btn ${ref ? 'rouge' : tr ? 'vert' : ''}" data-a="basculer" data-pid="${p}">${h(nomJ(p))}</button><button class="btn croix ${ref ? 'actif' : ''}" data-a="croix" data-pid="${p}" title="S'est trompé : il ramasse">✗</button></span>`;
  }).join('') + '</div>';
}

/* ---------------- actions des téléphones ---------------- */
function appliquer(cmds) {
  let chg = false;
  for (const c of cmds) {
    if (!c || typeof c !== 'object') continue;
    const pid = String(c.pid || '').slice(0, 24);
    if (!pid) continue;
    const j = joueur(pid), m = partie.manche;
    if (c.type === 'join') {
      const nom = String(c.nom || '').trim().slice(0, 24);
      if (!nom) continue;
      if (!j) partie.joueurs.push({ id: pid, nom, tel: true, cartes: 0 });
      else { j.nom = nom; j.tel = true; }
      chg = true;
    } else if (c.type === 'mot' && j && m && m.n === c.n && m.phase === 'jeu' && m.actifs.includes(pid)
      && !m.trouves.some((t) => t.pid === pid) && !m.refuses.includes(pid)) {
      const mot = String(c.txt || '').trim().slice(0, 30);
      const norm = lettresDe(mot);
      if (verifierMot(mot, m.carte) || m.trouves.some((t) => t.norm === norm)) continue; // invalide ou déjà pris
      m.trouves.push({ pid, mot, norm });
      chg = true;
    }
  }
  if (chg) { sauver(); verifierFin(); }
}

/* ---------------- état public ---------------- */
function etatPublic() {
  const m = partie.manche;
  let pm = null;
  if (m) {
    pm = { n: m.n, numero: m.numero, departage: !!m.departage, phase: m.phase, debut: m.debut, fin: m.fin, pause: m.pause || null, duree: m.duree, actifs: m.actifs, pile: m.pile,
      trouves: m.trouves.map(({ pid, mot }) => ({ pid, mot })), refuses: m.refuses };
    if (m.phase !== 'decompte') pm.carte = m.carte;  // la carte n'est montrée qu'après le 3-2-1
    if (m.phase === 'fin') { pm.perdants = perdants(m); pm.timeout = m.timeout; }
  }
  return {
    jeu: JEU, id: partie.id, manches: partie.manches, fini: !!partie.fini,
    joueurs: partie.joueurs.map(({ id, nom, cartes }) => ({ id, nom, cartes })),
    manche: pm,
  };
}

/* ---------------- liaison avec le serveur ---------------- */
async function synchro() {
  if (!surServeur || enCours || enPause) return;
  enCours = true;
  const v = versionLocale;
  try {
    const corps = v !== versionEnvoyee ? JSON.stringify(partie ? etatPublic() : { jeu: JEU, attente: true }) : '';
    const r = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corps });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    majHeure(d.now);
    vus = d.vus || {};
    if (corps) versionEnvoyee = v;
    else if (d.v === 0 && partie) versionEnvoyee = 0;
    serveurOk = true;
    if (d.cmds && d.cmds.length && partie) appliquer(d.cmds);
  } catch { serveurOk = false; }
  finally { enCours = false; majStatut(); }
}
let tSync = null;
function synchroBientot() { clearTimeout(tSync); tSync = setTimeout(synchro, 30); }
async function chargerInfo() {
  if (!surServeur) return;
  try { info = await (await fetch('/api/info', { cache: 'no-store' })).json(); } catch { info = null; }
  if (!info) setTimeout(chargerInfo, 5000);
  rendre();
}
function prendreLaMain() { ecrire('hote-actif', { jeu: JEU, inst: instance, t: Date.now() }); enPause = false; versionEnvoyee = 0; $('#pause').hidden = true; synchroBientot(); }
window.addEventListener('storage', (e) => {
  if (e.key !== 'hote-actif' || MODE_LOCAL) return;
  const a = lire('hote-actif', {});
  if (a.inst && a.inst !== instance) { enPause = true; $('#pause').hidden = false; }
});

/* ---------------- affichage ---------------- */
function maj(sel, html) { const el = $(sel); if (el && el._html !== html) { el.innerHTML = html; el._html = html; } }
const classement = () => partie.joueurs.slice().sort((a, b) => a.cartes - b.cartes);

function rendre() {
  $('#ecran-config').hidden = !enConfig;
  $('#ecran-partie').hidden = enConfig;
  $('#b-nouvelle').hidden = enConfig;
  majStatut();
  if (enConfig) { rendreConfig(); return; }
  const L = classement();
  maj('#victoire', partie.fini && L.length ? `<div class="victoire">🏆 ${h(L[0].nom)} gagne avec seulement ${L[0].cartes} carte${L[0].cartes > 1 ? 's' : ''} !</div>` : '');
  maj('#jeu', htmlJeu());
  egaliserPrenoms();
  maj('#scores', htmlScores(L));
  maj('#joueurs', htmlJoueurs());
  $('#nb-joueurs').textContent = partie.joueurs.length ? `(${partie.joueurs.length})` : '';
  if (!MODE_LOCAL) rendreRejoindre();
  tick();
}
function majStatut() {
  let s;
  if (MODE_LOCAL) s = '📱 un seul téléphone';
  else if (!surServeur) s = '<span class="off">● hors ligne</span> — joueurs à l\'oral seulement';
  else if (enPause) s = '<span class="off">● en pause</span>';
  else if (serveurOk === false) s = '<span class="off">● serveur injoignable</span>';
  else if (serveurOk) { const n = partie ? partie.joueurs.filter(enLigne).length : 0; s = `<span class="on">● en ligne</span> · ${n} téléphone${n > 1 ? 's' : ''}`; }
  else s = 'connexion…';
  maj('#statut', s);
  if (partie && !enConfig) maj('#joueurs', htmlJoueurs());
}

function htmlMots(m, fin) {
  const perd = fin ? perdants(m) : [];
  const L = m.trouves.map((t, i) => {
    const ref = m.refuses.includes(t.pid);
    const btn = ref ? `<button class="mini" data-a="accepter" data-pid="${t.pid}" title="Annuler le refus">↩</button>`
      : `<button class="mini" data-a="refuser" data-pid="${t.pid}" title="Refuser ce mot (inventé, hors thème…)">✗</button>`;
    return `<li class="${ref ? 'refuse' : ''} ${perd.includes(t.pid) ? 'perdant' : ''}"><span class="rang">${i + 1}</span><b>${h(t.mot)}</b><small>${h(nomJ(t.pid))}</small>${btn}</li>`;
  });
  return L.length ? `<ol class="mots">${L.join('')}</ol>` : '';
}

function htmlJeu() {
  if (partie.fini) {
    return `<div class="vide"><div class="gros-ico">🏁</div><h2>Partie terminée !</h2><ol class="mots">${classement().map((j, i) => `<li><span class="rang">${i + 1}</span><b>${h(j.nom)}</b><small style="margin-left:auto">${j.cartes} carte${j.cartes > 1 ? 's' : ''}</small></li>`).join('')}</ol>
      <div class="boutons centre"><button class="btn principal gros" data-a="rejouer">🔄 Rejouer avec les mêmes joueurs</button></div></div>`;
  }
  const m = partie.manche;
  if (!m) {
    return `<div class="vide"><div class="gros-ico">⚡</div><h2>${partie.manches} tours à jouer</h2><p>${MODE_LOCAL ? 'Posez le téléphone au milieu de la table et lancez le premier tour : le premier qui crie un mot valable touche son nom.' : 'Quand tout le monde a rejoint, lance le premier tour : les lettres apparaissent sur tous les écrans après un 3-2-1.'}</p>
      <div class="boutons centre"><button class="btn principal gros" data-a="suivante">▶ Premier tour</button></div></div>`;
  }
  let s = `<div class="tour">${m.departage ? `<span class="pastille" style="--c:#e8590c">⚔️ Départage : ${m.actifs.map((p) => h(nomJ(p))).join(' · ')}</span>` : `<span class="pastille" style="--c:#5f3dc4">Tour ${m.numero} / ${partie.manches}</span>`}<span class="pile">🃏 En jeu : <b>${m.pile} carte${m.pile > 1 ? 's' : ''}</b></span>${m.phase === 'jeu' ? '<span id="chrono" class="chrono"></span>' : ''}</div>`;
  if (m.phase === 'decompte') return s + '<div class="decompte" id="decompte">3</div>';
  s += carteHtml(m.carte);
  if (m.phase === 'jeu') {
    s += '<div class="barre-temps"><i id="barre-temps"></i></div>';
    if (MODE_LOCAL) {
      s += `<p>Touche le nom de celui qui trouve un mot <span class="muted">(✗ s'il se trompe : il ramasse)</span></p>${htmlSuivi(m)}`;
    } else {
      s += htmlMots(m, false);
      const attente = m.actifs.filter((p) => !m.trouves.some((t) => t.pid === p) && !m.refuses.includes(p));
      s += `<p class="muted">Cherchent encore : ${attente.map((p) => { const j = joueur(p); return j && !j.tel ? `<button class="btn" data-a="oral" data-pid="${p}">✓ ${h(j.nom)} a trouvé</button>` : h(nomJ(p)); }).join(' · ') || '—'}</p>`;
    }
    s += `<div class="boutons">${m.pause ? '<button class="btn vert" data-a="pause">▶ Reprendre le chrono</button>' : '<button class="btn" data-a="pause">⏸ Pause</button>'}<button class="btn" data-a="passer">⏭ Carte trop dure : en changer</button></div>`;
    return s;
  }
  // fin de manche
  const perd = perdants(m);
  s += MODE_LOCAL ? htmlSuivi(m) : htmlMots(m, true);
  s += perd.length
    ? `<div class="ramasse">🃏 ${perd.map((p) => h(nomJ(p))).join(', ')} ramasse${perd.length > 1 ? 'nt' : ''} ${m.pile} carte${m.pile > 1 ? 's' : ''}${m.refuses.length ? ' (mot refusé)' : m.timeout ? ' (temps écoulé)' : ''} !</div>`
    : `<div class="ramasse personne">${m.trouves.length ? '👍 Personne ne ramasse' : '🤷 Carte impossible : personne ne ramasse'}</div>`;
  s += `<p class="encore">${MODE_LOCAL ? 'Une erreur ? Touche un nom ou une ✗ pour corriger avant de passer à la suite.' : 'Un mot inventé ou hors thème ? Touche ✗ : son auteur ramasse à la place.'}</p>
    <div class="boutons centre"><button class="btn principal gros" data-a="suivante">${m.numero < partie.manches ? '▶ Tour suivant' : exAequo(ajoutsManche(m)) ? '⚔️ Ex-aequo : tour de départage' : '🏁 Voir les résultats'}</button></div>`;
  return s;
}

function htmlScores(L) {
  if (!L.length) return '<p class="muted">Aucun joueur pour l\'instant.</p>';
  // le moins de cartes en haut, puis par ordre alphabétique
  const tri = L.slice().sort((a, b) => a.cartes - b.cartes || a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
  return `<div class="tab-cartes" style="--rangs:${Math.ceil(tri.length / 2)}">${tri.map((j) => `<div class="ligne-j"><span class="jn">${h(j.nom)}</span><b>${j.cartes}</b></div>`).join('')}</div>`;
}
function htmlJoueurs() {
  if (!partie.joueurs.length) return MODE_LOCAL ? '<p class="muted">Ajoute le nom de chaque joueur :</p>' : '<p class="muted">Les joueurs apparaissent ici dès qu\'ils rejoignent la partie.</p>';
  return '<ul class="liste-joueurs">' + partie.joueurs.map((j) => {
    const etat = !j.tel ? '<span class="etat" title="Sans téléphone">📵</span>' : `<span class="etat ${enLigne(j) ? 'on' : 'off'}">●</span>`;
    return `<li>${etat}<span class="jn">${h(j.nom)}</span><button class="mini" data-a="retirer" data-pid="${j.id}" title="Retirer">✕</button></li>`;
  }).join('') + '</ul>';
}

function urlJoueurs() {
  if (!surServeur) return null;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return `${location.protocol}//${location.host}/j`;
  return info && info.ips.length ? `http://${info.ips[0]}:${info.port}/j` : null;
}
function qr(el, url, taille) {
  if (typeof QRCode !== 'function' || !el) return;
  try { new QRCode(el, { text: url, width: taille, height: taille, correctLevel: QRCode.CorrectLevel.M }); } catch { /* QR indisponible */ }
}
let rejoindreRendu = '';
function rendreRejoindre() {
  const url = urlJoueurs(), cle = `${url}|${typeof QRCode}|${!!info}`;
  if (cle === rejoindreRendu) return;
  rejoindreRendu = cle;
  const el = $('#rejoindre');
  if (!surServeur) { el.innerHTML = '<h2>📱 Rejoindre</h2><p>Pour jouer avec les téléphones, lance <b>Lancer le quiz.bat</b> (dossier <code>quiz</code>).</p>'; return; }
  if (!url) { el.innerHTML = '<h2>📱 Rejoindre</h2><p class="muted">Recherche de l\'adresse du PC…</p>'; return; }
  el.innerHTML = `<h2>📱 Rejoindre</h2><div class="qr" id="qr"${typeof QRCode === 'function' ? '' : ' hidden'}></div><div class="url">${h(url)}</div><p class="muted">Même Wi-Fi que ce PC.</p>`;
  qr($('#qr', el), url, 150);
}

/* ---------------- configuration ---------------- */
function rendreConfig() {
  const c = config;
  $('#ecran-config').innerHTML = `<div class="carte config">
    <h1>⚡ Vite un mot !</h1>
    <p>Une carte apparaît : trouvez <b>au plus vite</b> un mot avec les lettres <b style="color:#4dabf7">bleues</b>, sans la lettre <b style="color:#ff6b6b">rouge</b> (et parfois un thème). Le dernier à trouver ramasse la pile. À la fin, <b>le moins de cartes gagne</b> !</p>
    <h3>Règles</h3>
    <div class="ligne"><label>🔁 Nombre de tours <select data-a="manches">${[5, 10, 15, 20, 30].map((n) => `<option value="${n}" ${n === c.manches ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="ligne"><label>⏱ Temps par tour <select data-a="duree">${[[20, '20 s'], [30, '30 s'], [45, '45 s'], [60, '1 min']].map(([v, t]) => `<option value="${v}" ${v === c.duree ? 'selected' : ''}>${t}</option>`).join('')}</select></label> <span class="muted">(moitié pour les cartes ⚡ Éclair)</span></div>
    <div class="ligne"><label>🎯 Contraintes en plus <select data-a="contraintes">${[[0, 'sans'], [1, 'faibles (1 carte sur 4)'], [2, 'normales (1 carte sur 2)'], [3, 'fortes (4 cartes sur 5)']].map(([v, t]) => `<option value="${v}" ${v === c.contraintes ? 'selected' : ''}>${t}</option>`).join('')}</select></label> <span class="muted">(un thème, « commence par… » ou un mot long)</span></div>
    ${partie && partie.joueurs.length ? '<label class="ligne"><input type="checkbox" id="garder" checked> Garder les joueurs de la partie en cours (cartes remises à zéro)</label>' : ''}
    <div class="boutons"><button class="btn principal gros" data-a="creer">▶ Commencer la partie</button>${partie ? '<button class="btn" data-a="retour">Revenir à la partie en cours</button>' : ''}</div>
  </div>`;
}
function majConfig() { ecrire(CLE_CONFIG, config); rendreConfig(); }
function creerPartie(garder = $('#garder')?.checked) {
  const joueurs = garder && partie ? partie.joueurs.map((j) => ({ ...j, cartes: 0 })) : [];
  partie = { id: uid(), manches: config.manches, duree: config.duree, contraintes: config.contraintes, joueurs, n: 0, numero: 0, manche: null, historique: [], fini: false };
  enConfig = false;
  sauver();
}

/* ---------------- fenêtres ---------------- */
function ouvrirModale(html) {
  const m = $('#modale');
  $('.boite', m).innerHTML = `<button class="mini fermer" data-a="fermer" title="Fermer">✕</button>${html}`;
  m.hidden = false;
  return $('.boite', m);
}
const fermerModale = () => { $('#modale').hidden = true; };
function modaleRejoindre() {
  const url = urlJoueurs();
  if (!url) { ouvrirModale($('#rejoindre').innerHTML); return; }
  const b = ouvrirModale(`<div class="centre"><h1>📱 Rejoins la partie !</h1><div class="qr" id="qr-grand"></div><div class="url geant">${h(url)}</div><p class="muted">Même Wi-Fi que ce PC.</p></div>`);
  qr($('#qr-grand', b), url, 320);
  if (typeof QRCode !== 'function') $('#qr-grand', b).hidden = true;
}
function modaleRegles() {
  ouvrirModale(`<h2>📖 Règles de Vite un mot !</h2><ol class="regles">
    <li>Après un 3-2-1, une carte apparaît sur tous les écrans en même temps.</li>
    <li>Trouve <b>au plus vite</b> un mot qui contient les lettres <b>bleues</b> et pas la lettre <b>rouge</b>. Parfois s'ajoutent un thème, une première lettre imposée ou une longueur minimale.</li>
    <li>Le téléphone vérifie les lettres. Un mot déjà trouvé par un autre joueur ne compte pas : cherche-en un autre !</li>
    <li>Quand tout le monde a trouvé sauf un, <b>le dernier ramasse la pile</b> : autant de cartes que de lettres bleues et rouges sur la carte, de 1 à 5 (1 carte = 1 point de pénalité). Temps écoulé : tous ceux qui n'ont pas trouvé ramassent.</li>
    <li>L'animateur peut refuser un mot inventé ou hors thème : son auteur ramasse à la place.</li>
    <li>Après le dernier tour, <b>celui qui a ramassé le moins de cartes gagne</b>.</li>
  </ol><p class="muted">⚡ Éclair : moitié moins de temps. Si personne ne trouve, personne ne ramasse.</p>`);
}

/* ---------------- événements ---------------- */
const actions = {
  creer: () => creerPartie(),
  retour: () => { enConfig = false; rendre(); },
  suivante,
  passer: () => { if (confirm('Changer de carte sans pénalité ?')) nouvelleManche(false, partie.manche?.departage ? partie.manche.actifs : null); },
  refuser: (b) => refuser(b.dataset.pid),
  accepter: (b) => accepter(b.dataset.pid),
  oral: (b) => trouveOral(b.dataset.pid),
  basculer: (b) => basculer(b.dataset.pid),
  croix: (b) => croix(b.dataset.pid),
  pause,
  rejouer: () => creerPartie(true),
  retirer: (b) => { const j = joueur(b.dataset.pid); if (j && confirm(`Retirer ${j.nom} de la partie ?`)) { partie.joueurs = partie.joueurs.filter((x) => x !== j); sauver(); } },
  fermer: fermerModale,
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
  actions[b.dataset.a]?.(b, e);
});
document.addEventListener('change', (e) => {
  const s = e.target.closest('select[data-a]');
  if (s) { config[s.dataset.a] = Number(s.value); majConfig(); }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id !== 'f-ajout') return;
  const nom = $('#ajout-nom').value.trim().slice(0, 24);
  if (!nom) return;
  partie.joueurs.push({ id: 'm' + uid(), nom, tel: false, cartes: 0 });
  $('#ajout-nom').value = '';
  sauver();
});
$('#modale').addEventListener('click', (e) => { if (e.target.id === 'modale') fermerModale(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerModale(); });
$('#b-nouvelle').onclick = () => { enConfig = true; rendre(); window.scrollTo(0, 0); };
$('#b-rejoindre').onclick = modaleRejoindre;
$('#b-regles').onclick = modaleRegles;
$('#b-reprendre').onclick = prendreLaMain;

function tick() {
  const m = partie && !enConfig ? partie.manche : null;
  if (!m) return;
  if (m.phase === 'decompte') { const d = $('#decompte'); if (d) d.textContent = Math.max(1, Math.ceil((m.debut - maintenant()) / 1000)); }
  if (m.phase === 'jeu') {
    const reste = Math.max(0, m.fin - (m.pause || maintenant()));
    const c = $('#chrono'), b = $('#barre-temps');
    if (c) c.textContent = (m.pause ? '⏸ ' : '') + Math.ceil(reste / 1000) + ' s';
    if (b) b.style.width = (100 * reste) / (m.duree * 1000) + '%';
  }
  verifierFin();
}

if (MODE_LOCAL) $('#ajout-nom').placeholder = 'Nom du joueur';
else prendreLaMain();
rendre();
chargerInfo();
setInterval(synchro, 500);
setInterval(tick, 200);
