'use strict';
/* =========================================================================
   Quiz Party - page joueur (téléphone)
   Lit l'état publié par l'animateur et envoie les actions du joueur.
   ========================================================================= */
let pid = lire('quiz-pid', null);
if (!pid) { pid = uid(); ecrire('quiz-pid', pid); }
let nom = lire('quiz-nom', '');
let rep = lire('quiz-rep', {});      // dernière réponse donnée : { partie, n, choix }
let buzzLocal = null;                // buzz envoyé mais pas encore confirmé : { partie, n }
let joinTente = null;                // dernière demande pour rejoindre : { id, t }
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
  const PAGES = { pilepoil: '/pilepoil/joueur.html', vitemot: '/vitemot/joueur.html' };
  if (etat && PAGES[etat.jeu]) { location.replace(PAGES[etat.jeu]); return; }
  if (etat && etat.attente) etat = null; // jeu ouvert, partie pas encore créée
  rendre();
}
async function envoyer(cmd) {
  try { await fetch('/api/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cmd, pid }) }); } catch { /* réessai via l'interface */ }
  setTimeout(poll, 200);
  setTimeout(poll, 800);
}
function rejoindre(nomChoisi, equipe) {
  nom = nomChoisi;
  ecrire('quiz-nom', nom);
  joinTente = { id: etat.id, t: Date.now() };
  envoyer({ type: 'join', nom, equipe: equipe || null });
}

function vue(html) { if (vueCourante !== html) { vueCourante = html; $('#app').innerHTML = html; } majChrono(); }

function majStatut() {
  let s;
  if (location.protocol === 'file:') s = '<span class="off">● ouvrir via le serveur</span>';
  else if (ok === false) s = '<span class="off">● connexion perdue…</span>';
  else if (ok && (hoteAge < 0 || hoteAge > 6)) s = '<span class="off">● animateur absent</span>';
  else if (ok) s = '<span class="on">● connecté</span>';
  else s = 'connexion…';
  const el = $('#statut');
  if (el.innerHTML !== s) el.innerHTML = s;
}

function rendre() {
  majStatut();
  if (!etat) {
    return vue(`<div class="carte centre"><div class="gros-ico">⏳</div><h2>En attente de l'animateur…</h2><p class="muted">La partie va bientôt commencer.</p></div>`);
  }
  const moi = etat.joueurs.find((j) => j.id === pid);
  if (!moi) {
    // retour automatique dans une nouvelle partie avec le même nom
    if (nom && (!joinTente || joinTente.id !== etat.id) && etat.mode === 'solo') rejoindre(nom, null);
    if (joinTente && joinTente.id === etat.id && Date.now() - joinTente.t < 4000) {
      return vue('<div class="carte centre"><div class="gros-ico">📡</div><h2>Connexion à la partie…</h2></div>');
    }
    return vueRejoindre();
  }
  if (etat.mode === 'equipes' && !moi.equipe) return vueEquipe(moi);
  vue(vueJeu(moi));
}

function vueRejoindre() {
  const cle = 'join:' + etat.id;
  if (vueCourante === cle) return;
  vueCourante = cle;
  const eq = etat.mode === 'equipes';
  $('#app').innerHTML = `<form id="f-join" class="carte">
    <h2 class="centre">Rejoindre la partie</h2>
    <input id="j-nom" class="champ gros" placeholder="Ton prénom ou pseudo" maxlength="24" autocomplete="nickname" value="${h(nom)}" required>
    ${eq ? `<p>Choisis ton équipe :</p><div class="equipes-choix">${etat.equipes.map((e) => `<button type="button" class="eq-btn" style="--c:${e.coul}" data-eq="${e.id}">${h(e.nom)}</button>`).join('')}</div>` : ''}
    <div class="boutons"><button class="btn principal gros" style="width:100%">C'est parti ! 🚀</button></div>
  </form>`;
}
function vueEquipe(moi) {
  vue(`<div class="carte"><h2>Salut ${h(moi.nom)} 👋</h2><p>Choisis ton équipe :</p><div class="equipes-choix">${etat.equipes.map((e) => `<button type="button" class="eq-btn" style="--c:${e.coul}" data-eq-direct="${e.id}">${h(e.nom)}</button>`).join('')}</div></div>`);
}

function vueJeu(moi) {
  const cats = etat.cats;
  const maCle = etat.mode === 'equipes' ? 'e:' + moi.equipe : 'j:' + pid;
  const ent = etat.classement.find((e) => e.cle === maCle);
  const equipe = etat.equipes.find((e) => e.id === moi.equipe);
  const vainq = etat.vainqueur && etat.classement.find((e) => e.cle === etat.vainqueur);
  let s = `<div class="profil"><div><div class="profil-nom">${h(moi.nom)}<button data-renommer title="Changer de nom">✏️</button></div>${equipe ? `<span class="badge" style="--c:${equipe.coul}">${h(equipe.nom)}</span>` : ''}</div>
    <div class="profil-score">${etat.objectif ? camembert(cats, ent ? ent.parts : [], 48) : ''}<span class="total-j">${ent ? ent.total : 0}<small> pts</small></span></div></div>`;
  if (vainq) s += `<div class="victoire">🏆 ${vainq.cle === maCle ? (equipe ? 'Ton équipe a gagné !' : 'Tu as gagné !') : h(vainq.nom) + ' a complété son camembert !'}</div>`;
  s += `<div class="carte">${htmlManche(moi, maCle)}</div>`;
  s += `<div class="carte"><h2>${equipe ? 'Scores de ton équipe' : 'Tes scores'}</h2><div class="mes-cats">${cats.map((c) => {
    const val = ent ? ent.scores[c.id] || 0 : 0, gagne = etat.objectif && val >= etat.objectif;
    return `<div class="mc ${gagne ? 'gagne' : ''}" style="--c:${c.coul}"><span>${c.ico}</span><small>${h(c.nom)}</small><b>${val}${etat.objectif ? `<i>/${etat.objectif}</i>` : ''}</b></div>`;
  }).join('')}</div></div>`;
  s += `<div class="carte"><h2>Classement</h2><ol class="classement">${etat.classement.map((e, i) => `<li class="${e.cle === maCle ? 'moi' : ''}"><span class="rang">${i + 1}</span>${e.coul ? `<i class="dot" style="background:${e.coul}"></i>` : ''}<span class="cn">${h(e.nom)}</span>${etat.objectif ? camembert(cats, e.parts, 28) : ''}<b>${e.total}</b></li>`).join('')}</ol></div>`;
  return s;
}

const nomJ = (id) => etat.joueurs.find((j) => j.id === id)?.nom || '?';
const cleDe = (j) => (etat.mode === 'equipes' && j.equipe ? 'e:' + j.equipe : 'j:' + j.id);

function htmlManche(moi, maCle) {
  const m = etat.manche;
  if (!m) return '<div class="centre"><div class="gros-ico">🎯</div><p>Prépare-toi, l\'animateur choisit la prochaine catégorie…</p></div>';
  const c = etat.cats.find((x) => x.id === m.cat) || { nom: '?', ico: '❔', coul: '#868e96' };
  const ouverte = m.phase === 'ouverte';
  let s = `<div class="manche-tete"><span class="pastille" style="--c:${c.coul}">${c.ico} ${h(c.nom)}</span>${m.type === 'qcm' && ouverte && m.fin ? '<span id="chrono" class="chrono"></span>' : ''}</div>`;

  if (m.type === 'qcm') {
    const mien = m.reponses && pid in m.reponses ? m.reponses[pid] : rep.partie === etat.id && rep.n === m.n ? rep.choix : null;
    const repondu = mien != null || (m.repondu || []).includes(pid);
    const ecoule = ouverte && m.fin && maintenant() > m.fin;
    s += `<p class="question">${h(m.texte)}</p>`;
    if (ouverte && m.fin) s += '<div class="barre-temps"><i id="barre-temps"></i></div>';
    s += '<div class="choix-j">' + m.choix.map((t, i) => {
      let cl = `lettre-${i}`;
      if (!ouverte) cl += i === m.bonne ? ' juste' : i === mien ? ' rate' : ' terne';
      else if (repondu) cl += i === mien ? ' choisi' : ' terne';
      return `<button class="rep ${cl}" data-choix="${i}" ${!ouverte || repondu || ecoule ? 'disabled' : ''}><b>${'ABCD'[i]}</b><span>${h(t)}</span></button>`;
    }).join('') + '</div>';
    if (!ouverte) {
      s += mien === m.bonne ? `<p class="resultat bien centre">🎉 Bonne réponse ! +${m.points}</p>`
        : mien != null ? '<p class="resultat mal centre">😬 Raté !</p>' : '<p class="resultat centre muted">⏱ Pas de réponse</p>';
    } else if (repondu) s += '<p class="muted centre">Réponse envoyée ✓ — attends la révélation…</p>';
    else if (ecoule) s += '<p class="muted centre">⏱ Temps écoulé</p>';
    return s;
  }

  // buzzer
  const buzzEnvoye = buzzLocal && buzzLocal.partie === etat.id && buzzLocal.n === m.n;
  const monBuzz = m.buzz.includes(pid);
  const ecarte = m.ecartes.includes(maCle);
  const courant = ouverte ? m.buzz.find((p) => { const j = etat.joueurs.find((x) => x.id === p); return j && !m.ecartes.includes(cleDe(j)); }) : null;
  const coequipier = etat.mode === 'equipes' ? m.buzz.find((p) => p !== pid && etat.joueurs.find((x) => x.id === p)?.equipe === moi.equipe && !m.ecartes.includes(maCle)) : null;
  if (m.texte) s += `<p class="question">${h(m.texte)}</p>`;
  if (!ouverte) {
    s += m.gagnant
      ? m.gagnant === pid ? `<p class="resultat bien centre">🏆 Bravo, tu as trouvé ! +${m.points}</p>` : `<p class="resultat centre">🏆 ${h(nomJ(m.gagnant))} a trouvé</p>`
      : '<p class="resultat centre muted">😶 Personne n\'a trouvé</p>';
  } else if (ecarte) {
    s += `<p class="resultat mal centre">❌ Mauvaise réponse… ${etat.mode === 'equipes' ? 'ton équipe ne peut plus buzzer' : 'tu ne peux plus buzzer'} pour cette manche.</p>`;
  } else if (courant === pid) {
    s += '<div class="a-toi">🎤 À toi de répondre !</div>';
  } else if (monBuzz || buzzEnvoye) {
    const pos = m.buzz.indexOf(pid);
    s += `<div class="buzz-fait">✋ Buzz enregistré${pos >= 0 ? ` — ${pos + 1}${pos ? 'e' : 'er'}` : '…'}</div>`;
  } else if (coequipier) {
    s += `<div class="buzz-fait">✋ ${h(nomJ(coequipier))} a buzzé pour ton équipe</div>`;
  } else {
    s += '<button class="buzzer" id="buzzer">BUZZ</button>';
  }
  if (courant && courant !== pid) s += `<p class="muted centre">🎤 ${h(nomJ(courant))} répond…</p>`;
  return s;
}

function majChrono() {
  const m = etat && etat.manche;
  if (!m || m.type !== 'qcm' || m.phase !== 'ouverte' || !m.fin) return;
  const reste = Math.max(0, m.fin - maintenant());
  const c = $('#chrono'), b = $('#barre-temps');
  if (c) c.textContent = Math.ceil(reste / 1000) + ' s';
  if (b) b.style.width = (100 * reste) / ((m.duree || 20) * 1000) + '%';
}

/* ---------------- événements ---------------- */
// le buzzer réagit dès l'appui du doigt (pas au relâchement) : chaque milliseconde compte
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#buzzer') || !etat || !etat.manche) return;
  e.preventDefault();
  buzzLocal = { partie: etat.id, n: etat.manche.n };
  if (navigator.vibrate) navigator.vibrate(60);
  envoyer({ type: 'buzz', n: etat.manche.n });
  rendre();
});
document.addEventListener('click', (e) => {
  const r = e.target.closest('button.rep');
  if (r && !r.disabled && etat && etat.manche) {
    const choix = Number(r.dataset.choix);
    rep = { partie: etat.id, n: etat.manche.n, choix };
    ecrire('quiz-rep', rep);
    if (navigator.vibrate) navigator.vibrate(30);
    envoyer({ type: 'rep', n: etat.manche.n, choix });
    rendre();
    return;
  }
  const eq = e.target.closest('[data-eq]');
  if (eq) {
    document.querySelectorAll('[data-eq]').forEach((x) => x.classList.toggle('actif', x === eq));
    return;
  }
  const eqd = e.target.closest('[data-eq-direct]');
  if (eqd) { rejoindre(nom || etat.joueurs.find((j) => j.id === pid)?.nom || 'Joueur', eqd.dataset.eqDirect); return; }
  if (e.target.closest('[data-renommer]')) {
    const moi = etat.joueurs.find((j) => j.id === pid);
    const n = prompt('Ton nouveau nom :', moi ? moi.nom : nom);
    if (n && n.trim()) rejoindre(n.trim().slice(0, 24), moi && moi.equipe);
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id !== 'f-join' || !etat) return;
  const n = $('#j-nom').value.trim().slice(0, 24);
  if (!n) return;
  const eq = $('.eq-btn.actif');
  if (etat.mode === 'equipes' && !eq) { alert('Choisis ton équipe 😉'); return; }
  rejoindre(n, eq ? eq.dataset.eq : null);
  vueCourante = '';
  rendre();
});

rendre();
poll();
setInterval(poll, 700);
setInterval(majChrono, 250);
