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

// Nombre de lettres sur la carte (bleues + rouges) = nombre de cartes en jeu, de 1 à 5.
// niveau des contraintes en plus (thème, première lettre, longueur) : 0 sans, 1 faible, 2 normale, 3 forte
const FREQ_CONTRAINTES = [0, 0.25, 0.5, 0.8];
function nouvelleCarte(niveau = 2) {
  let n = 1 + Math.floor(Math.random() * 5);
  // une contrainte en plus ? on la choisit, et on limite le nombre de lettres pour que la carte reste jouable
  let contrainte = null;
  if (Math.random() < (FREQ_CONTRAINTES[niveau] ?? 0.5)) {
    const x = Math.random();
    contrainte = x < 0.45 ? 'theme' : x < 0.8 ? 'debut' : 'min';
    const max = contrainte === 'theme' ? 3 : 4;
    if (n > max) n = 1 + Math.floor(Math.random() * max);
  }
  const c = { n, oblig: [], interdites: [], theme: null, debut: null, min: 3, eclair: false };
  // rouges : 0 à 2 (au moins n-3 pour garder 3 bleues maximum), jamais toutes les lettres
  const rMin = Math.max(0, n - 3), rMax = Math.min(2, n - 1);
  const nbRouges = rMin + Math.floor(Math.random() * (rMax - rMin + 1));
  while (c.oblig.length < n - nbRouges) { const l = alea(POOL_OBLIG); if (!c.oblig.includes(l)) c.oblig.push(l); }
  while (c.interdites.length < nbRouges) { const l = alea(POOL_INTERDITE); if (!c.oblig.includes(l) && !c.interdites.includes(l)) c.interdites.push(l); }
  if (contrainte === 'theme') c.theme = alea(THEMES);
  else if (contrainte === 'debut') { let l; do { l = alea(POOL_DEBUT); } while (c.interdites.includes(l)); c.debut = l; }
  else if (contrainte === 'min') c.min = n >= 3 ? 6 : 7;
  c.eclair = Math.random() < 0.15;
  return c;
}
const nbLettres = (c) => c.oblig.length + (c.interdites || []).length;

// mot -> lettres minuscules sans accents (tirets et apostrophes acceptés mais ignorés)
const lettresDe = (s) => sansAccent(s).replace(/[^a-z]/g, '');

// renvoie null si le mot respecte la carte, sinon la raison (texte affiché au joueur)
function verifierMot(mot, c) {
  const brut = String(mot || '').trim();
  if (/\s/.test(brut)) return 'Un seul mot !';
  const m = lettresDe(brut);
  if (m.length < c.min) return c.min > 3 ? `Il faut au moins ${c.min} lettres` : 'Trop court';
  for (const l of c.oblig) if (!m.includes(l)) return `Il manque la lettre ${l.toUpperCase()}`;
  for (const l of c.interdites || []) if (m.includes(l)) return `La lettre ${l.toUpperCase()} est interdite !`;
  if (c.debut && m[0] !== c.debut) return `Le mot doit commencer par ${c.debut.toUpperCase()}`;
  return null;
}

// affichage de la carte (écran animateur et téléphones)
function carteHtml(c) {
  const L = (l, cl) => `<span class="lettre ${cl}">${l.toUpperCase()}</span>`;
  // contrainte en plus : grand bandeau violet au-dessus des lettres, impossible à rater
  const contrainte = c.theme ? `🏷️ ${h(c.theme)}`
    : c.debut ? `Commence par <b>${c.debut.toUpperCase()}</b>`
      : c.min > 3 ? `Au moins <b>${c.min}</b> lettres` : '';
  return `<div class="vm-carte">
    <div class="carte-haut">${c.eclair ? '<span class="eclair">⚡ Éclair</span>' : ''}<span class="legende"><i class="bleue"></i> obligatoire${(c.interdites || []).length ? ' · <i class="rouge"></i> interdite' : ''}</span></div>
    ${contrainte ? `<div class="contrainte">${contrainte}</div>` : ''}
    <div class="lettres">${c.oblig.map((l) => L(l, 'bleue')).join('')}${(c.interdites || []).map((l) => L(l, 'rouge')).join('')}</div>
  </div>`;
}
