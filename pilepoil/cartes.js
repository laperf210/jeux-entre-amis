'use strict';
/* =========================================================================
   Pile-Poil - cartes : un début de phrase à compléter avec LE MÊME mot que
   ses coéquipiers. p = points de la carte :
     1 = expression connue (presque tout le monde dit pareil)
     2 = association courante (deux ou trois réponses possibles)
     3 = question ouverte (il faut vraiment penser comme son équipe)
   ========================================================================= */
const CARTES = [
  // --- 1 point : expressions ---
  { t: 'Rouge comme une', p: 1 }, { t: 'Têtu comme une', p: 1 }, { t: 'Il pleut des', p: 1 },
  { t: 'Muet comme une', p: 1 }, { t: 'Haut comme trois', p: 1 }, { t: 'Copains comme', p: 1 },
  { t: 'Doux comme un', p: 1 }, { t: 'Rusé comme un', p: 1 }, { t: 'Bavard comme une', p: 1 },
  { t: 'Myope comme une', p: 1 }, { t: 'Sourd comme un', p: 1 }, { t: 'Serrés comme des', p: 1 },
  { t: 'Avoir un cœur d\'', p: 1 }, { t: 'Poser un', p: 1 }, { t: 'Avoir un poil dans la', p: 1 },
  { t: 'Coûter les yeux de la', p: 1 }, { t: 'Tomber dans les', p: 1 }, { t: 'Mettre les pieds dans le', p: 1 },
  { t: 'Prendre ses jambes à son', p: 1 }, { t: 'Avoir la tête dans les', p: 1 }, { t: 'Il fait un froid de', p: 1 },
  { t: 'Quand les poules auront des', p: 1 }, { t: 'Donner sa langue au', p: 1 }, { t: 'Avoir d\'autres chats à', p: 1 },
  { t: 'Faire la grasse', p: 1 }, { t: 'Mettre la charrue avant les', p: 1 }, { t: 'Tirer les vers du', p: 1 },
  { t: 'Se lever du pied', p: 1 }, { t: 'Avoir une faim de', p: 1 }, { t: 'Chercher une aiguille dans une botte de', p: 1 },
  { t: 'Petit à petit, l\'oiseau fait son', p: 1 }, { t: 'L\'habit ne fait pas le', p: 1 }, { t: 'Pile ou', p: 1 },
  { t: 'Tom et', p: 1 }, { t: 'Astérix et', p: 1 }, { t: 'Roméo et', p: 1 }, { t: 'Le Petit Chaperon', p: 1 },
  { t: 'La Belle et la', p: 1 }, { t: 'Le lièvre et la', p: 1 }, { t: 'Le corbeau et le', p: 1 },
  { t: 'Un bonhomme de', p: 1 }, { t: 'Un sapin de', p: 1 }, { t: 'La tour', p: 1 }, { t: 'Une poule aux œufs d\'', p: 1 },

  // --- 2 points : associations ---
  { t: 'Fier comme un', p: 2 }, { t: 'Fort comme un', p: 2 }, { t: 'Malin comme un', p: 2 },
  { t: 'Raconter des', p: 2 }, { t: 'Sel et', p: 2 }, { t: 'Au bout du', p: 2 },
  { t: 'Une tarte aux', p: 2 }, { t: 'Une soupe à l\'', p: 2 }, { t: 'Un poisson', p: 2 },
  { t: 'Un chat', p: 2 }, { t: 'Un gâteau au', p: 2 }, { t: 'Une crêpe au', p: 2 },
  { t: 'Un verre de', p: 2 }, { t: 'Une partie de', p: 2 }, { t: 'Un coup de', p: 2 },
  { t: 'Les vacances à la', p: 2 }, { t: 'Une boule de', p: 2 }, { t: 'Un tour de', p: 2 },
  { t: 'Le mont', p: 2 }, { t: 'Un fer à', p: 2 }, { t: 'Un ballon de', p: 2 },
  { t: 'Le jeu des sept', p: 2 }, { t: 'Un œuf à la', p: 2 }, { t: 'Une pomme de', p: 2 },
  { t: 'Un pull en', p: 2 }, { t: 'Une salade de', p: 2 }, { t: 'Un jus d\'', p: 2 },
  { t: 'Une glace à la', p: 2 }, { t: 'Une carte de', p: 2 }, { t: 'Un sac à', p: 2 },
  { t: 'Une brosse à', p: 2 }, { t: 'Une machine à', p: 2 }, { t: 'Une voiture de', p: 2 },
  { t: 'Un parc d\'', p: 2 }, { t: 'Un coucher de', p: 2 }, { t: 'Une nuit à la', p: 2 },
  { t: 'Le roi de la', p: 2 }, { t: 'Une fête de', p: 2 }, { t: 'Un champ de', p: 2 },

  // --- 3 points : questions ouvertes ---
  { t: 'Le meilleur fromage, c\'est le', p: 3 }, { t: 'Un animal de la ferme : la', p: 3 },
  { t: 'En vacances, j\'emporte toujours mon', p: 3 }, { t: 'Au petit-déjeuner, je mange du', p: 3 },
  { t: 'Un super-héros célèbre :', p: 3 }, { t: 'Un fruit rouge : la', p: 3 },
  { t: 'Un métier dangereux :', p: 3 }, { t: 'Un sport d\'hiver : le', p: 3 },
  { t: 'Un instrument de musique : le', p: 3 }, { t: 'Un prénom de chien :', p: 3 },
  { t: 'Un légume vert : le', p: 3 }, { t: 'Une ville au bord de la mer :', p: 3 },
  { t: 'Un dessert de grand-mère : la', p: 3 }, { t: 'Le plat préféré des enfants : les', p: 3 },
  { t: 'Un objet qu\'on perd tout le temps : les', p: 3 }, { t: 'Un jeu de société célèbre : le', p: 3 },
  { t: 'Une boisson chaude : le', p: 3 }, { t: 'Un oiseau : le', p: 3 },
  { t: 'Quelque chose de jaune : le', p: 3 }, { t: 'Un insecte qui pique : la', p: 3 },
  { t: 'Un fromage qui sent fort : le', p: 3 }, { t: 'La plus belle saison : l\'', p: 3 },
  { t: 'Ce qu\'on met dans un sandwich : du', p: 3 }, { t: 'Une épice : le', p: 3 },
  { t: 'Un poisson qu\'on mange : le', p: 3 }, { t: 'Un dessin animé culte :', p: 3 },
  { t: 'Le dimanche, j\'aime bien', p: 3 }, { t: 'Un cadeau classique pour la fête des pères : une', p: 3 },
  { t: 'Un sport avec un ballon : le', p: 3 }, { t: 'Le pire légume : les', p: 3 },
  { t: 'Ce qu\'on crie quand on gagne :', p: 3 }, { t: 'Un pays qui fait rêver : le', p: 3 },
  { t: 'Un animal qui fait peur : le', p: 3 }, { t: 'Une couleur de voiture :', p: 3 },
  { t: 'Un plat qu\'on mange avec les doigts : les', p: 3 }, { t: 'Une appli qu\'on ouvre tous les jours :', p: 3 },
  { t: 'Un endroit où l\'on fait la queue : à la', p: 3 }, { t: 'Un mot qu\'on dit en décrochant le téléphone :', p: 3 },
  { t: 'Un fruit exotique : la', p: 3 }, { t: 'Une chose qu\'on oublie en vacances : la', p: 3 },
];
