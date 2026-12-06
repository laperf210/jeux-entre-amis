'use strict';
/* =========================================================================
   Pile-Poil - page joueur (téléphone)
   ========================================================================= */
let pid = lire('quiz-pid', null);
if (!pid) { pid = uid(); ecrire('quiz-pid', pid); }
let nom = lire('quiz-nom', '');
let mesRep = {};          // n de la carte -> réponse envoyée
let joinTente = null;
let etat = null, v = -2, hoteAge = -1, ok = null, enCours = false, vueCourante = '';

async function poll() {
  if (enCours) return;
  enCours = true;
  try {
    const r = await fetch(`/api/state?v=${v}&p=${encodeURIComponent(pid)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    majHeure(d.now);
    hoteAge = d.hote;
    ok = true;
    if (!d.same) { etat = d.state; v = d.v; }
  } catch { ok = false; }
  finally { enCours = false; }
  // l'animateur a lancé un autre jeu : on suit
  const PAGES = { quiz: '/joueur.html', vitemot: '/vitemot/joueur.html' };
  if (etat && etat.jeu !== 'pilepoil') { location.replace(PAGES[etat.jeu] || '/joueur.html'); return; }
  if (etat && etat.attente) etat = null; // jeu ouvert, partie pas encore créée
  rendre();
}
async function envoyer(cmd) {
  try { await fetch('/api/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cmd, pid }) }); } catch { /* réessai via l'interface */ }
  setTimeout(poll, 200);
  setTimeout(poll, 800);
}
function rejoindre(n, equipe) {
  nom = n;
  ecrire('quiz-nom', nom);
  joinTente = { id: etat.id, t: Date.now() };
  envoyer({ type: 'join', nom, equipe: equipe || null });
}
function vue(html) { if (vueCourante !== html) { vueCourante = html; $('#app').innerHTML = html; const i = $('#rep-txt'); if (i) i.focus(); } majChrono(); }

function majStatut() {
  let s;
  if (ok === false) s = '<span class="off">● connexion perdue…</span>';
  else if (ok && (hoteAge < 0 || hoteAge > 6)) s = '<span class="off">● animateur absent</span>';
  else if (ok) s = '<span class="on">● connecté</span>';
  else s = 'connexion…';
  const el = $('#statut');
  if (el.innerHTML !== s) el.innerHTML = s;
}

function rendre() {
  majStatut();
  if (!etat) return vue('<div class="carte centre"><div class="gros-ico">⏳</div><h2>En attente de l\'animateur…</h2></div>');
  const moi = etat.joueurs.find((j) => j.id === pid);
  if (!moi) {
    if (nom && (!joinTente || joinTente.id !== etat.id) && etat.coop) rejoindre(nom, null);
    if (joinTente && joinTente.id === etat.id && Date.now() - joinTente.t < 4000) return vue('<div class="carte centre"><div class="gros-ico">📡</div><h2>Connexion à la partie…</h2></div>');
    return vueRejoindre();
  }
  if (!moi.equipe) return vue(`<div class="carte"><h2>Salut ${h(moi.nom)} 👋</h2><p>Choisis ton équipe :</p><div class="equipes-choix">${etat.equipes.map((e) => `<button type="button" class="eq-btn" style="--c:${e.coul}" data-eq-direct="${e.id}">${h(e.nom)}</button>`).join('')}</div></div>`);
  // pendant la saisie, on ne redessine pas l'écran (le champ de texte garde ce qui est tapé)
  const m = etat.manche;
  if (m && m.phase === 'saisie' && m.equipe === moi.equipe && !mesRep[m.n] && !(m.repondu || []).includes(pid) && vueCourante.startsWith('<!--saisie' + m.n + '-->')) { majChrono(); return; }
  vue(vueJeu(moi));
}

function vueRejoindre() {
  const cle = 'join:' + etat.id;
  if (vueCourante === cle) return;
  vueCourante = cle;
  $('#app').innerHTML = `<form id="f-join" class="carte"><h2 class="centre">Rejoindre la partie</h2>
    <input id="j-nom" class="champ gros" placeholder="Ton prénom ou pseudo" maxlength="24" value="${h(nom)}" required>
    ${etat.coop ? '' : `<p>Choisis ton équipe :</p><div class="equipes-choix">${etat.equipes.map((e) => `<button type="button" class="eq-btn" style="--c:${e.coul}" data-eq="${e.id}">${h(e.nom)}</button>`).join('')}</div>`}
    <div class="boutons"><button class="btn principal gros" style="width:100%">C'est parti ! 🚀</button></div></form>`;
}

const nomJ = (id) => etat.joueurs.find((j) => j.id === id)?.nom || '?';
const phraseHtml = (c) => `<div class="carte-phrase"><span class="valeur">${c.p} pt${c.p > 1 ? 's' : ''}</span>${h(c.t)} <span class="trou">…</span></div>`;

function vueJeu(moi) {
  const m = etat.manche;
  const monEq = etat.equipes.find((e) => e.id === moi.equipe);
  const eqTour = m && etat.equipes.find((e) => e.id === m.equipe);
  const aMoi = m && m.equipe === moi.equipe && !etat.fini;
  let s = '';
  let tete = `<div class="profil"><div><div class="profil-nom">${h(moi.nom)}</div><span class="badge" style="--c:${monEq.coul}">${h(monEq.nom)}</span></div>
    <div class="profil-score"><span class="total-j">${monEq.score}<small> / ${etat.objectif}</small></span></div></div>`;
  if (etat.coop) tete += `<p class="centre vies">${'❤️'.repeat(Math.max(0, etat.vies))}</p>`;

  if (etat.fini) {
    const v = etat.vainqueur && etat.equipes.find((e) => e.id === etat.vainqueur);
    s += `<div class="victoire">${v ? (v.id === moi.equipe ? '🏆 Votre équipe a gagné !' : `🏆 ${h(v.nom)} a gagné`) : `Partie terminée : ${monEq.score} points`}</div>`;
  } else if (!m) {
    s += '<div class="carte centre"><p>La partie va commencer…</p></div>';
  } else if (m.phase === 'attente') {
    s += aMoi
      ? `<div class="carte centre"><div class="gros-ico">🃏</div><h2>C'est à vous !</h2><p>Quand toute l'équipe est prête :</p><button class="btn principal gros" data-cmd="tirer" style="width:100%">Tirer une carte</button></div>`
      : `<div class="carte centre"><div class="gros-ico">👀</div><h2>Au tour de ${h(eqTour.nom)}</h2><p class="muted">Pense quand même à ta réponse… pour rire !</p></div>`;
  } else {
    s += `<div class="carte">${!aMoi ? `<p class="centre"><span class="pastille" style="--c:${eqTour.coul}">Au tour de ${h(eqTour.nom)}</span></p>` : ''}${phraseHtml(m.carte)}`;
    if (m.phase === 'saisie') {
      const dejaEnvoye = mesRep[m.n] || (m.repondu || []).includes(pid);
      if (m.fin) s += '<div class="barre-temps"><i id="barre-temps"></i></div><p class="centre"><span id="chrono" class="chrono" style="margin:0"></span></p>';
      if (aMoi && !dejaEnvoye) {
        // marqueur : cet écran ne sera pas redessiné tant que la réponse n'est pas envoyée
        s = `<!--saisie${m.n}-->` + s + `<form id="f-rep" class="saisie"><input id="rep-txt" class="champ" maxlength="40" autocomplete="off" autocapitalize="off" placeholder="Ta fin de phrase…" required><button class="btn principal gros">Valider ✅</button></form><p class="muted centre">Écris le mot que tes coéquipiers vont écrire !</p>`;
      } else if (aMoi) {
        s += `<p class="centre">Ta réponse : <b>${h(mesRep[m.n] || '✓')}</b></p><p class="muted centre">En attente de tes coéquipiers… 🤞</p>`;
      } else s += '<p class="muted centre">Et toi, tu aurais dit quoi ? 😉</p>';
      s += '</div>';
    } else {
      const L = etat.joueurs.filter((j) => j.equipe === m.equipe);
      const cl = m.verdict === true ? 'ok' : m.verdict === false ? 'ko' : '';
      s += `<div class="reponses">${L.map((j) => `<div class="reponse ${cl}"><small>${h(j.nom)}</small><b>${h((m.reponses || {})[j.id] || '🗣')}</b></div>`).join('')}</div>`;
      if (m.verdict === null) s += '<p class="centre muted">L\'animateur vérifie…</p>';
      else if (m.verdict) {
        s += `<div class="verdict bien">🎯 Pile-poil ! +${m.carte.p}</div><p class="serie">Cagnotte : <b>${m.pot} pt${m.pot > 1 ? 's' : ''}</b></p>`;
        if (aMoi && m.phase === 'choix') s += `<div class="boutons centre"><button class="btn vert gros" data-cmd="securiser">🔒 Sécuriser ${m.pot}</button><button class="btn principal gros" data-cmd="tirer">🎲 Encore une !</button></div>`;
      } else s += `<div class="verdict mal">💥 Raté !</div>${m.potAvant ? `<p class="serie">${m.potAvant} pt${m.potAvant > 1 ? 's' : ''} perdu${m.potAvant > 1 ? 's' : ''}…</p>` : ''}`;
      s += '</div>';
    }
  }
  s += `<div class="carte"><h2>Scores</h2>${etat.equipes.map((e) => `<div class="score-eq ${m && m.equipe === e.id && !etat.fini ? 'actif' : ''}" style="--c:${e.coul}"><div class="haut"><i class="dot" style="background:${e.coul}"></i>${h(e.nom)}<b>${e.score}</b></div><div class="jauge"><i style="width:${Math.min(100, (100 * e.score) / etat.objectif)}%"></i></div></div>`).join('')}</div>`;
  return (s.startsWith('<!--saisie') ? s.slice(0, s.indexOf('-->') + 3) + tete + s.slice(s.indexOf('-->') + 3) : tete + s);
}

function majChrono() {
  const m = etat && etat.manche;
  if (!m || m.phase !== 'saisie' || !m.fin) return;
  const reste = Math.max(0, m.fin - maintenant());
  const c = $('#chrono'), b = $('#barre-temps');
  if (c) c.textContent = Math.ceil(reste / 1000) + ' s';
  if (b) b.style.width = (100 * reste) / ((m.duree || 30) * 1000) + '%';
}

/* ---------------- événements ---------------- */
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-cmd]');
  if (c && etat && etat.manche) { c.disabled = true; envoyer({ type: c.dataset.cmd, n: etat.manche.n }); return; }
  const eq = e.target.closest('[data-eq]');
  if (eq) { document.querySelectorAll('[data-eq]').forEach((x) => x.classList.toggle('actif', x === eq)); return; }
  const eqd = e.target.closest('[data-eq-direct]');
  if (eqd) rejoindre(nom || etat.joueurs.find((j) => j.id === pid)?.nom || 'Joueur', eqd.dataset.eqDirect);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!etat) return;
  if (e.target.id === 'f-join') {
    const n = $('#j-nom').value.trim().slice(0, 24);
    if (!n) return;
    const eq = $('.eq-btn.actif');
    if (!etat.coop && !eq) { alert('Choisis ton équipe 😉'); return; }
    rejoindre(n, eq ? eq.dataset.eq : null);
    vueCourante = '';
    rendre();
  } else if (e.target.id === 'f-rep' && etat.manche) {
    const txt = $('#rep-txt').value.trim().slice(0, 40);
    if (!txt) return;
    mesRep[etat.manche.n] = txt;
    if (navigator.vibrate) navigator.vibrate(30);
    envoyer({ type: 'rep', n: etat.manche.n, txt });
    vueCourante = '';
    rendre();
  }
});

rendre();
poll();
setInterval(poll, 700);
setInterval(majChrono, 250);
