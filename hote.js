'use strict';
/* =========================================================================
   Quiz Party - écran animateur
   L'animateur est maître de la partie : il garde l'état complet (avec les
   bonnes réponses), publie au serveur un état « public » sans les réponses,
   et applique les actions reçues des téléphones (rejoindre, répondre, buzzer).
   Sans serveur (fichier ouvert directement), l'écran sert de simple compteur.
   ========================================================================= */
const CLE = 'quiz-partie', CLE_CONFIG = 'quiz-config', CLE_PERSO = 'quiz-perso';
const EN_LIGNE = 8; // secondes sans nouvelles d'un téléphone avant de le considérer déconnecté

let partie = lire(CLE, null);
let config = Object.assign({ mode: 'solo', nbEquipes: 2, nomsEquipes: [], actives: CATS_DEFAUT.map((c) => c.id), catsPerso: [], objectif: 3, duree: 20 }, lire(CLE_CONFIG, {}));
let perso = lire(CLE_PERSO, '');
let enConfig = !partie;
let corriger = false;

const surServeur = !MODE_LOCAL && /^https?:$/.test(location.protocol);
let vus = {}, info = null, serveurOk = null;
let versionLocale = 1, versionEnvoyee = 0, enCours = false;

const toutesCats = () => [...CATS_DEFAUT, ...config.catsPerso];
const catDe = (id) => partie?.cats.find((c) => c.id === id) || toutesCats().find((c) => c.id === id) || { id, nom: id, ico: '❔', coul: '#868e96' };
const joueur = (id) => partie.joueurs.find((j) => j.id === id);
const entiteDe = (j) => (partie.mode === 'equipes' && j.equipe ? 'e:' + j.equipe : 'j:' + j.id);
const enLigne = (j) => j.tel && vus[j.id] != null && vus[j.id] < EN_LIGNE;

function sauver() {
  ecrire(CLE, partie);
  versionLocale++;
  rendre();
  synchroBientot();
}

/* ---------------- questions ---------------- */
function questionsPerso() {
  const L = [];
  for (const ligne of String(perso).split(/\r?\n/)) {
    const p = ligne.split(';').map((s) => s.trim());
    if (p.length < 4 || !p[1]) continue;
    const c = toutesCats().find((x) => sansAccent(x.nom) === sansAccent(p[0]) || x.id === sansAccent(p[0]));
    const r = p.slice(2).filter(Boolean).slice(0, 4);
    if (c && r.length >= 2) L.push({ c: c.id, q: p[1], r });
  }
  return L;
}
const banque = (catId) => [...QUESTIONS, ...questionsPerso()].filter((q) => q.c === catId);
const cleQ = (q) => q.c + '|' + q.q;
const restantes = (catId) => { const u = new Set(partie.utilisees); return banque(catId).filter((q) => !u.has(cleQ(q))); };
function tirer(catId) {
  let pool = restantes(catId);
  if (!pool.length) {
    // toutes les questions de la catégorie ont été posées : on recommence
    pool = banque(catId);
    if (!pool.length) return null;
    partie.utilisees = partie.utilisees.filter((k) => !k.startsWith(catId + '|'));
  }
  const q = pool[Math.floor(Math.random() * pool.length)];
  partie.utilisees.push(cleQ(q));
  return q;
}

/* ---------------- scores ---------------- */
function classement() {
  const cats = partie.cats, obj = partie.objectif;
  let L;
  if (partie.mode === 'equipes') {
    L = partie.equipes.map((e) => {
      const membres = partie.joueurs.filter((j) => j.equipe === e.id);
      const scores = {};
      for (const c of cats) scores[c.id] = Math.max(0, membres.reduce((s, j) => s + (j.scores[c.id] || 0), 0) + (e.bonus[c.id] || 0));
      return { cle: 'e:' + e.id, nom: e.nom, coul: e.coul, membres, scores };
    });
  } else {
    L = partie.joueurs.map((j) => ({ cle: 'j:' + j.id, nom: j.nom, coul: null, membres: [j], scores: Object.fromEntries(cats.map((c) => [c.id, j.scores[c.id] || 0])) }));
  }
  for (const e of L) {
    e.total = Object.values(e.scores).reduce((a, b) => a + b, 0);
    e.parts = obj > 0 ? cats.filter((c) => e.scores[c.id] >= obj).map((c) => c.id) : [];
  }
  return L.sort((a, b) => b.parts.length - a.parts.length || b.total - a.total);
}
function vainqueur(L = classement()) {
  return partie.objectif > 0 && partie.cats.length ? L.find((e) => e.parts.length === partie.cats.length) || null : null;
}
// cle = 'j:<joueur>' ou 'e:<équipe>' (en mode un seul téléphone, les points vont directement à l'équipe)
function ajouterBrut(cle, cat, d) {
  const id = cle.slice(2);
  if (cle[0] === 'e') { const e = partie.equipes.find((x) => x.id === id); if (e) e.bonus[cat] = (e.bonus[cat] || 0) + d; }
  else { const j = joueur(id); if (j) j.scores[cat] = Math.max(0, (j.scores[cat] || 0) + d); }
}
function donner(cle, pts) {
  const m = partie.manche;
  ajouterBrut(cle, m.cat, pts);
  m.attribues.push([cle, pts]);
}
function reprendre(cle) {
  const m = partie.manche, i = m.attribues.findIndex(([k]) => k === cle);
  if (i < 0) return;
  ajouterBrut(cle, m.cat, -m.attribues[i][1]);
  m.attribues.splice(i, 1);
}
// mode un seul téléphone : ceux qui peuvent marquer (équipes, ou joueurs)
const entitesLocales = () => (partie.mode === 'equipes'
  ? partie.equipes.map((e) => ({ cle: 'e:' + e.id, nom: e.nom, coul: e.coul }))
  : partie.joueurs.map((j) => ({ cle: 'j:' + j.id, nom: j.nom, coul: null })));
