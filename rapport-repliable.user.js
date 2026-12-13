// ==UserScript==
// @name         Kraland – Rapport épuré
// @namespace    https://github.com/Th3rdMan/kraland
// @author       Th3rD
// @license      GPL-3.0-or-later
// @version      1.6.10
// @description  Nettoie le rapport privé : texte et détails repliés, icône par type d'action, onglet « Seulement moi », changements de pièces masquables. Rien n'est supprimé, tout se réaffiche d'un clic.
// @match        http://www.kraland.org/*
// @match        https://www.kraland.org/*
// @match        http://kraland.org/*
// @match        https://kraland.org/*
// @icon         http://img7.kraland.org/2/mat/75/7567.gif
// @run-at       document-idle
// @grant        none
// @downloadURL  https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js
// @updateURL    https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js
// ==/UserScript==

(function () {
  'use strict';

  // Clés localStorage
  const STORE_KEY = 'krr-defauts';
  const ONLY_ME_KEY = 'krr-seulement-moi';
  const MOVES_KEY = 'krr-sans-deplacements';

  // "X a dit : « ... »" : le texte commence au guillemet
  const QUOTE_RE = /:\s*«/;
  // Date du rapport, ex. "11/12 (11:13)". Format strict car le script tourne sur tout le site.
  const DATE_RE = /^\d{1,2}\/\d{1,2}\s*\(\d{1,2}[:h]\d{2}\)/;
  // Liste entre parenthèses repliée à partir de 6 éléments (spectateurs d'un spectacle...)
  const LONG_LIST_MIN = 6;
  // Au-delà de 40 caractères c'est une phrase, pas un nom
  const LIST_ITEM_MAX = 40;
  // vous / votre / vos en mot entier (\b ne gère pas les lettres accentuées en JS)
  const SECOND_PERSON_RE = /(^|[^\p{L}])(vous|votre|vos)(?!\p{L})/iu;
  // "(dans la même pièce que vous)" dit juste qu'on était là
  const PRESENCE_RE = /\(\s*dans\s[^()]*\sque\s+vous\s*\)/giu;
  // Changements de pièces : "Vous êtes entré dans le bureau.", "Vous êtes allé à l'extérieur.",
  // et ceux du groupe : "X, qui dirige votre groupe, est entrée dans le commerce."
  // Une seule phrase : s'il se passe autre chose sur la ligne, on la garde.
  const MOVE_RE = /^(vous\s+êtes|[^,«»]+,\s+qui\s[^,]*\svotre\s+groupe,\s+est)\s+((entré|sorti)e?s?\s[^.!?]*|allée?s?\s+à\s+l['’]extérieur)[.!?]?$/iu;
  // Entrer dans un bâtiment, une ville ou une province, ou en sortir, ça se garde :
  // on veut savoir où on est
  const PLACE_RE = /(^|[^\p{L}])(bâtiment|ville|province)(?!\p{L})/iu;
  // Icône selon le type d'action : Font Awesome (déjà chargé par le site) ou SVG_ICONS plus bas.
  // C'est le premier mot-clé trouvé dans l'action qui compte :
  // "Vous avez dormi. ... vous percevez ces mots" -> dormir. À égalité, la première règle gagne.
  const word = (words) => new RegExp('(^|[^\\p{L}])(' + words + ')(?!\\p{L})', 'iu');
  // Le mot de la liste qui apparaît le premier dans le texte
  const firstOf = (list, text) => {
    let best = null;
    for (const [icon, re] of list) {
      const m = re.exec(text);
      if (m && (!best || m.index < best.at)) best = { at: m.index, icon };
    }
    return best && best.icon;
  };
  const sentence = (text) => text.split(/[.!?]/)[0];
  // Boisson : l'icône suit la boisson nommée après « bu », une bouteille pour les autres
  const DRINKS = [
    ['verre', word('jus\\s+de\\s+fruits?|liqueurs?\\s+de\\s+bananes?')],
    ['mug-hot', word('cafés?')],
    ['sachet-the', word('thés?')],
    ['beer', word('bières?|pourprovilloises?')],
    ['wine-glass-alt', word('vins?|pikrons?')],
    ['tonneau', word('rhums?')],
  ];
  const drinkIcon = (text) => firstOf(DRINKS, sentence(text)) || 'bouteille';
  // Voyage : selon le transport cité, une valise s'il n'y en a pas
  const TRANSPORTS = [
    ['train', word('trains?|gares?')],
    ['ship', word('bateaux?|navires?|ports?')],
    ['plane', word('avions?|aéroports?')],
  ];
  const travelIcon = (text) => firstOf(TRANSPORTS, sentence(text)) || 'suitcase-rolling';
  // Lancer de dé : la face du résultat, un dé vu de biais si on ne le trouve pas
  const DICE_FACES = ['one', 'two', 'three', 'four', 'five', 'six'];
  const diceIcon = (text) => {
    const m = /résultat\s+est\s+(\d+)/iu.exec(text);
    const n = m ? Number(m[1]) : 0;
    return n >= 1 && n <= 6 ? 'dice-' + DICE_FACES[n - 1] : 'dice-d6';
  };
  // [icône (ou fonction qui la choisit d'après la suite du texte), titre, mots-clés]
  const ICON_RULES = [
    // Chute d'enclume au Valégro : la règle part du début de la phrase, pour passer
    // devant « blessé » (combat) quand les deux mots sont dans la même phrase.
    ['weight-hanging', 'Chute d\'enclume', word('\\p{L}[^.!?]*?enclumes?')],
    ['map-signs', 'Ville ou province', word('(êtes|est)\\s+(entré|sorti)e?s?\\s+(dans\\s+la|de\\s+la)\\s+(ville|province)')],
    ['building', 'Bâtiment', word('(êtes|est)\\s+(entré|sorti)e?s?\\s+(dans\\s+le|du)\\s+bâtiment')],
    ['door-open', 'Changement de pièce', word('(êtes|est)\\s+(entré|sorti|allé)e?s?')],
    ['comment', 'Parole', word('dit|chuchoté|chuchote|chuchoter|parlé|murmuré|murmurer|répond|répondu|demandé|bavardé|parlementé')],
    ['broadcast-tower', 'Rumeur', word('rumeurs?')],
    ['hand-paper', 'Salut', word('salue|saluez|salué|saluée|saluer')],
    ['reverence', 'Révérence', word('inclinée?s?|incliner|révérences?')],
    ['handshake', 'Poignée de main', word('serré\\s+la\\s+main')],
    ['levres', 'Bisou', word('bisous?')],
    ['dice-d20', 'Action roleplay', word('roleplay')],
    ['chopes', 'Tournée', word('payé\\s+(une|sa)\\s+tournée|tournée')],
    ['raisin', 'Débauche', word('débauche')],
    ['glass-cheers', 'Fête', word('fêtes?')],
    ['utensils', 'Repas', word('mangé|repas|nourrissant')],
    ['bed', 'Sommeil', word('dormi')],
    ['theater-masks', 'Spectacle', word('spectacle|diverti|divertie')],
    ['search', 'Fouille', word('fouillé')],
    ['eye', 'Espionnage', word('épié|épier|espionné|espionnée|espionner|surveillé|surveillée|surveiller')],
    ['eye-slash', 'Se cacher', word('caché|cachée|cachés|cacher|cachette')],
    ['mask', 'Vol', word('volé|volée|volés|voler|dérobé|dérobée')],
    ['trophy', 'Combat gagné', word('gagné\\s+le\\s+combat')],
    ['fist-raised', 'Combat', word('attaqué|attaque|frappé|blessé|tué|combat|bagarre')],
    ['skull', 'Assassinat', word('assassiné|assassinée|assassiner|assassinat')],
    ['link', 'Capture', word('ligoté|ligotée|capturé|capturée')],
    ['unlink', 'Se délier', word('déliée?s?|délier')],
    ['running', 'Fuite', word('fui|fuir|enfui|enfuie')],
    ['medkit', 'Soins', word('soigné|soignée|soigner|soins|diagnostiqué')],
    // Seulement « rendu à la police » : « Vous vous êtes rendu à… » peut vouloir dire y aller
    ['menottes', 'Reddition', word('rendue?s?\\s+(à\\s+la\\s+police|à\\s+la\\s+milice|aux\\s+(policiers|miliciens))')],
    ['user-shield', 'Police', word('police|policiers?|policières?|milice|miliciens?|prison|emprisonnée?s?')],
    ['magic', 'Sort', word('(le|un|du|des|ce|ces|votre|vos|son|ses)\\s+sorts?|sortilèges?|ensorcelée?s?|envoûtée?s?')],
    ['praying-hands', 'Prière', word('prié|prier|prière|prêché')],
    ['heart', 'Séduction', word('séduit|séduite|séduire|charmé|charmée|charmer')],
    ['birthday-cake', 'Tarte', word('entarté|entartée|tarte')],
    ['gift', 'Don', word('donné\\s+\\d+')],
    ['download', 'Ramassage', word('ramassé|ramasser')],
    ['upload', 'Dépôt', word('déposé|déposer')],
    ['fish', 'Pêche', word('pêché|pêche')],
    ['crosshairs', 'Chasse', word('chassé|chasse')],
    ['compass', 'Exploration', word('exploré|explorer|exploration')],
    ['route', 'Déplacement', word('déplacé|déplacée|déplacés')],
    // « entraîné en Baratin », mais pas « entraîné dans la débauche »
    ['dumbbell', 'Entraînement', word('entraînement|entraînée?s?\\s+en|vous\\s+entraîner')],
    ['sign-out-alt', 'Démission', word('démissionné|démissionnée|démission')],
    ['user-minus', 'Renvoi', word('renvoyé|renvoyée')],
    // Potion bue : avant la boisson et l'achat, qui partent du même verbe (un achat de potion garde le panier)
    ['fiole', 'Potion', word('(bue?s?|boire|consommée?s?|avalée?s?)\\s[^.!?]*?(potions?|élixirs?|philtres?)')],
    [drinkIcon, 'Boisson', word('bue?s?|boire')],
    ['shopping-basket', 'Achat', word('acheté|consommé|vendu')],
    ['coins', 'Argent', word('versé|payé')],
    ['user-plus', 'Engagement', word('engagé')],
    ['hammer', 'Fabrication', word('fabriqué')],
    ['palette', 'Œuvre', word('œuvre|oeuvre')],
    ['tools', 'Réparation', word('réparer|réparé')],
    ['tags', 'Articles du bâtiment', word('modifié\\s+les\\s+articles|articles?')],
    ['edit', 'Modification', word('modifié|modifiée|modifiés|modifier')],
    ['vote-yea', 'Vote', word('voté')],
    ['users', 'Adhésion populaire', word('adhésion\\s+populaire')],
    ['crown', 'Allégeance', word('allégeance')],
    ['id-badge', 'Nomination', word('nommer|nommée?')],
    ['house-damage', 'Catastrophe naturelle', word('tremblement\\s+de\\s+terre|cyclone|déluge|pluie\\s+de\\s+pierres')],
    ['appel-recu', 'Appel reçu', word('vous\\s+a\\s+téléphoné')],
    ['appel-passe', 'Appel passé', word('téléphon\\p{L}*')],
    ['star', 'Personnalisation', word('personnalisée?s?|personnaliser')],
    ['etoile-barree', 'Dépersonnalisation', word('dépersonnalisée?s?|dépersonnaliser')],
    [diceIcon, 'Lancer de dé', word('lancée?s?\\s+(un|une|des|deux|trois|\\d+)\\s+dés?')],
    ['lock', 'Pièce fermée', word('fermé\\s+la\\s+pièce')],
    ['lock-open', 'Pièce ouverte', word('ouvert\\s+la\\s+pièce')],
    ['box-open', 'Ouverture d\'un colis', word('ouvert(?=\\s+(\\d+|une?)\\s)')],
    ['door-closed', 'Barricade', word('barricadée?s?|barricader')],
    ['sac-a-dos', 'Sac', word('(mise?s?|retirée?s?)(?=\\s[^.!?]*\\s(dans|de)\\s+(votre|vos|son|sa|ses|un|une|le|la)\\s+'
      + '(sacs?|valises?|colis|sacoches?|besaces?|malles?|caisses?)(?!\\p{L}))')],
    ['epee', 'Arme', word('(sortie?|rangée?)(?=\\s[^.!?]*(fourreau|gaine))|dégainée?s?|rengainée?s?')],
    ['screwdriver', 'Installation', word('installée?s?(?=\\s+(\\d+|une?|des)\\s)')],
    ['cogs', 'Production', word('produite?s?(?=\\s+(\\d+|une?|des)\\s)')],
    [travelIcon, 'Voyage', word('voyagée?s?|voyager')],
    ['campground', 'Tente', word('dressée?\\s+(votre|sa|une|la|leur)\\s+tente')],
    ['user-friends', 'Groupe', word('(rejoint|quitté)\\s+(le|un|votre|son|leur)\\s+groupe')],
    ['bullhorn', 'Déclaration', word('déclarations?')],
    ['bague', 'Mariage', word('mariée?s?|marier|mariage|épousée?s?|épouser|divorcée?s?|divorcer|divorce')],
    ['recycle', 'Recyclage', word('recyclée?s?|recycler|recyclage')],
    ['drumstick-bite', 'Nourriture aux monstres', word('jetée?s?(?=\\s[^.!?]*aux?\\s+monstres?)')],
  ];
  // Icônes absentes de Font Awesome 5.6.3, la version du site : SVG en ligne, à la couleur du texte.
  // [viewBox, tracé, largeur et hauteur en em]. La révérence et la grappe sont dessinées pour ce script,
  // les autres viennent de jeux d'icônes libres (licence en fin de ligne, détail dans le README).
  // MASQUE est remplacé par un identifiant propre à chaque icône.
  const SVG_ICONS = {
    'levres': ['0 0 128 128', '<path d="M112.3 6.13C105.57 7.79 98.47 8 93.12 7.83c-16.89-.54-32.6-4.41-44.71 5.25c-9.53 7.61-6.72 22.35-9.54 25.17l-.03.03l-.03.03c-2.81 2.81-17.56 0-25.17 9.54C3.99 59.96 8.87 74.28 8.2 90.27c-.22 5.35-.66 14.47-2.32 21.19c-.99 4.01 1.54 7.06 5.15 5.07c12.98-7.16 21-22.75 27.04-36.6c2.29-5.24 5.9-5.75 10.76-7.93c5.2-2.34 9.35-3.72 14.65-9.02l.03-.03l.03-.03c5.3-5.3 6.69-9.45 9.02-14.65c2.18-4.86 2.69-8.47 7.93-10.76c13.85-6.04 29.44-14.06 36.6-27.04c2-3.61-.79-5.33-4.79-4.34m6.44 15.79c-.41-2.44-3.33-2.99-5.14-1.18c-8.71 8.69-16.34 17.24-21.87 28.77c-4.48 9.34-6.53 17.44-13.81 25.08c-8.6 9.03-20.57 14.29-29.95 18.69c-13.03 6.1-20.53 13.6-28.61 21.83c-1.89 1.92-1.15 4.99 1.47 5.18c6.37.45 16.52 1.13 28.27 1.72c18.28.92 36.49-2.1 53.12-17.66c17.37-16.25 17.37-32.69 18.01-50.44c.43-11.75-.53-26.23-1.49-31.99"/>', 0.9, 0.9], // Noto Emoji, Apache 2.0
    'reverence': ['18 12 88 88', '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><mask id="MASQUE" maskUnits="userSpaceOnUse"><rect x="0" y="0" width="120" height="120" fill="#fff"/><path d="M56.5 39L45 64" stroke="#000" stroke-width="22"/></mask><path d="M38 92L31 56Q27 35 47 29L63 24" stroke="currentColor" stroke-width="18" mask="url(#MASQUE)"/><path d="M61 29L48 57" stroke="currentColor" stroke-width="12"/><circle cx="84" cy="33" r="13" fill="currentColor"/></g>'], // dessin original
    'chopes': ['-565 -62 1129 582', '<g><g transform="translate(-98.4 0) scale(-1 1) rotate(-18 0 480)"><path d="M368 96h-48V56c0-13.255-10.745-24-24-24H24C10.745 32 0 42.745 0 56v400c0 13.255 10.745 24 24 24h272c13.255 0 24-10.745 24-24v-42.11l80.606-35.977C429.396 365.063 448 336.388 448 304.86V176c0-44.112-35.888-80-80-80zm16 208.86a16.018 16.018 0 0 1-9.479 14.611L320 343.805V160h48c8.822 0 16 7.178 16 16v128.86zM208 384c-8.836 0-16-7.164-16-16V144c0-8.836 7.164-16 16-16s16 7.164 16 16v224c0 8.836-7.164 16-16 16zm-96 0c-8.836 0-16-7.164-16-16V144c0-8.836 7.164-16 16-16s16 7.164 16 16v224c0 8.836-7.164 16-16 16z"/></g><g transform="translate(98.4 0) rotate(-18 0 480)"><path d="M368 96h-48V56c0-13.255-10.745-24-24-24H24C10.745 32 0 42.745 0 56v400c0 13.255 10.745 24 24 24h272c13.255 0 24-10.745 24-24v-42.11l80.606-35.977C429.396 365.063 448 336.388 448 304.86V176c0-44.112-35.888-80-80-80zm16 208.86a16.018 16.018 0 0 1-9.479 14.611L320 343.805V160h48c8.822 0 16 7.178 16 16v128.86zM208 384c-8.836 0-16-7.164-16-16V144c0-8.836 7.164-16 16-16s16 7.164 16 16v224c0 8.836-7.164 16-16 16zm-96 0c-8.836 0-16-7.164-16-16V144c0-8.836 7.164-16 16-16s16 7.164 16 16v224c0 8.836-7.164 16-16 16z"/></g></g>', 1.94], // chope Font Awesome, CC BY 4.0
    'raisin': ['18 6 64 76', '<g fill="currentColor"><circle cx="32" cy="38" r="8.6"/><circle cx="50" cy="38" r="8.6"/><circle cx="68" cy="38" r="8.6"/><circle cx="41" cy="54" r="8.6"/><circle cx="59" cy="54" r="8.6"/><circle cx="50" cy="70" r="8.6"/><path d="M50 29V14" stroke="currentColor" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M52 20C58 10 70 9 76 13C72 22 61 25 52 20Z"/></g>', 0.84], // dessin original
    'verre': ['0 0 24 24', '<path d="M18.32 8H5.67l-.44-4h13.54M3 2l2 18.23c.13 1 .97 1.77 2 1.77h10c1 0 1.87-.77 2-1.77L21 2z"/>'], // Material Design Icons, Apache 2.0
    'sachet-the': ['0 0 256 256', '<path d="M112 136V72h19.47a16.09 16.09 0 0 1 13.72 7.77L165.72 114a16.06 16.06 0 0 1 2.28 8.24V216a16 16 0 0 1-16 16H56a16 16 0 0 1-16-16v-93.78a16.06 16.06 0 0 1 2.28-8.22l20.53-34.23A16.09 16.09 0 0 1 76.53 72H96v64a8 8 0 0 0 16 0m112 24a16 16 0 0 1-16-16V64a56 56 0 0 0-112 0v8h16v-8a40 40 0 0 1 80 0v80a32 32 0 0 0 32 32a8 8 0 0 0 0-16"/>'], // Phosphor, MIT
    'tonneau': ['0 0 512 512', '<path d="M256 41c-43.696 0-83.28 3.58-111.37 9.197c-14.047 2.81-25.26 6.196-32.21 9.483c-3.476 1.643-5.842 3.293-6.88 4.306l-.013.014l.014.014c1.038 1.013 3.404 2.663 6.88 4.306c6.95 3.287 18.163 6.674 32.21 9.483C172.72 83.42 212.303 87 256 87s83.28-3.58 111.37-9.197c14.047-2.81 25.26-6.196 32.21-9.483c3.476-1.643 5.842-3.293 6.88-4.306l.013-.014l-.014-.014c-1.038-1.013-3.404-2.663-6.88-4.306c-6.95-3.287-18.163-6.674-32.21-9.483C339.28 44.58 299.697 41 256 41m-80 15a32 8 0 0 1 32 8a32 8 0 0 1-32 8a32 8 0 0 1-32-8a32 8 0 0 1 32-8m-75.168 26.594a1746 1746 0 0 0-12.05 55.28a672 672 0 0 0 50.327 10.995c2.988-17.203 6.707-34.438 11.27-51.708c-3.186-.547-6.3-1.113-9.282-1.71c-14.91-2.98-27.13-6.49-36.37-10.86a65 65 0 0 1-3.896-1.998zm310.336 0a66 66 0 0 1-3.895 1.998c-9.24 4.37-21.462 7.88-36.37 10.86c-2.93.587-5.99 1.142-9.116 1.68c5.27 16.954 9.544 34.033 12.953 51.22a668 668 0 0 0 48.424-10.754a1746 1746 0 0 0-11.996-55.004m-67.4 17.238c-23.065 2.982-49.9 4.803-78.768 5.117v54.198a660 660 0 0 0 91.975-7.773c-3.45-17.334-7.805-34.523-13.207-51.543zm-175.475.008c-4.647 17.345-8.416 34.67-11.426 51.98A660.5 660.5 0 0 0 247 159.174V104.95c-28.842-.314-55.656-2.133-78.707-5.11m-84.38 55.277l-5.518 30.088c128.542 30.936 239.89 29.948 353.384.137l-4.98-30.172c-110.776 28.798-228.035 29.785-342.886-.053m350.634 48.176a730 730 0 0 1-50.83 11.312c3.656 47.603 1.776 95.87-3.55 144.49c18.6-3.803 36.796-8.527 54.468-14.17C439.592 314.762 439 291.606 439 256c0-14.915-1.77-33.334-4.453-52.707m-357.13.256C74.758 222.827 73 241.15 73 256c0 23.794 4.678 57.228 10.424 89.404a636 636 0 0 0 50.27 12.418c-4.532-47.516-6.03-95.247-2.577-143.222c-17.624-3.063-35.507-6.74-53.7-11.05zm71.546 13.944c-3.336 47.978-1.63 95.883 3.164 143.813a642 642 0 0 0 94.873 9.33V225.94c-31.995-.576-64.57-3.38-98.037-8.446zm216.902.19A677 677 0 0 1 265 226.023V370.8c32.816-.174 65.224-2.93 96.64-8.25c5.61-49.032 7.722-97.417 4.225-144.866zM86.66 364.93l8.29 31.9c104.15 32.39 225.75 32.428 326.077.733l8.272-32.264c-106.024 31.367-228.01 31.34-342.64-.37zm11.236 51.666c3.816 16.945 6.585 28.183 6.704 28.662c.792 2.185 4.694 6.427 12.96 10.37c7.587 3.616 18.215 6.947 30.77 9.704a1880 1880 0 0 1-6.016-37.74a547 547 0 0 1-44.418-10.996m318.366 1.31c-14.934 4.36-30.254 8.052-45.852 11.086a1771 1771 0 0 1-6.43 36.272c12.422-2.745 22.935-6.05 30.46-9.637c8.376-3.994 12.302-8.315 13.02-10.473a1428 1428 0 0 0 8.802-27.248m-255.217 13.18a1936 1936 0 0 0 6.144 37.74c23.637 3.684 51.525 5.748 79.81 6.11V439.24c-28.815-.644-57.66-3.36-85.955-8.154zm190.55 1.223c-28.306 4.484-57.373 6.847-86.595 7.07v35.556c28.358-.363 56.317-2.437 79.994-6.14a1820 1820 0 0 0 6.602-36.487z"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'bouteille': ['0 0 512 512', '<path d="M133.99 28v23.512h52.02V28zm0 41.51v90.705c-26.01 17.34-43.347 39.014-43.347 56.353v260.735S90.64 494 107.98 494h103.967c17.411 0 17.41-17.34 17.41-17.34V216.568c0-17.34-17.338-39.014-43.347-56.353V69.51zM107 252h106v162H107zm194.514 3l-2.051 6.154c-8.474 25.423-12.793 58.44-6.233 86.87c3.28 14.215 9.429 27.45 19.846 37.273c8.61 8.118 20.105 13.533 33.924 15.172v74.64C327.601 479.296 302 494 302 494h108s-25.601-14.705-45-18.89v-74.641c13.82-1.639 25.314-7.054 33.924-15.172c10.417-9.822 16.565-23.058 19.846-37.274c6.56-28.43 2.241-61.446-6.233-86.869l-2.05-6.154H301.513zM125 270v126h70V270zm189.703 3h82.594c2.639 9.261 4.629 19.565 5.68 30h-93.954c1.051-10.435 3.041-20.739 5.68-30m-6.486 48h95.566c-.116 8.04-.907 15.846-2.553 22.977c-2.72 11.784-7.571 21.548-14.654 28.226C379.494 378.881 370.126 383 356 383c-14.125 0-23.494-4.12-30.576-10.797s-11.935-16.442-14.654-28.226c-1.646-7.131-2.437-14.938-2.553-22.977"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'fiole': ['0 0 24 24', '<path d="M15 2a1 1 0 0 1 0 2v5.674l.062.03a7 7 0 0 1 3.85 5.174l.037.262a7 7 0 0 1-3.078 6.693a1 1 0 0 1-.553.167H8.683a1 1 0 0 1-.552-.166A7 7 0 0 1 8.938 9.7L9 9.672V4a1 1 0 1 1 0-2zm-2 2h-2v6.34a1 1 0 0 1-.551.894l-.116.049A5 5 0 0 0 7.413 14h9.172a5 5 0 0 0-2.918-2.715a1 1 0 0 1-.667-.943z"/>'], // Tabler Icons, MIT
    'appel-passe': ['0 0 24 24', '<path d="M4 3a1 1 0 0 0-1 1a17 17 0 0 0 17 17a1 1 0 0 0 1-1v-3.5a1 1 0 0 0-1-1c-1.25 0-2.45-.2-3.57-.57a1.02 1.02 0 0 0-1.02.24l-2.2 2.2a15.05 15.05 0 0 1-6.59-6.59l2.2-2.21a.96.96 0 0 0 .25-1A11.4 11.4 0 0 1 8.5 4a1 1 0 0 0-1-1zm11 0v1.5h3.5L13 10l1 1l5.5-5.5V9H21V3z"/>'], // Material Design Icons, Apache 2.0
    'appel-recu': ['0 0 24 24', '<path d="M4 3a1 1 0 0 0-1 1a17 17 0 0 0 17 17a1 1 0 0 0 1-1v-3.5a1 1 0 0 0-1-1c-1.25 0-2.45-.2-3.57-.57a1.02 1.02 0 0 0-1.02.24l-2.2 2.2a15.05 15.05 0 0 1-6.59-6.59l2.2-2.21a.96.96 0 0 0 .25-1A11.4 11.4 0 0 1 8.5 4a1 1 0 0 0-1-1zm15 8V9.5h-3.5L21 4l-1-1l-5.5 5.5V5H13v6z"/>'], // Material Design Icons, Apache 2.0
    'etoile-barree': ['0 0 24 24', '<path d="m20.8 22.7l-2.9-2.9l.3 1.2l-6.2-3.7L5.8 21l1.6-7L2 9.2l4.9-.4L1.1 3l1.3-1.3l19.7 19.7zM22 9.2l-7.2-.6L12 2l-2 4.8l6.9 6.9z"/>'], // Material Design Icons, Apache 2.0
    'sac-a-dos': ['0 0 24 24', '<path d="M16 5V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v1a4 4 0 0 0-4 4v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9a4 4 0 0 0-4-4m-6-1h4v1h-4zm2 5l2 2l-2 2l-2-2zm6 7H9v2H8v-2H6v-1h12z"/>'], // Material Design Icons, Apache 2.0
    'menottes': ['0 0 24 24', '<path d="M20.24 6.76c-1.84-1.85-4.59-2.23-6.82-1.17l-.96-.96a.996.996 0 0 0-1.41 0l-.08.09C10.83 3.75 10 3 9 3c-1.1 0-2 .9-2 2c0 .09 0 .18.03.26C6.42 5.61 6 6.25 6 7c0 .46.16.87.42 1.21A.97.97 0 0 0 6 9v1.35c-2.33.82-4 3.04-4 5.65c0 3.31 2.69 6 6 6s6-2.69 6-6a5.99 5.99 0 0 0-4-5.65V9a.97.97 0 0 0-.42-.79c.26-.34.42-.75.42-1.21c0-.09 0-.18-.03-.26c.18-.1.33-.24.46-.36C11.36 6.88 12 7.86 12 9v.08c.13.07.25.17.38.25c.19-.42.45-.83.79-1.16a4.01 4.01 0 0 1 5.66 0a4.01 4.01 0 0 1 0 5.66c-.8.8-1.83 1.17-2.9 1.17c.07.32.07.66.07 1s-.03.67-.07 1c1.57 0 3.12-.57 4.31-1.76a5.98 5.98 0 0 0 0-8.48M9 4c.55 0 1 .45 1 1c0 .33-.17.61-.42.79C9.22 5.31 8.65 5 8 5c0-.55.45-1 1-1M7.42 6.21c.36.48.93.79 1.58.79c0 .55-.45 1-1 1s-1-.45-1-1c0-.33.17-.61.42-.79M12 16c0 2.21-1.79 4-4 4s-4-1.79-4-4s1.79-4 4-4s4 1.79 4 4"/>'], // Material Design Icons, Apache 2.0
    'bague': ['0 0 24 24', '<path d="M12 10L8 4.4L9.6 2h4.8L16 4.4zm3.5-3.2l-1.2 1.7c2.2.9 3.7 3 3.7 5.5a6 6 0 0 1-6 6a6 6 0 0 1-6-6c0-2.5 1.5-4.6 3.7-5.5L8.5 6.8C5.8 8.1 4 10.8 4 14a8 8 0 0 0 8 8a8 8 0 0 0 8-8c0-3.2-1.8-5.9-4.5-7.2"/>'], // Material Design Icons, Apache 2.0
    'epee': ['0 0 256 256', '<path d="M216 32h-64a8 8 0 0 0-6.34 3.12l-64 83.21l-9.66-9.64a16 16 0 0 0-22.64 0l-8.69 8.7a16 16 0 0 0 0 22.63l22 22l-32 32a16 16 0 0 0 0 22.63l8.69 8.68a16 16 0 0 0 22.62 0l32-32l22 22a16 16 0 0 0 22.64 0l8.69-8.7a16 16 0 0 0 0-22.63l-9.64-9.64l83.21-64A8 8 0 0 0 224 104V40a8 8 0 0 0-8-8m-8 68.06l-81.74 62.88L115.32 152l50.34-50.34a8 8 0 0 0-11.32-11.31L104 140.68l-10.93-10.94L155.94 48H208Z"/>'], // Phosphor, MIT
  };
  // Bilan chiffré : [PM] -10, [Co] 342 - 13 = 329...
  const STAT_RE = /\[[^\]]+\]/g;
  // Balises supprimables si elles se retrouvent vides après découpage.
  // Seulement sans classe : un <i class="fa ..."> vide est une icône.
  const WRAPPERS = new Set(['B', 'STRONG', 'I', 'EM', 'SPAN', 'FONT', 'U', 'SMALL', 'P', 'DIV']);

  let uid = 0;
  const defaults = loadDefaults();
  // Ligne -> longueur de son texte au dernier passage, pour ne la revoir que si elle change
  const skipped = new WeakMap();
  const classified = new WeakMap();

  // Les filtres n'agissent que sur la page Rapport. Sur la page Combats,
  // l'onglet "Seulement moi" est là aussi, mais ce n'est qu'un lien vers le rapport.
  const tabList = findTabs();
  const tabs = tabList && tabList.onReport ? tabList : null;
  const myName = characterName(tabList);
  const myNameRe = myName
    ? new RegExp('(^|[^\\p{L}])' + escapeRegExp(myName).replace(/ /g, '\\s+') + '(?!\\p{L})', 'iu')
    : null;
  let onlyMe = tabs ? loadFlag(ONLY_ME_KEY) : false;
  let hideMoves = tabs ? loadFlag(MOVES_KEY) : false;

  injectStyle();
  addOnlyMeTab();
  scan();
  applyFilters();
  // Le rapport peut changer après coup (défilement infini, scripts du site)
  let pending = false;
  new MutationObserver((mutations) => {
    if (mutations.every((m) => isOwnUi(m.target))) return;
    // Filtre actif : on classe tout de suite, sinon les lignes masquées clignotent
    if (onlyMe || hideMoves) { scan(); return; }
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; scan(); }, 50);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  // En capture, pour que nos boutons ne déclenchent pas les actions de la ligne
  document.addEventListener('click', onClick, true);

  function scan() {
    for (const row of reportRows()) {
      if (row.dataset.krr !== '1') {
        const size = row.textContent.length;
        if (skipped.get(row) !== size) {
          if (isEventRow(row) && enhance(row.cells[row.cells.length - 1])) {
            row.dataset.krr = '1';
            skipped.delete(row);
          } else {
            skipped.set(row, size);
          }
        }
      }
      if (tabs) classify(row);
    }
    if (tabs) padTables();
    // Sur le rapport, la barre sert aussi s'il n'y a rien à replier (que des changements de pièces)
    const anchor = document.querySelector('tr[data-krr="1"]') || (tabs && document.querySelector('tr[data-krr-moi]'));
    if (anchor) ensureGlobalBar(anchor.closest('table'));
    labelMoves();
    updateNotice();
  }

  function classify(row) {
    const size = row.textContent.length;
    if (classified.get(row) === size) return;
    classified.set(row, size);
    if (row.dataset.krr === '1' || isEventRow(row)) {
      const cell = row.cells[row.cells.length - 1];
      row.dataset.krrMoi = concernsMe(cell);
      // Une ligne repliée a du texte ou des détails : ce n'est pas qu'un changement de pièce
      row.toggleAttribute('data-krr-deplacement',
        row.dataset.krr !== '1' && isMove(cell.textContent.replace(/\s+/g, ' ').trim()));
      setIcon(row, cell);
    } else {
      delete row.dataset.krrMoi;
      row.removeAttribute('data-krr-deplacement');
    }
  }

  // Colonne d'icônes entre la date et l'action
  function setIcon(row, cell) {
    const target = iconCell(row);
    const found = actionIcon(cell);
    const key = found ? found[0] : '';
    if (target.dataset.krrIcone === key) return;
    target.dataset.krrIcone = key;
    target.textContent = '';
    target.title = found ? found[1] : '';
    if (found) {
      const icon = SVG_ICONS[found[0]] ? svgIcon(found[0]) : el('i', 'fa fa-' + found[0]);
      icon.setAttribute('aria-hidden', 'true');
      target.appendChild(icon);
    }
  }

  function svgIcon(name) {
    const [box, body, width = 1, height = 1] = SVG_ICONS[name];
    const template = document.createElement('template');
    template.innerHTML = '<svg class="krr-svg" viewBox="' + box + '" fill="currentColor" style="width:' + width
      + 'em;height:' + height + 'em">' + body.replace(/MASQUE/g, 'krr-masque-' + (++uid)) + '</svg>';
    return template.content.firstChild;
  }

  function iconCell(row) {
    let cell = row.querySelector(':scope > .krr-icone');
    if (!cell) {
      cell = document.createElement(row.cells[0].tagName === 'TH' ? 'th' : 'td');
      cell.className = 'krr-icone';
      row.cells[0].after(cell);
    }
    return cell;
  }

  // Les autres lignes du tableau (en-tête...) reçoivent une case vide pour garder les colonnes alignées
  function padTables() {
    const tables = new Set([...document.querySelectorAll('tr[data-krr-moi]')].map((r) => r.closest('table')));
    for (const table of tables) {
      for (const row of table.rows) {
        if (row.dataset.krrCase || row.querySelector(':scope > .krr-icone')) continue;
        if (row.cells.length >= 2) iconCell(row);
        else if (row.cells.length === 1) row.cells[0].colSpan += 1;
        row.dataset.krrCase = '1';
      }
    }
  }

  // Texte de l'action seule : sans les boutons, les panneaux repliés ni les répliques « ... »
  function actionIcon(cell) {
    const clone = cell.cloneNode(true);
    clone.querySelectorAll('.krr-bar, .krr-panel').forEach((n) => n.remove());
    const text = withoutQuotes(clone.textContent).replace(/\s+/g, ' ').trim();
    let best = null;
    for (const [icon, title, re] of ICON_RULES) {
      const m = re.exec(text);
      if (!m) continue;
      const at = m.index + m[1].length;
      if (!best || at < best.at) best = { at, icon, title };
    }
    if (!best) return null;
    return [typeof best.icon === 'function' ? best.icon(text.slice(best.at)) : best.icon, best.title];
  }

  function isMove(text) {
    return MOVE_RE.test(text) && !PLACE_RE.test(text);
  }

  function reportRows() {
    return [...document.querySelectorAll('table.table-condensed')].flatMap((t) => [...t.rows]);
  }

  function isOwnUi(node) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return !!(element && element.closest('.krr-bar, .krr-global, .krr-moi-tab, .krr-vide, .krr-icone'));
  }

  function isEventRow(row) {
    const table = row.closest('table');
    // Une table dans une cellule fait partie du contenu, pas du rapport
    if (table.parentElement && table.parentElement.closest('td, th')) return false;
    if (row.cells.length < 2) return false;
    const first = row.cells[0].textContent.trim();
    return first.length > 0 && first.length < 40 && DATE_RE.test(first);
  }

  // Découpe une entrée : l'action reste visible, le reste passe sous Texte / Détails.
  // Renvoie false s'il n'y a rien à replier.
  function enhance(cell) {
    const lists = effectLists(cell);
    const effectCount = lists.reduce((n, l) => n + l.querySelectorAll(':scope > li').length, 0);
    lists.forEach((l) => l.remove());

    // À sortir avant de chercher le texte, sinon un simple [PM] -10 devient un "texte"
    const stats = statBlocks(cell);
    const statCount = stats.reduce((n, s) => n + Math.max(1, (s.textContent.match(STAT_RE) || []).length), 0);
    stats.forEach((s) => s.remove());

    const textFragment = extractText(cell);
    // Seulement dans l'action : une liste dans le texte est déjà repliée avec lui
    const nameLists = extractLongLists(cell);
    if (!lists.length && !textFragment && !nameLists.length && !stats.length) return false;

    trimEdge(cell, 'end');
    const id = ++uid;
    const bar = el('span', 'krr-bar');
    const panels = [];

    if (textFragment) {
      const panel = el('div', 'krr-panel krr-text');
      panel.id = 'krr-text-' + id;
      panel.appendChild(textFragment);
      bar.appendChild(toggleButton('text', panel.id, 'Texte'));
      panels.push(panel);
    }
    if (lists.length || nameLists.length || stats.length) {
      const panel = el('div', 'krr-panel krr-details');
      panel.id = 'krr-details-' + id;
      for (const { fragment } of nameLists) {
        const block = el('div', 'krr-liste');
        block.appendChild(fragment);
        trimEdge(block, 'start');
        trimEdge(block, 'end');
        panel.appendChild(block);
      }
      lists.forEach((l) => panel.appendChild(l));
      stats.forEach((s) => {
        trimEdge(s, 'start');
        panel.appendChild(s);
      });
      const count = effectCount + statCount + nameLists.reduce((n, l) => n + l.count, 0);
      bar.appendChild(toggleButton('details', panel.id, 'Détails (' + count + ')'));
      panels.push(panel);
    }

    placeBar(cell, bar);
    panels.forEach((p) => cell.appendChild(p));
    for (const kind of ['text', 'details']) {
      const btn = bar.querySelector('[data-krr-kind="' + kind + '"]');
      if (btn) setOpen(btn, defaults[kind]);
    }
    return true;
  }

  // Listes à puces des effets, hors citations
  function effectLists(cell) {
    return [...cell.querySelectorAll('ul, ol')].filter((l) => {
      const outer = l.parentElement.closest('ul, ol, blockquote');
      return !(outer && cell.contains(outer));
    });
  }

  // Bilans chiffrés de Kraland : <div class="text-muted mini">
  function statBlocks(cell) {
    return [...cell.querySelectorAll('.text-muted.mini')].filter((d) => {
      if (!d.textContent.trim()) return false;
      const outer = d.parentElement.closest('.text-muted.mini, blockquote');
      return !(outer && cell.contains(outer));
    });
  }

  function extractText(cell) {
    const point = splitPoint(cell);
    if (!point) return null;
    const range = document.createRange();
    range.setStart(point.node, point.offset);
    range.setEnd(cell, cell.childNodes.length);
    const fragment = range.extractContents();
    trimEdge(fragment, 'start');
    trimEdge(fragment, 'end');
    return hasContent(fragment) ? fragment : null;
  }

  // Début du texte : premier guillemet après ":", première citation ou premier retour à la ligne.
  // Il doit rester une action avant et du contenu après.
  function splitPoint(cell) {
    const candidates = [];

    const quote = findQuote(cell);
    if (quote) candidates.push(quote);

    const bq = [...cell.querySelectorAll('blockquote')].find((b) => !isInside(b.parentElement, 'blockquote', cell));
    if (bq) candidates.push(before(bq));

    const br = [...cell.querySelectorAll('br')].find((b) => {
      if (isInside(b, 'blockquote', cell)) return false;
      const p = before(b);
      return hasContent(rangeBetween(cell, 0, p.node, p.offset).cloneContents())
        && hasContent(rangeBetween(b.parentNode, indexOf(b) + 1, cell, cell.childNodes.length).cloneContents());
    });
    if (br) candidates.push(before(br));

    // "Vous avez personnalisé ... : <img>texte" : une image juste après le ":" ouvre le texte.
    // Un smiley au milieu de l'action n'est pas précédé d'un ":", il reste en place.
    const img = [...cell.querySelectorAll('img')].map((i) => imageBlock(i, cell)).find((node) => {
      if (isInside(node, 'blockquote', cell)) return false;
      const p = before(node);
      return /:\s*$/.test(rangeBetween(cell, 0, p.node, p.offset).toString());
    });
    if (img) candidates.push(before(img));

    const valid = candidates.filter((c) => {
      const head = rangeBetween(cell, 0, c.node, c.offset).toString().replace(/[\s:]+$/, '');
      return head.length > 0 && hasContent(rangeBetween(c.node, c.offset, cell, cell.childNodes.length).cloneContents());
    });
    if (!valid.length) return null;
    valid.sort((a, b) => collapsed(a).compareBoundaryPoints(Range.START_TO_START, collapsed(b)));
    return valid[0];
  }

  // L'image, ou le lien (ou autre balise) qui ne contient qu'elle
  function imageBlock(img, cell) {
    let node = img;
    while (node.parentElement !== cell && !node.parentElement.textContent.trim()
      && node.parentElement.querySelectorAll('img').length === 1) node = node.parentElement;
    return node;
  }

  // Le ":" et le "«" peuvent être dans deux nœuds texte différents
  function findQuote(cell) {
    const { text, pointAt } = textIndex(cell);
    const m = QUOTE_RE.exec(text);
    return m ? pointAt(m.index + m[0].length - 1) : null;
  }

  // "applaudi (Léa, Hugo, ...)" devient "applaudi (147 noms)", la liste part dans Détails
  function extractLongLists(cell) {
    const { text, pointAt } = textIndex(cell);
    const groups = [];
    const open = [];
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '(') open.push(i);
      else if (text[i] === ')' && open.length) {
        const start = open.pop();
        if (open.length) continue;
        const items = splitTopLevel(text.slice(start + 1, i));
        if (isNameList(items)) groups.push({ start, end: i, count: items.length });
      }
    }
    const lists = [];
    for (const g of groups.reverse()) {
      const start = pointAt(g.start);
      const end = pointAt(g.end);
      if (!start || !end) continue;
      const range = rangeBetween(start.node, start.offset + 1, end.node, end.offset);
      const fragment = range.extractContents();
      const summary = el('span', 'krr-compte');
      summary.textContent = g.count + ' noms';
      range.insertNode(summary);
      lists.unshift({ fragment, count: g.count });
    }
    return lists;
  }

  function splitTopLevel(inner) {
    const items = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < inner.length; i++) {
      if (inner[i] === '(') depth++;
      else if (inner[i] === ')') depth--;
      else if (inner[i] === ',' && depth === 0) {
        items.push(inner.slice(from, i));
        from = i + 1;
      }
    }
    items.push(inner.slice(from));
    return items;
  }

  function isNameList(items) {
    return items.length >= LONG_LIST_MIN && items.every((item) => item.trim().length <= LIST_ITEM_MAX);
  }

  // Texte de la cellule (hors citations) et moyen de retrouver le nœud à une position donnée
  function textIndex(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (isInside(n.parentElement, 'blockquote, script, style', root)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nodes = [];
    let text = '';
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      nodes.push({ node: n, start: text.length });
      text += n.data;
    }
    const pointAt = (idx) => {
      const hit = nodes.find((n) => idx >= n.start && idx < n.start + n.node.data.length);
      return hit ? { node: hit.node, offset: idx - hit.start } : null;
    };
    return { text, pointAt };
  }

  // Boutons juste après le dernier mot, mais pas au milieu d'un lien
  function placeBar(cell, bar) {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    let last = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data.trim()) last = n;
    if (!last) { cell.appendChild(bar); return; }
    const outer = (selector) => {
      const hit = last.parentElement.closest(selector);
      return hit && cell.contains(hit) ? hit : null;
    };
    (outer('a') || outer('.krr-compte') || last).after(bar);
  }

  // Enlève espaces, <br> et balises vides au début ou à la fin
  function trimEdge(root, side) {
    const start = side === 'start';
    let node = start ? root.firstChild : root.lastChild;
    while (node) {
      const next = start ? node.nextSibling : node.previousSibling;
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.data.trim()) {
          node.data = start ? node.data.replace(/^\s+/, '') : node.data.replace(/\s+$/, '');
          return;
        }
        node.remove();
      } else if (node.nodeName === 'BR') {
        node.remove();
      } else if (node.nodeType === Node.ELEMENT_NODE && WRAPPERS.has(node.nodeName) && !node.className) {
        trimEdge(node, side);
        if (node.firstChild) return;
        node.remove();
      } else if (node.nodeType === Node.COMMENT_NODE) {
        node.remove();
      } else {
        return;
      }
      node = next;
    }
  }

  function toggleButton(kind, panelId, label) {
    const btn = el('button', 'krr-btn btn btn-default btn-xs');
    btn.type = 'button';
    btn.dataset.krrKind = kind;
    btn.dataset.krrLabel = label;
    btn.setAttribute('aria-controls', panelId);
    return btn;
  }

  function setOpen(btn, open) {
    btn.setAttribute('aria-expanded', String(open));
    btn.classList.toggle('active', open);
    btn.textContent = (open ? '▾ ' : '▸ ') + btn.dataset.krrLabel;
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    if (panel) panel.classList.toggle('krr-open', open);
  }

  function onClick(e) {
    if (!e.target.closest) return;
    const mine = e.target.closest('.krr-moi-tab a');
    // Page Combats : les deux onglets mènent au rapport, on retient juste la vue choisie
    if (tabList && !tabs && (mine || tabList.rapport.contains(e.target))) {
      saveFlag(ONLY_ME_KEY, !!mine);
      return;
    }
    // Filtre actif : cliquer sur Rapport réaffiche tout, sans recharger
    const backToReport = onlyMe && tabs && tabs.rapport.contains(e.target);
    if (mine || backToReport) {
      e.preventDefault();
      e.stopPropagation();
      setOnlyMe(!!mine && !onlyMe);
      return;
    }
    if (e.target.closest('.krr-moves')) {
      e.preventDefault();
      e.stopPropagation();
      hideMoves = !hideMoves;
      saveFlag(MOVES_KEY, hideMoves);
      applyFilters();
      return;
    }
    const btn = e.target.closest('.krr-btn, .krr-all');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (btn.classList.contains('krr-btn')) {
      setOpen(btn, btn.getAttribute('aria-expanded') !== 'true');
      return;
    }
    const kind = btn.dataset.krrKind;
    defaults[kind] = !defaults[kind];
    saveDefault(kind, defaults[kind]);
    document.querySelectorAll('.krr-btn[data-krr-kind="' + kind + '"]').forEach((b) => setOpen(b, defaults[kind]));
    labelGlobal(btn);
  }

  // Barre "Déplier tous..." au-dessus du rapport. Le choix est mémorisé.
  function ensureGlobalBar(table) {
    if (document.querySelector('.krr-global')) return;
    const bar = el('div', 'krr-global');
    for (const [kind, noun] of [['text', 'textes'], ['details', 'détails']]) {
      const btn = el('button', 'krr-all btn btn-default btn-sm');
      btn.type = 'button';
      btn.dataset.krrKind = kind;
      btn.dataset.krrNoun = noun;
      labelGlobal(btn);
      bar.appendChild(btn);
    }
    if (tabs) {
      const btn = el('button', 'krr-moves btn btn-default btn-sm');
      btn.type = 'button';
      bar.appendChild(btn);
    }
    table.before(bar);
    labelMoves();
  }

  function labelGlobal(btn) {
    const open = defaults[btn.dataset.krrKind];
    btn.textContent = (open ? 'Replier tous les ' : 'Déplier tous les ') + btn.dataset.krrNoun;
    btn.setAttribute('aria-pressed', String(open));
    btn.classList.toggle('active', open);
  }

  function labelMoves() {
    const btn = document.querySelector('.krr-moves');
    if (!btn) return;
    const count = document.querySelectorAll('tr[data-krr-deplacement]').length;
    btn.textContent = (hideMoves ? 'Afficher' : 'Masquer') + ' les changements de pièces (' + count + ')';
    btn.title = '« Vous êtes entré dans le bureau », « Vous êtes allé à l\'extérieur »…, les vôtres et ceux du chef de groupe. '
      + 'Les entrées et sorties de bâtiment, de ville et de province restent affichées.';
    btn.setAttribute('aria-pressed', String(hideMoves));
    btn.classList.toggle('active', hideMoves);
  }

  // Onglets Rapport / Combats. onReport : Rapport est l'onglet actif.
  // La page Combats a les mêmes onglets, avec Combats actif.
  function findTabs() {
    for (const list of document.querySelectorAll('ul.nav-tabs')) {
      const tab = (label) => [...list.children].find((li) => li.textContent.replace(/\s+/g, ' ').trim() === label);
      const isActive = (li) => !!li && (li.classList.contains('active') || !!li.querySelector('a.active'));
      const rapport = tab('Rapport');
      if (!rapport) continue;
      const link = rapport.querySelector('a');
      const activeLi = rapport.classList.contains('active');
      const activeLink = !!(link && link.classList.contains('active'));
      if (activeLi || activeLink) return { list, rapport, activeLi, activeLink, onReport: true };
      if (link && link.href && isActive(tab('Combats'))) return { list, rapport, activeLi, activeLink, onReport: false };
    }
    return null;
  }

  // Nom du personnage : option choisie dans <select name="top">.
  // À défaut, le dernier menu avant les onglets.
  function characterName(tabsFound) {
    let select = document.querySelector('select[name="top"]');
    if (!select) {
      let selects = [...document.querySelectorAll('select')];
      if (tabsFound) {
        selects = selects.filter((s) => s.compareDocumentPosition(tabsFound.list) & Node.DOCUMENT_POSITION_FOLLOWING);
      }
      select = tabsFound ? selects[selects.length - 1] : selects[0];
    }
    const option = select && select.selectedOptions[0];
    const name = option ? option.textContent.replace(/\s+/g, ' ').trim() : '';
    return name.length >= 2 ? name : null;
  }

  // '1'     : l'entrée me concerne
  // 'effet' : je ne suis que dans les effets (la tournée d'un autre) -> on n'affiche que ma ligne
  // '0'     : rien, ou juste mon nom dans une longue liste
  function concernsMe(cell) {
    const clone = cell.cloneNode(true);
    clone.querySelectorAll('.krr-bar, .krr-compte, .krr-details').forEach((n) => n.remove());
    if (mentionsMe(clone)) return '1';
    let found = false;
    cell.querySelectorAll('.krr-details > ul > li, .krr-details > ol > li').forEach((li) => {
      const mine = mentionsMe(li);
      li.classList.toggle('krr-moi', mine);
      found = found || mine;
    });
    return found ? 'effet' : '0';
  }

  // Mon nom, ou "vous" ailleurs que dans une réplique, une citation ou "(dans ... que vous)".
  // "Je vous salue tous !" s'adresse à tout le monde.
  function mentionsMe(node) {
    const clone = node.cloneNode(true);
    if (myNameRe && myNameRe.test(clone.textContent)) return true;
    clone.querySelectorAll('blockquote').forEach((n) => n.remove());
    return SECOND_PERSON_RE.test(withoutQuotes(clone.textContent).replace(PRESENCE_RE, ' '));
  }

  // Retire les répliques « ... », même imbriquées. Une réplique pas refermée va jusqu'au bout.
  function withoutQuotes(text) {
    let previous;
    do {
      previous = text;
      text = text.replace(/«[^«»]*»/g, ' ');
    } while (text !== previous);
    return text.replace(/«[\s\S]*$/, ' ');
  }

  function onlyMeTitle() {
    return myName
      ? 'Évènements écrits à la 2ᵉ personne ou citant ' + myName
      : 'Évènements écrits à la 2ᵉ personne (nom du personnage introuvable)';
  }

  function addOnlyMeTab() {
    if (!tabList) return;
    const li = document.createElement('li');
    li.className = (tabList.rapport.className.replace(/\bactive\b/g, '') + ' krr-moi-tab').trim();
    const link = document.createElement('a');
    const model = tabList.rapport.querySelector('a');
    if (model) link.className = model.className.replace(/\bactive\b/g, '').trim();
    if (tabs) {
      // La page a une balise <base> : un simple "#" renverrait vers l'accueil du site
      link.href = location.href.replace(/#.*$/, '') + '#';
      link.setAttribute('role', 'button');
    } else {
      link.href = model.href; // page Combats : même adresse que l'onglet Rapport
    }
    link.title = onlyMeTitle();
    link.append(el('i', 'fa fa-user'), ' Seulement moi');
    li.appendChild(link);
    tabList.rapport.after(li);
  }

  function setOnlyMe(on) {
    onlyMe = on;
    saveFlag(ONLY_ME_KEY, on);
    applyFilters();
  }

  function applyFilters() {
    document.documentElement.classList.toggle('krr-seulement-moi', onlyMe);
    document.documentElement.classList.toggle('krr-sans-deplacements', hideMoves);
    if (tabs) {
      const li = tabs.list.querySelector('.krr-moi-tab');
      const link = li.querySelector('a');
      li.classList.toggle('active', onlyMe && tabs.activeLi);
      link.classList.toggle('active', onlyMe && tabs.activeLink);
      link.setAttribute('aria-pressed', String(onlyMe));
      tabs.rapport.classList.toggle('active', !onlyMe && tabs.activeLi);
      const rapportLink = tabs.rapport.querySelector('a');
      if (rapportLink) rapportLink.classList.toggle('active', !onlyMe && tabs.activeLink);
    }
    labelMoves();
    updateNotice();
  }

  // Message quand les filtres vident la page
  function updateNotice() {
    let notice = document.querySelector('.krr-vide');
    const rows = [...document.querySelectorAll('tr[data-krr-moi]')];
    const moves = rows.filter((r) => r.hasAttribute('data-krr-deplacement'));
    const shown = (r) => !(hideMoves && moves.includes(r)) && !(onlyMe && r.dataset.krrMoi === '0');
    if (!rows.length || rows.some(shown)) {
      if (notice) notice.hidden = true;
      return;
    }
    if (!notice) {
      notice = el('p', 'krr-vide');
      rows[0].closest('table').before(notice);
    }
    // Un changement de pièce commence par "Vous" : s'il y en a, c'est tout ce qui restait
    notice.textContent = hideMoves && moves.length
      ? 'Rien d\'autre que des changements de pièces sur cette page.'
      : 'Aucun évènement de cette page ne vous concerne.';
    notice.hidden = false;
  }

  function loadFlag(key) {
    try { return localStorage.getItem(key) === '1'; } catch (_) { return false; }
  }

  function saveFlag(key, on) {
    try { localStorage.setItem(key, on ? '1' : '0'); } catch (_) {} // stockage bloqué : tant pis
  }

  function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function loadDefaults() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      // "effects" : ancien nom du réglage, avant la 1.2.0
      const details = 'details' in saved ? saved.details : saved.effects;
      return { text: saved.text === true, details: details === true };
    } catch (_) {
      return { text: false, details: false };
    }
  }

  // On relit le stockage pour ne pas écraser le réglage changé dans un autre onglet
  function saveDefault(kind, value) {
    const saved = loadDefaults();
    saved[kind] = value;
    saved.effects = saved.details; // pour un onglet resté en 1.1
    try { localStorage.setItem(STORE_KEY, JSON.stringify(saved)); } catch (_) {}
  }

  function el(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  }

  function hasContent(node) {
    return node.textContent.trim().length > 0 || !!(node.querySelector && node.querySelector('img'));
  }

  function isInside(node, selector, cell) {
    const hit = node && node.closest(selector);
    return !!(hit && cell.contains(hit));
  }

  function indexOf(node) {
    return Array.prototype.indexOf.call(node.parentNode.childNodes, node);
  }

  function before(node) {
    return { node: node.parentNode, offset: indexOf(node) };
  }

  function rangeBetween(startNode, startOffset, endNode, endOffset) {
    const r = document.createRange();
    r.setStart(startNode, startOffset);
    r.setEnd(endNode, endOffset);
    return r;
  }

  function collapsed(point) {
    return rangeBetween(point.node, point.offset, point.node, point.offset);
  }

  // Les boutons reprennent les classes Bootstrap du site, donc son thème.
  // Si le site ne stylise pas .btn, on leur donne un style neutre.
  function injectStyle() {
    const style = document.createElement('style');
    style.textContent = `
      .krr-bar { display: inline-flex; gap: .3em; margin-left: .4em; vertical-align: baseline; white-space: nowrap; }
      .krr-bar .btn, .krr-global .btn { margin: 0; }
      .krr-global .krr-moves { margin-left: auto; }
      .krr-bar .btn:focus:not(:focus-visible), .krr-global .btn:focus:not(:focus-visible),
      .krr-moi-tab a:focus:not(:focus-visible) { outline: none; }
      .krr-panel { margin: .3em 0 .2em; }
      .krr-panel:not(.krr-open) { display: none; }
      .krr-text { padding-left: .6em; border-left: 2px solid rgba(127, 127, 127, .5); }
      .krr-liste { margin-bottom: .3em; }
      .krr-compte { font-style: italic; opacity: .8; }
      /* Seulement moi */
      .krr-seulement-moi tr[data-krr-moi="0"] { display: none; }
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-details { display: block; }
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-details > ul > li:not(.krr-moi),
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-details > ol > li:not(.krr-moi),
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-liste,
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-btn[data-krr-kind="details"] { display: none; }
      .krr-sans-deplacements tr[data-krr-deplacement] { display: none; }
      /* Colonne d'icônes : discrète, sans séparation visible avec ses voisines */
      table tr > .krr-icone {
        width: 1.4em; padding-left: .1em; padding-right: .3em; text-align: center;
        white-space: nowrap; border-left: 0; border-right: 0; opacity: .75;
      }
      /* Agrandies de 30 % en 1.6.10 : Font Awesome 90 % → 117 %, SVG 100 % → 130 % */
      table tr > .krr-icone .fa { font-size: 117%; }
      table tr > .krr-icone .krr-svg { font-size: 130%; vertical-align: -.15em; }
      .krr-vide { margin: .4em 0; font-style: italic; opacity: .8; }
      .krr-global { display: flex; flex-wrap: wrap; gap: .4em; margin: .4em 0; }

      /* Site sans Bootstrap */
      .krr-sans-theme .krr-btn, .krr-sans-theme .krr-all, .krr-sans-theme .krr-moves {
        font: inherit; font-size: 85%; font-weight: normal; line-height: 1.3;
        padding: 0 .45em; border: 1px solid currentColor; border-radius: 3px;
        background: rgba(0, 0, 0, .08); color: inherit; cursor: pointer; opacity: .8;
      }
      .krr-sans-theme .krr-btn:hover, .krr-sans-theme .krr-btn:focus-visible,
      .krr-sans-theme .krr-all:hover, .krr-sans-theme .krr-all:focus-visible,
      .krr-sans-theme .krr-moves:hover, .krr-sans-theme .krr-moves:focus-visible { opacity: 1; }
      .krr-sans-theme .krr-btn.active, .krr-sans-theme .krr-all.active,
      .krr-sans-theme .krr-moves.active { background: rgba(0, 0, 0, .2); }
    `;
    document.head.appendChild(style);
    if (!siteStylesButtons()) document.documentElement.classList.add('krr-sans-theme');
  }

  function siteStylesButtons() {
    const probe = el('span', 'btn btn-default btn-xs');
    probe.style.visibility = 'hidden'; // pas de position: absolute, ça forcerait display: block
    document.body.appendChild(probe);
    const styled = getComputedStyle(probe).display === 'inline-block';
    probe.remove();
    return styled;
  }
})();
