'use strict';
/* =========================================================================
   Vite un mot ! - fabrication des cartes (tirées au hasard, en nombre illimité)
   Une carte = des contraintes que le mot doit respecter :
     lettres BLEUES obligatoires, lettre ROUGE interdite, et parfois un thème,
     une première lettre imposée ou une longueur minimale. ⚡ = moitié du temps.
   ========================================================================= */
const THEMES = [
  'Un animal', 'Un pays', 'Un prénom', 'Quelque chose qui se mange', 'Un métier', 'Un objet de la maison',
  'Un sport', 'Un verbe', 'Une ville', 'Un vêtement', 'Un fruit ou un légume', 'Un moyen de transport',
  'Une partie du corps', 'Quelque chose qu\'on trouve à la plage', 'Un instrument de musique', 'Une boisson',
  'Quelque chose de rond', 'Un outil', 'Quelque chose qui vole', 'Un mot de la cuisine', 'Un personnage de dessin animé',
  'Une couleur', 'Quelque chose qu\'on trouve à l\'école', 'Une plante ou une fleur',
];
const POOL_OBLIG = 'eeeeeaaaaiiiioooouuurrrrsssstttnnnllllccmmppddbgfvh';
const POOL_INTERDITE = 'aeiouurslntmcpd';
const POOL_DEBUT = 'abcdfglmprst';
const alea = (s) => s[Math.floor(Math.random() * s.length)];

function nouvelleCarte() {
  const c = { oblig: [], interdite: null, theme: null, debut: null, min: 3, eclair: false };
  const nbOblig = Math.random() < 0.55 ? 2 : 1;
  while (c.oblig.length < nbOblig) { const l = alea(POOL_OBLIG); if (!c.oblig.includes(l)) c.oblig.push(l); }
  if (Math.random() < 0.35) c.theme = alea(THEMES);
  if (Math.random() < (c.theme ? 0.35 : 0.6)) {
    let l; do { l = alea(POOL_INTERDITE); } while (c.oblig.includes(l));
    c.interdite = l;
  }
  const r = Math.random();
  if (r < 0.15) { let l; do { l = alea(POOL_DEBUT); } while (l === c.interdite); c.debut = l; }
  else if (r < 0.3 && !c.theme) c.min = 7;
  c.eclair = Math.random() < 0.15;
  return c;
}

// mot -> lettres minuscules sans accents (tirets et apostrophes acceptés mais ignorés)
const lettresDe = (s) => sansAccent(s).replace(/[^a-z]/g, '');

// renvoie null si le mot respecte la carte, sinon la raison (texte affiché au joueur)
function verifierMot(mot, c) {
  const brut = String(mot || '').trim();
  if (/\s/.test(brut)) return 'Un seul mot !';
  const m = lettresDe(brut);
  if (m.length < c.min) return c.min > 3 ? `Il faut au moins ${c.min} lettres` : 'Trop court';
  for (const l of c.oblig) if (!m.includes(l)) return `Il manque la lettre ${l.toUpperCase()}`;
  if (c.interdite && m.includes(c.interdite)) return `La lettre ${c.interdite.toUpperCase()} est interdite !`;
  if (c.debut && m[0] !== c.debut) return `Le mot doit commencer par ${c.debut.toUpperCase()}`;
  return null;
}

// affichage de la carte (écran animateur et téléphones)
function carteHtml(c) {
  const L = (l, cl) => `<span class="lettre ${cl}">${l.toUpperCase()}</span>`;
  return `<div class="vm-carte">${c.eclair ? '<span class="eclair">⚡ Éclair</span>' : ''}
    ${c.theme ? `<div class="theme">${h(c.theme)}</div>` : ''}
    <div class="lettres">${c.oblig.map((l) => L(l, 'bleue')).join('')}${c.interdite ? L(c.interdite, 'rouge') : ''}</div>
    <div class="regles-carte">${c.debut ? `<span>Commence par <b>${c.debut.toUpperCase()}</b></span>` : ''}${c.min > 3 ? `<span>Au moins <b>${c.min}</b> lettres</span>` : ''}
      <span class="legende"><i class="bleue"></i> obligatoire${c.interdite ? ' · <i class="rouge"></i> interdite' : ''}</span></div>
  </div>`;
}