const nomCle = (cle) => (!cle ? '' : cle.includes(':') ? (cle[0] === 'e' ? partie.equipes.find((e) => 'e:' + e.id === cle)?.nom : joueur(cle.slice(2))?.nom) : joueur(cle)?.nom) || '?';
function ajuster(cle, catId, d) {
  const id = cle.slice(2);
  if (cle[0] === 'e') {
    const e = partie.equipes.find((x) => x.id === id);
    const cur = classement().find((x) => x.cle === cle)?.scores[catId] || 0;
    if (!e || (d < 0 && cur <= 0)) return;
    e.bonus[catId] = (e.bonus[catId] || 0) + d;
  } else {
    const j = joueur(id);
    if (!j || (d < 0 && !(j.scores[catId] > 0))) return;
    j.scores[catId] = (j.scores[catId] || 0) + d;
  }
  sauver();
}

/* ---------------- manches ---------------- */
function lancer(type, catId) {
  const m0 = partie.manche;
  if (m0 && m0.phase === 'ouverte' && !confirm('Une manche est en cours. La remplacer (sans donner de points) ?')) return;
  const m = { n: partie.n + 1, type, cat: catId, phase: 'ouverte', attribues: [], points: 1 };
  if (type === 'qcm') {
    const q = tirer(catId);
    if (!q) { alert('Aucune question dans cette catégorie : utilise le buzzer, ou ajoute des « Questions perso ».'); return; }
    const ordre = melanger(q.r.map((t, i) => ({ t, bon: i === 0 })));
    Object.assign(m, { texte: q.q, choix: ordre.map((o) => o.t), bonne: ordre.findIndex((o) => o.bon), reponses: {},
      duree: partie.duree, fin: partie.duree ? maintenant() + partie.duree * 1000 : null });
  } else {
    Object.assign(m, { texte: $('#libelle').value.trim(), buzz: [], ecartes: [], gagnant: null });
    $('#libelle').value = '';
  }
  partie.n = m.n;
  partie.manche = m;
  sauver();
}
function lancerHasard() {
  const c = partie.cats[Math.floor(Math.random() * partie.cats.length)];
  lancer(banque(c.id).length ? 'qcm' : 'buzz', c.id);
}
function reveler() {
  const m = partie.manche;
  if (!m || m.type !== 'qcm' || m.phase !== 'ouverte') return;
  m.phase = 'revelee';
  for (const [pid, ch] of Object.entries(m.reponses)) if (ch === m.bonne) donner('j:' + pid, m.points);
  sauver();
}
function annulerManche() {
  const m = partie.manche;
  if (!m) return;
  if (m.attribues.length && !confirm('Annuler cette manche et retirer les points donnés ?')) return;
  for (const [k, pts] of m.attribues) ajouterBrut(k.includes(':') ? k : 'j:' + k, m.cat, -pts);
  partie.manche = null;
  sauver();
}
// premier buzz encore en lice (son joueur ou son équipe n'a pas déjà donné une mauvaise réponse)
function buzzCourant(m) {
  return m.buzz.find((pid) => { const j = joueur(pid); return j && !m.ecartes.includes(entiteDe(j)); }) || null;
}
function verifierFin() {
  const m = partie?.manche;
  if (!m || m.type !== 'qcm' || m.phase !== 'ouverte') return;
  const tels = partie.joueurs.filter(enLigne);
  const tousOntRepondu = tels.length > 0 && tels.every((j) => j.id in m.reponses);
  if (tousOntRepondu || (m.fin && maintenant() >= m.fin)) reveler();
}

/* ---------------- actions des téléphones ---------------- */
function appliquer(cmds) {
  let chg = false;
  for (const c of cmds) {
    if (!c || typeof c !== 'object') continue;
    const pid = String(c.pid || '').slice(0, 24);
    if (!pid) continue;
    let j = joueur(pid);
    const m = partie.manche;
    if (c.type === 'join') {
      const nom = String(c.nom || '').trim().slice(0, 24);
      if (!nom) continue;
      const eq = partie.equipes.some((e) => e.id === c.equipe) ? c.equipe : j ? j.equipe : null;
      if (!j) partie.joueurs.push({ id: pid, nom, equipe: eq, scores: {}, tel: true });
      else { j.nom = nom; j.equipe = eq; j.tel = true; }
      chg = true;
    } else if (!j || !m || m.n !== c.n || m.phase !== 'ouverte') {
      continue;
    } else if (c.type === 'rep' && m.type === 'qcm') {
      const ch = c.choix;
      const aTemps = !m.fin || maintenant() <= m.fin + 1500; // petite tolérance réseau
      if (!(pid in m.reponses) && Number.isInteger(ch) && ch >= 0 && ch < m.choix.length && aTemps) { m.reponses[pid] = ch; chg = true; }
    } else if (c.type === 'buzz' && m.type === 'buzz') {
      const k = entiteDe(j);
      // un seul buzz par joueur — et par équipe en mode équipes
      if (!m.ecartes.includes(k) && !m.buzz.some((p) => { const x = joueur(p); return x && entiteDe(x) === k; })) { m.buzz.push(pid); chg = true; }
    }
  }
  if (chg) { sauver(); verifierFin(); }
}

