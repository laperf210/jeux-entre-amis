'use strict';
/* =========================================================================
   Pile-Poil - écran animateur
   À chaque tour, une équipe complète un début de phrase : chaque coéquipier
   écrit sa fin de phrase en secret sur son téléphone. Mêmes réponses = la
   carte rapporte ses points dans la « cagnotte » du tour. L'équipe choisit
   alors de sécuriser la cagnotte ou de tenter une autre carte : une seule
   erreur et la cagnotte du tour est perdue.
   ========================================================================= */
const JEU = 'pilepoil';
const CLE = 'pilepoil-partie', CLE_CONFIG = 'pilepoil-config';
const EN_LIGNE = 8;
const VIES_COOP = 3;

let partie = lire(CLE, null);
let config = Object.assign({ nbEquipes: 2, nomsEquipes: [], objectif: 10, duree: 30 }, lire(CLE_CONFIG, {}));
let enConfig = !partie;
const surServeur = !MODE_LOCAL && /^https?:$/.test(location.protocol);
let vus = {}, info = null, serveurOk = null, enPause = false;
let versionLocale = 1, versionEnvoyee = 0, enCours = false;
const instance = uid();

const joueur = (id) => partie.joueurs.find((j) => j.id === id);
const equipe = (id) => partie.equipes.find((e) => e.id === id);
const membres = (eqId) => partie.joueurs.filter((j) => j.equipe === eqId);
const enLigne = (j) => j.tel && vus[j.id] != null && vus[j.id] < EN_LIGNE;
const coop = () => partie.equipes.length === 1;

function sauver() { ecrire(CLE, partie); versionLocale++; rendre(); synchroBientot(); }

/* ---------------- comparaison des réponses ---------------- */
const MOTS_VIDES = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'au', 'aux', 'a', 'en', 'et']);
function normaliser(s) {
  const brut = sansAccent(s).replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').trim();
  const mots = brut.split(/\s+/).filter((w) => w && !MOTS_VIDES.has(w))
    .map((w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w)); // pluriels simples
  return mots.join(' ') || brut;
}