/* ---------------- état public (envoyé aux téléphones, sans les réponses) ---------------- */
function etatPublic() {
  const L = classement(), v = vainqueur(L), m = partie.manche;
  let pm = null;
  if (m) {
    pm = { n: m.n, type: m.type, cat: m.cat, texte: m.texte, phase: m.phase, points: m.points };
    if (m.type === 'qcm') {
      Object.assign(pm, { choix: m.choix, fin: m.fin, duree: m.duree, repondu: Object.keys(m.reponses) });
      if (m.phase === 'revelee') Object.assign(pm, { bonne: m.bonne, reponses: m.reponses });
    } else Object.assign(pm, { buzz: m.buzz, ecartes: m.ecartes, gagnant: m.gagnant });
  }
  return {
    jeu: 'quiz', id: partie.id, mode: partie.mode, cats: partie.cats, objectif: partie.objectif,
    equipes: partie.equipes.map(({ id, nom, coul }) => ({ id, nom, coul })),
    joueurs: partie.joueurs.map(({ id, nom, equipe }) => ({ id, nom, equipe })),
    classement: L.map((e) => ({ cle: e.cle, nom: e.nom, coul: e.coul, scores: e.scores, total: e.total, parts: e.parts })),
    manche: pm, vainqueur: v ? v.cle : null,
  };
}

/* ---------------- liaison avec le serveur ---------------- */
// un seul jeu à la fois pilote les téléphones : le dernier écran animateur ouvert sur ce PC
let enPause = false;
const instance = uid();
function prendreLaMain() { ecrire('hote-actif', { jeu: 'quiz', inst: instance, t: Date.now() }); enPause = false; versionEnvoyee = 0; $('#pause').hidden = true; synchroBientot(); }
window.addEventListener('storage', (e) => {
  if (e.key !== 'hote-actif' || MODE_LOCAL) return;
  const a = lire('hote-actif', {});
  if (a.inst && a.inst !== instance) { enPause = true; $('#pause').hidden = false; }
});

async function synchro() {
  if (!surServeur || enCours || enPause) return;
  enCours = true;
  const v = versionLocale;
  try {
    const corps = v !== versionEnvoyee ? JSON.stringify(partie ? etatPublic() : { jeu: 'quiz', attente: true }) : '';
    const r = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corps });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    majHeure(d.now);
    vus = d.vus || {};
    if (corps) versionEnvoyee = v;
    else if (d.v === 0 && partie) versionEnvoyee = 0; // serveur redémarré : on renverra l'état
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

/* ---------------- affichage ---------------- */
function maj(sel, html) { const el = $(sel); if (el && el._html !== html) { el.innerHTML = html; el._html = html; } }

function rendre() {
  $('#ecran-config').hidden = !enConfig;
  $('#ecran-partie').hidden = enConfig;
  $('#b-nouvelle').hidden = enConfig;
  majStatut();
  if (enConfig) { rendreConfig(); return; }
  const L = classement();
  maj('#victoire', vainqueur(L) ? `<div class="victoire">🏆 ${h(vainqueur(L).nom)} a complété son camembert !</div>` : '');
  maj('#manche', htmlManche());
  maj('#tuiles', htmlTuiles());
  maj('#scores', htmlScores(L));
  maj('#joueurs', htmlJoueurs());
  $('#nb-joueurs').textContent = partie.joueurs.length ? `(${partie.joueurs.length})` : '';
  // un seul téléphone par équipes : les points vont aux équipes, pas besoin de liste de joueurs
  $('#carte-joueurs').hidden = MODE_LOCAL && partie.mode === 'equipes';
  if (!MODE_LOCAL) rendreRejoindre();
  tick();
}

function majStatut() {
  let s;
  if (MODE_LOCAL) s = '📱 un seul téléphone';
  else if (!surServeur) s = '<span class="off">● hors ligne</span> — compteur de points seul';
  else if (serveurOk === false) s = '<span class="off">● serveur injoignable</span>';
  else if (serveurOk) { const n = partie ? partie.joueurs.filter(enLigne).length : 0; s = `<span class="on">● en ligne</span> · ${n} téléphone${n > 1 ? 's' : ''} connecté${n > 1 ? 's' : ''}`; }
  else s = 'connexion…';
  maj('#statut', s);
  if (partie && !enConfig) maj('#joueurs', htmlJoueurs());
}

function htmlManche() {
  if (MODE_LOCAL) return htmlLocal();
  const m = partie.manche;
  if (!m) return `<div class="vide"><div class="gros-ico">🎯</div><p>Choisis une catégorie ci-dessous pour lancer ${partie.n ? 'la manche suivante' : 'la première manche'}.</p></div>`;
  const c = catDe(m.cat);
  let s = `<div class="manche-tete"><span class="pastille" style="--c:${c.coul}">${c.ico} ${h(c.nom)}</span><span class="muted">Manche ${m.n} · ${m.type === 'qcm' ? 'question' : 'buzzer'}</span>${m.type === 'qcm' && m.phase === 'ouverte' && m.fin ? '<span id="chrono" class="chrono"></span>' : ''}</div>`;
  if (m.type === 'qcm') {
    const rev = m.phase === 'revelee';
    const nb = m.choix.map((_, i) => Object.values(m.reponses).filter((x) => x === i).length);
    s += `<p class="question">${h(m.texte)}</p>`;
    if (m.fin && !rev) s += '<div class="barre-temps"><i id="barre-temps"></i></div>';
    s += '<div class="choix">' + m.choix.map((t, i) => `<div class="choix-l lettre-${i} ${rev ? (i === m.bonne ? 'juste' : 'terne') : ''}"><b>${'ABCD'[i]}</b><span>${h(t)}</span>${rev && !MODE_LOCAL ? `<em>${nb[i]}</em>` : ''}</div>`).join('') + '</div>';
    if (!rev) {
      const tels = partie.joueurs.filter((j) => j.tel);
      s += `<p>Réponses reçues : <b>${Object.keys(m.reponses).length}</b> / ${tels.length}</p>
        <div class="puces">${tels.map((j) => `<span class="puce ${j.id in m.reponses ? 'ok' : ''}">${h(j.nom)}</span>`).join('')}</div>
        <div class="boutons"><button class="btn principal gros" data-a="reveler">👁 Révéler la réponse</button><button class="btn" data-a="annuler">Annuler la manche</button></div>`;
    } else {
      const g = Object.entries(m.reponses).filter(([, x]) => x === m.bonne).map(([p]) => joueur(p)).filter(Boolean);
      s += `<p class="resultat ${g.length ? 'bien' : ''}">${g.length ? `✅ ${g.map((j) => h(j.nom)).join(', ')} <span class="muted">(+${m.points})</span>` : "😶 Personne n'a trouvé"}</p>
        <div class="boutons"><button class="btn" data-a="annuler">↩ Annuler cette manche</button></div>`;
    }
  } else {
    s += m.texte ? `<p class="question">${h(m.texte)}</p>` : '<p class="question muted">Pose ta question ou lance la musique… les joueurs buzzent !</p>';
    const cour = m.phase === 'ouverte' ? buzzCourant(m) : null;
    if (m.buzz.length) {
      s += '<ol class="buzz-liste">' + m.buzz.map((pid, i) => {
        const j = joueur(pid);
        if (!j) return '';
        const eq = partie.equipes.find((e) => e.id === j.equipe);
        const cl = pid === m.gagnant ? 'gagnant' : pid === cour ? 'courant' : m.ecartes.includes(entiteDe(j)) ? 'ecarte' : '';
        return `<li class="${cl}"><span class="num">${i + 1}</span>${eq ? `<i class="dot" style="background:${eq.coul}"></i>` : ''}${h(j.nom)}${eq ? `<small>${h(eq.nom)}</small>` : ''}${pid === cour ? '<small>🎤 répond</small>' : ''}${pid === m.gagnant ? '<small>🏆</small>' : ''}</li>`;
      }).join('') + '</ol>';
    } else if (m.phase === 'ouverte') s += '<p class="muted">En attente des buzz…</p>';
    if (m.phase === 'ouverte') {
      s += `<div class="boutons">${cour ? `<button class="btn vert gros" data-a="buzz-bon">✓ Bonne réponse</button><button class="btn rouge gros" data-a="buzz-faux">✗ Mauvaise réponse</button>` : ''}
        <button class="btn" data-a="buzz-reset">🔄 Effacer les buzz</button><button class="btn" data-a="buzz-fin">Terminer sans gagnant</button><button class="btn" data-a="annuler">Annuler</button></div>`;
    } else {
      s += `<p class="resultat ${m.gagnant ? 'bien' : ''}">${m.gagnant ? `🏆 ${h(joueur(m.gagnant)?.nom)} a trouvé ! <span class="muted">(+${m.points})</span>` : "😶 Personne n'a trouvé"}</p>
        <div class="boutons"><button class="btn" data-a="annuler">↩ Annuler cette manche</button></div>`;
    }
  }
  return s;
}

/* ---------------- un seul téléphone : chacun son tour (joueur, ou équipe) ---------------- */
// à qui le tour : on choisit une catégorie, la question s'affiche, on touche sa réponse, et au suivant !
const entiteCourante = (decal = 0) => { const L = entitesLocales(); return L.length ? L[((partie.tourDe || 0) + decal) % L.length] : null; };
const pastilleEntite = (e) => `<span class="pastille" style="--c:${e.coul || '#5f3dc4'}">${h(e.nom)}</span>`;
function lancerLocal(catId) {
  const e = entiteCourante();
  if (!e) return;
  const c = catId || partie.cats[Math.floor(Math.random() * partie.cats.length)].id;
  const q = banque(c).length ? tirer(c) : null;
  const m = { n: partie.n + 1, cat: c, qui: e.cle, phase: 'ouverte', attribues: [], points: 1, choisi: null };
  if (q) {
    const ordre = melanger(q.r.map((t, i) => ({ t, bon: i === 0 })));
    Object.assign(m, { type: 'qcm', texte: q.q, choix: ordre.map((o) => o.t), bonne: ordre.findIndex((o) => o.bon), reponses: {},
      duree: partie.duree, fin: partie.duree ? maintenant() + partie.duree * 1000 : null });
  } else Object.assign(m, { type: 'oral' }); // catégorie sans questions (blind test…) : l'animateur pose la question
  partie.n = m.n;
  partie.manche = m;
  sauver();
}
function repondreLocal(i) {
  const m = partie.manche;
  if (!m || m.phase !== 'ouverte') return;
  m.choisi = i;
  m.phase = 'revelee';
  if (i === m.bonne) donner(m.qui, m.points);
  sauver();
}
function oralLocal(ok) {
  const m = partie.manche;
  if (!m || m.phase !== 'ouverte') return;
  m.phase = 'revelee';
  m.choisi = ok ? 0 : -1;
  if (ok) donner(m.qui, m.points);
  sauver();
}
function auSuivant() { partie.tourDe = (partie.tourDe || 0) + 1; partie.manche = null; sauver(); window.scrollTo(0, 0); }
function corrigerLocal() {
  const m = partie.manche;
  if (!m || m.phase !== 'revelee') return;
  if (m.attribues.some(([k]) => k === m.qui)) reprendre(m.qui); else donner(m.qui, m.points);
  sauver();
}