/* ---------------- déroulement ---------------- */
function piocher() {
  let pool = CARTES.filter((c) => !partie.utilisees.includes(c.t));
  if (!pool.length) { partie.utilisees = []; pool = CARTES; }
  const c = pool[Math.floor(Math.random() * pool.length)];
  partie.utilisees.push(c.t);
  return { t: c.t, p: c.p };
}
function nouveauTour(eqId) {
  partie.n++;
  partie.manche = { n: partie.n, equipe: eqId, phase: 'attente', pot: 0, potAvant: 0, serie: 0 };
}
function tirer() {
  const m = partie.manche;
  if (!m || partie.fini || !['attente', 'choix', 'saisie'].includes(m.phase)) return;
  const report = m.phase === 'attente' ? { pot: 0, serie: 0 } : m.phase === 'saisie' ? { pot: m.potAvant, serie: m.serieAvant } : { pot: m.pot, serie: m.serie };
  partie.n++;
  partie.manche = { n: partie.n, equipe: m.equipe, carte: piocher(), phase: 'saisie', reponses: {},
    potAvant: report.pot, pot: report.pot, serieAvant: report.serie, serie: report.serie,
    duree: partie.duree, fin: partie.duree && !MODE_LOCAL ? maintenant() + partie.duree * 1000 : null, verdict: null };
  sauver();
}
function reveler() {
  const m = partie.manche;
  if (!m || m.phase !== 'saisie') return;
  m.phase = 'revele';
  const eq = membres(m.equipe);
  // verdict automatique si toute l'équipe a écrit (téléphones, ou téléphone passé de main en main) ; sinon l'animateur juge
  if (eq.length >= 2 && (eq.every((j) => j.tel) || eq.every((j) => m.reponses[j.id]))) {
    const rep = eq.map((j) => m.reponses[j.id]);
    juger(rep.every((r) => r) && new Set(rep.map(normaliser)).size === 1);
  } else sauver();
}
// verdict (automatique, ou donné / corrigé par l'animateur)
function juger(ok) {
  const m = partie.manche;
  if (!m || !['revele', 'choix', 'rate'].includes(m.phase)) return;
  const avant = m.verdict;
  if (avant === ok) return;
  if (coop()) { if (ok === false) partie.vies--; else if (avant === false) partie.vies++; }
  m.verdict = ok;
  if (ok) { m.pot = m.potAvant + m.carte.p; m.serie = m.serieAvant + 1; m.phase = 'choix'; }
  else { m.pot = 0; m.serie = 0; m.phase = 'rate'; }
  sauver();
}
function securiser() {
  const m = partie.manche;
  if (!m || m.phase !== 'choix') return;
  const e = equipe(m.equipe);
  e.score += m.pot;
  if (e.score >= partie.objectif) { partie.fini = true; partie.vainqueur = e.id; m.phase = 'fini'; sauver(); return; }
  equipeSuivante();
}
function equipeSuivante() {
  if (coop() && partie.vies <= 0) { partie.fini = true; partie.manche.phase = 'fini'; sauver(); return; }
  const ids = partie.equipes.map((e) => e.id);
  // on saute les équipes vides… sauf si aucune autre équipe n'a de joueurs : alors on tourne simplement
  const pleines = ids.filter((id) => membres(id).length);
  const candidats = pleines.length >= 2 ? pleines : ids;
  const cur = partie.manche ? partie.manche.equipe : null;
  let i = ids.indexOf(cur), suivant = null;
  for (let k = 0; k < ids.length && !suivant; k++) {
    i = (i + 1) % ids.length;
    if (candidats.includes(ids[i])) suivant = ids[i];
  }
  nouveauTour(suivant || ids[0]);
  sauver();
}
function verifierFin() {
  const m = partie?.manche;
  if (!m || m.phase !== 'saisie') return;
  const tels = MODE_LOCAL ? membres(m.equipe) : membres(m.equipe).filter((j) => j.tel && enLigne(j));
  const tous = tels.length > (MODE_LOCAL ? 1 : 0) && tels.every((j) => m.reponses[j.id]);
  if (tous || (m.fin && maintenant() >= m.fin)) reveler();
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
      const eq = partie.equipes.some((e) => e.id === c.equipe) ? c.equipe : j ? j.equipe : coop() ? partie.equipes[0].id : null;
      if (!j) partie.joueurs.push({ id: pid, nom, equipe: eq, tel: true });
      else { j.nom = nom; j.equipe = eq; j.tel = true; }
      chg = true;
      continue;
    }
    // les autres actions : seulement l'équipe dont c'est le tour, sur la carte en cours
    if (!j || !m || j.equipe !== m.equipe || c.n !== m.n || partie.fini) continue;
    if (c.type === 'rep' && m.phase === 'saisie' && !m.reponses[pid]) {
      const txt = String(c.txt || '').trim().slice(0, 40);
      if (txt && (!m.fin || maintenant() <= m.fin + 1500)) { m.reponses[pid] = txt; chg = true; }
    } else if (c.type === 'tirer' && (m.phase === 'attente' || m.phase === 'choix')) { tirer(); }
    else if (c.type === 'securiser' && m.phase === 'choix') { securiser(); }
  }
  if (chg) { sauver(); verifierFin(); }
}