function htmlLocal() {
  const m = partie.manche;
  if (!m || !m.qui) {
    if (vainqueur()) return '<div class="vide"><div class="gros-ico">🏆</div><p>Partie terminée ! Lance une nouvelle partie quand vous voulez.</p></div>';
    const e = entiteCourante();
    if (!e) return '<div class="vide"><div class="gros-ico">🙋</div><p>Ajoute le nom de chaque joueur (en bas de la page), puis c\'est parti !</p></div>';
    const sc = classement().find((x) => x.cle === e.cle);
    return `<div class="a-qui">${pastilleEntite(e)}<span>à toi de jouer !</span></div><p class="consigne-q">Choisis une catégorie :</p>
      <div class="cats-choix">${partie.cats.map((c) => { const v = sc?.scores[c.id] || 0, ok = sc?.parts.includes(c.id);
        return `<button class="cat-l ${ok ? 'gagne' : ''}" style="--c:${c.coul}" data-a="cat-l" data-cat="${c.id}"><span class="ico">${c.ico}</span><span class="nom">${h(c.nom)}</span><small>${ok ? '✔' : partie.objectif ? `${v}/${partie.objectif}` : v}</small></button>`; }).join('')}
      <button class="cat-l hasard" data-a="cat-l"><span class="ico">🎲</span><span class="nom">Au hasard</span></button></div>`;
  }
  const c = catDe(m.cat), e = entitesLocales().find((x) => x.cle === m.qui) || { nom: nomCle(m.qui) }, suivant = entiteCourante(1);
  const rev = m.phase === 'revelee', bon = m.attribues.some(([k]) => k === m.qui);
  let s = `<div class="manche-tete"><span class="pastille" style="--c:${c.coul}">${c.ico} ${h(c.nom)}</span>${pastilleEntite(e)}${m.type === 'qcm' && !rev && m.fin ? '<span id="chrono" class="chrono"></span>' : ''}</div>`;
  if (m.type === 'qcm') {
    s += `<p class="question">${h(m.texte)}</p>`;
    if (m.fin && !rev) s += '<div class="barre-temps"><i id="barre-temps"></i></div>';
    s += '<div class="choix">' + m.choix.map((t, i) => `<button class="choix-l lettre-${i} ${rev ? (i === m.bonne ? 'juste' : i === m.choisi ? 'rate' : 'terne') : ''}" data-a="rep-l" data-i="${i}" ${rev ? 'disabled' : ''}><b>${'ABCD'[i]}</b><span>${h(t)}</span></button>`).join('') + '</div>';
    if (!rev) s += `<p class="muted centre">${h(e.nom)}, touche ta réponse !</p>`;
  } else if (!rev) {
    s += `<p class="question">${c.ico} ${h(e.nom)}, à toi !</p><p class="muted">Pas de questions toutes prêtes dans cette catégorie : un autre joueur pose une question ou lance une musique (blind test).</p>
      <div class="boutons centre"><button class="btn vert gros" data-a="oral-ok">✓ Trouvé</button><button class="btn rouge gros" data-a="oral-ko">✗ Raté</button></div>`;
  }
  if (rev) {
    s += `<p class="resultat ${bon ? 'bien' : ''}">${bon ? `✅ Bravo ${h(e.nom)} ! <span class="muted">(+${m.points} en ${h(c.nom)})</span>`
      : m.type === 'qcm' && m.choisi == null ? `⏰ Temps écoulé ! La réponse était <b>${'ABCD'[m.bonne]}</b>.` : m.type === 'qcm' ? `❌ Raté ! La réponse était <b>${'ABCD'[m.bonne]}</b>.` : '❌ Raté !'}</p>
      <div class="boutons centre"><button class="btn principal gros" data-a="au-suivant">▶ Au tour de ${h(suivant?.nom || '…')}</button></div>
      <p class="centre"><button class="btn" data-a="corriger-l">${bon ? 'Corriger : c\'était faux' : 'Corriger : c\'était juste'}</button> <button class="btn" data-a="annuler">↩ Annuler (rejouer ce tour)</button></p>`;
  }
  return s;
}

function htmlTuiles() {
  return partie.cats.map((c) => {
    const nb = banque(c.id).length, r = restantes(c.id).length;
    return `<div class="tuile" style="--c:${c.coul}"><div class="tuile-nom">${c.ico} ${h(c.nom)}</div><div class="tuile-btns">
      ${nb ? `<button class="btn" data-a="qcm" data-cat="${c.id}" title="Question à choix multiple sur les téléphones">❓ Question <small>${r}/${nb}</small></button>` : ''}
      <button class="btn" data-a="buzz" data-cat="${c.id}" title="Les joueurs buzzent, tu valides la réponse">🔔 Buzzer</button></div></div>`;
  }).join('') + '<div class="tuile hasard"><button class="btn principal" data-a="hasard">🎲 Catégorie au hasard</button></div>';
}

function htmlScores(L) {
  if (!L.length) return '<p class="muted">Aucun joueur pour l\'instant.</p>';
  const obj = partie.objectif, eq = partie.mode === 'equipes';
  let s = `<div class="defile"><table class="tab-scores"><thead><tr><th class="txt"></th><th class="txt" style="text-align:left">${eq ? 'Équipe' : 'Joueur'}</th>`
    + partie.cats.map((c) => `<th style="--c:${c.coul}" title="${h(c.nom)}">${c.ico}</th>`).join('')
    + `<th class="txt">Total</th>${obj ? '<th class="txt"></th>' : ''}</tr></thead><tbody>`;
  L.forEach((e, i) => {
    s += `<tr><td class="rang">${i + 1}</td><td class="nom">${e.coul ? `<i class="dot" style="background:${e.coul}"></i>` : ''}${h(e.nom)}${eq ? `<small>${e.membres.map((j) => h(j.nom)).join(', ') || '—'}</small>` : ''}</td>`
      + partie.cats.map((c) => {
        const v = e.scores[c.id];
        const btn = (a, t) => `<button class="mini" data-a="${a}" data-cle="${e.cle}" data-cat="${c.id}">${t}</button>`;
        return `<td class="cel ${obj && v >= obj ? 'gagne' : ''}" style="--c:${c.coul}">${corriger ? btn('moins', '−') : ''}<b>${v}</b>${corriger ? btn('plus', '+') : ''}</td>`;
      }).join('')
      + `<td class="total">${e.total}</td>${obj ? `<td>${camembert(partie.cats, e.parts, 34)}</td>` : ''}</tr>`;
  });
  s += '</tbody></table></div>';
  s += `<div class="boutons"><button class="btn ${corriger ? 'principal' : ''}" data-a="corriger">✏️ ${corriger ? 'Terminer les corrections' : 'Ajouter / retirer des points à la main'}</button></div>`;
  if (obj) s += `<p class="muted">Une part du camembert est gagnée à ${obj} point${obj > 1 ? 's' : ''} dans une catégorie. Premier camembert complet = victoire !</p>`;
  return s;
}