/* ---------------- état public (sans les réponses avant la révélation) ---------------- */
function etatPublic() {
  const m = partie.manche;
  let pm = null;
  if (m) {
    pm = { n: m.n, equipe: m.equipe, phase: m.phase, pot: m.pot, serie: m.serie };
    if (m.carte) Object.assign(pm, { carte: m.carte, fin: m.fin, duree: m.duree, repondu: Object.keys(m.reponses), potAvant: m.potAvant });
    if (m.phase !== 'saisie' && m.reponses) Object.assign(pm, { reponses: m.reponses, verdict: m.verdict });
  }
  return {
    jeu: JEU, id: partie.id, objectif: partie.objectif, coop: coop(), vies: partie.vies, fini: !!partie.fini, vainqueur: partie.vainqueur || null,
    equipes: partie.equipes.map(({ id, nom, coul, score }) => ({ id, nom, coul, score })),
    joueurs: partie.joueurs.map(({ id, nom, equipe }) => ({ id, nom, equipe })),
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
// un seul jeu à la fois pilote les téléphones : le dernier écran animateur ouvert sur ce PC
function prendreLaMain() { ecrire('hote-actif', { jeu: JEU, inst: instance, t: Date.now() }); enPause = false; versionEnvoyee = 0; $('#pause').hidden = true; synchroBientot(); }
window.addEventListener('storage', (e) => {
  if (e.key !== 'hote-actif' || MODE_LOCAL) return;
  const a = lire('hote-actif', {});
  if (a.inst && a.inst !== instance) { enPause = true; $('#pause').hidden = false; }
});

/* ---------------- affichage ---------------- */
function maj(sel, html) { const el = $(sel); if (el && el._html !== html) { el.innerHTML = html; el._html = html; } }

function rendre() {
  $('#ecran-config').hidden = !enConfig;
  $('#ecran-partie').hidden = enConfig;
  $('#b-nouvelle').hidden = enConfig;
  majStatut();
  if (enConfig) { rendreConfig(); return; }
  const v = partie.vainqueur && equipe(partie.vainqueur);
  maj('#victoire', v ? `<div class="victoire">🏆 ${h(v.nom)} gagne avec ${v.score} points !</div>`
    : partie.fini && coop() ? `<div class="victoire">Partie terminée : ${partie.equipes[0].score} points marqués.</div>` : '');
  maj('#jeu', htmlJeu());
  maj('#scores', htmlScores());
  maj('#joueurs', htmlJoueurs());
  $('#nb-joueurs').textContent = partie.joueurs.length ? `(${partie.joueurs.length})` : '';
  if (!MODE_LOCAL) rendreRejoindre();
  tick();
}
function majStatut() {
  let s;
  if (MODE_LOCAL) s = '📱 un seul téléphone';
  else if (!surServeur) s = '<span class="off">● hors ligne</span> — sans téléphones';
  else if (enPause) s = '<span class="off">● en pause</span>';
  else if (serveurOk === false) s = '<span class="off">● serveur injoignable</span>';
  else if (serveurOk) { const n = partie ? partie.joueurs.filter(enLigne).length : 0; s = `<span class="on">● en ligne</span> · ${n} téléphone${n > 1 ? 's' : ''}`; }
  else s = 'connexion…';
  maj('#statut', s);
  if (partie && !enConfig) maj('#joueurs', htmlJoueurs());
}

const phraseHtml = (c) => `<div class="carte-phrase"><span class="valeur">${c.p} pt${c.p > 1 ? 's' : ''}</span>${h(c.t)} <span class="trou">…</span></div>`;

function htmlJeu() {
  const m = partie.manche;
  if (!m) return '';
  const e = equipe(m.equipe);
  const L = membres(m.equipe);
  let s = `<div class="tour"><span class="pastille" style="--c:${e.coul}">${coop() ? '🤝 Toute l\'équipe' : 'Au tour de ' + h(e.nom)}</span>
    <span class="muted">${L.map((j) => h(j.nom)).join(' · ') || 'aucun joueur'}</span>
    ${m.phase !== 'fini' ? `<span class="pot">💰 ${m.phase === 'saisie' ? m.potAvant : m.pot} pt${(m.phase === 'saisie' ? m.potAvant : m.pot) > 1 ? 's' : ''} en jeu</span>` : ''}</div>`;

  if (m.phase === 'fini') return s + '<div class="vide"><div class="gros-ico">🏁</div><p>Partie terminée ! Lance une nouvelle partie quand vous voulez.</p></div>';
  if (m.phase === 'attente') {
    return s + `<div class="vide"><div class="gros-ico">🃏</div><p>${h(e.nom)}, préparez-vous : vous allez compléter la même phrase… sans vous concerter !</p>
      <div class="boutons centre"><button class="btn principal gros" data-a="tirer">🃏 Tirer une carte</button><button class="btn" data-a="passer">Passer le tour</button></div></div>`;
  }
  s += phraseHtml(m.carte);
  if (m.phase === 'saisie') {
    s += m.fin ? '<div class="barre-temps"><i id="barre-temps"></i></div><p class="centre"><span id="chrono" class="chrono" style="margin:0"></span></p>' : '';
    const etat = (j) => (m.reponses[j.id] ? '✅ prêt'
      : MODE_LOCAL ? `<button class="btn principal" data-a="ecrire" data-pid="${j.id}">✍️ Écrire</button>`
        : !j.tel ? '🗣 à voix haute' : '✍️ écrit…');
    s += '<div class="reponses">' + L.map((j) => `<div class="reponse attente"><small>${h(j.nom)}</small><b>${etat(j)}</b></div>`).join('') + '</div>';
    if (MODE_LOCAL) s += '<p class="centre muted">Chacun à son tour écrit sa réponse en secret… ou dites-les tous ensemble à voix haute, puis révélez.</p>';
    s += `<div class="boutons centre"><button class="btn principal gros" data-a="reveler">👁 Révéler les réponses</button><button class="btn" data-a="autre">🔄 Autre carte</button></div>`;
    return s;
  }
  // réponses révélées
  const ok = m.verdict;
  s += '<div class="reponses">' + L.map((j) => `<div class="reponse ${ok === true ? 'ok' : ok === false ? 'ko' : ''}"><small>${h(j.nom)}</small><b>${m.reponses[j.id] ? h(m.reponses[j.id]) : j.tel ? '—' : '🗣'}</b></div>`).join('') + '</div>';
  if (ok === null) {
    return s + `<p class="centre">Les réponses sont-elles identiques ?</p><div class="boutons centre"><button class="btn vert gros" data-a="pareil">✓ Pile-poil pareil !</button><button class="btn rouge gros" data-a="different">✗ Pas pareil</button></div>`;
  }
  if (ok) {
    s += `<div class="verdict bien">🎯 Pile-poil ! +${m.carte.p}</div><p class="serie">${m.serie} carte${m.serie > 1 ? 's' : ''} réussie${m.serie > 1 ? 's' : ''} d'affilée · cagnotte : <b>${m.pot} pt${m.pot > 1 ? 's' : ''}</b></p>
      <div class="boutons centre"><button class="btn vert gros" data-a="securiser">🔒 Sécuriser ${m.pot} pt${m.pot > 1 ? 's' : ''}</button><button class="btn principal gros" data-a="tirer">🎲 Encore une carte !</button></div>
      <p class="centre muted">Encore une carte : si elle rate, la cagnotte est perdue. <button class="btn" data-a="different" style="margin-left:6px">Corriger : pas pareil</button></p>`;
  } else {
    s += `<div class="verdict mal">💥 Raté… ${m.potAvant ? `la cagnotte de ${m.potAvant} pt${m.potAvant > 1 ? 's' : ''} s'envole !` : ''}</div>
      ${coop() ? `<p class="centre vies">${'❤️'.repeat(Math.max(0, partie.vies))}${'🖤'.repeat(Math.max(0, VIES_COOP - partie.vies))}</p>` : ''}
      <div class="boutons centre"><button class="btn principal gros" data-a="suivant">${coop() ? (partie.vies > 0 ? '➡ Continuer' : '🏁 Fin de partie') : '➡ Équipe suivante'}</button></div>
      <p class="centre muted">Les mots veulent dire la même chose ? <button class="btn" data-a="pareil" style="margin-left:6px">Corriger : c'était pareil</button></p>`;
  }
  return s;
}

function htmlScores() {
  const m = partie.manche;
  let s = partie.equipes.map((e) => {
    const L = membres(e.id);
    return `<div class="score-eq ${m && m.equipe === e.id && !partie.fini ? 'actif' : ''}" style="--c:${e.coul}"><div class="haut"><i class="dot" style="background:${e.coul}"></i>${h(e.nom)}<b>${e.score}</b></div>
      <div class="jauge"><i style="width:${Math.min(100, (100 * e.score) / partie.objectif)}%"></i></div><small>${L.map((j) => h(j.nom)).join(', ') || 'personne pour l\'instant'}</small></div>`;
  }).join('');
  s += `<p class="muted">Objectif : ${partie.objectif} points.${coop() ? ` Vies : ${'❤️'.repeat(Math.max(0, partie.vies))}` : ''}</p>`;
  return s;
}

function htmlJoueurs() {
  if (!partie.joueurs.length) return MODE_LOCAL ? '<p class="muted">Ajoute le nom de chaque joueur (ils sont répartis dans les équipes, modifiable ensuite).</p>' : '<p class="muted">Les joueurs apparaissent ici dès qu\'ils rejoignent la partie.</p>';
  const sans = partie.joueurs.some((j) => !j.equipe);
  return (sans ? '<p class="alerte">⚠ Certains joueurs n\'ont pas d\'équipe.</p>' : '') + '<ul class="liste-joueurs">' + partie.joueurs.map((j) => {
    const etat = !j.tel ? '<span class="etat" title="Sans téléphone">📵</span>' : `<span class="etat ${enLigne(j) ? 'on' : 'off'}">●</span>`;
    const sel = coop() ? '' : `<select data-a="equipe" data-pid="${j.id}"><option value="">— équipe ? —</option>${partie.equipes.map((e) => `<option value="${e.id}" ${j.equipe === e.id ? 'selected' : ''}>${h(e.nom)}</option>`).join('')}</select>`;
    return `<li>${etat}<span class="jn">${h(j.nom)}</span>${sel}<button class="mini" data-a="retirer" data-pid="${j.id}" title="Retirer">✕</button></li>`;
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
  if (!surServeur) { el.innerHTML = '<h2>📱 Rejoindre</h2><p>Pour jouer avec les téléphones, lance <b>Lancer le quiz.bat</b> (dossier <code>quiz</code>).</p><p class="muted">Sans serveur : les équipes répondent à voix haute et tu valides.</p>'; return; }
  if (!url) { el.innerHTML = '<h2>📱 Rejoindre</h2><p class="muted">Recherche de l\'adresse du PC…</p>'; return; }
  el.innerHTML = `<h2>📱 Rejoindre</h2><div class="qr" id="qr"${typeof QRCode === 'function' ? '' : ' hidden'}></div><div class="url">${h(url)}</div><p class="muted">Même Wi-Fi que ce PC.</p>`;
  qr($('#qr', el), url, 150);
}

/* ---------------- configuration ---------------- */
function rendreConfig() {
  const c = config;
  $('#ecran-config').innerHTML = `<div class="carte config">
    <h1>🎯 Pile-Poil</h1>
    <p>Complétez la phrase <b>avec le même mot que vos coéquipiers</b>, sans vous concerter ! Chaque carte réussie remplit la cagnotte : sécurisez-la… ou tentez une carte de plus, au risque de tout perdre.</p>
    <h3>Équipes</h3>
    <div class="ligne"><label>Nombre d'équipes <select data-a="nbEquipes">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${n === c.nbEquipes ? 'selected' : ''}>${n === 1 ? '1 (tous ensemble, 3 vies)' : n}</option>`).join('')}</select></label></div>
    <div class="equipes-cfg">${Array.from({ length: c.nbEquipes }, (_, i) => `<label class="eq-cfg"><i class="dot" style="background:${COULEURS[i]}"></i><input class="champ" data-a="nomEquipe" data-i="${i}" value="${h(c.nomsEquipes[i] || '')}" placeholder="${c.nbEquipes === 1 ? 'Nom du troupeau' : 'Équipe ' + (i + 1)}" maxlength="20"></label>`).join('')}</div>
    <p class="muted">2 ou 3 joueurs par équipe, c'est l'idéal.</p>
    <h3>Règles</h3>
    <div class="ligne"><label>🏁 Points pour gagner <select data-a="objectif">${[5, 7, 10, 15, 20, 30].map((n) => `<option value="${n}" ${n === c.objectif ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="ligne" ${MODE_LOCAL ? 'hidden' : ''}><label>⏱ Temps pour écrire <select data-a="duree">${[[0, 'sans chrono'], [15, '15 s'], [20, '20 s'], [30, '30 s'], [45, '45 s'], [60, '1 min']].map(([v, t]) => `<option value="${v}" ${v === c.duree ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    ${partie && partie.joueurs.length ? '<label class="ligne"><input type="checkbox" id="garder" checked> Garder les joueurs de la partie en cours (scores remis à zéro)</label>' : ''}
    <div class="boutons"><button class="btn principal gros" data-a="creer">▶ Commencer la partie</button>${partie ? '<button class="btn" data-a="retour">Revenir à la partie en cours</button>' : ''}</div>
  </div>`;
}
function majConfig() { ecrire(CLE_CONFIG, config); rendreConfig(); }
function creerPartie() {
  const garder = $('#garder')?.checked;
  const equipes = Array.from({ length: config.nbEquipes }, (_, i) => ({ id: 'e' + (i + 1), nom: (config.nomsEquipes[i] || '').trim() || (config.nbEquipes === 1 ? 'Le troupeau' : `Équipe ${i + 1}`), coul: COULEURS[i], score: 0 }));
  const joueurs = garder && partie ? partie.joueurs.map((j) => ({ ...j, equipe: config.nbEquipes === 1 ? 'e1' : equipes.some((e) => e.id === j.equipe) ? j.equipe : null })) : [];
  partie = { id: uid(), objectif: config.objectif, duree: config.duree, equipes, joueurs, n: 0, utilisees: [], vies: VIES_COOP, fini: false, vainqueur: null, manche: null };
  nouveauTour('e1');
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
  ouvrirModale(`<h2>📖 Règles de Pile-Poil</h2><ol class="regles">
    <li>À tour de rôle, une équipe tire une carte : un début de phrase, par exemple « Rouge comme une… ».</li>
    <li>Chaque joueur de l'équipe écrit <b>en secret</b> la fin de la phrase sur son téléphone. Interdit de se concerter !</li>
    <li>On révèle : si <b>tout le monde a écrit la même chose</b>, la carte rapporte ses points (1, 2 ou 3) dans la cagnotte du tour.</li>
    <li>L'équipe choisit alors : <b>🔒 sécuriser</b> la cagnotte (elle s'ajoute au score, au tour de l'équipe suivante) ou <b>🎲 tenter une carte de plus</b>.</li>
    <li>Une seule réponse différente et <b>la cagnotte du tour est perdue</b> ; on passe à l'équipe suivante.</li>
    <li>La première équipe qui atteint l'objectif gagne. À une seule équipe : on joue tous ensemble avec 3 vies.</li>
  </ol><p class="muted">Les petites différences (majuscules, accents, « le / la / un », pluriel) sont ignorées. L'animateur peut toujours corriger le verdict. Un joueur sans téléphone dit sa réponse à voix haute et l'animateur juge.</p>`);
}

// un seul téléphone : on se le passe, chacun écrit sa réponse en secret
function passerA(b) {
  const j = joueur(b.dataset.pid), m = partie.manche;
  if (!j || !m || m.phase !== 'saisie') return;
  ouvrirModale(`<div class="centre"><div class="gros-ico">📱</div><h1>Passe le téléphone à ${h(j.nom)}</h1><p class="muted">Les autres, on ne regarde pas !</p>
    <div class="boutons centre"><button class="btn principal gros" data-a="pret" data-pid="${j.id}">C'est moi, ${h(j.nom)} !</button></div></div>`);
}
function saisieSecrete(b) {
  const j = joueur(b.dataset.pid), m = partie.manche;
  if (!j || !m || m.phase !== 'saisie') { fermerModale(); return; }
  const boite = ouvrirModale(`<div class="centre"><p>${h(j.nom)}, complète la phrase en secret :</p>${phraseHtml(m.carte)}
    <form id="f-local" class="ligne" data-pid="${j.id}" data-n="${m.n}"><input id="local-rep" class="champ" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Ta réponse"><button class="btn principal gros">Valider</button></form></div>`);
  $('#local-rep', boite).focus();
}

/* ---------------- événements ---------------- */
const actions = {
  creer: creerPartie,
  retour: () => { enConfig = false; rendre(); },
  tirer, reveler, securiser,
  autre: tirer,
  pareil: () => juger(true),
  different: () => juger(false),
  suivant: equipeSuivante,
  passer: equipeSuivante,
  ecrire: passerA,
  pret: saisieSecrete,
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
  if (!s) return;
  if (s.dataset.a === 'equipe') { const j = joueur(s.dataset.pid); if (j) { j.equipe = s.value || null; sauver(); } }
  else { config[s.dataset.a] = Number(s.value); majConfig(); }
});
document.addEventListener('input', (e) => {
  const i = e.target.closest('input[data-a="nomEquipe"]');
  if (i) { config.nomsEquipes[Number(i.dataset.i)] = i.value; ecrire(CLE_CONFIG, config); }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'f-local') {
    const m = partie.manche, pid = e.target.dataset.pid, txt = $('#local-rep').value.trim().slice(0, 40);
    if (!txt) return;
    fermerModale();
    if (m && m.phase === 'saisie' && String(m.n) === e.target.dataset.n && joueur(pid)) { m.reponses[pid] = txt; sauver(); verifierFin(); }
    return;
  }
  if (e.target.id !== 'f-ajout') return;
  const nom = $('#ajout-nom').value.trim().slice(0, 24);
  if (!nom) return;
  // placé d'office dans l'équipe qui a le moins de joueurs (modifiable dans la liste)
  const eq = partie.equipes.slice().sort((a, b) => membres(a.id).length - membres(b.id).length)[0];
  partie.joueurs.push({ id: 'm' + uid(), nom, equipe: eq.id, tel: false });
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
  if (!m || m.phase !== 'saisie') return;
  if (m.fin) {
    const reste = Math.max(0, m.fin - maintenant());
    const c = $('#chrono'), b = $('#barre-temps');
    if (c) c.textContent = Math.ceil(reste / 1000) + ' s';
    if (b) b.style.width = (100 * reste) / (m.duree * 1000) + '%';
  }
  verifierFin();
}

if (MODE_LOCAL) $('#ajout-nom').placeholder = 'Nom du joueur';
else prendreLaMain();
rendre();
chargerInfo();
setInterval(synchro, 500);
setInterval(tick, 250);