function htmlJoueurs() {
  if (!partie.joueurs.length) return MODE_LOCAL ? '<p class="muted">Ajoute le nom de chaque joueur :</p>' : '<p class="muted">Les joueurs apparaissent ici dès qu\'ils rejoignent la partie avec leur téléphone.</p>';
  const eq = partie.mode === 'equipes';
  const sansEquipe = eq && partie.joueurs.some((j) => !j.equipe);
  return (sansEquipe ? '<p class="alerte">⚠ Certains joueurs n\'ont pas d\'équipe : leurs points ne comptent pas.</p>' : '')
    + '<ul class="liste-joueurs">' + partie.joueurs.map((j) => {
      const etat = !j.tel ? '<span class="etat" title="Sans téléphone">📵</span>' : `<span class="etat ${enLigne(j) ? 'on' : 'off'}" title="${enLigne(j) ? 'Connecté' : 'Déconnecté'}">●</span>`;
      const sel = eq ? `<select data-a="equipe" data-pid="${j.id}"><option value="">— équipe ? —</option>${partie.equipes.map((e) => `<option value="${e.id}" ${j.equipe === e.id ? 'selected' : ''}>${h(e.nom)}</option>`).join('')}</select>` : '';
      return `<li>${etat}<span class="jn">${h(j.nom)}</span>${sel}<button class="mini" data-a="retirer" data-pid="${j.id}" title="Retirer de la partie">✕</button></li>`;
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
  const url = urlJoueurs();
  const cle = `${url}|${typeof QRCode}|${!!info}`;
  if (cle === rejoindreRendu) return;
  rejoindreRendu = cle;
  const el = $('#rejoindre');
  if (!surServeur) {
    el.innerHTML = `<h2>📱 Rejoindre</h2><p>Pour jouer avec les téléphones, ouvre cette page avec le serveur du quiz : double-clique sur <b>Lancer le quiz.bat</b> (dossier <code>quiz</code>).</p><p class="muted">Sans serveur, cet écran sert de simple compteur de points.</p>`;
    return;
  }
  if (!url) { el.innerHTML = '<h2>📱 Rejoindre</h2><p class="muted">Recherche de l\'adresse du PC… Vérifie que le PC est connecté au Wi-Fi.</p>'; return; }
  const autres = info && /^(localhost|127\.)/.test(location.hostname) ? info.ips.slice(1) : [];
  el.innerHTML = `<h2>📱 Rejoindre la partie</h2><div class="qr" id="qr"${typeof QRCode === 'function' ? '' : ' hidden'}></div><div class="url">${h(url)}</div>
    ${autres.length ? `<p class="muted">Si ça ne marche pas : ${autres.map((ip) => h(`http://${ip}:${info.port}/j`)).join(' · ')}</p>` : ''}
    <p class="muted">Les téléphones doivent être sur le même Wi-Fi que ce PC.</p>`;
  qr($('#qr', el), url, 170);
}

/* ---------------- configuration d'une nouvelle partie ---------------- */
function rendreConfig() {
  const c = config, cats = toutesCats();
  const nbQ = (id) => banque(id).length;
  $('#ecran-config').innerHTML = `<div class="carte config">
    <h1>${partie ? 'Nouvelle partie' : 'Bienvenue ! Prépare ta partie'}</h1>
    <h3>Mode de jeu</h3>
    <div class="choix-mode">
      <button class="btn gros ${c.mode === 'solo' ? 'actif' : ''}" data-a="mode" data-v="solo">🙋 Chacun pour soi</button>
      <button class="btn gros ${c.mode === 'equipes' ? 'actif' : ''}" data-a="mode" data-v="equipes">👥 Par équipes</button>
    </div>
    ${c.mode === 'equipes' ? `<div class="ligne"><label>Nombre d'équipes <select data-a="nbEquipes">${[2, 3, 4, 5, 6].map((n) => `<option ${n === c.nbEquipes ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="equipes-cfg">${Array.from({ length: c.nbEquipes }, (_, i) => `<label class="eq-cfg"><i class="dot" style="background:${COULEURS[i]}"></i><input class="champ" data-a="nomEquipe" data-i="${i}" value="${h(c.nomsEquipes[i] || '')}" placeholder="Équipe ${i + 1}" maxlength="20"></label>`).join('')}</div>` : ''}
    <h3>Catégories <span class="muted" style="text-transform:none;letter-spacing:0">— touche pour activer / désactiver</span></h3>
    <div class="cats-cfg">${cats.map((x) => `<button class="cat-cfg ${c.actives.includes(x.id) ? 'actif' : ''}" style="--c:${x.coul}" data-a="cat" data-id="${x.id}">${x.ico} ${h(x.nom)} <small>${nbQ(x.id) ? nbQ(x.id) + ' questions' : 'buzzer'}</small>${x.perso ? `<span class="suppr" data-a="suppr-cat" data-id="${x.id}" title="Supprimer">✕</span>` : ''}</button>`).join('')}</div>
    <form id="f-cat" class="ligne"><input class="champ court" id="cat-ico" placeholder="🎲" maxlength="4"><input class="champ" id="cat-nom" placeholder="Ajouter une catégorie (ex. Séries TV, Jeux vidéo…)" maxlength="24"><button class="btn">Ajouter</button></form>
    <h3>Règles</h3>
    <div class="ligne"><label>🥧 Camembert : une part gagnée à <select data-a="objectif">${[[0, '— (pas de camembert, points seulement)'], [1, '1 point'], [2, '2 points'], [3, '3 points'], [4, '4 points'], [5, '5 points']].map(([v, t]) => `<option value="${v}" ${v === c.objectif ? 'selected' : ''}>${t}</option>`).join('')}</select> dans une catégorie</label></div>
    <div class="ligne"><label>⏱ Temps pour répondre aux questions : <select data-a="duree">${[[0, 'sans chrono'], [10, '10 s'], [15, '15 s'], [20, '20 s'], [30, '30 s'], [45, '45 s'], [60, '1 min']].map(([v, t]) => `<option value="${v}" ${v === c.duree ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    ${partie && partie.joueurs.length ? '<label class="ligne"><input type="checkbox" id="garder" checked> Garder les joueurs de la partie en cours (scores remis à zéro)</label>' : ''}
    <div class="boutons"><button class="btn principal gros" data-a="creer">▶ Commencer la partie</button>${partie ? '<button class="btn" data-a="retour">Revenir à la partie en cours</button>' : ''}</div>
    ${MODE_LOCAL
    ? '<p class="muted">Un seul téléphone : <b>chacun son tour</b> (ou chaque équipe), on choisit une catégorie, la question s\'affiche avec 4 réponses, on touche sa réponse et le point est compté tout seul. Puis on passe le téléphone au suivant !</p>'
    : '<p class="muted">Deux façons de jouer chaque manche : <b>❓ Question</b> (question à choix multiple sur les téléphones, points automatiques) ou <b>🔔 Buzzer</b> (tu poses la question ou lances la musique, le plus rapide buzze et tu valides).</p>'}
  </div>`;
}
function majConfig() { ecrire(CLE_CONFIG, config); rendreConfig(); }

function creerPartie() {
  const cats = toutesCats().filter((x) => config.actives.includes(x.id));
  if (!cats.length) { alert('Choisis au moins une catégorie.'); return; }
  const garder = $('#garder')?.checked;
  const equipes = config.mode === 'equipes'
    ? Array.from({ length: config.nbEquipes }, (_, i) => ({ id: 'e' + (i + 1), nom: (config.nomsEquipes[i] || '').trim() || `Équipe ${i + 1}`, coul: COULEURS[i], bonus: {} }))
    : [];
  const joueurs = garder && partie ? partie.joueurs.map((j) => ({ ...j, scores: {}, equipe: equipes.some((e) => e.id === j.equipe) ? j.equipe : null })) : [];
  partie = { id: uid(), mode: config.mode, cats: cats.map(({ id, nom, ico, coul }) => ({ id, nom, ico, coul })), objectif: config.objectif, duree: config.duree,
    equipes, joueurs, manche: null, n: 0, utilisees: [] };
  enConfig = false;
  corriger = false;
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
  if (!url) { ouvrirModale('<h2>📱 Rejoindre</h2>' + $('#rejoindre').innerHTML.replace(/<h2>.*?<\/h2>/, '')); return; }
  const b = ouvrirModale(`<div class="centre"><h1>📱 Rejoins la partie !</h1><p>Scanne le QR code ou tape l'adresse dans le navigateur de ton téléphone :</p><div class="qr" id="qr-grand"></div><div class="url geant">${h(url)}</div><p class="muted">Même Wi-Fi que ce PC.</p></div>`);
  qr($('#qr-grand', b), url, 320);
  if (typeof QRCode !== 'function') $('#qr-grand', b).hidden = true;
}

function modalePerso() {
  const b = ouvrirModale(`<h2>✏️ Questions perso</h2>
    <p>Une question par ligne, champs séparés par des points-virgules :<br><code>Catégorie ; Question ; Bonne réponse ; Mauvaise 1 ; Mauvaise 2 ; Mauvaise 3</code></p>
    <p class="muted">La catégorie est le nom d'une catégorie existante (ex. « Sport »). De 1 à 3 mauvaises réponses. Les réponses sont mélangées à l'affichage.<br>
    Exemple : <code>Culture générale ; Quelle est la capitale de l'Italie ? ; Rome ; Milan ; Naples ; Turin</code></p>
    <textarea id="perso-txt" class="champ" rows="12" spellcheck="false">${h(perso)}</textarea>
    <p id="perso-info" class="muted"></p>
    <div class="boutons"><button class="btn principal" id="perso-ok">Enregistrer</button><button class="btn" data-a="fermer">Annuler</button></div>`);
  const compter = () => {
    const ancien = perso;
    perso = $('#perso-txt', b).value;
    const n = questionsPerso().length, lignes = perso.split(/\r?\n/).filter((l) => l.trim()).length;
    perso = ancien;
    $('#perso-info', b).innerHTML = `${n} question${n > 1 ? 's' : ''} valide${n > 1 ? 's' : ''}${lignes > n ? ` — <span class="alerte">${lignes - n} ligne(s) ignorée(s) : catégorie inconnue ou format incorrect</span>` : ''}`;
  };
  $('#perso-txt', b).oninput = compter;
  compter();
  $('#perso-ok', b).onclick = () => { perso = $('#perso-txt', b).value; ecrire(CLE_PERSO, perso); fermerModale(); rendre(); };
}

/* ---------------- événements ---------------- */
const actions = {
  mode: (b) => { config.mode = b.dataset.v; majConfig(); },
  cat: (b) => { const id = b.dataset.id; config.actives = config.actives.includes(id) ? config.actives.filter((x) => x !== id) : [...config.actives, id]; majConfig(); },
  'suppr-cat': (b) => { const id = b.dataset.id; config.catsPerso = config.catsPerso.filter((x) => x.id !== id); config.actives = config.actives.filter((x) => x !== id); majConfig(); },
  creer: creerPartie,
  retour: () => { enConfig = false; rendre(); },
  qcm: (b) => lancer('qcm', b.dataset.cat),
  buzz: (b) => lancer('buzz', b.dataset.cat),
  hasard: lancerHasard,
  reveler,
  annuler: annulerManche,
  'buzz-bon': () => { const m = partie.manche, pid = buzzCourant(m); if (!pid) return; m.gagnant = pid; m.phase = 'terminee'; donner('j:' + pid, m.points); sauver(); },
  'cat-l': (b) => lancerLocal(b.dataset.cat),
  'rep-l': (b) => repondreLocal(Number(b.dataset.i)),
  'oral-ok': () => oralLocal(true),
  'oral-ko': () => oralLocal(false),
  'au-suivant': auSuivant,
  'corriger-l': corrigerLocal,
  'buzz-faux': () => { const m = partie.manche, pid = buzzCourant(m); if (!pid) return; m.ecartes.push(entiteDe(joueur(pid))); sauver(); },
  'buzz-reset': () => { const m = partie.manche; m.buzz = []; m.ecartes = []; sauver(); },
  'buzz-fin': () => { partie.manche.phase = 'terminee'; sauver(); },
  plus: (b) => ajuster(b.dataset.cle, b.dataset.cat, 1),
  moins: (b) => ajuster(b.dataset.cle, b.dataset.cat, -1),
  corriger: () => { corriger = !corriger; rendre(); },
  retirer: (b) => {
    const j = joueur(b.dataset.pid);
    if (j && confirm(`Retirer ${j.nom} de la partie ? Ses points seront perdus.`)) { partie.joueurs = partie.joueurs.filter((x) => x !== j); sauver(); }
  },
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
  const a = s.dataset.a;
  if (a === 'equipe') { const j = joueur(s.dataset.pid); if (j) { j.equipe = s.value || null; sauver(); } }
  else if (['nbEquipes', 'objectif', 'duree'].includes(a)) { config[a] = Number(s.value); majConfig(); }
});
document.addEventListener('input', (e) => {
  const i = e.target.closest('input[data-a="nomEquipe"]');
  if (i) { config.nomsEquipes[Number(i.dataset.i)] = i.value; ecrire(CLE_CONFIG, config); }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'f-cat') {
    const nom = $('#cat-nom').value.trim();
    if (!nom) return;
    const ico = $('#cat-ico').value.trim() || '⭐';
    const id = 'p' + uid();
    config.catsPerso.push({ id, nom, ico, coul: COULEURS_PERSO[config.catsPerso.length % COULEURS_PERSO.length], perso: true });
    config.actives.push(id);
    majConfig();
  } else if (e.target.id === 'f-ajout') {
    const nom = $('#ajout-nom').value.trim().slice(0, 24);
    if (!nom) return;
    partie.joueurs.push({ id: 'm' + uid(), nom, equipe: null, scores: {}, tel: false });
    $('#ajout-nom').value = '';
    sauver();
  }
});
$('#modale').addEventListener('click', (e) => { if (e.target.id === 'modale') fermerModale(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerModale(); });
$('#b-nouvelle').onclick = () => { enConfig = true; rendre(); window.scrollTo(0, 0); };
$('#b-perso').onclick = modalePerso;
$('#b-rejoindre').onclick = modaleRejoindre;
$('#b-reprendre').onclick = prendreLaMain;

// chrono : affichage et fin automatique de la question
function tick() {
  const m = partie && !enConfig ? partie.manche : null;
  if (!m || m.type !== 'qcm' || m.phase !== 'ouverte') return;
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
