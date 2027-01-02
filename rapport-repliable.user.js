// ==UserScript==
// @name         Kralifting
// @namespace    https://github.com/Th3rdMan/kraland
// @author       Th3rD
// @license      GPL-3.0-or-later
// @version      1.36.0
// @description  Un coup de neuf pour Kraland : un rapport plus court, des groupes plus lisibles, et une carte de personnage, un matériel et des commerces redessinés.
// @match        http://www.kraland.org/*
// @match        https://www.kraland.org/*
// @match        http://kraland.org/*
// @match        https://kraland.org/*
// @match        https://metord.tech/paninaar/*
// @icon         http://img7.kraland.org/2/mat/75/7567.gif
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @downloadURL  https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js
// @updateURL    https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js
// ==/UserScript==

(function () {
  'use strict';

  // Plan du fichier : réglages, état, démarrage, puis les fonctions par thème (repli, classement,
  // mise en page, filtres, export, étiquette « Employé », outils), et enfin les données :
  // règles des icônes, dessins SVG et styles. start() est appelé à la toute dernière ligne.

  // ─── Réglages ──────────────────────────────────────────────────────────────────────────────────

  // Clés localStorage
  const STORE_KEY = 'krr-defauts';
  const ONLY_ME_KEY = 'krr-seulement-moi';
  const MOVES_KEY = 'krr-sans-deplacements';
  const CLOSED_AISLES_KEY = 'krr-rayons-fermes';
  const NAME_KEY = 'krr-nom';
  const BUILDING_KEY = 'krr-batiment';
  const RANKS_KEY = 'krr-postes-2';
  const PRESENT_CLOSED_KEY = 'krr-presents-replies';

  // Options de la roue dentée, sur la carte de personnage : [clé, nom, précision, option dont elle dépend].
  // Tout est actif d'office ; seules les options coupées sont enregistrées, donc une nouvelle option est active pour tous.
  const OPTIONS = {
    'Ton personnage': [
      ['carte', 'Carte redessinée', 'Bannière de l’empire, avatar en entier, actions alignées'],
      ['jauges', 'Faim et charge', 'Deux barres de plus sur la carte redessinée', 'carte'],
      ['stats', 'PV, PM et PP en trait fin', 'Avec leur maximum ; points du bâtiment compris'],
      ['vocations', 'Icônes de vocation', 'À la place des images du site'],
      ['boutons', 'Pages « Jouer » en boutons', 'Sous la carte, à la place du menu déroulant'],
    ],
    'Matériel et bâtiments': [
      ['materiel', 'Matériel compact', 'Un objet par ligne, charge en barre'],
      ['commerces', 'Commerces compacts', 'Un article par ligne, catégories repliables'],
      ['installations', 'Installations en images', 'Le nom au survol'],
    ],
    Rapport: [
      ['rapport', 'Rapport épuré', 'Textes repliés, lecture par jour, filtres et export'],
      ['icones', 'Icône par type d’action', 'Entre l’heure et l’action', 'rapport'],
    ],
    'Groupes et personnages': [
      ['presents', 'Joueurs présents', 'Cadre des avatars en haut du Plateau'],
      ['avatars', 'Grands avatars', '50 × 50 pour les joueurs'],
      ['drapeaux', 'Drapeau en fond de carte', 'Sur la carte des joueurs'],
      ['postes', 'Icône du poste', 'Ministre, juge, chef de ville…'],
      ['vie', 'Barre de vie en trait fin', 'Sous le drapeau'],
      ['employes', 'Employés et PNJ en clair', 'Étiquette « Employé » et type des PNJ en entier'],
      ['fiches', 'Fenêtre d’un personnage', 'En-tête redessiné, description repliée'],
      ['dedicaces', 'Dédicaces Paninaar', 'Petite carte après le nom'],
    ],
  };
  // Clé du stockage de l'extension, commun à Kraland et à Paninaar
  const DEDICACES_KEY = 'paninaar-dedicaces';
  // Même stockage : les options valent pour toutes les adresses du site (avec ou sans « www »)
  const OPTIONS_OFF_KEY = 'krr-options-coupees';

  // Paninaar, le jeu de cartes des personnages de Kraland
  const PANINAAR_HOST = 'metord.tech';
  const PANINAAR_ALBUM = 'https://metord.tech/paninaar/#album';
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  // Carte d'un personnage de joueur : « alert3 », puis 1 et son numéro, le même que dans l'adresse de son profil (2-82793).
  // Un PNJ a un autre premier chiffre. Certains joueurs ont un bouton PNJ : on ne se fie pas à lui.
  const CHARACTERS = 'td > a.ds_game[class*="alert31"]';
  const CHARACTER_RE = /(?:^|\s)alert31(\d+)(?:\s|$)/;

  // Ce qui se replie : icône (Font Awesome, chargé par le site), nom du bouton, et pluriel pour la barre du haut
  const KINDS = {
    text: { icon: 'comment-dots', name: 'Texte', plural: 'textes' },
    details: { icon: 'list-ul', name: 'Détails', plural: 'détails' },
  };

  // Export. Le format est à changer si un champ change de nom ou de sens.
  const EXPORT_FORMAT = 'kraland-rapport/1';
  const PAGE_DELAY = 1000;
  const MAX_PAGES = 500;
  // Adresse d'une page du rapport : /report/<personnage>[/<numéro>]
  const PAGE_RE = /^(\/report\/[^/]*[^/\d][^/]*)(?:\/(\d+))?\/?$/;
  // Balises qui commencent une nouvelle ligne dans le texte exporté
  const BLOCKS = new Set(['P', 'DIV', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'TABLE', 'TR']);

  // Étoiles : star0.gif jaune, star1.gif rouge (les deux seules du serveur d'images). Dans les groupes,
  // elles marquent les employés ; sur le matériel, les objets personnalisés et les œuvres d'art.
  const STAR_RE = /\/2\/star([01])\.gif$/;
  // Cartes du site (a.ds_game) ou redessinées par un autre script (.ki-cg-card)
  const STARS = 'a.ds_game img[src*="star"], .ki-cg-card img[src*="star"]';
  const STAR_COLORS = { 0: 'krr-jaune', 1: 'krr-rouge' };

  // Type abrégé d'un PNJ renommé : « Serveuse [Paysanne Eff.] »
  const NPC_TYPES = 'td > a.ds_game:has(button.xmini) > h4 .mini > sup';

  // Petit drapeau du joueur (f8.png) ; listes des citoyens, dans l'ordre des drapeaux. Les indépendants (f9) n'ont pas de poste.
  const FLAG_RE = /\/2\/world\/f([1-8])\.png$/;
  const EMPIRES = ['kraland', 'empirebrun', 'palladium', 'theocratie', 'paradigme', 'khanat', 'confederation', 'ruthvenie'];
  // Postes dont l'image change avec l'empire (/2/rank/8_1.png : Ministre de l'Information, Kraland) : chef du gouvernement,
  // ministres et services secrets (1 à 10), général, ambassadeur, chef de province et chef de ville.
  // Les autres (capitaine, intendant, juge…) ont la même partout : /2/rank/52.png
  const EMPIRE_RANKS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 22, 24, 51, 101]);
  // Une liste de citoyens est relue au bout d'une heure
  const RANKS_AGE = 3600000;

  // Plateau : /jouer, /jouer/plateau, et ses suites (/jouer/plateau/200002-8647-…)
  const BOARD_PAGE = /^\/jouer(\/plateau(\/.*)?)?\/?$/;
  // Joueurs présents : cadre affiché à partir de 5, et couleur de chaque empire, dans l'ordre des drapeaux
  const PRESENT_MIN = 5;
  const EMPIRE_COLORS = ['#c8362b', '#8a5a2b', '#dbbb34', '#3f7fb5', '#4caf50', '#8a5a9a', '#8a8f8a', '#0e8074', '#9fb36a'];

  // Avatar du personnage, dans la colonne de gauche des pages « Jouer »
  const CARD_AVATAR = '#col-left > .list-group a.alert100';
  // Menu « Jouer » du site, et l'icône et la couleur de chaque page (fin de l'adresse : jouer/materiel)
  const PLAY_MENU = '.navbar li.dropdown > .dropdown-menu a[href$="jouer/plateau"]';
  const PAGE_ICONS = {
    plateau: ['map', '#b58be0'],
    materiel: ['suitcase', '#e0a030'],
    perso: ['user', '#5bc0de'],
    bat: ['home', '#62c462'],
    pnj: ['users', '#ee5f5b'],
  };
  // Fenêtre d'un personnage (joueur ou PNJ), reconnue au bouton de son groupe et à sa grande image. Celle d'un groupe en a une petite.
  const SHEETS = '#ajax-order h3:not(.krr-fiche):has(> a.btn .fa-user-friends):has(> .pull-right > img[width="80"])';
  // « Le Baron (30/30 PV) » : le site met les PV de tes employés dans leur nom
  const SHEET_HP_RE = /\s*\((\d+)\s*\/\s*(\d+) PV\)\s*$/;
  // Page Matériel, et ses objets pas encore mis en forme
  const ITEMS_PAGE = /^\/jouer\/materiel(\/|$)/;
  const LOAD_BOX = '#col-right .dashboard > .well';
  const LOAD = LOAD_BOX + ':not(:has(.krr-stat-trait))';
  const ITEMS = '#col-right .dashboard > .panel a.ds_game:not(.krr-ligne)';
  // Cadre du bâtiment où l'on est, reconnu à son bouton PdB : « Hôtel « Chez Zoé » », parfois coupé par « (...) »
  const BUILDINGS = '.panel:not(.krr-batiment):has(> .panel-body a.btn.alert41)';
  const BUILDING_RE = /^([^«]+?)\s*«\s*(.+?)\s*»$/;
  // Script du site qui ouvre la fenêtre d'un bouton (PdB, Dormir) : les deux morceaux de son adresse
  const windowRe = (button) => new RegExp('"\\.' + button + '"[^]*?updateAjax\\(\\s*\'[^\']*\',\\s*\'([\\d-]+)\',\\s*\'(\\d+)\'');
  const BUILDING_WINDOW = windowRe('alert41');
  const SLEEP_WINDOW = windowRe('alert11');
  // Heures de CT que la nourriture peut donner entre deux sommeils : 5, ou 6 pour le type Gourmand (règles du site)
  const FOOD_MAX = 5;
  const FOOD_MAX_GOURMAND = 6;
  const CUT_RE = /\s*\(?(\.{3}|…)\)?$/;
  // Image d'un objet, à côté de sa charge ou de son prix ; le site met son type dans « alt »
  const ITEM_IMAGES = 'a.ds_game:has(> .mention) > img';
  // Installations d'un bâtiment, reconnues à l'icône du titre, et œuvres d'art
  const INSTALLS = '.dashboard:not(.krr-materiel) > .panel > .panel-heading:has(.fa-charging-station) + .panel-body';
  const ART_RE = /^(Tableau|Sculpture)(?!\p{L})/u;
  // Commerce d'un bâtiment, reconnu à l'icône de son titre : contenu, et lignes pas encore mises en forme
  const SHOPS = '.panel > .panel-heading:has(.fa-hand-holding-usd) + .panel-body';
  const SHOP_ROWS = ':scope > .list-group-item:not(.krr-rayon, .krr-article)';
  // « Légume (102/200) » : le stock, à la fin du nom
  const STOCK_RE = /\s*\((\d+)\s*\/\s*(\d+)\)\s*$/;
  // Titres que le site affiche sur les pages Employés et Personnage, à la place du nom du personnage
  const WRONG_NAMES = ['Employés', 'Personnage'];
  // Page « Jouer » légère où le site affiche le vrai nom
  const NAME_PAGE = '/jouer/bat';
  const LOAD_PAGE = '/jouer/materiel';
  // Image d'une vocation : domaine (1 carrière, 2 type, 3 politique, 4 combat, 5 pouvoir) et numéro
  const VOCATION_IMAGES = 'img[src*="/2/voc/"], img[data-krr-voc]';
  const VOCATION_RE = /\/2\/voc\/(\d+\/\d+)\.png/;
  // Boutons PV, PM et PP du personnage, dans la colonne de gauche du plateau, et PdB du bâtiment où il est
  const STATS = 'a.btn.alert141, a.btn.alert142, a.btn.alert143, a.btn.alert41';

  // ─── Lecture du rapport ────────────────────────────────────────────────────────────────────────

  // Expression pour des mots entiers (\b ne gère pas les lettres accentuées en JS)
  const word = (words) => new RegExp('(^|[^\\p{L}])(' + words + ')(?!\\p{L})', 'iu');

  // "X a dit : « ... »" : le texte commence au guillemet
  const QUOTE_RE = /:\s*«/;
  // Date du rapport, ex. "11/12 (11:13)". Format strict car le script tourne sur tout le site.
  const DATE_RE = /^(\d{1,2})\/(\d{1,2})\s*\((\d{1,2})[:h](\d{2})\)/;
  // Liste entre parenthèses repliée à partir de 6 éléments (spectateurs d'un spectacle...)
  const LONG_LIST_MIN = 6;
  // Action d'un membre de l'Animation : « [HRP] Shinji vous a converti… ». Noms à compléter ici, séparés par |.
  const STAFF_RE = /^\s*\[HRP\]\s+(Shinji)(?![\p{L}-])/u;
  // Au-delà de 40 caractères c'est une phrase, pas un nom
  const LIST_ITEM_MAX = 40;
  const SECOND_PERSON_RE = word('vous|votre|vos');
  // "(dans la même pièce que vous)" dit juste qu'on était là
  const PRESENCE_RE = /\(\s*dans\s[^()]*\sque\s+vous\s*\)/giu;
  // Changements de pièces : "Vous êtes entré dans le bureau.", "Vous êtes allé à l'extérieur.",
  // et ceux du groupe : "X, qui dirige votre groupe, est entrée dans le commerce."
  // Une seule phrase : s'il se passe autre chose sur la ligne, on la garde.
  const MOVE_RE = /^(vous\s+êtes|[^,«»]+,\s+qui\s[^,]*\svotre\s+groupe,\s+est)\s+((entré|sorti)e?s?\s[^.!?]*|allée?s?\s+à\s+l['’]extérieur)[.!?]?$/iu;
  // Entrer dans un bâtiment, une ville ou une province, ou en sortir, ça se garde :
  // on veut savoir où on est
  const PLACE_RE = word('bâtiment|ville|province');
  // Trajet : « sorti du bâtiment A » (plus bas, donc avant) puis « entré dans le bâtiment B »
  const TRIP_IN_RE = /^vous\s+êtes\s+entrée?s?\s+dans\s+le\s+bâtiment\s+(.+?)\.?$/iu;
  const TRIP_OUT_RE = /^vous\s+êtes\s+sortie?s?\s+du\s+bâtiment\s+(.+?)\.?$/iu;
  // « (et payé 0 Co d'impôts) », « (-100 Co d'impôts sur la vente) » : en retrait
  const TAX_RE = /\([^()]*imp[ôo]ts?[^()]*\)/u;
  const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  // % de chance affiché par le site : rouge si l'action a raté, vert sinon
  // « 13/38% » dans l'infobulle : jet puis chance, réussi si le jet ne dépasse pas la chance
  const ROLL_RE = /^\s*(\d+)\s*\/\s*(\d+)\s*%/;
  // Sans jet lisible, on se fie à la formulation
  const FAIL_RE = word('n[\'’](avez|a)\\s+pas\\s+réussi|bafouill\\p{L}*|tentée?s?(?=\\s+d[\'’e])|échou\\p{L}*|ratée?s?'
    + '|personne\\s+ne\\s+semble\\s+avoir');
  // Bilan chiffré : [PM] -10, [Co] 342 - 13 = 329...
  const STAT_RE = /\[[^\]]+\]/g;
  // Balises supprimables si elles se retrouvent vides après découpage.
  // Seulement sans classe : un <i class="fa ..."> vide est une icône.
  const WRAPPERS = new Set(['B', 'STRONG', 'I', 'EM', 'SPAN', 'FONT', 'U', 'SMALL', 'P', 'DIV']);

  // ─── État ──────────────────────────────────────────────────────────────────────────────────────

  // Onglets Rapport / Combats de la page, ou null
  let tabList = null;
  // Les mêmes, seulement sur la page Rapport : c'est la seule où les filtres et les icônes agissent.
  // Sur la page Combats, « Seulement moi » n'est qu'un lien vers le rapport.
  let tabs = null;
  let myName = null;
  let myNameRe = null;
  let onlyMe = false;
  let hideMoves = false;
  // Ce qui est déplié d'office : { text, details }
  const defaults = loadDefaults();
  // Ligne -> son texte au dernier passage, pour ne la revoir que si elle change
  const skipped = new WeakMap();
  const classified = new WeakMap();
  // Image d'une vocation -> { key, icon } : l'icône qui la remplace
  const vocationIcons = new WeakMap();
  let uid = 0;
  // Options coupées dans la roue dentée, lues une fois : un changement recharge la page
  const optionsOff = loadOptionsOff();
  const optionParents = new Map(Object.values(OPTIONS).flat().map(([key, , , parent]) => [key, parent]));

  // ─── Démarrage et suivi ────────────────────────────────────────────────────────────────────────

  // Démarre le script. Appelé tout en bas du fichier, une fois les tables d'icônes définies.
  function start() {
    if (location.hostname === PANINAAR_HOST) {
      attempt(startPaninaar);
      return;
    }
    if (alreadyRunning()) return;
    document.documentElement.dataset.krrActif = '1';
    // Hors rapport, et avant lui : une erreur dans le rapport ne doit pas bloquer l'étiquette « Employé »
    attempt(startBoard);
    if (hasLightText()) document.documentElement.classList.add('krr-sombre');
    if (!enabled('rapport')) return;

    tabList = findTabs();
    tabs = tabList && tabList.onReport ? tabList : null;
    myName = characterName();
    myNameRe = myName ? nameRegExp(myName) : null;
    onlyMe = !!tabs && loadFlag(ONLY_ME_KEY);
    hideMoves = !!tabs && loadFlag(MOVES_KEY);

    addStyle(REPORT_CSS + (enabled('icones') ? '' : ICONS_OFF_CSS));
    if (!siteStylesButtons()) document.documentElement.classList.add('krr-sans-theme');
    attempt(addOnlyMeTab);
    attempt(scan);
    attempt(applyFilters);
    watchReport();
    // En capture, pour que nos boutons ne déclenchent pas les actions de la ligne. Sur la fenêtre, donc avant une ancienne
    // copie du script (« Kraland Confort »), qui écoute le document : sinon elle annulerait aussitôt chaque clic.
    window.addEventListener('click', onClick, true);
  }

  // Une autre copie du script est déjà active : celle-ci, ou « Kraland Confort », reconnue à ses styles
  function alreadyRunning() {
    return !!document.documentElement.dataset.krrActif || [...document.querySelectorAll('style')].some((s) => s.textContent.includes('.krr-btn'));
  }

  // Le rapport peut changer après coup (défilement infini, scripts du site)
  function watchReport() {
    let pending = false;
    new MutationObserver((mutations) => {
      if (mutations.every((m) => isOwnUi(m.target))) return;
      // Filtre actif : on classe tout de suite, sinon les lignes masquées clignotent
      if (onlyMe || hideMoves) { scan(); return; }
      if (pending) return;
      pending = true;
      setTimeout(() => { pending = false; scan(); }, 50);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // Une étape qui échoue ne doit bloquer ni les suivantes, ni les boutons déjà posés
  function attempt(fn) {
    try {
      fn();
    } catch (err) {
      console.warn('Kralifting : étape ignorée', err);
    }
  }

  function scan() {
    for (const row of tableRows(document)) {
      attempt(() => foldRow(row));
      if (tabs) attempt(() => classify(row));
    }
    if (tabs) {
      attempt(padTables);
      attempt(layout);
    }
    attempt(addGlobalBar);
    attempt(labelMoves);
    attempt(updateNotice);
  }

  function isOwnUi(node) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return !!(element && element.closest('.krr-bar, .krr-global, .krr-moi-tab, .krr-vide, .krr-icone, .krr-pct, .krr-jour'));
  }

  // ─── Lignes du rapport ─────────────────────────────────────────────────────────────────────────

  // Lignes des tableaux du rapport, dans la page ou dans une page lue pour l'export
  function tableRows(doc) {
    return [...doc.querySelectorAll('table.table-condensed')].flatMap((t) => [...t.rows]);
  }

  // Tableaux qui contiennent au moins une ligne du rapport
  function reportTables() {
    return new Set([...document.querySelectorAll('tr[data-krr-moi]')].map((r) => r.closest('table')));
  }

  function isEventRow(row) {
    // Une table dans une cellule fait partie du contenu, pas du rapport
    if (row.closest('table').parentElement?.closest('td, th')) return false;
    if (row.cells.length < 2) return false;
    const first = row.cells[0].textContent.trim();
    return first.length < 40 && DATE_RE.test(first);
  }

  function lastCell(row) {
    return row.cells[row.cells.length - 1];
  }

  // Date d'une ligne : { key: « 14/12 », when: Date }. Le rapport ne donne pas l'année :
  // une date plus tard qu'après-demain est de l'an dernier.
  function dateOf(row) {
    const m = DATE_RE.exec(row.cells[0].textContent.trim());
    if (!m) return null;
    const [, day, month, hours, minutes] = m;
    const inYear = (year) => new Date(year, month - 1, day, hours, minutes);
    const now = new Date();
    const limit = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
    let when = inYear(now.getFullYear());
    if (when >= limit) when = inYear(now.getFullYear() - 1);
    return { key: day.padStart(2, '0') + '/' + month.padStart(2, '0'), when };
  }

  // ─── Repli : Texte et Détails ──────────────────────────────────────────────────────────────────

  function foldRow(row) {
    if (row.dataset.krr === '1' || skipped.get(row) === row.textContent) return;
    if (isEventRow(row) && enhanceSafely(lastCell(row))) {
      row.dataset.krr = '1';
      skipped.delete(row);
    } else {
      skipped.set(row, row.textContent);
    }
  }

  // Le découpage déplace le contenu : s'il échoue en route, la ligne reprend son contenu d'origine
  function enhanceSafely(cell) {
    const original = cell.cloneNode(true);
    try {
      return enhance(cell);
    } catch (err) {
      console.warn('Kralifting : ligne laissée telle quelle', err);
      cell.replaceChildren(...original.childNodes);
      return false;
    }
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
    stats.forEach((s) => { s.remove(); trimEdge(s, 'start'); });

    const text = extractText(cell);
    // Seulement dans l'action : une liste dans le texte est déjà repliée avec lui
    const names = extractLongLists(cell);
    const nameCount = names.reduce((n, l) => n + l.count, 0);

    const details = [...names.map((l) => l.block), ...lists, ...stats];
    if (!text && !details.length) return false;

    trimEdge(cell, 'end');
    const bar = el('span', 'krr-bar');
    placeBar(cell, bar);
    if (text) addPanel(cell, bar, 'text', [text]);
    if (details.length) addPanel(cell, bar, 'details', details, effectCount + statCount + nameCount);
    return true;
  }

  // Un bouton dans la barre et le panneau qu'il ouvre, à la fin de la cellule
  function addPanel(cell, bar, kind, nodes, count) {
    const panel = el('div', 'krr-panel krr-' + kind);
    panel.id = 'krr-' + kind + '-' + (++uid);
    panel.append(...nodes);
    cell.appendChild(panel);

    const { icon, name } = KINDS[kind];
    const label = count ? name + ' (' + count + ')' : name;
    // Icône seule (et le nombre) : le nom est au survol et pour les lecteurs d'écran
    const btn = button('krr-btn', 'btn-xs');
    btn.dataset.krrKind = kind;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-controls', panel.id);
    btn.append(faIcon(icon));
    if (count) btn.append(' ' + count);
    bar.appendChild(btn);
    setOpen(btn, panel, defaults[kind]);
  }

  function setOpen(btn, panel, open) {
    btn.setAttribute('aria-expanded', String(open));
    btn.classList.toggle('active', open);
    panel.classList.toggle('krr-open', open);
  }

  function panelOf(btn) {
    return document.getElementById(btn.getAttribute('aria-controls'));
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
    // De la dernière à la première, pour que les positions restent justes
    return groups.reverse().map(({ start, end, count }) => {
      const from = pointAt(start);
      const to = pointAt(end);
      const range = rangeBetween(from.node, from.offset + 1, to.node, to.offset);
      const block = el('div', 'krr-liste');
      block.appendChild(range.extractContents());
      trimEdge(block, 'start');
      trimEdge(block, 'end');
      const summary = el('span', 'krr-compte');
      summary.textContent = count + ' noms';
      range.insertNode(summary);
      return { block, count };
    }).reverse();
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

  // ─── Classement : icône, jet, « me concerne » ──────────────────────────────────────────────────

  function classify(row) {
    if (classified.get(row) === row.textContent) return;
    classified.set(row, row.textContent);
    if (row.dataset.krr === '1' || isEventRow(row)) {
      const cell = lastCell(row);
      row.dataset.krrMoi = concernsMe(cell);
      // Une ligne repliée a du texte ou des détails : ce n'est pas qu'un changement de pièce
      row.toggleAttribute('data-krr-deplacement', row.dataset.krr !== '1' && isMove(squish(cell.textContent)));
      // Le site met en bleu les autres interventions de l'Animation
      row.toggleAttribute('data-krr-anim', row.classList.contains('blue') || STAFF_RE.test(cell.textContent));
      setIcon(row, cell);
      movePercent(row);
      splitDate(row.cells[0]);
      muteTaxes(cell);
      markOutcome(row, cell);
    } else {
      delete row.dataset.krrMoi;
      row.removeAttribute('data-krr-deplacement');
    }
  }

  function isMove(text) {
    return MOVE_RE.test(text) && !PLACE_RE.test(text);
  }

  // Colonne d'icônes entre la date et l'action
  function setIcon(row, cell) {
    const target = columnCell(row, 'krr-icone');
    const [key, title] = actionIcon(cell) || ['', ''];
    if (target.dataset.krrIcone === key) return;
    target.dataset.krrIcone = key;
    target.title = title;
    target.replaceChildren();
    if (key) target.append(SVG_ICONS[key] ? svgIcon(key) : faIcon(key));
  }

  function svgIcon(name) {
    const [box, body, width = 1, height = 1] = SVG_ICONS[name];
    const template = document.createElement('template');
    template.innerHTML = '<svg class="krr-svg" viewBox="' + box + '" fill="currentColor" aria-hidden="true" style="width:' + width
      + 'em;height:' + height + 'em">' + body.replace(/MASQUE/g, 'krr-masque-' + (++uid)) + '</svg>';
    return template.content.firstChild;
  }

  // [icône, nom] de l'action, ou null
  function actionIcon(cell) {
    if (cell.classList.contains('krr-trajet')) return TRIP_ICON;
    const text = actionText(cell);
    // Quelle que soit l'action, si elle vous fait rechercher, c'est la police qui compte
    if (WANTED_RE.test(text)) return WANTED_ICON;
    let best = null;
    for (const { icon, title, re } of ICON_RULES) {
      const hit = findKeyword(re, text);
      if (!hit) continue;
      if (!best || hit.inName < best.inName || (hit.inName === best.inName && hit.at < best.at)) best = { ...hit, icon, title };
    }
    if (!best) return null;
    const icon = typeof best.icon === 'function' ? best.icon(text.slice(best.at)) : best.icon;
    return icon ? [icon, best.title] : null;
  }

  // Premier mot-clé du texte. Avec une majuscule en pleine phrase, c'est sans doute un nom
  // (« Hector Police vous a salué ») : il ne compte que s'il n'y a rien d'autre.
  function findKeyword(re, text) {
    let first = null;
    for (const m of text.matchAll(re)) {
      const at = m.index + m[1].length;
      const inName = /\p{Lu}/u.test(text[at]) && !/(^|[.!?:]\s*)$/.test(text.slice(0, at));
      if (!inName) return { at, inName };
      first = first || { at, inName };
    }
    return first;
  }

  // Texte de l'action seule : sans les boutons, les panneaux repliés ni les répliques « ... »
  function actionText(cell) {
    return squish(withoutQuotes(actionOnly(cell).textContent));
  }

  // Copie de la cellule sans nos boutons ni nos panneaux
  function actionOnly(cell) {
    const clone = cell.cloneNode(true);
    clone.querySelectorAll('.krr-bar, .krr-panel').forEach((n) => n.remove());
    return clone;
  }

  // Le % à côté de l'heure : l'icône, ou la balise qui la contient et porte l'infobulle
  function percentOf(row) {
    const icon = row.querySelector(':scope > :not(:last-child) .fa-percentage');
    if (!icon) return null;
    return icon.parentElement.parentElement === row ? icon : icon.parentElement;
  }

  // Le % de chance du site passe dans sa propre colonne, entre l'heure et l'icône : tous alignés
  function movePercent(row) {
    const cell = columnCell(row, 'krr-pct');
    const percent = percentOf(row);
    if (percent && percent.parentElement !== cell) cell.appendChild(percent);
  }

  // Jet de dé : { tirage, chance, reussi }, ou null si l'action n'a pas de %
  function rollOf(row, cell) {
    const percent = percentOf(row);
    if (!percent) return null;
    const holder = [percent, ...percent.querySelectorAll('*')].find((n) => n.matches('[title], [data-original-title]'));
    // Bootstrap déplace le title dans data-original-title une fois l'infobulle prête
    const m = holder && ROLL_RE.exec(holder.getAttribute('title') || holder.getAttribute('data-original-title') || '');
    if (m) return { tirage: +m[1], chance: +m[2], reussi: +m[1] <= +m[2] };
    return { tirage: null, chance: null, reussi: !FAIL_RE.test(actionText(cell)) };
  }

  function markOutcome(row, cell) {
    const roll = rollOf(row, cell);
    if (!roll) return;
    const percent = percentOf(row);
    percent.classList.toggle('krr-echec', !roll.reussi);
    percent.classList.toggle('krr-reussite', roll.reussi);
  }

  function muteTaxes(cell) {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!isInside(node.parentElement, '.krr-fisc, .krr-bar, .krr-panel, blockquote', cell)) nodes.push(node);
    }
    for (let node of nodes) {
      let m;
      while ((m = TAX_RE.exec(node.data))) {
        const tax = node.splitText(m.index);
        node = tax.splitText(m[0].length);
        const span = el('span', 'krr-fisc');
        tax.replaceWith(span);
        span.appendChild(tax);
      }
    }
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

  // ─── Mise en page : colonnes, jours, trajets ───────────────────────────────────────────────────

  // Cellule ajoutée par le script, juste après la date
  function columnCell(row, className) {
    let cell = row.querySelector(':scope > .' + className);
    if (!cell) {
      cell = document.createElement(row.cells[0].tagName);
      cell.className = className;
      row.cells[0].after(cell);
    }
    return cell;
  }

  // Les autres lignes du tableau (en-tête...) reçoivent une case vide pour garder les colonnes alignées
  function padTables() {
    for (const table of reportTables()) {
      for (const row of table.rows) {
        if (row.dataset.krrCase || row.querySelector(':scope > .krr-icone')) continue;
        if (row.cells.length >= 2) {
          columnCell(row, 'krr-icone');
          columnCell(row, 'krr-pct');
        } else if (row.cells.length === 1) {
          row.cells[0].colSpan += 2;
        }
        row.dataset.krrCase = '1';
      }
    }
  }

  // « 14/12 (22:13) » : seule l'heure reste affichée, le jour passe en en-tête.
  // Le texte complet reste dans la cellule (masqué) : c'est lui qui fait reconnaître la ligne.
  function splitDate(cell) {
    if (cell.querySelector('.krr-heure')) return;
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.data.trim()) continue;
      const m = node.data.match(/^(\s*\d{1,2}\/\d{1,2}\s*\()(\d{1,2}[:h]\d{2})(\))/);
      if (!m) return;
      const part = (className, text) => {
        const span = el('span', className);
        span.textContent = text;
        return span;
      };
      node.before(part('krr-jour-cache', m[1]), part('krr-heure', m[2]), part('krr-jour-cache', m[3]));
      cell.classList.add('krr-date');
      node.data = node.data.slice(m[0].length);
      if (!node.data) node.remove();
      return;
    }
  }

  // Jour en en-tête, trajets fusionnés, heures répétées en retrait.
  // Nos ajouts relancent l'observateur : on ne touche au DOM que si quelque chose change.
  function layout() {
    for (const table of reportTables()) {
      const rows = [...table.rows].filter((r) => r.hasAttribute('data-krr-moi'));
      mergeTrips(rows);
      dayHeaders(table, rows);
      dayBackground(table);
      const th = table.rows[0].cells[0];
      if (th && th.tagName === 'TH') {
        th.classList.add('krr-col-heure');
        if (th.textContent.trim() === 'Date') th.textContent = 'Heure';
      }
    }
    refreshDays();
  }

  // « sorti du bâtiment A » puis « entré dans le bâtiment B » à la même minute (ou presque) :
  // une seule ligne « A → B ». La sortie est masquée, le texte d'origine reste au survol.
  function mergeTrips(rows) {
    const pairs = findTrips(rows);
    const departures = new Set([...pairs.values()].map((p) => p.departure));
    for (const row of rows) {
      if (row.hasAttribute('data-krr-trajet-masque') !== departures.has(row)) row.toggleAttribute('data-krr-trajet-masque');
      if (pairs.has(row)) showTrip(row, pairs.get(row));
      else if (lastCell(row).classList.contains('krr-trajet')) undoTrip(row);
    }
  }

  // Ligne d'arrivée -> sa ligne de départ, juste en dessous, et le texte « A → B »
  function findTrips(rows) {
    const pairs = new Map();
    for (let i = 0; i + 1 < rows.length; i++) {
      const [arrival, departure] = [rows[i], rows[i + 1]];
      const to = TRIP_IN_RE.exec(plainAction(arrival));
      const from = to && TRIP_OUT_RE.exec(plainAction(departure));
      if (!from || Math.abs(dateOf(arrival).when - dateOf(departure).when) > 60000) continue;
      pairs.set(arrival, { departure, label: from[1] + ' → ' + to[1] });
      i++;
    }
    return pairs;
  }

  // Texte d'une ligne sans rien de replié
  function plainAction(row) {
    return row.dataset.krr === '1' ? '' : squish(lastCell(row).textContent);
  }

  function showTrip(row, { departure, label }) {
    const cell = lastCell(row);
    if (!cell.querySelector(':scope > .krr-trajet-texte')) {
      const original = el('span', 'krr-trajet-texte');
      original.append(...cell.childNodes);
      cell.appendChild(original);
    }
    cell.classList.add('krr-trajet');
    cell.dataset.krrTrajet = label;
    cell.title = plainAction(departure) + '\n' + plainAction(row);
    setIcon(row, cell);
  }

  function undoTrip(row) {
    const cell = lastCell(row);
    const original = cell.querySelector(':scope > .krr-trajet-texte');
    if (original) original.replaceWith(...original.childNodes);
    cell.classList.remove('krr-trajet');
    delete cell.dataset.krrTrajet;
    cell.removeAttribute('title');
    setIcon(row, cell);
  }

  // Une ligne d'en-tête avant la première entrée de chaque jour
  function dayHeaders(table, rows) {
    const wanted = new Set();
    let previous = null;
    for (const row of rows) {
      const { key, when } = dateOf(row);
      if (key === previous) continue;
      previous = key;
      let header = row.previousElementSibling;
      if (!header || header.dataset.krrJour !== key) {
        header = el('tr', 'krr-jour');
        header.dataset.krrJour = key;
        header.dataset.krrCase = '1';
        header.insertCell().textContent = DAYS[when.getDay()] + ' ' + key;
        row.before(header);
      }
      if (header.cells[0].colSpan !== row.cells.length) header.cells[0].colSpan = row.cells.length;
      wanted.add(header);
    }
    table.querySelectorAll('tr.krr-jour').forEach((header) => { if (!wanted.has(header)) header.remove(); });
  }

  // Bande du jour : un gris posé sur le fond de la page, opaque pour rester collée en haut sans laisser voir dessous
  function dayBackground(table) {
    if (table.style.getPropertyValue('--krr-jour-fond')) return;
    const mix = (c) => Math.round(c * 0.78 + 127 * 0.22);
    const [r, g, b] = pageBackground(table).map(mix);
    table.style.setProperty('--krr-jour-fond', 'rgb(' + r + ', ' + g + ', ' + b + ')');
    // Sous une barre de navigation fixe, s'il y en a une
    const nav = document.querySelector('.navbar-fixed-top');
    table.style.setProperty('--krr-jour-haut', (nav ? nav.offsetHeight : 0) + 'px');
  }

  function pageBackground(node) {
    for (let e = node; e && e.nodeType === Node.ELEMENT_NODE; e = e.parentElement) {
      const c = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      if (c.length === 3 || (c.length === 4 && c[3] > 0)) return c.slice(0, 3);
    }
    return [255, 255, 255];
  }

  // Selon les filtres : en-tête masqué si toute sa journée l'est, heure en retrait si elle répète la précédente
  function refreshDays() {
    for (const header of document.querySelectorAll('tr.krr-jour')) {
      let any = false;
      let previous = null;
      for (let row = header.nextElementSibling; row && !row.classList.contains('krr-jour'); row = row.nextElementSibling) {
        if (!row.hasAttribute('data-krr-moi') || !isShown(row)) continue;
        any = true;
        const time = row.cells[0].querySelector('.krr-heure');
        if (time) time.classList.toggle('krr-meme', previous === time.textContent);
        previous = time ? time.textContent : null;
      }
      header.hidden = !any;
    }
  }

  // ─── Onglets, barre du haut et filtres ─────────────────────────────────────────────────────────

  // Onglets Rapport / Combats. onReport : Rapport est l'onglet actif.
  // La page Combats a les mêmes onglets, avec Combats actif.
  function findTabs(root = document) {
    for (const list of root.querySelectorAll('ul.nav-tabs')) {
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
  function characterName() {
    let select = document.querySelector('select[name="top"]');
    if (!select) {
      const selects = [...document.querySelectorAll('select')];
      select = tabList
        ? selects.filter((s) => s.compareDocumentPosition(tabList.list) & Node.DOCUMENT_POSITION_FOLLOWING).pop()
        : selects[0];
    }
    const option = select && select.selectedOptions[0];
    const name = option ? squish(option.textContent) : '';
    return name.length >= 2 ? name : null;
  }

  // Le nom en entier : « Jean » n'est ni « Jeanne », ni « Jean-Pierre »
  function nameRegExp(name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
    return new RegExp('(^|[^\\p{L}-])' + escaped + '(?!-?\\p{L})', 'iu');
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

  function onlyMeTitle() {
    return myName
      ? 'Évènements écrits à la 2ᵉ personne ou citant ' + myName
      : 'Évènements écrits à la 2ᵉ personne (nom du personnage introuvable)';
  }

  // Barre "Déplier les..." au-dessus du rapport
  function addGlobalBar() {
    if (document.querySelector('.krr-global')) return;
    // Sur le rapport, la barre sert aussi s'il n'y a rien à replier (que des changements de pièces)
    const anchor = document.querySelector('tr[data-krr="1"]') || (tabs && document.querySelector('tr[data-krr-moi]'));
    if (!anchor) return;
    const bar = el('div', 'krr-global');
    for (const kind of Object.keys(KINDS)) {
      const btn = button('krr-all', 'btn-sm');
      btn.dataset.krrKind = kind;
      labelGlobal(btn);
      bar.appendChild(btn);
    }
    if (tabs) {
      const exp = button('krr-export', 'btn-sm');
      exportIdle(exp);
      bar.append(button('krr-moves', 'btn-sm'), exp);
    }
    anchor.closest('table').before(bar);
  }

  function labelGlobal(btn) {
    const kind = btn.dataset.krrKind;
    btn.replaceChildren(faIcon(KINDS[kind].icon), (defaults[kind] ? 'Replier les ' : 'Déplier les ') + KINDS[kind].plural);
    setPressed(btn, defaults[kind]);
  }

  function labelMoves() {
    const btn = document.querySelector('.krr-moves');
    if (!btn) return;
    const count = document.querySelectorAll('tr[data-krr-deplacement]').length;
    btn.textContent = (hideMoves ? 'Afficher' : 'Masquer') + ' les changements de pièces (' + count + ')';
    btn.title = '« Vous êtes entré dans le bureau », « Vous êtes allé à l\'extérieur »…, les vôtres et ceux du chef de groupe. '
      + 'Les entrées et sorties de bâtiment, de ville et de province restent affichées.';
    setPressed(btn, hideMoves);
  }

  function setPressed(btn, on) {
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('active', on);
  }

  function onClick(e) {
    if (!e.target.closest) return;
    const onlyMeLink = !!e.target.closest('.krr-moi-tab a');
    if (onlyMeLink || (tabList && tabList.rapport.contains(e.target))) {
      onTabClick(e, onlyMeLink);
      return;
    }
    const btn = e.target.closest('.krr-btn, .krr-all, .krr-moves, .krr-export');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (btn.matches('.krr-btn')) setOpen(btn, panelOf(btn), btn.getAttribute('aria-expanded') !== 'true');
    else if (btn.matches('.krr-all')) toggleAll(btn);
    else if (btn.matches('.krr-moves')) toggleMoves();
    else exportReport(btn);
  }

  // Clic sur « Seulement moi » (onlyMeLink) ou sur « Rapport »
  function onTabClick(e, onlyMeLink) {
    // Ouverture dans un nouvel onglet : on laisse faire le navigateur
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!tabs) {
      // Page Combats : les deux onglets mènent au rapport, on retient juste la vue choisie
      saveFlag(ONLY_ME_KEY, onlyMeLink);
      return;
    }
    // Sans filtre, « Rapport » reste un lien normal ; avec, il réaffiche tout sans recharger
    if (!onlyMeLink && !onlyMe) return;
    e.preventDefault();
    e.stopPropagation();
    onlyMe = onlyMeLink && !onlyMe;
    saveFlag(ONLY_ME_KEY, onlyMe);
    applyFilters();
  }

  // Ouvre ou ferme tous les textes, ou tous les détails. Le choix est mémorisé.
  function toggleAll(btn) {
    const kind = btn.dataset.krrKind;
    defaults[kind] = !defaults[kind];
    saveDefault(kind, defaults[kind]);
    document.querySelectorAll('.krr-btn[data-krr-kind="' + kind + '"]').forEach((b) => setOpen(b, panelOf(b), defaults[kind]));
    labelGlobal(btn);
  }

  function toggleMoves() {
    hideMoves = !hideMoves;
    saveFlag(MOVES_KEY, hideMoves);
    applyFilters();
  }

  function applyFilters() {
    document.documentElement.classList.toggle('krr-seulement-moi', onlyMe);
    document.documentElement.classList.toggle('krr-sans-deplacements', hideMoves);
    if (tabs) {
      showActiveTab();
      refreshDays();
    }
    labelMoves();
    updateNotice();
  }

  // Bootstrap 3 met « active » sur le <li>, Bootstrap 4 sur le lien : on fait comme la page
  function showActiveTab() {
    const mark = (li, on) => {
      const link = li.querySelector('a');
      li.classList.toggle('active', on && tabs.activeLi);
      if (link) link.classList.toggle('active', on && tabs.activeLink);
    };
    mark(tabs.rapport, !onlyMe);
    const mine = tabs.list.querySelector('.krr-moi-tab');
    if (!mine) return;
    mark(mine, onlyMe);
    mine.querySelector('a').setAttribute('aria-pressed', String(onlyMe));
  }

  function isShown(row) {
    return !row.hasAttribute('data-krr-trajet-masque')
      && !(hideMoves && row.hasAttribute('data-krr-deplacement'))
      && !(onlyMe && row.dataset.krrMoi === '0');
  }

  // Message quand les filtres vident la page
  function updateNotice() {
    let notice = document.querySelector('.krr-vide');
    const rows = [...document.querySelectorAll('tr[data-krr-moi]')];
    if (!rows.length || rows.some(isShown)) {
      if (notice) notice.hidden = true;
      return;
    }
    if (!notice) {
      notice = el('p', 'krr-vide');
      rows[0].closest('table').before(notice);
    }
    // Un changement de pièce commence par "Vous" : s'il y en a, c'est tout ce qui restait
    notice.textContent = hideMoves && rows.some((r) => r.hasAttribute('data-krr-deplacement'))
      ? 'Rien d\'autre que des changements de pièces sur cette page.'
      : 'Aucun évènement de cette page ne vous concerne.';
    notice.hidden = false;
  }

  // ─── Export JSON ───────────────────────────────────────────────────────────────────────────────

  // Export JSON de tout le rapport, lignes masquées comprises. Un arrêt avant la fin (réseau,
  // session expirée…) garde les pages déjà lues, et le bouton dit « Incomplet ».
  async function exportReport(btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const { entries, pages, missing } = await readAllPages((text) => exportShow(btn, 'spinner fa-spin', text));
      if (missing && !entries.length) throw new Error(missing);
      const now = isoLocal(new Date());
      const data = { format: EXPORT_FORMAT, exporte: now, personnage: myName, complet: !missing, pages, entrees: entries };
      download(JSON.stringify(data, null, 2), 'rapport-kraland-' + now.slice(0, 10) + '.json');
      if (missing) exportIncomplete(btn, missing);
      else exportIdle(btn);
    } catch (err) {
      console.warn('Kralifting : export impossible', err);
      exportShow(btn, 'exclamation-triangle', 'Échec');
      btn.title = 'Export impossible : ' + err.message;
      setTimeout(() => exportIdle(btn), 4000);
    } finally {
      btn.disabled = false;
    }
  }

  // Bouton d'export : une icône seule, pour que la barre tienne sur une ligne
  function exportIdle(btn) {
    exportShow(btn, 'file-download', '');
    btn.title = 'Exporter tout le rapport en JSON (toutes les pages, filtres ignorés)';
    btn.setAttribute('aria-label', 'Exporter le rapport en JSON');
  }

  // Reste affiché jusqu'au prochain export : le fichier, lui, a l'air normal
  function exportIncomplete(btn, why) {
    exportShow(btn, 'exclamation-triangle', 'Incomplet');
    btn.title = 'Export incomplet (' + why + '). Le fichier contient les pages lues avant. Cliquer pour recommencer.';
    btn.setAttribute('aria-label', btn.title);
  }

  function exportShow(btn, icon, text) {
    btn.replaceChildren(faIcon(icon), text ? ' ' + text : '');
  }

  // Lit le rapport page par page : celle qui est affichée sur place, les autres une à une, avec une
  // pause entre deux. Fin : page vide, introuvable, ou identique à la précédente (le site renvoie la dernière).
  // - pages : ce que chaque page a donné, et pourquoi la lecture s'est arrêtée ;
  // - missing : pourquoi il manque des pages, ou null si tout a été lu.
  async function readAllPages(progress) {
    const paging = reportPaging();
    const entries = [];
    const pages = [];
    if (!paging) {
      const { lines, info } = displayedPage(1);
      return { entries: lines, pages: [info], missing: null };
    }
    let previous = '';
    let onScreen = '';
    let requests = 0;
    for (let n = 1; n <= MAX_PAGES; n++) {
      const displayed = n === paging.current;
      if (!displayed) {
        progress(n + (n <= paging.last ? '/' + paging.last : ''));
        if (requests++) await new Promise((r) => setTimeout(r, PAGE_DELAY));
      }
      const { lines, info, problem } = displayed ? displayedPage(n) : await fetchedPage(n, paging.url(n));
      pages.push(info);
      // Une ligne de JSON par entrée, pour comparer les pages entre elles
      const content = '\n' + lines.map((line) => JSON.stringify(line) + '\n').join('');
      if (problem || !lines.length || content === previous) {
        info.fin = problem || (lines.length ? 'identique à la précédente' : 'aucune ligne');
        // Une page manquante avant la page affichée, ou avant la dernière page connue, n'est pas la fin.
        // La dernière connue ne compte pas : le lien « suivant » peut mener juste après la fin.
        const tooEarly = n < paging.current || (!lines.length && n < paging.last);
        return { entries, pages, missing: problem || tooEarly ? 'page ' + n + ' : ' + info.fin : null };
      }
      previous = content;
      if (displayed) onScreen = content;
      // Défilement infini : la page affichée contient déjà les suivantes
      if (displayed || !onScreen.includes(content)) entries.push(...lines);
    }
    return { entries, pages, missing: 'arrêt après ' + MAX_PAGES + ' pages' };
  }

  function displayedPage(n) {
    // Copie dans un document sans fenêtre : les images des lignes n'y sont pas chargées
    const inert = document.implementation.createHTMLDocument('');
    const lines = tableRows(document).filter(isEventRow).map((row) => entryOf(inert.importNode(row, true)));
    return { lines, info: { page: n, adresse: location.pathname, lignes: lines.length }, problem: null };
  }

  // problem : pourquoi la page n'a pas pu être lue, ou null
  async function fetchedPage(n, path) {
    const info = { page: n, adresse: path, lignes: 0 };
    const failed = (problem) => ({ lines: [], info, problem });
    try {
      // Adresse complète : la page a une balise <base>, qui peut désigner un autre hôte
      const res = await fetch(new URL(path, location.origin), { credentials: 'same-origin' });
      info.adresse = new URL(res.url || path, location.origin).pathname;
      info.statut = res.status;
      if (res.status === 404) return failed(null);
      if (!res.ok) return failed('HTTP ' + res.status);
      const html = new TextDecoder(document.characterSet).decode(await res.arrayBuffer());
      // Les lignes restent dans le document lu, qui ne charge pas d'images
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const mine = selectedCharacter(document);
      const theirs = selectedCharacter(doc);
      if (mine && theirs && mine !== theirs) return failed('rapport d\'un autre personnage');
      const rows = tableRows(doc);
      const lines = rows.filter(isEventRow).map(entryOf);
      info.lignes = lines.length;
      if (lines.length) return { lines, info, problem: null };
      // Page sans ligne : de quoi savoir si c'est la fin, ou une autre page (connexion…)
      info.titre = doc.title.trim();
      info.tableaux = doc.querySelectorAll('table.table-condensed').length;
      info.rangees = rows.length;
      return failed(info.tableaux || findTabs(doc) ? null : 'ce n\'est pas une page du rapport (session expirée ?)');
    } catch (err) {
      return failed(err.message);
    }
  }

  // Pages du rapport : /report (ou /report/<personnage>) puis /report/<personnage>/2, /3…
  // Le personnage vient de l'adresse, des liens de pagination, ou du menu des personnages.
  function reportPaging() {
    const here = location.pathname.match(PAGE_RE);
    const links = [...document.querySelectorAll('a[href]')].map((a) => a.pathname.match(PAGE_RE)).filter((m) => m && m[2]);
    // Parmi les liens numérotés, la pagination est celle qui revient le plus souvent
    const counts = new Map();
    links.forEach((m) => counts.set(m[1], (counts.get(m[1]) || 0) + 1));
    const frequent = [...counts].sort((a, b) => b[1] - a[1])[0];
    let base = (here && here[1]) || (frequent && frequent[0]);
    if (!base) {
      const select = document.querySelector('select[name="top"]');
      if (select && /\D/.test(select.value)) base = '/report/' + select.value;
    }
    if (!base) return null;
    const current = here && here[2] ? +here[2] : 1;
    // Adresse d'une page : celle du lien de pagination s'il y en a un, sinon base pour la 1, base/n ensuite.
    // Jamais /report seul : ce serait le personnage par défaut, pas forcément celui qu'on lit.
    // Le nombre de pages ne sert qu'à la progression : la fin reste la page vide.
    const byNumber = new Map(links.filter((m) => m[1] === base).map((m) => [+m[2], m[0]]));
    const url = (n) => byNumber.get(n) || (n === 1 ? base : base + '/' + n);
    return { base, current, url, last: byNumber.size ? Math.max(current, ...byNumber.keys()) : 0 };
  }

  // Personnage choisi par le site dans le menu, même si on en a sélectionné un autre depuis
  function selectedCharacter(doc) {
    const option = doc.querySelector('select[name="top"] option[selected]');
    return option ? option.value : null;
  }

  // Copie d'une ligne : même découpage action / Texte / Détails qu'à l'affichage
  function entryOf(row) {
    const cell = lastCell(row);
    // Un trajet fusionné redevient sa ligne d'origine
    cell.classList.remove('krr-trajet');
    if (row.dataset.krr !== '1') enhanceSafely(cell);
    const icon = actionIcon(cell);
    const moi = concernsMe(cell) !== '0';
    const jet = rollOf(row, cell);
    const action = actionOnly(cell);
    const text = cell.querySelector(':scope > .krr-text');
    const details = cell.querySelector(':scope > .krr-details');
    // Les listes de noms reprennent leur place dans l'action, à la place de « (10 noms) »
    const names = details ? [...details.querySelectorAll(':scope > .krr-liste')] : [];
    action.querySelectorAll('.krr-compte').forEach((count, i) => {
      if (names[i]) count.replaceWith(...names[i].childNodes);
    });
    names.forEach((n) => n.remove());
    return {
      date: isoLocal(dateOf(row).when),
      type: icon ? icon[1] : null,
      action: squish(plainText(action)),
      texte: (text && plainText(text)) || null,
      details: details ? detailLines(details) : [],
      jet,
      moi,
    };
  }

  // Une ligne par effet, par bloc de statistiques ou par liste de noms
  function detailLines(panel) {
    return [...panel.children]
      .flatMap((n) => (n.matches('ul, ol') ? [...n.children].filter((li) => li.tagName === 'LI') : [n]))
      .map((n) => squish(plainText(n)))
      .filter(Boolean);
  }

  // Texte avec ses retours à la ligne (innerText ne marche pas hors de la page)
  function plainText(node) {
    let out = '';
    const walk = (n) => {
      if (n.nodeType === Node.TEXT_NODE) { out += n.data; return; }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      if (n.tagName === 'BR') { out += '\n'; return; }
      if (n.tagName === 'IMG') { out += n.alt || ''; return; }
      const block = BLOCKS.has(n.tagName);
      if (block) out += '\n';
      n.childNodes.forEach(walk);
      if (block) out += '\n';
    };
    walk(node);
    return out.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // Heure locale : « 2026-12-10T17:12 »
  function isoLocal(d) {
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function download(text, name) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ─── Groupes : étiquette « Employé », type des PNJ ─────────────────────────────────────────────────────────────────────

  // Retouche les pages du jeu (cartes des groupes, carte de personnage, PV, PM et PP, matériel, commerce), y compris quand elles se rechargent
  function startBoard() {
    addStyle((enabled('vie') ? LIFE_CSS : '') + GROUP_CSS + (enabled('postes') || enabled('vie') ? SIDE_CSS : '') + (enabled('avatars') ? AVATAR_CSS : '') + (enabled('drapeaux') ? FLAG_CSS : '')
      + STAT_CSS + CARD_CSS + (enabled('stats') ? '' : STATS_OFF_CSS) + PAGES_CSS + ITEMS_CSS + INSTALL_CSS + SHOP_CSS + SHEET_CSS + WINDOW_CSS + OPTIONS_CSS);
    attempt(watchImages);
    attempt(() => scanCards(document));
    attempt(directPlay);
    attempt(() => scanStats(document));
    attempt(scanItems);
    attempt(scanShops);
    attempt(scanInstalls);
    attempt(scanBuildings);
    scanStars(document);
    scanTypes(document);
    attempt(scanRanks);
    attempt(scanDedicaces);
    attempt(scanPresent);
    attempt(scanSheets);
    attempt(scanVocations);
    // L'album a pu changer dans un autre onglet
    window.addEventListener('focus', () => attempt(() => {
      dedicaces = loadDedicaces();
      scanDedicaces();
      scanPresent();
      scanSheets();
    }));
    new MutationObserver((mutations) => {
      for (const mu of mutations) {
        if (mu.type === 'childList') {
          if (mu.target.matches(STATS)) showStat(mu.target);
          for (const node of mu.addedNodes) {
            if (node.nodeType !== Node.ELEMENT_NODE) continue;
            scanStars(node);
            scanTypes(node);
            scanStats(node);
            attempt(() => scanCards(node));
          }
        } else if (mu.target.classList.contains('krr-masque')) {
          // Étoile déjà remplacée dont l'image change : on suit, même si ce n'est plus une étoile
          replaceStar(mu.target);
        } else if (mu.attributeName === 'src' || mu.target.matches('a.ds_game, .ki-cg-card')) {
          // Image posée ou carte nommée après coup
          scanStars(mu.target);
        }
      }
      attempt(scanImages);
      attempt(scanItems);
      attempt(scanShops);
      attempt(scanInstalls);
      attempt(scanBuildings);
      attempt(scanRanks);
      attempt(scanDedicaces);
      attempt(scanPresent);
      attempt(scanSheets);
      attempt(scanVocations);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'class'] });
  }

  function scanStars(root) {
    if (root.matches && root.matches(STARS)) replaceStar(root);
    root.querySelectorAll(STARS).forEach(replaceStar);
  }

  // Option dont dépend une étoile : celle des employés, ou celle qui met en forme les objets à cet endroit
  function starOption(img) {
    if (!img.parentElement.matches('.mention')) return 'employes';
    if (ITEMS_PAGE.test(location.pathname)) return 'materiel';
    return img.closest(SHOPS) ? 'commerces' : 'installations';
  }

  // L'étoile est masquée, pas supprimée ; l'étiquette prend sa place, à la taille du bouton PNJ.
  // On ne touche aux classes que si elles changent : même sans changement, classList.add
  // réécrit l'attribut, ce qui relancerait l'observateur sans fin.
  function replaceStar(img) {
    if (!enabled(starOption(img))) return;
    const m = img.src.match(STAR_RE);
    let label = img.parentElement.querySelector(':scope > .krr-employe');
    if (!m) {
      if (img.classList.contains('krr-masque')) img.classList.remove('krr-masque');
      if (label) label.remove();
      return;
    }
    const color = STAR_COLORS[m[1]];
    // Sur le matériel, l'étoile suit la charge (« charge 1 ») ; chez les employés, elle est dans le titre
    const item = img.parentElement.matches('.mention');
    if (!label) {
      label = el('span', 'krr-employe btn btn-xs xmini ' + color + (item ? ' krr-objet' : ''));
      label.append(item ? el('i', 'fa fa-star') : 'Employé');
      img.after(label);
    } else if (!label.classList.contains(color)) {
      label.classList.remove(...Object.values(STAR_COLORS));
      label.classList.add(color);
    }
    if (!img.classList.contains('krr-masque')) img.classList.add('krr-masque');
  }

  // Icône de chaque vocation (carte de personnage, menus et titres des règles) à la place de son image,
  // qui est masquée et non supprimée. Une vocation inconnue garde la sienne.
  function scanVocations() {
    if (!enabled('vocations')) return;
    for (const img of document.querySelectorAll(VOCATION_IMAGES)) {
      const m = VOCATION_RE.exec(img.src);
      const key = m && VOCATIONS[m[1]] ? m[1] : '';
      const shown = vocationIcons.get(img);
      if (shown ? shown.key === key && shown.icon.parentElement === img.parentElement : !key) continue;
      // Icône déjà posée par une autre copie du script : on la garde, sinon les deux se remplaceraient sans fin
      const next = img.nextElementSibling;
      if (key && img.dataset.krrVoc === key && next && next.matches('.krr-voc')) {
        vocationIcons.set(img, { key, icon: next });
        continue;
      }
      // Image changée, ou déplacée sans son icône
      if (shown) shown.icon.remove();
      vocationIcons.delete(img);
      img.dataset.krrVoc = key;
      if (!key) continue;
      const icon = vocationIcon(key, img);
      img.after(icon);
      vocationIcons.set(img, { key, icon });
    }
  }

  // À la taille et avec les marges de l'image
  function vocationIcon(key, img) {
    const [name, , body] = VOCATIONS[key];
    const size = parseInt(img.getAttribute('width'), 10) || 24;
    const drawing = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" class="krr-voc" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
      + ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>', 'image/svg+xml');
    const icon = document.importNode(drawing.documentElement, true);
    icon.setAttribute('width', size);
    icon.setAttribute('height', size);
    icon.style.cssText = img.style.cssText;
    // Seule dans son bouton, l'icône porte le nom ; à côté du nom, elle est décorative
    const host = img.closest('a, button, h1, h2, h3, h4, h5, h6, td, li, p') || img.parentElement;
    if (host.textContent.trim()) return icon;
    icon.removeAttribute('aria-hidden');
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', name);
    // L'infobulle d'un parent suffit ; celle de l'image, masquée, ne se voit plus
    if (!img.parentElement.closest('[title]:not([title=""]), [data-original-title]')) {
      const title = document.createElementNS(icon.namespaceURI, 'title');
      title.textContent = name;
      icon.prepend(title);
    }
    return icon;
  }

  function scanTypes(root) {
    if (!enabled('employes')) return;
    root.querySelectorAll(NPC_TYPES).forEach(moveType);
  }

  // PNJ renommé : son type, écrit en petit et abrégé après le nom, passe en toutes lettres
  // sous le nom, à la place de la fonction (ou devant elle). L'original est masqué, pas supprimé.
  function moveType(sup) {
    const card = sup.closest('a.ds_game');
    const line = card.querySelector('.list-group-item-text');
    const m = /^\[(.+)\]$/.exec(sup.textContent.trim());
    if (!line || !m || line.querySelector('.krr-type')) return;
    const type = el('span', 'krr-type');
    type.textContent = '[' + fullType(m[1], card) + ']';
    line.prepend(type, ' ');
    sup.classList.add('krr-type-court');
  }

  // « Paysanne Eff. » -> « Paysanne Effarouchée ». Le site coupe après 12 lettres : l'image du PNJ
  // départage les noms qui commencent pareil. Si on ne trouve pas, on garde l'abréviation.
  function fullType(short, card) {
    if (!short.endsWith('.')) return short;
    const start = short.slice(0, -1);
    const image = card.querySelector('img.pull-left');
    const id = image && /\/2\/npc\/(\d+)\./.exec(image.src);
    const known = id && LONG_TYPES[id[1]];
    const names = (known ? [known] : Object.values(LONG_TYPES)).flatMap((n) => n.split('/'));
    const matches = names.filter((n) => n.startsWith(start));
    return matches.length === 1 ? matches[0] : short;
  }

  // Drapeaux déjà vus, et listes des postes demandées (numéro d'empire -> promesse)
  const rankedFlags = new WeakSet();
  const rankLists = {};

  // Icône du poste d'un joueur, à gauche de son drapeau. Le texte sous le nom est libre : le poste vient
  // de la liste des citoyens de son empire.
  function scanRanks() {
    document.querySelectorAll(PLAYER_CARD + ' > .mention img[src*="/2/world/f"]').forEach((flag) => {
      const m = FLAG_RE.exec(flag.src);
      if (!m || rankedFlags.has(flag)) return;
      rankedFlags.add(flag);
      attempt(() => addRank(flag, m[1]));
    });
  }

  async function addRank(flag, empire) {
    const name = flag.closest('a.ds_game').querySelector('.list-group-item-heading');
    const found = name && await findRank(squish(name.textContent), empire);
    const mention = flag.closest('.mention');
    if (!found || !mention || mention.querySelector('.krr-poste')) return;
    const icon = el('img', 'krr-poste');
    icon.src = rankImage(found[1], empire);
    icon.alt = icon.title = found[2];
    // Image absente du serveur : rien plutôt qu'une image cassée
    icon.addEventListener('error', () => icon.remove());
    mention.prepend(icon);
  }

  // [nom, numéro, titre], ou rien si ce joueur n'a pas de poste
  async function findRank(name, empire) {
    if (!enabled('postes')) return undefined;
    rankLists[empire] = rankLists[empire] || readRanks(empire);
    return (await rankLists[empire]).find((r) => r[0] === name);
  }

  function rankImage(rank, empire) {
    return '//img7.kraland.org/2/rank/' + rank + (EMPIRE_RANKS.has(rank) ? '_' + empire : '') + '.png';
  }

  // Postes d'un empire : [[nom, numéro, titre], …]
  async function readRanks(empire) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(RANKS_KEY) || '{}') || {}; } catch (_) {} // stockage bloqué ou abîmé
    const known = saved[empire];
    if (known && Math.abs(Date.now() - known.date) < RANKS_AGE && Array.isArray(known.postes)) return known.postes;
    try {
      const page = await readPage('/monde/citoyens/' + EMPIRES[empire - 1]);
      if (!page) return [];
      // Fonction : « 1008 » masqué, qui sert au tri, puis « Ministre de l'Information ». 1008 -> image 8, 2000 -> sans poste
      const codes = [...page.querySelectorAll('tr > td:nth-child(3) > .invisible')];
      if (!codes.length) return [];
      const ranks = codes.map((code) => {
        const cells = code.closest('tr').cells;
        return [squish(cells[0].textContent), Number(code.textContent) - 1000, squish(cells[2].textContent.replace(code.textContent, ''))];
      }).filter((r) => r[1] > 0 && r[1] < 1000);
      try {
        // Relu : une autre liste a pu être enregistrée entre-temps
        const all = JSON.parse(localStorage.getItem(RANKS_KEY) || '{}') || {};
        all[empire] = { date: Date.now(), postes: ranks };
        localStorage.setItem(RANKS_KEY, JSON.stringify(all));
      } catch (_) {} // stockage bloqué : relu à la page suivante
      return ranks;
    } catch (_) { return []; } // réseau indisponible
  }

  // ─── Dédicaces Paninaar ────────────────────────────────────────────────────────────────────────

  // Sur Paninaar, un personnage signe sa carte en lançant une tarte à la crème à son propriétaire. Le script y lit l'album,
  // sans rien demander au site, et Kraland montre une petite carte à côté du nom des personnages concernés.
  // { nom de la carte: { etat: 'due' ou 'wait', fin: '1 février', limite: date en ms } } ; une carte signée n'y est plus.
  let dedicaces = loadDedicaces();

  function loadDedicaces() {
    try {
      const saved = typeof GM_getValue === 'function' ? JSON.parse(GM_getValue(DEDICACES_KEY, '{}')) : null;
      return saved && typeof saved === 'object' ? saved : {};
    } catch (_) { return {}; } // stockage bloqué ou abîmé
  }

  // L'album et la fiche d'une carte se redessinent à chaque geste
  function startPaninaar() {
    let pending = false;
    const read = () => {
      pending = false;
      attempt(readPaninaar);
    };
    new MutationObserver(() => {
      if (pending) return;
      pending = true;
      setTimeout(read, 300);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'aria-pressed', 'open', 'hidden'] });
    read();
  }

  function readPaninaar() {
    const before = loadDedicaces();
    const after = { ...before };
    readWholeAlbum(after);
    readCard(after);
    if (JSON.stringify(after) !== JSON.stringify(before)) GM_setValue(DEDICACES_KEY, JSON.stringify(after));
  }

  const albumScreen = () => document.querySelector('[data-ecran="album"]:not([hidden])');
  const albumView = (album, name) => [...album.querySelectorAll('button[aria-pressed]')].find((b) => squish(b.textContent) === name);
  const isPressed = (view) => !!view && view.getAttribute('aria-pressed') === 'true';

  // L'album s'ouvre sur « Le livre », qui ne montre que huit cartes. À chaque ouverture, on passe une fois par « Toutes les
  // cartes », puis on revient au livre, à la même page. Tout se fait d'un coup : rien ne clignote.
  let albumRead = false;

  function readWholeAlbum(all) {
    const album = albumScreen();
    if (!album) albumRead = false;
    const whole = album && albumView(album, 'Toutes les cartes');
    if (!whole) return;
    if (albumRead || !isPressed(albumView(album, 'Le livre')) || document.querySelector('dialog[open]')) {
      readAlbum(all);
      return;
    }
    albumRead = true;
    whole.click();
    try {
      readAlbum(all);
    } finally {
      // Les boutons sont refaits à chaque vue
      const book = albumView(album, 'Le livre');
      if (book) book.click();
      // Le site met le bouton en évidence, comme après un vrai clic
      if (album.contains(document.activeElement)) document.activeElement.blur();
    }
  }

  // Grille « Toutes les cartes » : les miennes (.mini), signées ou non, et les cases vides. Le classement montre aussi
  // des cartes, mais celles des autres.
  function readAlbum(all) {
    const album = albumScreen();
    if (!album || !isPressed(albumView(album, 'Toutes les cartes'))) return;
    const unsigned = new Set();
    const others = new Set();
    album.querySelectorAll('.grille > .mini').forEach((card) => {
      const name = card.querySelector('.pied > b');
      if (name) (/dédicacée/i.test(card.getAttribute('aria-label') || '') ? others : unsigned).add(squish(name.textContent));
    });
    album.querySelectorAll('.grille > .vide > span').forEach((name) => others.add(squish(name.textContent)));
    // Un même personnage peut avoir deux cartes : il suffit qu'une ne soit pas signée
    others.forEach((name) => { if (!unsigned.has(name)) delete all[name]; });
    // Seules les cartes de personnages se signent, et la grille ne dit pas lesquelles : on s'en tient à la table
    unsigned.forEach((name) => {
      if (CARD_NUMBERS.has(name) && !isWaiting(all[name])) all[name] = { etat: 'due' };
    });
  }

  // Fiche d'une de mes cartes : elle seule dit si la dédicace est déjà demandée, et jusqu'à quand
  function readCard(all) {
    const sheet = document.querySelector('[data-fiche][open]');
    const block = sheet && sheet.querySelector('.dedicace');
    const name = squish((sheet && sheet.getAttribute('aria-label')) || '');
    if (!block || !name) return;
    const buttons = [...block.querySelectorAll('button')].map((b) => squish(b.textContent));
    if (buttons.includes('Annuler la dédicace')) {
      const m = /jusqu['’]au (\d{1,2})(?:er)? (\p{L}+)/u.exec(block.textContent);
      all[name] = { etat: 'wait', ...(m && MONTHS.includes(m[2]) ? { fin: m[1] + ' ' + m[2], limite: deadline(Number(m[1]), MONTHS.indexOf(m[2])) } : {}) };
    } else if (buttons.includes('Demander une dédicace')) {
      all[name] = { etat: 'due' };
    }
  }

  // Fin de ce jour-là. Paninaar ne donne pas l'année : un mois déjà loin derrière est celui de l'an prochain.
  function deadline(day, month) {
    const now = new Date();
    const end = new Date(now.getFullYear(), month, day + 1);
    if (now - end > 180 * 86400000) end.setFullYear(end.getFullYear() + 1);
    return end.getTime();
  }

  function isWaiting(one) {
    return !!one && one.etat === 'wait' && !(one.limite < Date.now());
  }

  // '' (rien à montrer), 'due' (à demander), ou 'wait' suivi de la date limite
  function dedicaceOf(number, name) {
    const key = nameKey(name);
    const card = Object.keys(dedicaces).find((c) => CARD_NUMBERS.get(c) === number)
      // Personnage recréé, ou carte plus récente que la table
      || Object.keys(dedicaces).find((c) => nameKey(c) === key);
    if (!card) return '';
    return isWaiting(dedicaces[card]) ? 'wait ' + (dedicaces[card].fin || '') : 'due';
  }

  // Paninaar et Kraland n'écrivent pas toujours pareil : « Logan Komikov » et « LoganKomikov »
  function nameKey(name) {
    return name.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  }

  function scanDedicaces() {
    if (!enabled('dedicaces')) return;
    document.querySelectorAll(CHARACTERS).forEach((card) => {
      const number = CHARACTER_RE.exec(card.className);
      const title = card.querySelector('h4');
      if (!number || !title) return;
      const old = title.querySelector('.krr-dedicace');
      const name = [...title.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      const state = name ? dedicaceOf(Number(number[1]), name.textContent) : '';
      if ((old ? old.dataset.krrDedicace : '') === state) return;
      if (old) old.remove();
      if (state) title.append(dedicaceMark(state));
    });
  }

  function dedicaceTitle(state) {
    const end = state.slice(5);
    return state === 'due' ? 'Dédicace Paninaar à demander' : 'Dédicace Paninaar demandée : tarte attendue' + (end ? ' jusqu\'au ' + end : '');
  }

  // Petite carte dorée (à demander), ou grise avec un sablier (tarte attendue). Un clic ouvre l'album, pas le personnage.
  function dedicaceMark(state) {
    const mark = el('span', 'krr-dedicace' + (state === 'due' ? '' : ' krr-attente'));
    mark.dataset.krrDedicace = state;
    mark.title = dedicaceTitle(state);
    mark.innerHTML = CARD_SVG;
    if (state !== 'due') mark.append(faIcon('hourglass-half'));
    mark.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.open(PANINAAR_ALBUM, '_blank', 'noopener');
    });
    return mark;
  }

  // Cadre en haut du Plateau : l'avatar de chaque joueur présent, dans l'ordre de la page. Un clic mène à sa carte.
  let presentBox = null;
  let presentKey = '';

  function presentPlayers() {
    return [...document.querySelectorAll(PLAYER_CARD + ' > .mention img[src*="/2/world/f"]')].map((flag) => {
      const card = flag.closest('a.ds_game');
      const name = card.querySelector('.list-group-item-heading');
      const avatar = card.querySelector('img.pull-left');
      const rank = card.querySelector('.krr-poste');
      const empire = /\/f(\d)\.png$/.exec(flag.src);
      const mark = card.querySelector('.krr-dedicace');
      return { card, mark: mark ? mark.dataset.krrDedicace : '', name: name ? squish(name.textContent) : '', avatar: avatar ? avatar.src : '', rank: rank ? rank.title : '', empire: empire ? Number(empire[1]) : 0 };
    }).filter((p) => p.name && p.avatar);
  }

  function groupOf(card) {
    return card.closest('.panel:has(> .panel-heading)');
  }

  function scanPresent() {
    if (!enabled('presents') || !BOARD_PAGE.test(location.pathname)) return;
    const players = presentPlayers();
    const group = players.length >= PRESENT_MIN ? groupOf(players[0].card) : null;
    if (!group) {
      if (presentBox) presentBox.remove();
      presentBox = null;
      return;
    }
    const npcs = document.querySelectorAll('td > a.ds_game:has(> .mention img[src*="/2/world/f"])').length - players.length;
    // Refait seulement si quelque chose a changé : cette fonction passe à chaque retouche de la page
    const key = JSON.stringify([npcs, players.map((p) => [p.name, p.avatar, p.rank, p.empire, p.mark])]);
    if (presentBox && presentBox.isConnected && presentKey === key) return;
    if (presentBox) presentBox.remove();
    presentKey = key;
    // Même structure que les cadres du site : titre avec son icône et son chevron, puis contenu
    presentBox = el('div', 'panel panel-default krr-presents');
    const heading = el('div', 'panel-heading');
    const title = el('h3', 'panel-title');
    title.append(el('i', 'fa fa-users'), ' Ici : ' + players.length + ' joueurs' + (npcs ? ', ' + npcs + ' PNJ' : ''));
    const list = el('div', 'panel-body');
    players.forEach((p, index) => {
      const button = el('button', 'krr-present');
      button.type = 'button';
      button.title = p.name + (p.rank ? ' — ' + p.rank : '');
      button.style.setProperty('--krr-empire', EMPIRE_COLORS[p.empire - 1] || 'transparent');
      const image = el('img', '');
      image.src = p.avatar;
      image.alt = p.name;
      button.append(image);
      if (p.mark) {
        button.append(el('span', 'krr-present-dedicace' + (p.mark === 'due' ? '' : ' krr-attente')));
        button.title += ' — ' + dedicaceTitle(p.mark);
      }
      button.addEventListener('click', () => showPlayer(p.name, index));
      list.append(button);
    });
    // Pas la classe « clickable » du site : son script replierait le cadre en même temps que le nôtre
    const fold = el('span', 'pull-right krr-presents-plier');
    const chevron = el('i', '');
    fold.append(chevron);
    const show = (closed) => {
      list.hidden = closed;
      fold.title = closed ? 'Déplier' : 'Replier';
      chevron.className = 'glyphicon glyphicon-chevron-' + (closed ? 'down' : 'up');
    };
    fold.addEventListener('click', () => {
      show(!list.hidden);
      saveFlag(PRESENT_CLOSED_KEY, list.hidden);
    });
    show(loadFlag(PRESENT_CLOSED_KEY));
    heading.append(title, ' ', fold);
    presentBox.append(heading, list);
    group.before(presentBox);
  }

  // Défile jusqu'à la carte du joueur et l'éclaire un instant ; groupe replié : jusqu'au titre du groupe.
  // La carte est recherchée au moment du clic, car le site recharge les groupes.
  function showPlayer(name, index) {
    const players = presentPlayers();
    const player = players[index] && players[index].name === name ? players[index] : players.find((p) => p.name === name);
    if (!player) return;
    const target = player.card.getClientRects().length ? player.card : groupOf(player.card);
    if (!target) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    target.classList.remove('krr-vise');
    void target.offsetWidth; // relance l'animation si on reclique
    target.classList.add('krr-vise');
    setTimeout(() => target.classList.remove('krr-vise'), 2500);
  }

  // ─── Carte de personnage ───────────────────────────────────────────────────────────────────────

  function scanCards(root) {
    root.querySelectorAll(CARD_AVATAR).forEach((avatar) => {
      const card = avatar.closest('.list-group');
      if (enabled('carte')) attempt(() => drawCard(avatar));
      // Sans la carte redessinée, les boutons et la roue dentée vont sur celle du site
      else attempt(() => addPageButtons(card));
      attempt(() => addGear(card));
    });
  }

  // Bannière au drapeau, avatar, nom, fonction, argent et classes en haut, puis une section par
  // bloc du site. Ses boutons sont déplacés tels quels : clics et infobulles sont conservés.
  // S'il manque un bloc essentiel, la carte du site reste comme elle est.
  function drawCard(avatar) {
    const card = avatar.closest('.list-group');
    const header = card && card.querySelector(':scope > .list-group-item.active');
    const panel = card && card.querySelector(':scope > .panel-body');
    if (!header || !panel || card.classList.contains('krr-carte')) return;
    const top = [...panel.children].find((block) => block.contains(avatar));
    const force = panel.querySelector('a.alert121');
    const clock = panel.querySelector('.c100');
    const nameNode = cardNameNode(header);
    if (!top || !force || !clock || !nameNode) return;

    const job = top.querySelector('a.alert106');
    const coins = top.querySelector('.fa-coins');
    const star = top.querySelector('a.alert107');
    const classes = top.querySelector('a.alert101')?.parentElement;
    const name = el('span', 'krr-carte-nom');
    name.textContent = nameNode.textContent.trim();
    const named = WRONG_NAMES.includes(name.textContent) ? fixName(name, avatar) : null;
    nameNode.replaceWith(name);
    if (job) completeJob(job);
    header.prepend(avatar);
    name.after(...[job, coins && coins.parentElement, classes].filter(Boolean));
    if (classes) {
      classes.classList.add('krr-carte-classes');
      attempt(() => addLevels(classes));
    }
    // L'étoile n'est pas une classe : elle passe dans le coin, en face de la croix
    if (star) header.prepend(star);

    header.classList.add('krr-carte-entete');
    top.classList.add('krr-carte-reste');
    force.parentElement.classList.add('krr-carte-caracs');
    clock.closest('.row').classList.add('krr-carte-etat');
    const actions = panel.lastElementChild;
    if (actions.matches('.t:not(.row)')) actions.classList.add('krr-carte-actions');
    // Le centre de l'horloge doit être opaque : il prend la couleur du panneau, donc du thème
    card.style.setProperty('--krr-carte-fond', getComputedStyle(panel).backgroundColor);
    card.classList.add('krr-carte');
    attempt(() => addPageButtons(card));
    attempt(() => addGauges(card));
    if (job) attempt(() => addCardRank(job, name, named));
  }

  // Niveau de chaque vocation, lu dans son infobulle (« Artiste 6 ») : six segments sous l'icône, remplis jusqu'au niveau
  function addLevels(classes) {
    for (const button of classes.querySelectorAll(':scope > a')) {
      const m = /\s([1-6])$/.exec((button.dataset.originalTitle || button.title).trim());
      if (!m) continue;
      const level = el('span', 'krr-niveau');
      level.style.setProperty('--krr-niveau', m[1]);
      level.setAttribute('role', 'img');
      level.setAttribute('aria-label', 'niveau ' + m[1] + ' sur 6');
      button.append(level);
    }
  }

  // Ton poste : son icône à la place du petit drapeau, que la bannière montre déjà. Le drapeau est seulement masqué,
  // une fois l'icône chargée : la bannière en dépend, et il reste si tu n'as pas de poste.
  async function addCardRank(job, name, named) {
    const flag = job.querySelector('img[src*="/2/world/f"]');
    const m = flag && FLAG_RE.exec(flag.src);
    if (!m) return;
    await named; // pages où le site n'écrit pas le nom
    const found = await findRank(squish(name.textContent), m[1]);
    if (!found) return;
    const icon = el('img', 'krr-carte-poste');
    icon.alt = '';
    icon.addEventListener('load', () => flag.before(icon));
    icon.src = rankImage(found[1], m[1]);
  }

  // Sous l'horloge, la faim ; sous les PV, PM et PP, la charge. Leur place est gardée dès le départ,
  // pour que les boutons du dessous ne bougent pas quand les réponses du site arrivent.
  async function addGauges(card) {
    if (!enabled('jauges')) return;
    const state = card.querySelector('.krr-carte-etat');
    const [food, load] = [el('div', 'krr-jauge krr-faim'), el('div', 'krr-jauge krr-poids')];
    state.append(food, load);
    const drawn = await Promise.all([fillFood(card, food), fillLoad(load)]);
    if (!drawn.includes(true)) [food, load].forEach((box) => box.remove());
  }

  // Icône, « valeur / maximum » et trait, tous de la même couleur
  function fillGauge(box, icon, value, max, ratio, level) {
    const [, count] = statParts('', value, max, 0);
    box.classList.add('krr-jauge-' + level);
    box.append(el('i', 'fa fa-' + icon), count, statLine(ratio, level));
  }

  // Le site ne donne la charge que sur la page Matériel : ailleurs, on lit cette page sans l'ouvrir
  async function fillLoad(box) {
    const page = ITEMS_PAGE.test(location.pathname) ? document : await readPage(LOAD_PAGE);
    if (!page) return false;
    const load = [...page.querySelectorAll(LOAD_BOX)].map((well) => readLoad(well.querySelector('.krr-stat-origine') || well)).find(Boolean);
    if (!load) { console.warn('Kralifting : charge introuvable sur la page Matériel'); return false; }
    const over = load.ratio > 1;
    fillGauge(box, 'weight-hanging', load.value, load.max, Math.min(1, load.ratio), loadLevel(load.ratio));
    box.classList.toggle('krr-surcharge', over);
    box.title = 'Charge : ' + load.value + ' / ' + load.max + (over ? ' (surcharge)' : '');
    return true;
  }

  // Faim : les heures de CT déjà gagnées en mangeant depuis le dernier sommeil.
  // Le site ne donne que ce qu'il reste à gagner, dans la fenêtre du bouton Dormir : on la lit sans l'ouvrir.
  // Si sa phrase n'est pas comprise, pas de barre.
  async function fillFood(card, box) {
    const type = card.querySelector('a.alert102');
    const gourmand = !!type && /^Gourmand(?!\p{L})/u.test(type.dataset.originalTitle || type.title);
    const page = await readWindow(SLEEP_WINDOW);
    if (!page) return false;
    const left = foodLeft(page);
    if (left === null) { console.warn('Kralifting : faim introuvable dans la fenêtre « Dormir »'); return false; }
    const max = Math.max((gourmand ? FOOD_MAX_GOURMAND : FOOD_MAX) * 60, left);
    const eaten = max - left;
    const hours = (minutes) => Math.floor(minutes / 60) + (minutes % 60 ? ':' + String(minutes % 60).padStart(2, '0') : '');
    // Vert rassasié, rouge à jeun, orange entre les deux : l'icône et le trait
    const level = eaten === 0 ? 'danger' : left === 0 ? 'success' : 'warning';
    box.title = 'Faim : ' + hours(eaten) + ' / ' + hours(max) + ' h. ' + (left ? 'Vous pouvez encore gagner ' + hours(left) + ' h de CT en mangeant avant de dormir' : 'Vous ne pouvez plus gagner de CT en mangeant avant de dormir');
    fillGauge(box, 'drumstick-bite', hours(eaten), hours(max) + ' h', eaten / max, level);
    return true;
  }

  // « Limite : vous ne pouvez plus gagner du CT en mangeant avant de dormir. » -> 0.
  // « Attention ! vous pouvez encore gagner 05:00 en mangeant avant de dormir. » -> la durée, en minutes.
  function foodLeft(page) {
    const text = [...page.querySelectorAll('.alert')].map((n) => squish(n.textContent)).find((t) => /gagner.*en mangeant/i.test(t));
    if (!text) return null;
    if (/ne pouvez plus/i.test(text)) return 0;
    const m = /(\d+)(?:\s*[:h]\s*(\d{2}))?/.exec(text);
    return m ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
  }

  // Contenu d'une fenêtre du site, demandé comme lui, sans l'ouvrir
  async function readWindow(re) {
    const m = [...document.scripts].map((s) => re.exec(s.textContent)).find(Boolean);
    return m ? readPage('/ajx/' + m[1] + '-' + Date.now() + '/' + m[2]) : null;
  }

  // Page du site, lue sans l'ouvrir. Toujours à l'adresse complète et sur l'hôte affiché : la balise <base> peut en
  // désigner un autre, et certaines extensions (Firefox surtout) refusent une adresse relative.
  async function readPage(path) {
    try {
      const response = await fetch(new URL(path, location.origin).href, { credentials: 'same-origin' });
      if (!response.ok) throw new Error('réponse ' + response.status);
      return new DOMParser().parseFromString(await response.text(), 'text/html');
    } catch (err) {
      console.warn('Kralifting : page non lue, ' + path, err);
      return null;
    }
  }

  // Le nom, écrit directement dans l'en-tête de la carte du site
  function cardNameNode(header) {
    return [...header.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
  }

  // Sur les pages Employés et Personnage, le site écrit leur titre à la place du nom, qui n'est nulle part dans la page.
  // On le lit donc à chaque fois sur une autre page « Jouer » : il est juste quel que soit le personnage.
  // En attendant la réponse, on affiche le dernier nom lu avec ce même avatar.
  async function fixName(label, avatar) {
    const image = avatar.querySelector('img');
    const src = image ? image.src : '';
    try {
      const saved = JSON.parse(localStorage.getItem(NAME_KEY) || '{}');
      if (src && saved.avatar === src && saved.nom) label.textContent = saved.nom;
    } catch (_) {} // stockage bloqué : tant pis
    try {
      const page = await readPage(NAME_PAGE);
      if (!page) return;
      const link = page.querySelector(CARD_AVATAR);
      const header = link && link.closest('.list-group').querySelector(':scope > .list-group-item.active');
      const node = header && cardNameNode(header);
      const name = node ? node.textContent.trim() : '';
      if (!name || WRONG_NAMES.includes(name)) return;
      label.textContent = name;
      localStorage.setItem(NAME_KEY, JSON.stringify({ nom: name, avatar: src }));
    } catch (_) {} // réseau ou stockage indisponible : on garde ce qui est affiché
  }

  // Menu « Jouer » : ses pages, sauf celle où l'on est, passent en boutons sous la carte, dans l'ordre du menu
  // (Plateau d'abord).
  function addPageButtons(card) {
    if (!enabled('boutons')) return;
    const column = card.parentElement;
    const board = document.querySelector(PLAY_MENU);
    if (!board || column.querySelector(':scope > .krr-pages')) return;
    const menu = board.closest('.dropdown-menu');
    // Pas de balise <nav> : le site les place toutes en bas de leur bloc
    const nav = el('div', 'krr-pages');
    nav.setAttribute('role', 'navigation');
    nav.setAttribute('aria-label', 'Pages « Jouer »');
    const background = cardBackground(card);
    nav.style.setProperty('--krr-pages-fond', background);
    // /jouer tout court affiche le Plateau. Une page peut aussi avoir une suite : /jouer/plateau/200002-8647-…
    const here = (/^\/jouer\/?$/.test(location.pathname) ? board.pathname : location.pathname) + '/';
    menu.querySelectorAll('a[href]').forEach((link) => {
      if (here.startsWith(link.pathname + '/')) return;
      const [icon, color] = PAGE_ICONS[link.pathname.split('/').pop()] || ['link', '#999'];
      const btn = el('a', 'krr-page');
      btn.href = link.href;
      btn.style.setProperty('--krr-page-couleur', color);
      btn.append(el('i', 'fa fa-' + icon), link.textContent.trim());
      nav.append(btn);
    });
    card.after(nav);
    // Carte fermée : le bouton du site qui la rouvre (trois traits) devient « Fiche », comme les autres. Son clic reste.
    const reopen = column.querySelector(':scope > .mini-submenu:not(.krr-page)');
    if (!reopen) return;
    reopen.classList.add('krr-page');
    reopen.setAttribute('role', 'button');
    reopen.style.setProperty('--krr-pages-fond', background);
    reopen.style.setProperty('--krr-page-couleur', '#4fc3b0');
    reopen.append(el('i', 'fa fa-id-card'), 'Fiche');
  }

  // « Jouer » mène droit au Plateau, sans menu déroulant, sur tout le site (forum, règles… compris)
  function directPlay() {
    if (!enabled('boutons')) return;
    const board = document.querySelector(PLAY_MENU);
    if (!board) return;
    const play = board.closest('.dropdown-menu').parentElement.querySelector(':scope > a');
    play.href = board.href;
    play.removeAttribute('data-toggle');
    play.removeAttribute('aria-expanded');
    play.parentElement.classList.add('krr-jouer');
  }

  // Couleur des panneaux du site, donc du thème. Une fois la carte redessinée, son panneau est transparent : elle l'a gardée.
  function cardBackground(card) {
    const panel = card.querySelector(':scope > .panel-body');
    return card.style.getPropertyValue('--krr-carte-fond') || (panel ? getComputedStyle(panel).backgroundColor : '');
  }

  // « Ministre Informat... » -> le nom entier, que le site donne dans l'infobulle
  function completeJob(job) {
    const full = job.dataset.originalTitle || job.title;
    const node = [...job.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().endsWith('...'));
    if (full && node) node.textContent = ' ' + full;
  }

  // ─── Options ───────────────────────────────────────────────────────────────────────────────────

  // Une option est active si ni elle ni celle dont elle dépend n'est coupée
  function enabled(key) {
    const parent = optionParents.get(key);
    return !optionsOff.has(key) && (!parent || enabled(parent));
  }

  function loadOptionsOff() {
    try {
      const saved = JSON.parse((typeof GM_getValue === 'function' ? GM_getValue(OPTIONS_OFF_KEY, '') : localStorage.getItem(OPTIONS_OFF_KEY)) || '[]');
      return new Set(Array.isArray(saved) ? saved : []);
    } catch (_) {
      return new Set(); // stockage bloqué ou abîmé : tout est actif
    }
  }

  function saveOptionsOff(off) {
    const value = JSON.stringify([...off]);
    if (typeof GM_setValue === 'function') GM_setValue(OPTIONS_OFF_KEY, value);
    else localStorage.setItem(OPTIONS_OFF_KEY, value);
  }

  // Roue dentée en haut de la carte de personnage, à côté de la croix qui la ferme
  function addGear(card) {
    const header = card.querySelector(':scope > .list-group-item.active');
    if (!header || header.querySelector(':scope > .krr-roue')) return;
    const gear = el('button', 'krr-roue');
    gear.type = 'button';
    gear.title = 'Options de Kralifting';
    gear.setAttribute('aria-label', gear.title);
    gear.append(faIcon('cog'));
    gear.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openOptions(cardBackground(card));
    });
    const close = header.querySelector(':scope > #slide-submenu');
    if (close) close.after(gear);
    else header.append(gear);
  }

  // Rien n'est enregistré avant « Appliquer ». <dialog> gère la touche Échap et le clavier.
  function openOptions(background) {
    const dialog = el('dialog', 'krr-options');
    dialog.setAttribute('aria-label', 'Options de Kralifting');
    dialog.style.setProperty('--krr-options-fond', background);
    const title = el('h3', '');
    title.append(faIcon('cog'), ' Options de Kralifting');
    const close = el('button', 'krr-options-fermer');
    close.type = 'button';
    close.title = 'Fermer';
    close.setAttribute('aria-label', close.title);
    close.append(faIcon('times'));
    const head = el('div', 'krr-options-titre');
    head.append(title, close);

    const off = loadOptionsOff(); // relu : un autre onglet a pu le changer
    const boxes = new Map();
    const list = el('div', 'krr-options-liste');
    for (const [group, options] of Object.entries(OPTIONS)) {
      const section = el('fieldset', '');
      const legend = el('legend', '');
      legend.textContent = group;
      section.append(legend);
      for (const [key, name, note, parent] of options) {
        const line = el('label', 'krr-option' + (parent ? ' krr-option-liee' : ''));
        const box = el('input', '');
        box.type = 'checkbox';
        box.setAttribute('role', 'switch');
        box.name = key;
        box.checked = !off.has(key);
        const text = el('span', '');
        const label = el('b', '');
        label.textContent = name;
        const small = el('small', '');
        small.textContent = note;
        text.append(label, small);
        line.append(text, box);
        section.append(line);
        boxes.set(key, box);
      }
      list.append(section);
    }

    const all = button('krr-options-tout', 'btn-sm');
    all.textContent = 'Tout activer';
    const apply = button('krr-options-appliquer', 'btn-sm');
    apply.classList.replace('btn-default', 'btn-primary');
    apply.textContent = 'Appliquer';
    const foot = el('div', 'krr-options-bas');
    foot.append(all, apply);

    const update = () => {
      for (const [key, box] of boxes) {
        const parent = boxes.get(optionParents.get(key));
        box.disabled = !!parent && !parent.checked;
      }
      all.disabled = [...boxes.values()].every((box) => box.checked);
      // Rien à faire si ces choix sont déjà enregistrés, et déjà ceux de la page
      apply.disabled = [off, optionsOff].every((set) => [...boxes].every(([key, box]) => box.checked === !set.has(key)));
    };
    list.addEventListener('change', update);
    all.addEventListener('click', () => {
      boxes.forEach((box) => { box.checked = true; });
      update();
    });
    apply.addEventListener('click', () => {
      // Relu : un autre onglet a pu enregistrer entre-temps. On n'y change que ce qui a bougé dans cette fenêtre.
      const latest = loadOptionsOff();
      for (const [key, box] of boxes) {
        if (box.checked === !off.has(key)) continue;
        if (box.checked) latest.delete(key);
        else latest.add(key);
      }
      try {
        saveOptionsOff(latest);
      } catch (_) {
        apply.textContent = 'Enregistrement bloqué par le navigateur';
        return;
      }
      location.assign(optionsPage());
    });
    close.addEventListener('click', () => dialog.close());
    // Clic à côté de la fenêtre : la cible est alors le dialogue lui-même
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => dialog.remove());

    dialog.append(head, list, foot);
    document.body.append(dialog);
    update();
    dialog.showModal();
  }

  // Page à ouvrir pour appliquer. Jamais location.reload(), qui pourrait renvoyer un formulaire, ni l'adresse complète,
  // dont la suite (/jouer/plateau/200002-…) pourrait refaire une action : seulement /jouer/<page>.
  function optionsPage() {
    const m = /^\/jouer(\/[a-z]+)?(?=\/|$)/.exec(location.pathname);
    return m ? m[0] : '/jouer/plateau';
  }

  // ─── Images mortes ─────────────────────────────────────────────────────────────────────────────

  // Un objet personnalisé dont l'image n'existe plus reprend l'icône de base de son type.
  function watchImages() {
    // L'événement « error » ne remonte pas : on l'écoute en descendant
    document.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement) restoreImage(e.target); }, true);
    scanImages();
  }

  // Images déjà en échec avant le démarrage du script, ou avant leur ajout à la page
  function scanImages() {
    document.querySelectorAll(ITEM_IMAGES).forEach(restoreImage);
  }

  function restoreImage(img) {
    // Une image encore en chargement n'est pas morte, même si son adresse précédente a échoué
    if (!img.complete || img.naturalWidth || !img.matches(ITEM_IMAGES)) return;
    const type = img.alt.trim() || squish((img.parentElement.querySelector(':scope > h4')?.textContent || '').split(/[«(]/)[0]);
    // Les clefs portent le nom de leur bâtiment (« Clef Villa ») et ont toutes l'icône du type « Clef »
    const id = itemIcons().get(type) || (type.startsWith('Clef ') && itemIcons().get('Clef'));
    if (!id) return;
    const icon = '//img7.kraland.org/2/mat/' + id.slice(0, 2) + '/' + id + '.gif';
    // Une icône de base qui échoue n'est pas retentée : pas de boucle
    if (!img.src.endsWith(icon)) img.src = icon;
  }

  let itemIconMap;
  function itemIcons() {
    itemIconMap ||= new Map(ITEM_ICONS.split(/\||\n\s*/).filter(Boolean).map((entry) => [entry.slice(5), entry.slice(0, 4)]));
    return itemIconMap;
  }

  // ─── Matériel ──────────────────────────────────────────────────────────────────────────────────

  // Les guillemets d'un nom ne restent jamais seuls en bout de ligne
  function bindQuotes(name) {
    for (const node of name.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.textContent.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»');
      if (text !== node.textContent) node.textContent = text;
    }
  }

  // Page Matériel : chaque colonne devient une seule carte, avec un objet par ligne. Tout est fait en CSS
  // sur les éléments du site ; ici, on pose seulement les classes et on retouche les espaces des noms.
  function scanItems() {
    if (!enabled('materiel')) return;
    if (!ITEMS_PAGE.test(location.pathname)) return;
    document.querySelectorAll(LOAD).forEach(showLoad);
    document.querySelectorAll(ITEMS).forEach((item) => {
      const name = item.querySelector(':scope > h4');
      if (!name) return;
      const board = item.closest('.dashboard');
      if (!board.classList.contains('krr-materiel')) {
        // La colonne prend la couleur des panneaux, donc du thème
        board.style.setProperty('--krr-materiel-fond', getComputedStyle(item.closest('.panel')).backgroundColor);
        board.classList.add('krr-materiel');
      }
      bindQuotes(name);
      const note = item.querySelector(':scope > p');
      if (note && note.textContent.trim()) item.classList.add('krr-ligne-note');
      item.classList.add('krr-ligne');
    });
  }

  // ─── Bâtiment ──────────────────────────────────────────────────────────────────────────────────

  // Le type du bâtiment passe en titre du cadre, à la place de « Bâtiment » ; dessous, son nom seul.
  // Un bâtiment sans nom personnalisé (« Hôtel de Ville ») reste comme il est.
  function scanBuildings() {
    document.querySelectorAll(BUILDINGS).forEach((panel) => {
      const card = panel.querySelector(':scope > .panel-body > a.ds_game');
      const label = card && card.querySelector('h4');
      const heading = panel.querySelector(':scope > .panel-heading > .panel-title');
      const title = heading && [...heading.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      if (!label || !title) return;
      panel.classList.add('krr-batiment');
      const shown = squish(label.textContent);
      const m = BUILDING_RE.exec(shown);
      if (!m) return;
      title.textContent = ' ' + m[1];
      label.textContent = m[2];
      if (CUT_RE.test(m[2])) completeBuilding(card, label, shown, m[1], m[2].replace(CUT_RE, ''));
    });
  }

  // Nom coupé : l'entier n'est que dans la fenêtre ouverte par le bouton PdB. On la lit sans l'ouvrir,
  // à l'adresse que le site utilise. En attendant, on affiche le nom trouvé la dernière fois.
  async function completeBuilding(card, label, shown, type, start) {
    const show = (name) => {
      label.textContent = name;
      card.dataset.originalTitle = type + ' « ' + name + ' »';
    };
    const key = shown + squish(card.querySelector('p')?.textContent || '');
    try {
      const saved = JSON.parse(localStorage.getItem(BUILDING_KEY) || '{}');
      if (saved.batiment === key && saved.nom) show(saved.nom);
    } catch (_) {} // stockage bloqué : tant pis
    try {
      const page = await readWindow(BUILDING_WINDOW);
      if (!page) return;
      const full = BUILDING_RE.exec(squish(page.querySelector('h3')?.textContent || ''));
      if (!full || !full[2].startsWith(start)) return;
      show(full[2]);
      localStorage.setItem(BUILDING_KEY, JSON.stringify({ batiment: key, nom: full[2] }));
    } catch (_) {} // réseau ou stockage indisponible : on garde ce qui est affiché
  }

  // ─── Installations ─────────────────────────────────────────────────────────────────────────────

  // Cadenas, caméra… : seulement les images, côte à côte. Ce sont toujours les boutons du site, avec leur clic
  // et leur infobulle (le nom). Seuls les tableaux et les sculptures gardent leur ligne, sans la charge.
  // Tout est recalculé à chaque passage : si le site change le contenu du cadre, rien de périmé ne reste.
  function scanInstalls() {
    if (!enabled('installations')) return;
    document.querySelectorAll(INSTALLS).forEach((body) => {
      let found = false;
      body.querySelectorAll(':scope > a.ds_game').forEach((item) => {
        const name = squish(item.querySelector(':scope > h4')?.textContent || '');
        const art = ART_RE.test(name);
        const small = !!name && !!item.querySelector(':scope > img') && !art;
        item.classList.toggle('krr-oeuvre', art);
        if (art) bindQuotes(item.querySelector(':scope > h4'));
        item.classList.toggle('krr-installation', small);
        if (!small) return;
        found = true;
        // Objet nommé (« Mobilier « Le Divan » ») : le site ne met que son type dans l'infobulle
        if (item.dataset.originalTitle) {
          if (item.dataset.originalTitle !== name) item.dataset.originalTitle = name;
        } else if (item.title !== name) item.title = name;
      });
      body.classList.toggle('krr-installations', found);
    });
  }

  // ─── Commerce ──────────────────────────────────────────────────────────────────────────────────

  // Un article par ligne, sous des catégories repliables. Les lignes restent celles du site,
  // avec leur clic et leur infobulle.
  function scanShops() {
    if (!enabled('commerces')) return;
    document.querySelectorAll(SHOPS).forEach((shop) => {
      const rows = shop.querySelectorAll(SHOP_ROWS);
      if (!rows.length) return;
      shop.classList.add('krr-commerce');
      // Le prix prend la couleur des noms, donc du thème
      const name = shop.querySelector('a.list-group-item > h4');
      if (name) shop.style.setProperty('--krr-commerce-texte', getComputedStyle(name).color);
      rows.forEach((row) => (row.matches('a') ? drawArticle(row) : drawAisle(row)));
      placeShopHeader(shop);
      foldAisles(shop);
    });
  }

  // Titres des colonnes, au-dessus de la première catégorie. Leur sens vient des règles du site (« Commerce »).
  // Sans catégorie ni stock, pas de titres ; si le site en ajoute ensuite, les titres se remettent au-dessus.
  function placeShopHeader(shop) {
    const first = shop.querySelector(':scope > .krr-rayon') || shop.querySelector(':scope > .krr-article:has(> .krr-stock)');
    if (!first) return;
    const header = shop.querySelector(':scope > .krr-entete') || shopHeader();
    if (header.nextElementSibling !== first) first.before(header);
  }

  function shopHeader() {
    const header = el('div', 'krr-entete');
    for (const [text, title] of [
      ['Stock', 'Quantité en stock / stock maximum'],
      ['Achat/Vente', 'Ce que tu paies pour acheter / ce que le commerce te donne si tu vends'],
      ['Moy.', 'Prix moyens dans le cybermonde, à l’achat / à la vente'],
    ]) {
      const label = el('span');
      label.textContent = text;
      label.title = title;
      header.append(label);
    }
    return header;
  }

  function drawArticle(row) {
    row.classList.add('krr-article');
    const name = row.querySelector(':scope > h4');
    if (!name) return;
    const m = STOCK_RE.exec(name.textContent);
    const last = name.lastChild;
    if (m && last.nodeType === Node.TEXT_NODE && STOCK_RE.test(last.textContent)) {
      last.textContent = last.textContent.replace(STOCK_RE, '');
      const stock = el('span', 'krr-stock' + (Number(m[1]) === 0 ? ' krr-stock-zero' : ''));
      stock.textContent = m[1] + ' / ' + m[2];
      name.after(' ', stock);
      // Part du stock, dessinée en fond de l'étiquette
      stock.style.setProperty('--krr-stock', (Number(m[2]) ? Math.min(100, Math.round(100 * m[1] / m[2])) : 0) + '%');
    }
    // Le petit carré + ou − passe à côté du nom ; dessous, il ne reste que le nom personnalisé
    const note = row.querySelector(':scope > p');
    if (!note) return;
    const sign = note.querySelector(':scope > i');
    if (sign) name.append(' ', sign);
    if (note.textContent.trim()) row.classList.add('krr-article-note');
  }

  function drawAisle(row) {
    row.dataset.krrRayon = squish(row.textContent);
    row.classList.add('krr-rayon');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.append(el('span', 'krr-rayon-nombre'), el('i', 'fa fa-chevron-up'));
    const toggle = () => {
      const closed = new Set(loadClosedAisles());
      if (!closed.delete(row.dataset.krrRayon)) closed.add(row.dataset.krrRayon);
      try { localStorage.setItem(CLOSED_AISLES_KEY, JSON.stringify([...closed])); } catch (_) {} // stockage bloqué : tant pis
      foldAisles(row.parentElement, closed);
    };
    row.addEventListener('click', toggle);
    row.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      toggle();
    });
  }

  // Masque les articles des catégories fermées, et compte ceux de chacune
  function foldAisles(shop, closed = new Set(loadClosedAisles())) {
    let aisle = null;
    let count = 0;
    for (const row of shop.children) {
      if (row.matches('.krr-rayon')) {
        aisle = row;
        count = 0;
        row.setAttribute('aria-expanded', String(!closed.has(row.dataset.krrRayon)));
      } else if (row.matches('.krr-article')) {
        row.classList.toggle('krr-article-cache', !!aisle && closed.has(aisle.dataset.krrRayon));
        count += 1;
      }
      if (aisle) aisle.querySelector('.krr-rayon-nombre').textContent = '(' + count + ')';
    }
  }

  function loadClosedAisles() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLOSED_AISLES_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (_) {
      return [];
    }
  }

  // ─── Fenêtre d'un personnage ───────────────────────────────────────────────────────────────────

  // Personnage dont la description est ouverte : elle le reste quand on change d'onglet, ce qui recharge la fenêtre
  let openSheet = null;
  // Ce qu'il faut pour remplir une fenêtre déjà mise en forme : titre -> { id, hp, info, name, shown }
  const sheets = new WeakMap();

  function scanSheets() {
    if (!enabled('fiches')) return;
    // Fenêtre fermée : le site la retire de la page. À la prochaine, la description repart fermée.
    if (!document.getElementById('ajax-order')) openSheet = null;
    document.querySelectorAll(SHEETS).forEach(drawSheet);
    document.querySelectorAll('#ajax-order .krr-fiche').forEach(fillSheet);
  }

  // Avatar, nom, statut, empire et vie, puis la description, ouverte d'un clic. L'image et les liens du site sont gardés.
  function drawSheet(title) {
    const nameNode = [...title.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()).pop();
    if (!nameNode) return;
    const id = sheetId(title);
    const side = title.querySelector(':scope > .pull-right');
    const links = side.querySelector(':scope > .mini') || el('div', 'mini');
    const isPlayer = !!links.querySelector('a[href*="communaute/membres/"]');
    title.classList.add('krr-fiche', isPlayer ? 'krr-fiche-joueur' : 'krr-fiche-pnj');
    links.classList.add('krr-fiche-liens');
    links.prepend(title.querySelector(':scope > a.btn'));
    title.append(links);

    const hp = SHEET_HP_RE.exec(nameNode.textContent);
    const info = el('div', 'krr-fiche-infos');
    const name = el('div', 'krr-fiche-nom');
    nameNode.textContent = squish(nameNode.textContent.replace(SHEET_HP_RE, ''));
    name.append(nameNode);
    info.append(name);
    title.append(info);
    sheets.set(title, { id, hp, info, name, shown: null });
    foldDescription(title, id);
  }

  // La carte du Plateau a ce qui manque à la fenêtre : « alert3 » suivi du numéro du personnage. Elle peut arriver ou
  // changer après l'ouverture (groupe rechargé, icône du poste) : on ne refait cette partie que si elle a changé.
  function fillSheet(title) {
    const sheet = sheets.get(title);
    if (!sheet) return;
    const { id, hp, info, name } = sheet;
    const card = id && document.querySelector('td > a.ds_game.alert3' + id);
    if (!card && sheet.shown !== null) return;
    const badges = card ? [...card.querySelectorAll('h4 > button.xmini, h4 > .krr-employe')] : [];
    const line = card && card.querySelector('.list-group-item-text');
    const status = line ? squish(line.textContent) : '';
    const images = card ? [...card.querySelectorAll('.mention img')].map((img) => img.src) : [];
    const mark = card && card.querySelector('.krr-dedicace');
    const key = JSON.stringify([badges.map((b) => b.className), status, images, mark && mark.dataset.krrDedicace]);
    if (sheet.shown === key) return;
    sheet.shown = key;
    name.querySelectorAll('span').forEach((badge) => badge.remove());
    info.querySelectorAll(':scope > :not(.krr-fiche-nom)').forEach((part) => part.remove());
    for (const badge of badges) {
      const copy = el('span', badge.className);
      copy.textContent = badge.textContent;
      name.append(' ', copy);
    }
    if (mark) name.append(dedicaceMark(mark.dataset.krrDedicace));
    if (status) {
      const text = el('div', 'krr-fiche-statut');
      text.textContent = status;
      info.append(text);
    }
    const state = sheetState(card, hp);
    if (state.children.length) info.append(state);
  }

  // Numéro du personnage : choisi dans le menu de la fenêtre, sinon dans le formulaire
  function sheetId(title) {
    const form = title.closest('form') || title.parentElement;
    const field = form.querySelector('select[name="top"]') || form.querySelector('input[name="n[102]"]');
    return field && /^\d+$/.test(field.value) ? field.value : null;
  }

  // Poste et drapeau, puis la vie : en chiffres si le site les donne, sinon son niveau
  function sheetState(card, hp) {
    const state = el('div', 'krr-fiche-etat');
    const post = card && card.querySelector('.krr-poste');
    const flag = card && card.querySelector('.mention img[src*="/2/world/f"]');
    const life = card && card.querySelector(LIFE);
    if (post) state.append(post.cloneNode());
    if (flag) {
      const box = el('span', 'krr-fiche-drapeau');
      box.append(flag.cloneNode());
      state.append(box);
    }
    if (hp && Number(hp[2])) {
      const box = el('span', 'krr-fiche-pv');
      box.append(...statParts('PV', hp[1], hp[2], Math.min(1, hp[1] / hp[2])));
      state.append(box);
    } else if (life) {
      const box = el('span', 'krr-fiche-vie');
      box.append(life.cloneNode());
      state.append(box);
    }
    return state;
  }

  // Le site met la description dans un bloc, entre le nom et les onglets
  function foldDescription(title, id) {
    let text = title.nextElementSibling;
    while (text && text.matches('p:empty')) text = text.nextElementSibling;
    if (!text || !text.matches('div:not(.panel)')) return;
    text.classList.add('krr-fiche-texte');
    if (!hasContent(text)) {
      text.hidden = true;
      return;
    }
    const button = el('button', 'krr-fiche-lire');
    const chevron = faIcon('chevron-down');
    button.type = 'button'; // sinon, il enverrait le formulaire de la fenêtre
    button.append(faIcon('book-open'), 'Description', chevron);
    const show = (open) => {
      text.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      chevron.className = 'fa fa-chevron-' + (open ? 'up' : 'down');
      if (open) fixColors(text);
    };
    button.addEventListener('click', () => {
      openSheet = text.hidden ? id : null;
      show(text.hidden);
    });
    title.after(button);
    show(!!id && openSheet === id);
  }

  // Couleurs choisies par les joueurs, illisibles sur ce fond (bleu foncé en thème sombre…) : même teinte, mélangée à du
  // blanc ou du noir jusqu'à un contraste de 4,5. Un texte qui a son propre fond garde sa couleur.
  function fixColors(box) {
    const back = pageBackground(box.closest('.modal-content') || document.body);
    const target = luminance(back) < 0.18 ? 255 : 0;
    for (const node of box.querySelectorAll('*')) {
      const color = (getComputedStyle(node).color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      if (color.length < 3 || contrast(color, back) >= 4.5 || ownBackground(node, box)) continue;
      let fixed = color;
      for (let part = 0.1; part <= 1 && contrast(fixed, back) < 4.5; part += 0.1) fixed = color.map((c) => Math.round(c + (target - c) * part));
      node.style.setProperty('color', 'rgb(' + fixed.join(', ') + ')', 'important');
    }
  }

  function ownBackground(node, box) {
    for (let e = node; e !== box; e = e.parentElement) {
      const style = getComputedStyle(e);
      if (style.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor)) return true;
    }
    return false;
  }

  // Luminance et contraste du WCAG
  function luminance(color) {
    const [r, g, b] = color.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  }

  // ─── PV, PM et PP ──────────────────────────────────────────────────────────────────────────────

  function scanStats(root) {
    root.querySelectorAll(STATS).forEach(showStat);
  }

  // « PM 16 » et sa barre deviennent « PM   16 / 25 » au-dessus d'un trait. Le bouton du site reste
  // en place, avec son clic et son infobulle ; son texte et l'ancienne barre sont seulement masqués.
  // Pour les points de bâtiment, le maximum est déjà dans le texte : « PdB 250/250 ».
  function showStat(btn) {
    if (!enabled('stats')) return;
    if (btn.querySelector('.krr-stat-trait')) return;
    const column = btn.closest('[class*="col-"]');
    const barColumn = column && column.nextElementSibling;
    // Deux morceaux dans la barre du site : ce qu'on a, puis ce qui manque
    const parts = barColumn ? [...barColumn.querySelectorAll('.progress-bar')].map((p) => parseInt(p.textContent, 10)) : [];
    const m = /^(\p{L}+)\s*(-?\d+)(?:\s*\/\s*(\d+))?$/u.exec(squish(btn.textContent));
    if (!m || parts.length !== 2 || parts.some(Number.isNaN)) return;
    const value = Number(m[2]);
    const max = m[3] ? Number(m[3]) : parts[0] + parts[1];
    const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;

    const original = el('span', 'krr-stat-origine');
    original.append(...btn.childNodes);
    btn.append(original, ...statParts(m[1], value, max, ratio));
    btn.classList.add('krr-stat');
    column.classList.add('krr-stat-colonne');
    barColumn.classList.add('krr-stat-barre');
  }

  // « Charge 11.52/30 · Armure 1 point » : la charge prend la forme des PV, le reste passe dessous.
  // Le texte du site est seulement masqué. À l'inverse des PV, c'est une charge élevée qui est en rouge.
  function showLoad(well) {
    const load = readLoad(well);
    if (!load) return;
    const original = el('span', 'krr-stat-origine');
    original.append(...well.childNodes);
    const line = el('div', 'krr-charge-ligne');
    const [name, count] = statParts('Charge', load.value, load.max, 0);
    line.append(name, count, statLine(Math.min(1, load.ratio), loadLevel(load.ratio)));
    well.append(original, line);
    if (load.rest) {
      const rest = el('div', 'krr-charge-reste');
      rest.textContent = load.rest;
      well.append(rest);
    }
    well.classList.add('krr-charge');
    well.classList.toggle('krr-surcharge', load.ratio > 1);
  }

  // Les nombres gardent l'écriture du site ; `rest` est ce qui suit (l'armure)
  function readLoad(node) {
    const m = /^Charge\s*:?\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*·?\s*(.*)$/.exec(squish(node.textContent));
    if (!m) return null;
    const [value, max] = [m[1], m[2]].map((n) => Number(n.replace(',', '.')));
    return { value: m[1], max: m[2], ratio: max > 0 ? value / max : Number(value > 0), rest: m[3] };
  }

  // Vert jusqu'à 60 %, orange jusqu'à 90 %, rouge au-delà
  function loadLevel(ratio) {
    if (ratio <= 0.6) return 'success';
    return ratio <= 0.9 ? 'warning' : 'danger';
  }

  // Le nom, « valeur / maximum » et le trait
  function statParts(label, value, max, ratio) {
    const name = el('span', 'krr-stat-nom');
    name.textContent = label;
    const count = el('span', 'krr-stat-compte');
    const current = el('b', '');
    current.textContent = value;
    count.append(current, ' / ' + max);
    return [name, count, statLine(ratio)];
  }

  // Classes de Bootstrap : le trait prend les couleurs du thème du site
  function statLine(ratio, level = statLevel(ratio)) {
    const line = el('span', 'krr-stat-trait progress');
    const fill = el('span', 'progress-bar progress-bar-' + level);
    fill.style.width = Math.round(ratio * 100) + '%';
    line.append(fill);
    return line;
  }

  // Vert au-dessus de 60 %, orange au-dessus de 30 %, rouge en dessous
  function statLevel(ratio) {
    if (ratio > 0.6) return 'success';
    return ratio > 0.3 ? 'warning' : 'danger';
  }

  // ─── Réglages mémorisés ────────────────────────────────────────────────────────────────────────

  function loadFlag(key) {
    try { return localStorage.getItem(key) === '1'; } catch (_) { return false; }
  }

  function saveFlag(key, on) {
    try { localStorage.setItem(key, on ? '1' : '0'); } catch (_) {} // stockage bloqué : tant pis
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
    const saved = { ...loadDefaults(), [kind]: value };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(saved)); } catch (_) {} // stockage bloqué : tant pis
  }

  // ─── Outils ────────────────────────────────────────────────────────────────────────────────────

  // Espaces et retours à la ligne ramenés à un seul espace
  function squish(text) {
    return text.replace(/\s+/g, ' ').trim();
  }

  function el(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  }

  // Bouton aux classes Bootstrap du site
  function button(className, size) {
    const btn = el('button', className + ' btn btn-default ' + size);
    btn.type = 'button';
    return btn;
  }

  function faIcon(name) {
    const icon = el('i', 'fa fa-' + name);
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function addStyle(css) {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function siteStylesButtons() {
    const probe = el('span', 'btn btn-default btn-xs');
    probe.style.visibility = 'hidden'; // pas de position: absolute, ça forcerait display: block
    document.body.appendChild(probe);
    const styled = getComputedStyle(probe).display === 'inline-block';
    probe.remove();
    return styled;
  }

  // Texte clair, donc thème sombre
  function hasLightText() {
    const [r, g, b] = (getComputedStyle(document.body).color.match(/[\d.]+/g) || []).map(Number);
    return 0.299 * r + 0.587 * g + 0.114 * b > 128;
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

  // ─── Règles des icônes ─────────────────────────────────────────────────────────────────────────

  // Certaines icônes dépendent de l'objet cité dans la suite de la phrase : boisson, transport, jouet…
  // Chaque liste va de l'icône aux mots qui la désignent.

  // Icône du mot de la liste qui apparaît le premier dans le texte
  const firstOf = (list, text) => {
    let best = null;
    for (const [icon, re] of list) {
      const m = re.exec(text);
      if (m && (!best || m.index < best.at)) best = { at: m.index, icon };
    }
    return best && best.icon;
  };
  // Jusqu'à la fin de la phrase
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
  const DRINK_NAMES = 'jus|liqueurs?|cafés?|thés?|bières?|vins?|pikrons?|rhums?';
  const drinkIcon = (text) => firstOf(DRINKS, sentence(text)) || 'bouteille';
  // Voyage : selon le transport cité ; sans transport, ce n'est pas un voyage du jeu
  const TRANSPORTS = [
    ['train', word('trains?|gares?')],
    ['ship', word('bateaux?|navires?|ports?')],
    ['plane', word('avions?|aéroports?')],
  ];
  const travelIcon = (text) => firstOf(TRANSPORTS, sentence(text));
  // Extraction : une pousse pour les récoltes de la ferme, une bûche pour le bois, un baril pour le pétrole, la pioche sinon
  const RESOURCES = [
    ['pousse', word('légumes?|fruits?|céréales?|fleurs?|plantes?')],
    ['buche', word('bois')],
    ['baril', word('pétroles?|barils?')],
  ];
  const extractIcon = (text) => firstOf(RESOURCES, sentence(text)) || 'pioche';
  // Lancer de dé : la face du résultat, un dé vu de biais si on ne le trouve pas
  const DICE_FACES = ['one', 'two', 'three', 'four', 'five', 'six'];
  const diceIcon = (text) => {
    const m = /résultat\s+est\s+(\d+)/iu.exec(text);
    const n = m ? Number(m[1]) : 0;
    return n >= 1 && n <= 6 ? 'dice-' + DICE_FACES[n - 1] : 'dice-d6';
  };
  // Jouer : l'icône suit l'objet (instrument, peluche, cartes…), un cheval à bascule pour les autres jouets
  const TOYS = [
    ['guitar', word('guitares?|ukulélés?|ukuleles?')],
    ['tambour', word('tambours?')],
    ['music', word('harmonicas?|ocarinas?')],
    ['cartes', word('cartes?')],
    ['nounours', word('peluches?|bouby')],
    ['jambes', word('lexpagettes?')],
    ['car-side', word('voitures?')],
    ['horse', word('poneys?')],
    ['canard', word('canards?')],
    ['snowflake', word('boules?\\s+à\\s+neige')],
    ['cube', word('cubes?')],
    ['bille', word('billes?')],
    ['bucher', word('bûchers?')],
  ];
  const playIcon = (text) => firstOf(TOYS, sentence(text)) || 'cheval-bascule';

  // « Vous êtes à présent recherché(e) par la police… » passe avant tout le reste
  const WANTED_RE = word('(êtes|est)\\s+(à\\s+présent|désormais|maintenant)\\s+recherchée?s?');
  const WANTED_ICON = ['gyrophare', 'Recherché par la police'];
  // Ligne « A → B » d'un bâtiment à l'autre : la route, comme un déplacement
  const TRIP_ICON = ['route', 'Trajet'];

  // [icône (ou fonction qui la choisit d'après la suite du texte), nom, mots-clés]
  // Icône : Font Awesome (déjà chargé par le site) ou SVG_ICONS plus bas.
  // C'est le premier mot-clé trouvé dans l'action qui compte :
  // "Vous avez dormi. ... vous percevez ces mots" -> dormir. À égalité, la première règle gagne.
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
    // « Une ambiance hostile règne dans la chambre… » : statut de la pièce
    ['angry', 'Ambiance hostile', word('ambiance\\s+hostile')],
    // « convaincu Zoé de vous payer 1 Repas », « de lui payer 1 Vin » : ce qui est consommé, pas l'argent
    [drinkIcon, 'Boisson', word('(payer|dégusté)(?=\\s+\\d+\\s+(' + DRINK_NAMES + ')(?!\\p{L}))')],
    ['utensils', 'Repas', word('mangé|dégusté|repas|nourrissant|payer(?=\\s+\\d+\\s+repas)')],
    ['bed', 'Sommeil', word('dormi')],
    ['theater-masks', 'Spectacle', word('spectacle|diverti|divertie')],
    [playIcon, 'Jeu', word('jouée?s?(?=\\s+avec\\s)')],
    ['search', 'Fouille', word('fouillé')],
    // « fureté à travers les rayons couverts de livres » : recherche en bibliothèque
    ['book-open', 'Recherche dans les rayons', word('furetée?s?|fureter')],
    ['eye', 'Espionnage', word('épié|épier|espionné|espionnée|espionner|surveillé|surveillée|surveiller')],
    ['eye-slash', 'Se cacher', word('caché|cachée|cachés|cacher|cachette')],
    // Fausse piste semée à l'auberge : brouiller la prochaine localisation, c'est encore se cacher
    ['eye-slash', 'Fausse piste', word('semée?s?(?=\\s+(une|des|de)\\s+fausses?\\s+pistes?)|fausses?\\s+pistes?')],
    ['mask', 'Vol', word('volé|volée|volés|voler|dérobé|dérobée')],
    // « Vous avez détourné de l'argent de votre budget » : les règles en font un vol
    ['mask', 'Détournement', word('(détournée?s?|détourner)(?=\\s+(\\d+|de\\s+l[\'’]argent|des\\s+fonds))|détournements?\\s+de\\s+fonds')],
    ['trophy', 'Combat gagné', word('gagné\\s+le\\s+combat')],
    // Frapper à la porte d'un bâtiment n'est pas un coup de poing
    ['porte-coups', 'Frapper à la porte', word('frapp\\p{L}*(?=\\s+à\\s+la\\s+porte(?!\\p{L}))')],
    ['fist-raised', 'Duel', word('entamé\\s+un\\s+duel')],
    ['fist-raised', 'Combat', word('attaqué|attaque|frappé|blessé|tué|combat|bagarre')],
    ['skull', 'Assassinat', word('assassiné|assassinée|assassiner|assassinat')],
    ['link', 'Capture', word('ligoté|ligotée|capturé|capturée')],
    ['unlink', 'Se délier', word('déliée?s?|délier')],
    ['running', 'Fuite', word('fui|fuir|enfui|enfuie')],
    ['medkit', 'Soins', word('soigné|soignée|soigner|soignant|soins|diagnostiqu\\p{L}*|dispensaires?')],
    // Seulement « rendu à la police » : « Vous vous êtes rendu à… » peut vouloir dire y aller
    ['menottes', 'Reddition', word('rendue?s?\\s+(à\\s+la\\s+police|à\\s+la\\s+milice|aux\\s+(policiers|miliciens))')],
    ['peau', 'Dépeçage', word('dépecée?s?|dépecer|dépeçages?')],
    // Ordre « Arracher Arbre/Fleurs/Route », et planter un arbre
    ['souche-hache', 'Arracher ou planter', word('(arrach\\p{L}*|plant\\p{L}*)(?=\\s+(une?|des|la|le|les|\\d+)\\s+(arbres?|fleurs?|routes?)(?!\\p{L}))')],
    ['user-shield', 'Police', word('police|policiers?|policières?|milice|miliciens?|prison|emprisonnée?s?')],
    // Ordre Localisation à l'auberge : « Un ivrogne vous répond « … » », ou personne ne sait rien
    ['search-location', 'Localisation', word('(un|une)(?=(\\s+\\p{L}+){1,3}\\s+vous\\s+répond[\\s.:]*$)'
      + '|personne(?=\\s+ne\\s+semble\\s+avoir\\s+des\\s+renseignements)')],
    ['hand-holding', 'Objet montré', word('montrée?s?|montrer')],
    // Ordre Lapider : passe avant la vindicte quand la phrase parle des deux
    ['caillou', 'Lapidation', word('désignée?s?(?=\\s[^.!?]*lapid)|lapid\\p{L}*'
      + '|lancée?s?(?=\\s+(un|une|des|\\d+)\\s+(cailloux?|pierres?)(?!\\p{L}))')],
    // Ordre Vindicte : « désigné … à la vindicte populaire »
    ['vindicte', 'Vindicte populaire', word('désignée?s?(?=\\s[^.!?]*vindicte)|vindicte')],
    // Pouvoir utilisé (Téléportation...) : même baguette que les sorts
    // « a dressé votre horoscope », « a tenté de dresser votre horoscope, mais sans succès »
    ['boule-cristal', 'Horoscope', word('horoscopes?')],
    ['magic', 'Pouvoir', word('utilisée?s?(?=\\s+(le|un|son|votre)\\s+pouvoir)|téléport\\p{L}*')],
    ['magic', 'Sort', word('(le|un|du|des|ce|ces|votre|vos|son|ses)\\s+sorts?|sortilèges?|ensorcelée?s?|envoûtée?s?')],
    ['praying-hands', 'Prière', word('prié|prier|prière|prêché')],
    // « convertir au culte de… », « vous a converti au culte de… », « entamé une discussion théologique »
    ['praying-hands', 'Religion', word('(convertir|convertie?s?)(?=\\s([^.!?]*\\s)?culte(?!\\p{L}))|discussions?\\s+théologiques?')],
    ['heart', 'Séduction', word('séduit|séduite|séduire|charmé|charmée|charmer')],
    // Réussi ou non : « entarté », « entarter », « entartage »
    ['tarte', 'Tarte', word('entart\\p{L}*|tartes?')],
    // Don au stock d'un bâtiment : « donné 10 Briques (… impôts sur le don) »
    ['dolly', 'Don au stock', word('donnée?s?(?=\\s[^()]*\\([^)]*impôts?\\s+sur\\s+le\\s+don)')],
    // « pris 1 Verre (le magasin paie 38 Co d'impôts sur la vente) »
    ['dolly', 'Pris au stock', word('prise?s?(?=\\s+\\d+\\s[^()]*\\(le\\s+magasin)')],
    ['gift', 'Don', word('donné\\s+\\d+')],
    // « Le Père Noël est passé ! Vous découvrez un paquet cadeau… »
    ['gift', 'Cadeau', word('paquets?\\s+cadeaux?|père\\s+noël')],
    ['upload', 'Ramassage', word('ramassé|ramasser')],
    ['download', 'Dépôt', word('déposé|déposer')],
    // « pêché 2 Poissons », « réussi à pêcher 4 Poissons », « partie de pêche »
    ['fish', 'Pêche', word('pêchée?s?|pêcher|pêche')],
    ['crosshairs', 'Chasse', word('chassé|chasse')],
    ['compass', 'Exploration', word('exploré|explorer|exploration')],
    ['route', 'Déplacement', word('déplacé|déplacée|déplacés')],
    // « entraîné en Baratin », mais pas « entraîné dans la débauche »
    ['dumbbell', 'Entraînement', word('entraînement|entraînée?s?\\s+en|vous\\s+entraîner')],
    ['sign-out-alt', 'Démission', word('démissionné|démissionnée|démission')],
    // Renvoyer un employé, ou relâcher un animal du groupe (« relâché 1 … qui est désormais sauvage »)
    ['user-minus', 'Renvoi', word('renvoyé|renvoyée|relâchée?s?(?=\\s+\\d+\\s)')],
    // Potion bue : avant la boisson et l'achat, qui partent du même verbe (un achat de potion garde le panier)
    ['fiole', 'Potion', word('(bue?s?|boire|consommée?s?|avalée?s?)\\s[^.!?]*?(potions?|élixirs?|philtres?)')],
    [drinkIcon, 'Boisson', word('bue?s?|boire')],
    // Prérogatives des postes officiels. Seule la naturalisation a été vue dans un rapport :
    // pour les autres, on ne retient que des mots propres à l'ordre (pas « prime », « verser » ou « prélever »).
    // Placées avant l'achat, l'argent et la modification : « modifié le taux d'imposition »,
    // « versé une subvention » ou « payé une amende » ont leur propre icône.
    ['id-card', 'Citoyenneté', word('naturalis\\p{L}*|(acceptée?s?|refusée?s?)(?=\\s[^.!?]*\\sau\\s+sein\\s+d)')],
    // « appliquer une prime de 0 Co à l'immigration » : même carte que la citoyenneté
    ['id-card', 'Immigration', word('immigrations?')],
    ['balance-scale', 'Justice', word('payée?s?(?=\\s[^.!?]*\\samendes?(?!\\p{L}))|amendes?|condamnée?s?|condamner|condamnations?'
      + '|portée?s?(?=\\s+plaintes?(?!\\p{L}))|plaintes?'
      + '|torturée?s?|torturer|tortures?|innocentée?s?|innocenter|tribunal|tribunaux|peines?\\s+politiques?|remises?\\s+de\\s+peine')],
    ['sac-pourcent', 'Impôts et taxes', word('modifiée?s?(?=\\s[^.!?]*\\s(taux|taxes?|impôts?|imposition)(?!\\p{L}))'
      // Pas entre parenthèses : « (-2 Co d'impôts sur la vente) » accompagne n'importe quelle action
      + '|(taxes?|impôts?|imposition|fiscale?s?|fiscaux)(?![^()]*\\))')],
    ['money-bill-wave', 'Finances publiques', word('(modifiée?s?|versée?s?)(?=\\s[^.!?]*\\s(budgets?|subventions?)(?!\\p{L}))'
      + '|subventions?|subventionnée?s?|subventionner|budgets?|redistributions?|dévaluations?|dévaluée?s?')],
    ['flag', 'Diplomatie', word('versée?s?(?=\\s[^.!?]*\\stributs?(?!\\p{L}))|tributs?|ambassadeurs?|ambassadrices?|ambassades?|trêves?'
      + '|sanctions\\s+économiques|accords?\\s+diplomatiques?|(proposée?|déclarée?)\\s+la\\s+(guerre|paix)')],
    ['fighter-jet', 'Militaire', word('missiles?|commandos?|arme\\s+absolue|(défilés?|opérations?|instructions?)\\s+militaires?|bombardée?s?|bombardements?')],
    ['medal', 'Décoration', word('médailles?|croix\\s+de\\s+guerre|décorée?s?|décorations?|récompenses?\\s+provinciales?|accordée?s?\\s+(la|une)\\s+récompenses?')],
    // Ministère de l'Intérieur, dont « autorisé les duels » (aussi la chasse et nourrir les monstres)
    ['shield-alt', 'Ordre public', word('couvre-feux?|perquisitions?|perquisitionnée?s?|perquisitionner|contraventions?|prohibition'
      + '|brisée?\\s+la\\s+grève|rétabli\\s+l[\'’]ordre'
      + '|(autorisée?s?|interdite?s?)(?=\\s[^.!?:]*?(duels?|chasse|nourrir)(?!\\p{L}))')],
    ['vote-yea', 'Élections', word('élections?|électorale?s?|scrutins?|sécessions?|successeurs?')],
    ['bullhorn', 'Propagande', word('propagande|émissions?\\s+de\\s+propagande')],
    ['newspaper', 'Page d\'accueil', word('pages?\\s+d[\'’]accueil')],
    // « décrété ce jour deuil national »
    ['ribbon', 'Deuil national', word('deuils?')],
    // « organisé au cimetière une cérémonie d'hommage à … »
    ['pierre-tombale', 'Hommage', word('hommages?|cimetières?')],
    // Implant posé à l'hôpital (« consommé 1 Implant - Baratin »), avant l'achat qui part du même verbe.
    ['puce', 'Implant', word('(consommée?s?|achetée?s?)(?=\\s+(une?|\\d+)\\s+implants?(?!\\p{L}))|greff\\p{L}*')],
    // Billet acheté (« acheté 1 Voyage en Train… ») : l'icône du transport, avant l'achat
    [travelIcon, 'Voyage', word('(achetée?s?|consommée?s?)(?=\\s+(une?|\\d+)\\s+voyages?(?!\\p{L}))')],
    // Billet de musée : on vient voir les œuvres, avant l'achat qui part du même verbe
    ['palette', 'Musée', word('consommée?s?(?=\\s+(une?|\\d+)\\s+billets?\\s+de\\s+musées?(?!\\p{L}))')],
    // Stage d'université : produit par celui qui enseigne, consommé par celui qui apprend.
    // Avant la production et l'achat, qui partent des mêmes verbes.
    ['chalkboard-teacher', 'Stage produit', word('produite?s?(?=\\s+(une?|\\d+)\\s+stages?(?!\\p{L}))')],
    ['graduation-cap', 'Stage suivi', word('consommée?s?(?=\\s+(une?|\\d+)\\s+stages?(?!\\p{L}))')],
    // Nuit à l'auberge : « Vous avez consommé 1 Chambre au prix de… », avant l'achat qui part du même verbe
    ['concierge-bell', 'Chambre', word('(consommée?s?|louée?s?)(?=\\s+(une|\\d+)\\s+chambres?(?!\\p{L}))')],
    // Billet de loterie acheté, avant l'achat qui part du même verbe ; le gain plus bas
    ['loterie', 'Loterie', word('(achetée?s?|consommée?s?)(?=\\s+(une?|\\d+)\\s+(billets?|tickets?)\\s+de\\s+loteries?(?!\\p{L}))')],
    ['shopping-basket', 'Achat', word('acheté|consommé')],
    ['loterie', 'Loterie', word('loteries?')],
    // Pas « vente » : les achats finissent par « impôts sur la vente »
    ['cash-register', 'Vente', word('(re)?vendue?s?')],
    // « extrait 2 Ors » : pioche ; « extrait 2 Ors que vous avez converti en 160 Co » : pièces
    [extractIcon, 'Extraction', word('extraite?s?(?=\\s+\\d+)(?![^.!?]*convertie?s?(?!\\p{L}))')],
    // « élevé 1 Mouton (et payé 5 Co d'impôts) » : la patte, pas les pièces du « payé »
    ['paw', 'Élevage', word('élevée?s?(?=\\s+\\d+\\s)')],
    ['coins', 'Conversion', word('convertie?s?(?=\\s([^.!?]*\\s)?en\\s+\\d)')],
    ['coins', 'Argent', word('versé|payé|prélevé(?=\\s+\\d+\\s)')],
    ['user-plus', 'Engagement', word('engagé')],
    // « Vous avez recouru à Femme de chambre » : les employés PNJ, et les services d'un Artiste
    ['personne-monte', 'Recours à un employé', word('recourue?s?(?=\\s+(à|aux)\\s)')],
    ['hammer', 'Fabrication', word('fabriqué')],
    ['palette', 'Œuvre', word('œuvre|oeuvre')],
    // « Vous avez regardé le Tableau « … ». Cela vous remonte le moral. »
    // ou « … Cela ne vous procure aucune joie supplémentaire. »
    ['palette', 'Œuvre regardée', word('regardée?s?(?=\\s[^.!?]*[.!?]\\s*cela\\s+(ne\\s+)?vous\\s+(remonte|procure))')],
    ['tools', 'Réparation', word('réparer|réparé')],
    ['tags', 'Articles du bâtiment', word('modifié\\s+les\\s+articles|articles?')],
    ['edit', 'Modification', word('modifié|modifiée|modifiés|modifier')],
    ['vote-yea', 'Vote', word('voté')],
    ['users', 'Adhésion populaire', word('adhésion\\s+populaire')],
    // « a accepté votre candidature d'adhésion à l'organisation … », refus ou départ compris
    ['sitemap', 'Organisation', word('candidatures?\\s+d[\'’]adhésion|organisations?')],
    ['crown', 'Allégeance', word('allégeance')],
    ['id-badge', 'Nomination', word('nommer|nommée?')],
    ['champignon-atomique', 'Explosion nucléaire', word('explosions?\\s+nucléaires?|irradiée?s?|des\\s+radiations')],
    ['house-damage', 'Catastrophe naturelle', word('tremblement\\s+de\\s+terre|secousses?\\s+sismiques?|séismes?|cyclone|déluge|pluie\\s+de\\s+pierres')],
    ['fire', 'Incendie', word('incendies?')],
    // « Votre Perception se développe. », « Vous avez progressé dans votre politique »
    ['chart-line', 'Progression', word('se\\s+développ(e|ent)|progressé')],
    ['undo', 'Réinitialisation', word('réinitialisée?s?')],
    ['appel-recu', 'Appel reçu', word('vous\\s+a\\s+téléphoné')],
    ['appel-passe', 'Appel passé', word('téléphon\\p{L}*')],
    ['star', 'Personnalisation', word('personnalisée?s?|personnaliser')],
    ['etoile-barree', 'Dépersonnalisation', word('dépersonnalisée?s?|dépersonnaliser')],
    [diceIcon, 'Lancer de dé', word('lancée?s?\\s+(un|une|des|deux|trois|\\d+)\\s+dés?')],
    // Pièce verrouillée ou ouverte : « fermé le bureau », « ouvert la chambre »…
    ['lock', 'Pièce fermée', word('fermé(?=\\s+(la\\s+(pièce|chambre)|le\\s+(bureau|commerce))(?!\\p{L}))')],
    ['lock-open', 'Pièce ouverte', word('ouvert(?=\\s+(la\\s+(pièce|chambre)|le\\s+(bureau|commerce))(?!\\p{L}))')],
    // « changé la serrure du bâtiment … Vous détenez désormais la seule clef »
    ['key', 'Serrure changée', word('serrures?')],
    ['box-open', 'Ouverture d\'un colis', word('ouvert(?=\\s+(\\d+|une?)\\s)')],
    ['door-closed', 'Barricade', word('barricadée?s?|barricader')],
    // Coffre-fort : l'ouvrir, le fermer, y mettre ou en retirer un objet
    ['coffre-fort', 'Coffre-fort', word('(ouverte?s?|fermée?s?|mise?s?|retirée?s?|forcée?s?)(?=\\s[^.!?]*coffres?-forts?(?!\\p{L}))'
      + '|coffres?-forts?')],
    // Objet mis ou retiré : valise pour la valise, sac à dos pour le reste
    ['suitcase', 'Valise', word('(mise?s?|retirée?s?)(?=\\s[^.!?]*\\s(dans|de)\\s+((votre|vos|son|sa|ses|un|une|le|la)\\s+)?'
      + 'valises?(?!\\p{L}))')],
    ['sac-a-dos', 'Sac', word('(mise?s?|retirée?s?)(?=\\s[^.!?]*\\s(dans|de)\\s+((votre|vos|son|sa|ses|un|une|le|la)\\s+)?'
      + '(sacs?|colis|sacoches?|besaces?|malles?|caisses?)(?!\\p{L}))')],
    ['epee', 'Arme', word('(sortie?|rangée?)(?=\\s[^.!?]*(fourreau|gaine))|dégainée?s?|rengainée?s?')],
    ['screwdriver', 'Installation', word('installée?s?(?=\\s+(\\d+|une?|des)\\s)')],
    // « retiré 1 Grille. » : on démonte ce qui était installé. Pas « retiré 200 Co de la Banque »
    // ni « retiré 1 Livre de votre Sac » : rien après l'objet.
    ['screwdriver', 'Retrait', word('retirée?s?(?=\\s+(\\d+|une?)\\s)(?![^.!?]*(\\s(de|du|des)\\s|\\sd[\'’]))')],
    ['cogs', 'Production', word('produite?s?(?=\\s+(\\d+|une?|des)\\s)')],
    // Chantier : « construit 5 Briques sans réclamer de salaire », employés compris
    ['mur-briques', 'Construction', word('construite?s?(?=\\s+\\d+\\s)')],
    // « donné de l'entrain au travail dans le bâtiment… », réussi ou non
    ['tambour', 'Entrain au travail', word('(donnée?s?|donner)(?=\\s+de\\s+l[\'’]entrain)|entrain')],
    // Ordre Recherche, réussi (« fait progresser la science de… ») ou non (« tenté d'aider la recherche »)
    ['dna', 'Recherche', word('(tentée?s?\\s+d[\'’])?aider\\s+la\\s+recherche|(fait\\s+)?progresser\\s+la\\s+science')],
    [travelIcon, 'Voyage', word('voyagée?s?|voyager')],
    ['campground', 'Tente', word('dressée?\\s+(votre|sa|une|la|leur)\\s+tente')],
    // Au passé pour soi, au présent pour les membres : « Hector Lune quitte le groupe de… (sur votre ordre) »
    ['user-friends', 'Groupe', word('(rejoint|rejoignez|rejoignent|quitte|quittez|quittent|quitté|exclue?s?)\\s+(le|un|votre|son|leur|du)\\s+groupe')],
    ['bullhorn', 'Déclaration', word('déclarations?')],
    // Discours de soutien ou de critique, réussi ou « bafouillé »
    ['bullhorn', 'Discours', word('discours')],
    ['bague', 'Mariage', word('mariée?s?|marier|mariage|épousée?s?|épouser|divorcée?s?|divorcer|divorce')],
    ['recycle', 'Recyclage', word('recyclée?s?|recycler|recyclage')],
    ['drumstick-bite', 'Nourriture aux monstres', word('jetée?s?(?=\\s[^.!?]*aux?\\s+monstres?)')],
  ].map(([icon, title, re]) => ({ icon, title, re: new RegExp(re, 'giu') })); // « g » : pour matchAll

  // ─── Types de PNJ ──────────────────────────────────────────────────────────────────────────────

  // Noms de plus de 12 lettres, que le site abrège. Numéro de l'image du PNJ -> nom du bestiaire
  // (Règles > Bestiaire : employés, créatures, employés de fonction, autres), masculin/féminin.
  const LONG_TYPES = {
    103: 'Homme de main/Femme de main', 111: 'Garde du Corps', 112: "Maître d'Armes/Maîtresse d'Armes",
    124: 'Femme de chambre', 192: 'Robot de Compagnie', 194: 'Robot Ménager', 203: 'Soldat Déserteur',
    206: 'Mille-Pattes Accro', 208: 'Champignonz Mutant', 212: 'Bishônen Assassin', 213: 'Bishônen Magicien',
    214: 'Prince Bishônen', 218: 'Archange Vengeur', 219: 'Poing de la Grande Déesse', 223: 'Rejeton de Naar',
    226: 'Chien du Désert', 227: 'Araignée du Désert', 228: 'Chameau Leclerc', 233: 'Gorille Géant',
    234: 'Monstre des Forêts', 235: 'Canari Déchaîné', 236: 'Kanard Hostile', 237: 'Kanard Pittopatte',
    238: 'Kanard Éco-Terroriste', 242: 'Tortue Blindée', 243: 'Requin Volant', 248: 'Guerrier Hologramme',
    251: 'Cube de Logique Brute', 252: 'Pieuvre de Logique Brute', 254: 'Grand Calculateur',
    256: 'Invocateur de Magmor', 257: 'Rejeton de Magmor', 258: 'Magmor le Polymorphe', 261: 'Poisson Bouffe-Tout',
    263: 'Pieuvre des Profondeurs', 267: 'Capitaine Pirate', 271: 'Rapace Téméraire',
    272: 'Bâtard du Géant des Montagnes', 273: 'Géant des Montagnes', 278: 'Ancalagon le Noir',
    286: 'Dragon-Chenille', 287: 'Hyène Mutante', 288: 'Super-Guerrier', 292: 'Guerrier Fantôme',
    296: 'Paysanne Effarouchée', 297: 'Voleur de Bétail', 301: 'Pingouin à Roulettes', 308: 'Nounours Polaire',
    311: 'Sbleune Rouge', 313: 'Sbleune Jaune', 316: 'Araignée-Éboueuse', 317: 'Fourmi Géante',
    318: 'Salamandre de la Mort', 321: 'Téteux Parasite', 323: 'Hélène Nipournicontre', 327: 'Vampire Mineur',
    328: 'Vampire Majeur', 331: 'Primitif Elmérien', 332: 'Primitif Elmérien Guerrier', 333: 'Primitif Elmérien Mage',
    336: "Élémental d'Eau", 337: "Élémental d'Air", 338: 'Élémental de Terre', 339: 'Élémental de Feu',
    341: 'Bourgeois Décadent', 342: 'Esclave Rebelle', 343: 'Gréviste Casseur', 344: 'Commando Frigide',
    345: 'Militant Carnivore', 346: 'Grammairien Vindicatif', 347: 'Poudré en Colère', 348: 'Paysan en Révolte',
    349: 'Loubard Tatoué', 361: 'Extraterrestre', 362: 'Grand Extraterrestre', 375: 'Paramilitaire',
    402: "Policier d'Élite", 502: "Soldat d'Élite", 506: 'Guerrière Slavone', 602: 'Galère Impériale',
    603: 'Limousine Plaquée Or', 606: 'Palanquin sur Sbleune', 607: 'Avion Présidentiel', 804: 'Belle Prisonnière',
    805: 'Zbych Trofimiuk', 806: "Fille d'Attente", 808: 'Le Guérisseur', 951: 'Shneider Phineras',
    953: 'Lutin de Noël', 954: 'Écolière en Pleurs', 955: 'Sans-Chaussette',
  };

  // ─── Dessins SVG ───────────────────────────────────────────────────────────────────────────────

  // Icônes absentes de Font Awesome 5.6.3, la version du site : SVG en ligne, à la couleur du texte.
  // [viewBox, tracé, largeur et hauteur en em]. La plupart viennent de jeux d'icônes libres, quelques-unes
  // sont dessinées pour ce script : origine et licence en fin de ligne ou juste au-dessus, détail dans le README.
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
    // Rocher de game-icons.net (Lorc, CC BY 3.0), lancé : traits de vitesse ajoutés
    'caillou': ['0 0 512 512', '<g transform="translate(122.88 56.32) scale(.78)"><path d="M228.813 23L68.75 72.28L39.5 182.095l47.53-21.22l10.44-4.655l2.5 11.155l8.75 39.125l6.405 28.53l-21.75-19.53l-15.72-14.125l-28.218 32.344l140.657 136l9.656-40.69l7.53-31.874l10.407 31.063l54.72 163.592l159.936-26.31l45.75-202.938l-84.563-148.718L228.814 23zm-57.688 49.875l-27.813 39.906l-3.25 73.44l-27.187-88.94l58.25-24.405zm17.844 93.406l113.124 155.25L407 355.407l-107.375-.844l-110.656-128v-60.28zM79.312 330.25l140.125 153.125l-5.563-65.875z"/></g><rect x="0" y="184" width="140" height="40" rx="20"/><rect x="24" y="260" width="112" height="40" rx="20"/><rect x="48" y="336" width="84" height="40" rx="20"/>'],
    // Fourche et torche levées, dessinées pour le script
    'vindicte': ['0 0 256 256', '<g transform="translate(108 240) rotate(-24) scale(0.68) translate(-128 -250)"><path d="M58 110V34l14-26l14 26v76z"/><path d="M114 110V26l14-26l14 26v84z"/><path d="M170 110V34l14-26l14 26v76z"/><path d="M58 100h140v22a20 20 0 0 1-20 20H78a20 20 0 0 1-20-20z"/><rect x="114" y="136" width="28" height="120" rx="14"/></g><g transform="translate(148 240) rotate(24) scale(0.68) translate(-128 -250)"><path d="M128 0c34 34 56 58 56 86a56 56 0 0 1-112 0c0-22 12-40 26-54c2 20 12 30 22 30c-8-22 0-44 8-62z"/><rect x="82" y="146" width="92" height="30" rx="10"/><path d="M104 176h48l-12 80h-24z"/></g>'],
    'coffre-fort': ['0 0 24 24', '<path d="M4 4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2v1h2v-1h11v1h2v-1a2 2 0 0 0 2-2v-1h1v-2h-1V9h1V7h-1V6a2 2 0 0 0-2-2zm0 2h15v11H4zm9.5 1.5a4 4 0 0 0-4 4a4 4 0 0 0 4 4a4 4 0 0 0 4-4a4 4 0 0 0-4-4M5 9v5h2V9zm8.5.5a2 2 0 0 1 2 2a2 2 0 0 1-2 2a2 2 0 0 1-2-2a2 2 0 0 1 2-2"/>'], // Material Design Icons, Apache 2.0
    'sac-a-dos': ['0 0 24 24', '<path d="M16 5V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v1a4 4 0 0 0-4 4v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9a4 4 0 0 0-4-4m-6-1h4v1h-4zm2 5l2 2l-2 2l-2-2zm6 7H9v2H8v-2H6v-1h12z"/>'], // Material Design Icons, Apache 2.0
    'menottes': ['0 0 24 24', '<path d="M20.24 6.76c-1.84-1.85-4.59-2.23-6.82-1.17l-.96-.96a.996.996 0 0 0-1.41 0l-.08.09C10.83 3.75 10 3 9 3c-1.1 0-2 .9-2 2c0 .09 0 .18.03.26C6.42 5.61 6 6.25 6 7c0 .46.16.87.42 1.21A.97.97 0 0 0 6 9v1.35c-2.33.82-4 3.04-4 5.65c0 3.31 2.69 6 6 6s6-2.69 6-6a5.99 5.99 0 0 0-4-5.65V9a.97.97 0 0 0-.42-.79c.26-.34.42-.75.42-1.21c0-.09 0-.18-.03-.26c.18-.1.33-.24.46-.36C11.36 6.88 12 7.86 12 9v.08c.13.07.25.17.38.25c.19-.42.45-.83.79-1.16a4.01 4.01 0 0 1 5.66 0a4.01 4.01 0 0 1 0 5.66c-.8.8-1.83 1.17-2.9 1.17c.07.32.07.66.07 1s-.03.67-.07 1c1.57 0 3.12-.57 4.31-1.76a5.98 5.98 0 0 0 0-8.48M9 4c.55 0 1 .45 1 1c0 .33-.17.61-.42.79C9.22 5.31 8.65 5 8 5c0-.55.45-1 1-1M7.42 6.21c.36.48.93.79 1.58.79c0 .55-.45 1-1 1s-1-.45-1-1c0-.33.17-.61.42-.79M12 16c0 2.21-1.79 4-4 4s-4-1.79-4-4s1.79-4 4-4s4 1.79 4 4"/>'], // Material Design Icons, Apache 2.0
    'bague': ['0 0 24 24', '<path d="M12 10L8 4.4L9.6 2h4.8L16 4.4zm3.5-3.2l-1.2 1.7c2.2.9 3.7 3 3.7 5.5a6 6 0 0 1-6 6a6 6 0 0 1-6-6c0-2.5 1.5-4.6 3.7-5.5L8.5 6.8C5.8 8.1 4 10.8 4 14a8 8 0 0 0 8 8a8 8 0 0 0 8-8c0-3.2-1.8-5.9-4.5-7.2"/>'], // Material Design Icons, Apache 2.0
    'epee': ['0 0 256 256', '<path d="M216 32h-64a8 8 0 0 0-6.34 3.12l-64 83.21l-9.66-9.64a16 16 0 0 0-22.64 0l-8.69 8.7a16 16 0 0 0 0 22.63l22 22l-32 32a16 16 0 0 0 0 22.63l8.69 8.68a16 16 0 0 0 22.62 0l32-32l22 22a16 16 0 0 0 22.64 0l8.69-8.7a16 16 0 0 0 0-22.63l-9.64-9.64l83.21-64A8 8 0 0 0 224 104V40a8 8 0 0 0-8-8m-8 68.06l-81.74 62.88L115.32 152l50.34-50.34a8 8 0 0 0-11.32-11.31L104 140.68l-10.93-10.94L155.94 48H208Z"/>'], // Phosphor, MIT
    'tambour': ['0 0 512 512', '<path d="M476.865 25.514L282.941 145.422l19.32 9.215L486.333 40.822l-9.467-15.308zM73.6 65.508l-7.748 16.246l286.595 136.709l1.389 2.715c3.244 6.346 9.677 12.524 17.723 16.373l.003.002l.004.002c8.566 4.084 17.188 5.364 23.63 4.373c6.443-.992 10.352-3.63 12.523-8.18s1.665-8.39-1.725-13.603s-10.122-10.882-18.935-15.086c-8.063-3.843-16.927-4.961-23.91-3.487l-2.983.63zm121.097 97.65c-40.936 2.913-77.435 8.644-106.084 16.283c-21.165 5.644-38.06 12.392-48.953 19.26S25 211.723 25 216s3.767 10.43 14.66 17.299s27.788 13.616 48.953 19.26C130.943 263.847 190.374 271 256 271c49.18 0 94.88-4.017 132.512-10.781c-8.123-.325-16.546-2.53-24.703-6.422l-.002-.002l-.004-.002c-10.2-4.878-18.614-12.38-24.135-21.484l-72.705-34.68l-36.498 22.566c-4.5 9.65-12.051 18.021-21.662 23.977l-.002.002l-.004.002c-10.715 6.625-22.297 10.072-33.281 9.588c-10.985-.484-21.794-5.485-27.856-15.29c-6.062-9.803-5.366-21.696-.515-31.294c4.85-9.598 13.3-17.76 23.785-24.243l.002-.001h.002c9.63-5.951 20.504-8.973 31.16-8.688l6.904-4.27l-14.3-6.82zm127.432.36l-.545.336l41.3 19.7c10.563-1.44 21.702.385 31.92 5.257h.005c11.125 5.306 20.412 12.504 26.275 21.52c5.863 9.014 7.844 20.763 2.88 31.167c-3.08 6.457-8.178 11.27-14.2 14.395c4.699-1.07 9.273-2.174 13.623-3.334c21.165-5.644 38.06-12.392 48.953-19.26S487 220.277 487 216s-3.767-10.43-14.66-17.299s-27.788-13.616-48.953-19.26c-27.516-7.337-62.286-12.91-101.258-15.923m-93.81 15.677l-21.499 13.293l-3.033-.3c-7.102-.708-15.793 1.364-23.39 6.058l-.002.002c-8.305 5.135-14.382 11.502-17.186 17.05c-2.804 5.55-2.89 9.422-.238 13.71c2.651 4.288 6.822 6.486 13.336 6.773c6.513.287 14.949-1.923 23.023-6.916c7.58-4.699 13.305-11.538 15.842-18.199l1.086-2.85l31.383-19.404zM39.642 253.912l26.941 44.9l33.31-24.982a409 409 0 0 1-15.92-3.879c-17.352-4.627-32.253-9.928-44.331-16.039m432.714 0c-12.078 6.11-26.98 11.412-44.332 16.04c-6.926 1.846-14.283 3.565-21.949 5.175l38.926 24.377zM487 264.492l-17.576 29.293a91 91 0 0 0 2.209-.97c5.948-2.72 10.255-5.583 12.627-7.944S487 281.188 487 280zm-462 .002V280c0 1.188.369 2.51 2.74 4.871s6.679 5.224 12.627 7.943q1.07.49 2.207.971zm98.639 14.027l-36.737 27.553c1.874.36 3.74.72 5.674 1.065c21.728 3.862 47.224 6.792 74.612 8.775l-36.143-36.143a574 574 0 0 1-7.406-1.25m233.996 4.538c-23.345 2.877-48.603 4.787-75.155 5.552l37.08 27.809zm27.261.045l-37.195 32.59c26.286-1.979 50.764-4.83 71.723-8.555c1.011-.18 1.972-.373 2.967-.557zm-224.369.697l32.317 32.316l36.676-27.506c-24.226-.698-47.389-2.342-68.993-4.81M256 291.25l-36.322 27.242c12.024.332 24.171.508 36.322.508c12.15 0 24.298-.176 36.322-.508zM25 305.121V440c0 5.5 4.3 11.699 16.09 18.436c3.953 2.259 8.63 4.452 13.91 6.554V317.13c-8.28-2.377-15.693-5.007-22.117-7.943c-2.813-1.287-5.44-2.63-7.883-4.065zm462 0c-2.443 1.435-5.07 2.778-7.883 4.065c-6.424 2.936-13.838 5.566-22.117 7.943V464.99c5.28-2.103 9.957-4.295 13.91-6.554C482.7 451.699 487 445.5 487 440zM73 321.63v149.488c6.196 1.816 12.868 3.523 19.953 5.098c25.716 5.714 56.789 9.79 90.047 12.2V334.978c-34.264-1.945-66.46-5.297-93.576-10.118A430 430 0 0 1 73 321.63m366 0a430 430 0 0 1-16.424 3.232c-27.115 4.82-59.312 8.173-93.576 10.118v153.435c33.258-2.409 64.331-6.485 90.047-12.2c7.085-1.574 13.757-3.281 19.953-5.097zm-238 14.24v153.684a1039 1039 0 0 0 55 1.445c18.483 0 36.972-.485 55-1.445V335.87c-18.053.752-36.52 1.129-55 1.129s-36.947-.377-55-1.129"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'cartes': ['0 0 24 24', '<path d="M14.7 2.2h1.5c1.1 0 2 .9 2 2v6.4zm5.4 1.6l1.3.6c1 .4 1.5 1.6 1.1 2.6l-2.4 5.9zM18 15.5l-5-12c-.3-.8-1-1.2-1.8-1.2c-.3 0-.5.1-.8.2L3 5.5C2 5.9 1.5 7 2 8l5 12c.3.8 1 1.2 1.8 1.2c.3 0 .5 0 .8-.2l7.4-3c.8-.3 1.2-1 1.2-1.8c-.1-.2-.1-.5-.2-.7m-6.6-.5l-3.2-2.4l.4-4l3.2 2.4z"/>'], // Material Design Icons, Apache 2.0
    'nounours': ['0 0 24 24', '<path d="M15.75 19.13c-.83 0-1.5-.84-1.5-1.88c0-1.03.67-1.87 1.5-1.87s1.5.84 1.5 1.87c0 1.04-.67 1.88-1.5 1.88M12 11.25c-1.24 0-2.25-.84-2.25-1.87c0-1.04 1.01-1.88 2.25-1.88s2.25.84 2.25 1.88c0 1.03-1.01 1.87-2.25 1.87m-3.75 7.88c-.83 0-1.5-.84-1.5-1.88c0-1.03.67-1.87 1.5-1.87s1.5.84 1.5 1.87c0 1.04-.67 1.88-1.5 1.88M12 8.25c.41 0 .75.34.75.75s-.34.75-.75.75s-.75-.34-.75-.75s.34-.75.75-.75M18.75 12c-.32 0-.63.07-.91.2c-.48-.61-1.13-1.13-1.91-1.53c.57-.8.91-1.77.91-2.82v-.06c1.09-.23 1.91-1.2 1.91-2.37c0-1.33-1.09-2.42-2.42-2.42c-.69 0-1.33.29-1.75.75a4.81 4.81 0 0 0-5.16 0C9 3.29 8.36 3 7.67 3C6.34 3 5.25 4.09 5.25 5.42c0 1.16.82 2.13 1.9 2.37v.06c0 1.05.35 2.03.91 2.82c-.77.4-1.42.92-1.9 1.53A2.24 2.24 0 0 0 3 14.25c0 1.25 1 2.25 2.25 2.25h.06c-.04.24-.06.5-.06.75c0 2.07 1.34 3.75 3 3.75c1.01 0 1.9-.63 2.45-1.59c.42.06.85.09 1.3.09s.88-.03 1.3-.09c.55.96 1.44 1.59 2.45 1.59c1.66 0 3-1.68 3-3.75c0-.25-.02-.51-.06-.75h.06c1.25 0 2.25-1 2.25-2.25S20 12 18.75 12"/>'], // Material Design Icons, Apache 2.0
    'canard': ['0 0 512 512', '<path d="M322.8 50.96c-28.1.66-52.4 13.13-65.8 38.48c-13.4 25.36-16.1 64.96 3.6 120.46v.2c3.2 9.4 2.4 19.2-2.6 26.4c-5 7.3-12.9 11.6-21.9 14.5c-18 5.8-42.3 6.4-69.3 4.5c-48.7-3.5-105.4-15.7-142.38-27.9c-2.34 56.3 13.28 113.7 45.28 157.2c34.2 46.5 86.2 77.5 156 76.2c45.3-.8 98.8-7.4 140.2-25.5c41.4-18 70-45.8 71.3-92.4v-.1c.6-19.8-18.4-47.1-36.3-74.7c-8.9-13.8-17.3-27.8-21.9-42.4c-4.6-14.5-5-30.3 3.2-44.5l.2-.3l.2-.3c22.2-32.6 18.7-64.5 3.9-89.24c-14.7-24.79-41.5-41.12-63.7-40.6m30.5 42.05a18 18 0 0 1 18 17.99a18 18 0 0 1-18 18a18 18 0 0 1-18-18a18 18 0 0 1 18-17.99M416 130.2c.4 14.3-2.4 29.3-9.2 44.2c19.5-1.2 38.8-3.4 53.6-8.4c9.6-3.1 17.1-7.4 21.8-12.3c2.7-2.9 4.5-6 5.6-9.7c-24.7.3-51-6.3-71.8-13.8m-72.6 142.5c6.5 13.6 6.1 28.2.7 40.9s-15.3 23.8-27.7 33.9c-24.7 20-59.6 35.5-93.6 44.8s-66.4 12.8-88.7 4.8c-11.2-4-20.6-12.6-22.2-24.5c-1.6-12 3.6-24.8 14.4-39.8l14.6 10.6c-9.4 13-11.8 22.2-11.2 26.8c.7 4.7 3.1 7.3 10.4 10c14.7 5.2 45.9 3.5 78-5.3c32-8.7 65.3-23.8 87-41.4c10.8-8.8 18.7-18.2 22.4-27c3.8-8.8 4.1-16.8-.3-26z"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'bille': ['0 0 512 512', '<path d="M256 23C127.4 23 23 127.4 23 256s104.4 233 233 233s233-104.4 233-233S384.6 23 256 23m0 18c118.8 0 215 96.2 215 215s-96.2 215-215 215S41 374.8 41 256S137.2 41 256 41m-26.2 30.98c-31.1 8.77-64.1 25.12-91 48.92c7.6 4.3 15.1 9.1 22.4 14.4c25.1-23.5 57.6-42.36 98.3-51.26c-11.1-6.71-22-10.88-29.7-12.06m49.3 26.85c-44.2 6.27-78.1 24.37-103.7 47.87c10.3 9.1 19.8 19.4 28.1 30.8c21.2-18 52.5-31.9 99-39.5c-3.1-15.4-12.3-28.7-23.4-39.17M125.3 134.1c-20.8 22.4-36.08 50.3-41.05 83.4c2.11 12.3 5.86 22.7 10.71 31.6c6.74-26.9 19.74-57.2 40.54-85c4-5.4 8.3-10.6 12.9-15.7c-7.5-5.5-15.3-10.2-23.1-14.3m37.3 25.5c-4.6 4.9-8.8 10-12.7 15.3c-23.1 30.9-35.9 65.9-40.6 93.5c14.7 14.7 33 22 48.5 24.8c2.5-37.7 8.2-74.2 32.8-102.9c-8.1-11.4-17.6-21.7-28-30.7M444 273.5c-32.6 72.6-111.1 153.4-219 156c8.1 9.1 49.8 18.1 76.5 9c93.4-31.8 129.1-119.3 142.5-165"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'bucher': ['0 0 512 512', '<path d="M261.3 21.48c56.2 83.72-25.1 188.32-77.4 87.12c31.6 169-76.1 221.8-87.39 114.5c-83.28 74.3-69.9 178.9-5.38 233.8L203.8 246.7c.6-7.2 1.4-14.3 2.1-21.5l16.3 4.5l52.1-6.7l1.1 15.2l19.2.8s21.3 28.7 21.6 28.9l100.9 174.2c62.6-56 89.7-158-6.2-203.9c45.3 70.7-9.4 106.6-64.6 32.1c-44.7-84.4 89.6-116.4-85-248.82M136.6 50.4c-74.59 37.81-17.1 70.7-16.4 108.1c51.2-45.6-4.3-62.68 16.4-108.1m299 54.4s-30.3 32.3-21.2 46.9c12.9 20.7 21.9 30.8 4.2 59.9c44-24.6 39-45.1 25.1-63.3c-6.2-8.1-12.1-21.5-8.1-43.5M257.7 243.2l-17.6 2.3L258 490l18.4.5zm-36.1 8.2L96.42 485.1l21.68 3.7l107.2-198l-2.8-39.2zm55.2 4.9l.9 12.4l118.7 213.5l16.8-11.1l-124.3-214.3zm-49 67.7l-16.1 29.7l-12.4 131.7l22.8 2.1l7.1-143.3zm55 12.1l4.1 54l21.9 99.9l21.2-2.7l-4.4-18.1zm29 30.9l37.8 117.7l20.8-4.6l-7-20.2zm-122 27.1l-20.9 38.6l-17.8 48.8l22.6 3.4l11.8-44.6z"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'jambes': ['0 0 512 512', '<path d="M329.4 16.38c20.7 13.71 33.6 29.78 39.1 48.03c7.7 25.32.6 52.79-15.1 80.89c-2.2 3.9-4.3 7.7-6.3 11.5c21.2 42.5 38.6 84.8 44.4 128.3c4.9 17.3-25.6 32.3-23.8 44.5c2.4 12.6 9.3 17.2 18.6 22.6c11.4 6.2 23.2 13.3 26.8 25c5.8 21 13.4 31.6 19.7 37s11.4 6.3 15.3 6.8c10.8 1.2 22.5-1.2 28.9-4.7c4.2-2.3 6-5.2 4.4-7.9c-19.6-36.2-53.5-73.4-54-114.3c.6-60.2-22.8-129.8-13.7-196.25c4-29.33 3.5-44.93-1.2-52.6c-16.8-27.67-54.3-27.75-83.1-28.87M30.05 18.72C76.23 100.3 192 102.1 276.4 99.03L265 114.1c-25.3 33.5-29.9 62.3-29.7 92.5c.3 30.3 6.3 61.8 1.7 97.4c-2.2 17.3-14.5 28.6-24.2 37.5c-4.9 5.7-15.9 11.5-16.1 19.7c-.1 16.2 2.7 24.5 6.2 32.3c3.5 7.7 8.5 15.6 10.1 27.8c2 14.9 1.8 26.8 3.2 35.9c1.3 9 3.5 15.1 10.7 22.2c11.4 9 25.5 10.9 34.8 8.8c4.5-1.1 10.7-3.9 9-7.4c-26.9-55.9-11.5-108.3-2.5-161.5c9.7-58.5 31.8-115.3 69.4-182.8c14.4-25.8 19.4-48.02 13.7-66.89c-5.6-18.56-22-35.81-55.1-50.89z"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'cheval-bascule': ['0 0 24 24', '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M3.5 17.5q8.5 7 17 0"/><path d="M19 18.5L17 10l1-2l2 1l1.5-1.5L19 3c-5.052.218-5.99 3.133-7 6H6a3 3 0 0 0-3 3m2 6.5L7 9"/><path d="m8 20l2-5h4l2 5"/></g>'], // Tabler Icons, MIT
    'sac-pourcent': ['0 0 24 24', '<path d="M8 7L6 2l4 2l2-2l2 2l4-2l-2 5zm8 15H8c-6 0-5-4-5-4s1-7 5-9h8c4 2 5 9 5 9s1 4-5 4m-8.5-9.5A1.5 1.5 0 0 0 9 14a1.5 1.5 0 0 0 1.5-1.5A1.5 1.5 0 0 0 9 11a1.5 1.5 0 0 0-1.5 1.5m9 6A1.5 1.5 0 0 0 15 17a1.5 1.5 0 0 0-1.5 1.5A1.5 1.5 0 0 0 15 20a1.5 1.5 0 0 0 1.5-1.5m0-6.15L15.15 11L7.5 18.65L8.87 20z"/>'], // Material Design Icons, Apache 2.0
    'personne-monte': ['0 0 24 24', '<path d="M17 17v4h2v-4h2l-3-3l-3 3zM11 4C8.8 4 7 5.8 7 8s1.8 4 4 4s4-1.8 4-4s-1.8-4-4-4m0 10c-4.4 0-8 1.8-8 4v2h9.5c-.3-.8-.5-1.6-.5-2.5c0-1.2.3-2.3.9-3.4c-.6 0-1.2-.1-1.9-.1"/>'], // Material Design Icons, Apache 2.0
    'puce': ['0 0 24 24', '<path d="M6 4h12v1h3v2h-3v2h3v2h-3v2h3v2h-3v2h3v2h-3v1H6v-1H3v-2h3v-2H3v-2h3v-2H3V9h3V7H3V5h3zm5 11v3h1v-3zm2 0v3h1v-3zm2 0v3h1v-3z"/>'], // Material Design Icons, Apache 2.0
    'champignon-atomique': ['0 0 512 512', '<path d="M279.775 17.137c-18.823-.262-38.412 6.822-51.54 20.02l-5.858 5.89l-6.535-5.127c-35.796-28.083-78.147-22.538-98.727 10.39l-3.465 5.547l-6.398-1.357c-27.027-5.737-53.6 4.882-69.373 23.047c-15.776 18.165-21.16 42.634-5.937 68.43l3.68 6.234l-5.12 5.122c-7.12 7.122-9.71 16.235-8.956 26.824c.753 10.59 5.242 22.277 12.04 31.98c6.8 9.705 15.853 17.3 24.67 20.634c8.82 3.333 16.93 3.112 25.68-2.877l6.626-4.538l5.48 5.868c18.752 20.07 63.427 19.456 81.504-9.315l4.967-7.906l7.91 4.96c9.652 6.05 21.095 6.628 32.078 3.243c10.983-3.384 21.017-10.924 26.445-19.56l8.34-13.272l7.707 13.648c5.984 10.6 21.754 20.7 39.238 24.517c17.485 3.818 35.716 1.47 46.955-7.793l7.116-5.863l5.96 7.036c13.405 15.834 34.384 19.713 51.292 15.234c8.453-2.24 15.61-6.562 20.1-11.894s6.64-11.394 5.548-19.36l-1.412-10.292l10.386-.317c14.28-.435 23.67-5.757 30.195-13.635c6.527-7.877 9.99-18.775 9.966-30.103c-.05-22.658-12.994-45.11-39.104-48.66l-9.843-1.34l1.936-9.743c1.49-7.49-1.057-16.514-7.54-25.764c-6.485-9.25-16.708-18.272-28.37-24.904c-11.662-6.634-24.726-10.866-36.596-11.388s-22.266 2.385-30.62 9.863l-7.743 6.934l-6.072-8.437c-10.336-14.36-27.786-21.715-46.61-21.976m-23.13 207.613c-7.79 7.932-17.737 13.957-28.64 17.316c-12.57 3.874-26.675 4.027-39.61-1.3c-13.607 16.66-33.646 25.044-53.58 25.658a31 31 0 0 0 3.65 7.885c4.48 6.947 11.786 12.436 20.377 14.188s18.766.2 30.504-8.578l9.133-6.828l4.9 10.295c1.805 3.793 10.955 9.652 22.417 10.94c11.462 1.286 23.836-1.518 30.982-8.206l7.2-6.737l6.34 7.55c7.687 9.153 18.164 11.31 28.223 9.768c10.06-1.54 18.25-8.15 19.394-10.936l4.225-10.297l9.41 5.943c9.343 5.9 17.365 6.48 24.47 4.494c7.103-1.987 13.382-6.983 17.39-13.273c3.672-5.763 5.297-12.387 4.51-18.327c-7.83-2.86-15.302-7.21-21.903-13.22c-16.45 9.763-37.038 10.807-55.794 6.712c-16.836-3.676-32.71-11.465-43.6-23.045zm5.767 80.373c-7.74 4.837-16.592 7.306-25.443 8.002v41.938c-39.484 1.013-74.942 4.618-102.22 10.093c-16.214 3.255-29.515 7.07-39.53 11.844c-5.01 2.387-9.234 4.994-12.69 8.406c-3.454 3.412-6.343 8.197-6.343 13.75s2.866 10.328 6.313 13.75s7.682 6.03 12.688 8.438c10.01 4.818 23.314 8.72 39.53 12.03c20.218 4.13 44.93 7.244 72.438 9c-15.85 21.005-36.292 38.707-56.937 50.438H364.5c-20.393-12.03-39.75-29.664-54.72-50.312c28.51-1.726 54.114-4.872 74.94-9.125c16.215-3.312 29.52-7.213 39.53-12.03c5.006-2.41 9.24-5.016 12.688-8.44c3.446-3.42 6.28-8.196 6.28-13.75c0-5.55-2.857-10.337-6.312-13.75c-3.455-3.41-7.68-6.018-12.687-8.405c-10.017-4.773-23.32-8.59-39.533-11.844c-27.645-5.55-63.688-9.17-103.812-10.125v-40.776c-6.473-1.61-12.817-4.55-18.463-9.13zm19.12 68.596c38.834.986 73.608 4.558 99.468 9.75c15.31 3.072 27.538 6.774 35.156 10.405c3.81 1.815 6.438 3.64 7.625 4.813c.298.293.28.317.408.468c-.13.156-.123.188-.438.5c-1.196 1.187-3.814 3.04-7.625 4.875c-7.622 3.67-19.85 7.406-35.156 10.533c-22.08 4.51-50.67 7.833-82.72 9.343c-8.816-16.007-14.824-33.213-16.72-50.687zm-45.157.06c-1.88 17.484-8.158 34.644-17.28 50.533c-31.217-1.555-59.056-4.838-80.657-9.25c-15.308-3.127-27.534-6.863-35.157-10.532c-3.81-1.833-6.428-3.686-7.624-4.874c-.32-.318-.31-.344-.437-.5c.126-.15.134-.17.436-.47c1.188-1.17 3.785-2.996 7.594-4.81c7.62-3.632 19.846-7.334 35.156-10.407c25.525-5.125 59.738-8.648 97.97-9.69z"/>'], // game-icons.net, Lorc, CC BY 3.0
    'porte-coups': ['0 0 24 24', '<path fill-rule="evenodd" d="M5 3h8a2 2 0 0 1 2 2v16H3V5a2 2 0 0 1 2-2zm5 8v2h2v-2z"/><path d="M18 9.5a3.5 3.5 0 0 1 0 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M20.6 7.4a6.6 6.6 0 0 1 0 9.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'], // dessin original
    'peau': ['0 0 512 512', '<path d="M76.28 21.688c-26.378 9.306-43.39 25.92-51.374 49.53c33.78 22.83 81.775 69.988 100.875 114.813c7.62 17.88 13.92 38.086 17.97 59.126c5.308-2.97 33.706 40.776 25.5 33.156c-1.905-1.766-22.602-12.653-22.125-5.53c1.39 20.77 2.154 36.28-1.22 56.28c-8.794 52.14-56.968 122.188-56.968 122.188c22.368 21.103 35.882 27.827 74.876 35.78l77-100.405c28.983 22.87 5.424 64 28.218 62.47c21.462-1.442 2.15-41.235 18.44-61.845c16.95 22.598 36.356 41.26 55.717 57.125c2.09 2.124 1.477-61.477 5.75-47.594c4.162 13.52 13.724 52.06 18.47 65.25c12.987 13.292 22.495 24.418 38.437 27.595c36.918 7.356 33.552-2.188 69.28-22.094c0 0-62.02-74.034-76.468-118.874c-14.824-46.01-21.362-98.512-7.5-144.812c15.787-52.74 97.78-133.094 97.78-133.094c-4.763-5.607-8.447-9.992-11.686-13.688c-3.5-3.993-35.27 15.448-38.594 12.438c-3.296-2.988 21.852-28.457 17.094-31.75c-5.434-3.76-12.353-8.134-21.97-14.063c-32.09 39.05-59.294 63.115-112.624 96.376c-4.038-23.52-1.745-37.2-19.344-53.938c-17.6-16.74-55.628-29.337-89.187-.594c-14.822 12.696-11.758 33.168-19.47 51.532c-24.79-42.81-90.31-87.444-116.874-95.374zM273.157 141.03c3.632 9.382 1.912 19.278-1.5 28.626s-8.772 18.586-14.625 27.375c-3.624 5.446-7.432 10.64-11.155 15.595c10.79-3.762 22.226-7.236 33.5-2.594l10.688 4.407l-6.875 9.282c-3.87 5.213-7.125 9.803-9.97 14c3.6-1.794 7.416-3.395 11.532-4.564c3.455-.98 9.48 1.043 11.625 4s2.316 5.218 2.53 7.28c.432 4.128.016 8.136-.53 12.69c-1.093 9.104-3.05 19.868-3.5 26.062l-17.97-1.313c.597-8.223 2.62-18.754 3.595-26.875c.026-.218.007-.254.03-.47c-8.836 4.995-18.517 12.7-30.56 17.75L224.437 283l14.343-23.688c5.164-8.52 10.192-17.848 19.22-31.218c-3.025.674-6.163 1.506-9.344 2.625c-5.286 1.858-10.545 4.006-15.094 5.843s-7.876 3.33-11.78 4.156l-21.032 4.468l11.594-18.125c5.86-9.155 18.906-23.762 29.72-40c5.405-8.12 10.077-16.445 12.686-23.594s2.883-12.69 1.625-15.94l16.78-6.5z"/>'], // game-icons.net, Delapouite, CC BY 3.0
    'souche-hache': ['0 0 512 512', '<path d="M18.53 19.688V61.03c72.043 13.54 136.044 34.786 205.126 63.907v.032c12.827 4.56 21.984 12.106 26.844 21.186c4.94 9.23 5.268 19.71 1.75 28.563c-6.227 15.67-24.807 25.573-45.78 20.374c-10.345 19.927-23.93 39.623-42.407 58.937a299 299 0 0 0 34.187 18.532H307.5c20.216-54.396 32.977-109.693 38.344-160.937c-104.518-15.22-203.62-46.673-297.813-91.938h-29.5zm317.095 229a714 714 0 0 1-8.22 24.093h28.94v18.69h-161.69v-.22h-.593l-1.843-.844c-16.61-7.513-32.607-16.53-48.126-27.062l-3.156-2.125c-10.943 4.44-19.705 9.41-25.563 14.342c-7.023 5.915-9.563 11.066-9.563 15.594c0 4.53 2.54 9.71 9.563 15.625c7.023 5.916 18.168 11.9 32.313 16.94c28.29 10.075 68.477 16.56 112.906 16.56c44.428 0 84.648-6.485 112.937-16.56c14.146-5.04 25.29-11.024 32.314-16.94c7.023-5.913 9.562-11.095 9.562-15.624c0-4.527-2.54-9.68-9.562-15.594c-7.024-5.914-18.168-11.9-32.313-16.937c-10.984-3.913-23.774-7.277-37.905-9.938zm-234.03 70.843c-5.044 82.403-40.128 102.984-71.44 125.095c20.57 4.536 43.68 8.43 66.94 7.563c25.204-9.846 51.443-36.288 70.405-57.47c-8.154 19.774-19.6 39.024-34.563 58.376L106.97 492.53c44.538-7.387 86.41-17.235 129.25-46.374c-7.942-20.833-13.978-41.123-18.22-61.187c16.816 26.81 35.478 52.765 57.125 76.655c.03.033.064.06.094.094l31.967 30.655c25.176-31.428 43.748-65.536 58.563-99.875c-.153 15.875-1.45 32.3-5 49.594c43.973 9.924 87.933 3.585 131.906 2.53c-44.83-18.237-70.754-54.62-75.344-123.093c-9.53 7.867-22.24 14.347-37.5 19.783c-31.12 11.084-72.99 17.656-119.218 17.656c-46.227 0-88.068-6.573-119.188-17.658c-15.56-5.542-28.473-12.174-38.062-20.25c-.6-.504-1.175-1.01-1.75-1.53z"/>'], // game-icons.net, Lorc, CC BY 3.0
    'pousse': ['0 0 24 24', '<path d="M6 3a7 7 0 0 1 6.95 6.155A6.97 6.97 0 0 1 18 7h3a1 1 0 0 1 1 1v1a7 7 0 0 1-7 7h-2v4a1 1 0 0 1-2 0v-7H9a7 7 0 0 1-7-7V4a1 1 0 0 1 1-1z"/>'], // Tabler Icons, MIT
    'buche': ['0 0 256 256', '<path d="M212 136a12 12 0 1 1-12-12a12 12 0 0 1 12 12m36 0c0 40.37-21.08 72-48 72H56c-26.92 0-48-31.63-48-72s21.08-72 48-72h36.69l37.65-37.66A8 8 0 0 1 136 24h32a8 8 0 0 1 0 16h-28.69l-24 24H200c26.92 0 48 31.63 48 72m-144-8a8 8 0 0 0 0-16H33.26a8 8 0 1 0 0 16Zm50.91 32a8 8 0 0 0-8-8H80a8 8 0 0 0 0 16h66.91a8 8 0 0 0 8-8M232 136c0-30.36-14.65-56-32-56s-32 25.64-32 56s14.65 56 32 56s32-25.64 32-56"/>'], // Phosphor, MIT
    'baril': ['0 0 512 512', '<path d="M411 68.31v.7c0 25.9-53.6 46.99-155 46.99c-106.5 0-155-21.09-155-46.99v-1.2c0-15 16.7-26.9 49.7-35.3c28.2-7.2 65.6-11.1 105.3-11.1c39.6 0 77 3.9 105.3 11.1c33 8.4 49.7 20.3 49.7 35.3zm-177-.5c0-4.2-13.2-7.5-29.4-7.5c-16.3 0-29.5 3.3-29.5 7.5c0 4.1 13.2 7.5 29.5 7.5c16.2 0 29.4-3.4 29.4-7.5m167.6 97.89v-60.2c-8.7 6.6-21.9 12.2-39.6 16.7c-28.5 7.3-66.1 11.2-106 11.2s-77.5-4-106-11.2c-17.7-4.5-30.9-10-39.6-16.7v60.2c-6.3 5.3-9.4 11.2-9.4 17.7v1.1c0 25.9 48.5 46.9 155 46.9c101.4 0 155-21 155-46.9v-1.1c0-6.5-3.1-12.4-9.4-17.7m0 128.9v-73.5c-8.7 6.6-21.9 12.2-39.6 16.7c-28.5 7.2-66.1 11.2-106 11.2s-77.5-4-106-11.2c-17.7-4.5-30.9-10.1-39.6-16.7v73.5c-6.3 5.3-9.4 11.2-9.4 17.7v.9c0 25.9 48.5 46.9 155 46.9c101.4 0 155-21 155-46.9v-.9c0-6.6-3.1-12.5-9.4-17.7m8.9 145.4c-1.1-4.9-4-9.4-8.9-13.5V350c-8.7 6.6-21.9 12.2-39.6 16.7c-28.5 7.2-66.1 11.2-106 11.2s-77.5-4-106-11.2c-17.7-4.5-30.9-10.1-39.6-16.7v76.5c-4.9 4.1-7.8 8.6-8.9 13.5c-.3 1.2-.5 2.5-.5 3.7v.5c0 5.7 2.3 10.9 7 15.6c17 18 64.8 30.8 148 30.8c60.2 0 103.6-7.4 128.9-18.9c17.3-7.5 26.1-16.6 26.1-27.5v-.5c0-1.2-.2-2.5-.5-3.7"/>'], // game-icons.net, Skoll, CC BY 3.0
    'boule-cristal': ['0 0 24 24', '<path d="m9.38 8.38l2.12.96l2.12-.96l-.96 2.12l.96 2.12l-2.12-.96l-2.12.96l.96-2.12zM16.5 2.5l1.09 2.91L20.5 6.5l-2.91 1.09l-1.09 2.91l-1.09-2.91L12.5 6.5l2.91-1.09zM6 19h1v-1a1 1 0 0 1 1-1h.26a7.47 7.47 0 0 1-3.76-6.5A7.5 7.5 0 0 1 12 3c1.05 0 2.05.22 2.96.61l-.37.98l-1.42.53Q12.6 5 12 5a5.5 5.5 0 0 0-5.5 5.5A5.5 5.5 0 0 0 12 16c2.91 0 5.3-2.27 5.5-5.13l.91-2.46l.71-.27c.25.74.38 1.54.38 2.36c0 2.78-1.5 5.2-3.76 6.5H16a1 1 0 0 1 1 1v1h1a2 2 0 0 1 2 2v1H4v-1a2 2 0 0 1 2-2"/>'], // Material Design Icons, Apache 2.0
    'mur-briques': ['0 0 512 512', '<path d="m494 18.02l-101 .103V119h101zm-119 .12l-238 .247V119h238zm-256 .266L18 18.51V119h101zM18 137v110h229V137zm247 0v110h229V137zM18 265v110h101V265zm119 0v110h238V265zm256 0v110h101V265zM18 393v100.98l229-.236V393zm247 0v100.727l229-.237V393z"/>'], // game-icons.net, Delapouite, CC BY 3.0
    // Billet de Font Awesome (CC BY 4.0) et une pièce : un jeu d'argent
    'loterie': ['0 0 512 512', '<mask id="MASQUE" maskUnits="userSpaceOnUse"><rect width="512" height="512" fill="#fff"/><circle cx="392" cy="392" r="142" fill="#000"/></mask><path mask="url(#MASQUE)" transform="translate(0 40) scale(.74)" d="M128 160h320v192H128V160zm400 96c0 26.51 21.49 48 48 48v96c0 26.51-21.49 48-48 48H48c-26.51 0-48-21.49-48-48v-96c26.51 0 48-21.49 48-48s-21.49-48-48-48v-96c0-26.51 21.49-48 48-48h480c26.51 0 48 21.49 48 48v96c-26.51 0-48 21.49-48 48zm-48-104c0-13.255-10.745-24-24-24H120c-13.255 0-24 10.745-24 24v208c0 13.255 10.745 24 24 24h336c13.255 0 24-10.745 24-24V152z"/><path fill-rule="evenodd" d="M284 392a108 108 0 1 0 216 0a108 108 0 1 0 -216 0zM308 392a84 84 0 1 0 168 0a84 84 0 1 0 -168 0zM328 392a64 64 0 1 0 128 0a64 64 0 1 0 -128 0z"/>'],
    'pierre-tombale': ['0 0 512 512', '<path d="M256 46c-81.822 0-150 63.366-150 150v150c0 6.668-.757 23.558 0 30h300c.757-6.442 0-23.332 0-30V196c0-86.634-68.178-150-150-150M16 406v60h480v-60z"/>'], // game-icons.net, Lorc, CC BY 3.0
    'pioche': ['0 0 24 24', '<path d="M14.79 10.62L3.5 21.9l-1.4-1.4L13.38 9.21zm4.48-2.89l.59-.59l-.79-.79l.64-.64l-1.42-1.42l-.64.64l-.79-.79l-.59.59c-1.74-1.42-3.7-2.56-5.8-3.36l-.83 1.79c1.75.92 3.36 2.03 4.86 3.34L14 7l3 3l.5-.5c1.31 1.5 2.42 3.11 3.34 4.86l1.79-.83c-.8-2.1-1.94-4.06-3.36-5.8"/>'], // Material Design Icons, Apache 2.0
    'gyrophare': ['0 0 256 256', '<path d="M120 16V8a8 8 0 0 1 16 0v8a8 8 0 0 1-16 0m80 32a8 8 0 0 0 5.66-2.34l8-8a8 8 0 0 0-11.32-11.32l-8 8A8 8 0 0 0 200 48M50.34 45.66a8 8 0 0 0 11.32-11.32l-8-8a8 8 0 0 0-11.32 11.32ZM232 176v24a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16v-24a16 16 0 0 1 16-16v-32a88 88 0 0 1 88.67-88c48.15.36 87.33 40.29 87.33 89v31a16 16 0 0 1 16 16m-97.32-88.11C153.67 91.08 168 108.32 168 128a8 8 0 0 0 16 0c0-27.4-20.07-51.43-46.68-55.89a8 8 0 1 0-2.64 15.78M216 200v-24H40v24z"/>'], // Phosphor, MIT
    'tarte': ['0 0 24 24', '<g transform="translate(15.4 12) rotate(78) scale(1.02) translate(-12 -13.1)"><path d="M2.5 14.6h19l-2.1 5.1a1.3 1.3 0 0 1-1.2.8H5.8a1.3 1.3 0 0 1-1.2-.8z"/><circle cx="7" cy="11.3" r="3"/><circle cx="12" cy="9.7" r="4"/><circle cx="17" cy="11.3" r="3"/><rect x="4" y="11" width="16" height="2.7" rx="1"/></g><path d="M1 7.4h3.8M.7 12h3.2M1 16.6h3.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'], // dessin original
  };

  // Dessin original : une carte à collectionner, penchée, avec un portrait et la ligne du nom
  const CARD_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path transform="rotate(10 12 12)" fill="currentColor" fill-rule="evenodd" d="M6.9 1.5h10.2a2.4 2.4 0 0 1 2.4 2.4v16.2a2.4 2.4 0 0 1-2.4 2.4H6.9a2.4 2.4 0 0 1-2.4-2.4V3.9a2.4 2.4 0 0 1 2.4-2.4z'
    + 'M7.7 3.7a1 1 0 0 0-1 1V15a1 1 0 0 0 1 1h8.6a1 1 0 0 0 1-1V4.7a1 1 0 0 0-1-1zM12 5.9a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 0 1 0-4.8zM7.6 16c0-3 1.9-4.5 4.4-4.5s4.4 1.5 4.4 4.5z'
    + 'M8.4 18.2a.9.9 0 0 0 0 1.8h7.2a.9.9 0 0 0 0-1.8z"/></svg>';

  // Cartes de Paninaar -> numéro du personnage sur Kraland, qui ne change pas quand il change de nom.
  // Relevé le 2 janvier 2027, sans les personnages disparus. Une carte absente est cherchée par son nom.
  const CARD_NUMBERS = new Map(`
    Jade May Metord=82836|Lord Golgoth le Vagabond=81999|Bladimir Bladimirovitch Mutin=82249|Patrick DePouch=82261|
    Emile Liarr=82206|Martina D. DeiMachiavelli=81895|Karen Vanderbilt=82376|Elbereth Khan Nomura=82325|
    Emir Nasser Al Khaïd=82711|Alice Ravenloft=82435|Précieuse Liarr=82083|Gronullos du paté=82652|Elyna=82123|
    Kether DelMuto=82650|Felony=82731|Rosalia de Pont-Krivell=82070|Noctis le Repenti=82667|Morgann Velvet=82781|
    Sysson=82602|Jean-Michel Très Normal=82258|Walter Zouille=82777|Bob le très très terrible=82186|
    Fulbert de la Bretelle=82793|Coach Frogg’=82797|Thalassa=82747|fRAN9OIS=81927|Pr Jean-Michel Nobyl=82090|
    Bohé d’Umont=82365|Ernst Blofeld VI=81925|ZeOrator=82664|Naël Wells=82812|Marius Cliff=82842|
    Serbitar Seraven=82055|ArmiñoMoon=82227|La Pacificatrice=82655|K’ Velzard=82028|Sheherazade=82686|Agatha=82041|
    Olga LaBlonde=82695|Silice de Pont-Krivell=81909|Logan Komikov=81995|Bressia Al Khaïd=82668|
    Golshifteh Rafani Al Khaïd=82191|Booker=82656|Aya Ravenloft=82011|Silas des Sables=81908|Pr Bob Prouvetoult=82223|
    Zoum=82766|Kalogr von Krarovich=82040|Koshka=82841|Keera R.=82749|Lachésis=82278|Edouard Gaine=81952|Charlie=82891|
    Såtomi E.=81913|Korail=81938|Baquirturi=82199|Eglantine Delépine=82066|Trøels=81967|Falkorn=81953|
    La fée Tide=81997|Evan Garcia Liszt=81926|Simone Voile=82693|TifaLockHeart=82019|Cassandra=82904|Zøra=82515|
    Cassandre Lemage Garinali=81865|Ronald Pompe=82284|Lucette Circulaire=82029|Alex KidoWski=81863|Kath Khanova=82499|
    Sophos=82118|Tina Plurien=82669|Big R=82056|Sinzicula=81910
  `.split('|').map((entry) => entry.trim().split('=')).map(([name, number]) => [name, Number(number)]));

  // Icônes des vocations, à la place des images du site : voc/<domaine>/<numéro>.png -> [nom, icône, tracé].
  // Une seule table, une icône par vocation. Trait de 2 dans un cadre de 24 × 24, à la couleur du texte.
  // Les noms en « x- » sont dessinés pour ce script ; les autres viennent de Lucide 1.8.0 (https://lucide.dev) :
  //
  // ISC License
  //
  // Copyright (c) 2026 Lucide Icons and Contributors
  //
  // Permission to use, copy, modify, and/or distribute this software for any
  // purpose with or without fee is hereby granted, provided that the above
  // copyright notice and this permission notice appear in all copies.
  //
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
  // WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
  // MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
  // ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
  // WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
  // ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
  // OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
  //
  // compass, crosshair, target et terminal viennent de Feather, licence MIT :
  //
  // Copyright (c) 2013-present Cole Bemis
  //
  // Permission is hereby granted, free of charge, to any person obtaining a copy
  // of this software and associated documentation files (the "Software"), to deal
  // in the Software without restriction, including without limitation the rights
  // to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  // copies of the Software, and to permit persons to whom the Software is
  // furnished to do so, subject to the following conditions:
  //
  // The above copyright notice and this permission notice shall be included in all
  // copies or substantial portions of the Software.
  //
  // THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  // IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  // FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  // AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  // LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  // OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  // SOFTWARE.
  const VOCATIONS = {
    // Carrières (27)
    '1/27': ['Agriculteur', 'wheat', '<path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z"/><path d="M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/>'],
    '1/25': ['Architecte', 'drafting-compass', '<path d="m12.99 6.74 1.93 3.44"/><path d="M19.136 12a10 10 0 0 1-14.271 0"/><path d="m21 21-2.16-3.84"/><path d="m3 21 8.02-14.26"/><circle cx="12" cy="5" r="2"/>'],
    '1/14': ['Artiste', 'palette', '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>'],
    '1/6': ['Assassin', 'x-dagger', '<path d="M9 9h6v6l-3 7-3-7ZM5 9h14M12 9V3M10 2h4"/>'],
    '1/22': ['Astrologue', 'telescope', '<path d="m10.065 12.493-6.18 1.318a.934.934 0 0 1-1.108-.702l-.537-2.15a1.07 1.07 0 0 1 .691-1.265l13.504-4.44"/><path d="m13.56 11.747 4.332-.924"/><path d="m16 21-3.105-6.21"/><path d="M16.485 5.94a2 2 0 0 1 1.455-2.425l1.09-.272a1 1 0 0 1 1.212.727l1.515 6.06a1 1 0 0 1-.727 1.213l-1.09.272a2 2 0 0 1-2.425-1.455z"/><path d="m6.158 8.633 1.114 4.456"/><path d="m8 21 3.105-6.21"/><circle cx="12" cy="13" r="2"/>'],
    '1/17': ['Avocat', 'scale', '<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>'],
    '1/26': ['Cambrioleur', 'lock-keyhole-open', '<circle cx="12" cy="16" r="1"/><rect width="18" height="12" x="3" y="10" rx="2"/><path d="M7 10V7a5 5 0 0 1 9.33-2.5"/>'],
    '1/21': ['Criminel', 'venetian-mask', '<path d="M18 11c-1.5 0-2.5.5-3 2"/><path d="M4 6a2 2 0 0 0-2 2v4a5 5 0 0 0 5 5 8 8 0 0 1 5 2 8 8 0 0 1 5-2 5 5 0 0 0 5-5V8a2 2 0 0 0-2-2h-3a8 8 0 0 0-5 2 8 8 0 0 0-5-2z"/><path d="M6 11c1.5 0 2.5.5 3 2"/>'],
    '1/12': ['Diplomate', 'handshake', '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>'],
    '1/15': ['Espion', 'scan-eye', '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="1"/><path d="M18.944 12.33a1 1 0 0 0 0-.66 7.5 7.5 0 0 0-13.888 0 1 1 0 0 0 0 .66 7.5 7.5 0 0 0 13.888 0"/>'],
    '1/3': ['Explorateur', 'compass', '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/>'],
    '1/20': ['Faussaire', 'stamp', '<path d="M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13"/><path d="M20 15.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1z"/><path d="M5 22h14"/>'],
    '1/19': ['Informaticien', 'terminal', '<path d="M12 19h8"/><path d="m4 17 6-6-6-6"/>'],
    '1/2': ['Inquisiteur', 'x-torch', '<path d="M12 2c3 3 4 4.5 4 6.5a4 4 0 0 1-8 0c0-2 1-3 2-4 .5 1 1 1.5 1.5 1.5C12 5 12 3.5 12 2ZM7 15h10M9 15l1 7h4l1-7"/>'],
    '1/24': ['Marin', 'anchor', '<path d="M12 6v16"/><path d="m19 13 2-1a9 9 0 0 1-18 0l2 1"/><path d="M9 11h6"/><circle cx="12" cy="4" r="2"/>'],
    '1/23': ['Mécanicien', 'wrench', '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>'],
    '1/10': ['Médecin', 'stethoscope', '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>'],
    '1/9': ['Mentat', 'brain', '<path d="M12 18V5"/><path d="M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4"/><path d="M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5"/><path d="M17.997 5.125a4 4 0 0 1 2.526 5.77"/><path d="M18 18a4 4 0 0 0 2-7.464"/><path d="M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517"/><path d="M6 18a4 4 0 0 1-2-7.464"/><path d="M6.003 5.125a4 4 0 0 0-2.526 5.77"/>'],
    '1/4': ['Mercenaire', 'swords', '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>'],
    '1/8': ['Missionnaire', 'x-book', '<path d="M4 20V4a2 2 0 0 1 2-2h14v20H6a2 2 0 0 1 0-4h14M12 5.5v9M9 8.5h6"/>'],
    '1/16': ['Négociant', 'coins', '<path d="M13.744 17.736a6 6 0 1 1-7.48-7.48"/><path d="M15 6h1v4"/><path d="m6.134 14.768.866-.5 2 3.464"/><circle cx="16" cy="8" r="6"/>'],
    '1/1': ['Officier', 'medal', '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/>'],
    '1/7': ['Prêtre', 'church', '<path d="M10 9h4"/><path d="M12 7v5"/><path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="m18 9 3.52 2.147a1 1 0 0 1 .48.854V19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6.999a1 1 0 0 1 .48-.854L6 9"/><path d="M6 21V7a1 1 0 0 1 .376-.782l5-3.999a1 1 0 0 1 1.249.001l5 4A1 1 0 0 1 18 7v14"/>'],
    '1/13': ['Prostitué', 'x-lips', '<path d="M2 12Q7 4 12 9Q17 4 22 12Q17 20 12 20Q7 20 2 12Z M2 12Q12 15 22 12"/>'],
    '1/11': ['Sorcier', 'wand-sparkles', '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>'],
    '1/5': ['Terroriste', 'bomb', '<circle cx="11" cy="13" r="9"/><path d="M14.35 4.65 16.3 2.7a2.41 2.41 0 0 1 3.4 0l1.6 1.6a2.4 2.4 0 0 1 0 3.4l-1.95 1.95"/><path d="m22 2-1.5 1.5"/>'],
    '1/18': ['Trafiquant', 'syringe', '<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>'],
    // Types (19)
    '2/53': ['Aérien', 'x-bird', '<path d="m22 8-3-2a3.5 3.5 0 0 0-5 3v1L5 3c0 5 1 8 4 10l-7 4c3 3 11 4 15-1 1.5-2 2-4 2-7Z"/>'],
    '2/14': ['Agile', 'footprints', '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/>'],
    '2/12': ['Ascète', 'x-lotus', '<path d="M12 3c3 3 4 6 4 9s-2 6-4 8c-2-2-4-5-4-8s1-6 4-9ZM8 11C6 9.5 4 9 2 9c0 6 4 11 10 11M16 11c2-1.5 4-2 6-2 0 6-4 11-10 11"/>'],
    '2/11': ['Calme', 'waves', '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>'],
    '2/3': ['Charismatique', 'speech', '<path d="M8.8 20v-4.1l1.9.2a2.3 2.3 0 0 0 2.164-2.1V8.3A5.37 5.37 0 0 0 2 8.25c0 2.8.656 3.054 1 4.55a5.77 5.77 0 0 1 .029 2.758L2 20"/><path d="M19.8 17.8a7.5 7.5 0 0 0 .003-10.603"/><path d="M17 15a3.5 3.5 0 0 0-.025-4.975"/>'],
    '2/1': ['Fort', 'biceps-flexed', '<path d="M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1"/><path d="M15 14a5 5 0 0 0-7.584 2"/><path d="M9.964 6.825C8.019 7.977 9.5 13 8 15"/>'],
    '2/4': ['Gestionnaire', 'calculator', '<rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>'],
    '2/7': ['Gourmand', 'utensils', '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>'],
    '2/5': ['Intellectuel', 'glasses', '<circle cx="6" cy="15" r="4"/><circle cx="18" cy="15" r="4"/><path d="M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M2.5 13 5 7c.7-1.3 1.4-2 3-2"/><path d="M21.5 13 19 7c-.7-1.3-1.5-2-3-2"/>'],
    '2/52': ['Maritime', 'x-fish', '<path d="M16 12c-2 4-5 6-8 6s-5-3-6-6c1-3 3-6 6-6s6 2 8 6ZM16 12l6-5v10Z"/><circle cx="7" cy="11" r="1.2" fill="currentColor" stroke="none"/>'],
    '2/50': ['Mutant', 'x-dna', '<path d="M6 2c0 10 12 10 12 20M18 2c0 10-12 10-12 20M7.5 6h9M7.5 18h9"/>'],
    '2/10': ['Mystique', 'orbit', '<path d="M20.341 6.484A10 10 0 0 1 10.266 21.85"/><path d="M3.659 17.516A10 10 0 0 1 13.74 2.152"/><circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/>'],
    '2/6': ['Observateur', 'binoculars', '<path d="M10 10h4"/><path d="M19 7V4a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3"/><path d="M20 21a2 2 0 0 0 2-2v-3.851c0-1.39-2-2.962-2-4.829V8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v11a2 2 0 0 0 2 2z"/><path d="M 22 16 L 2 16"/><path d="M4 21a2 2 0 0 1-2-2v-3.851c0-1.39 2-2.962 2-4.829V8a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2z"/><path d="M9 7V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v3"/>'],
    '2/8': ['Optimiste', 'sun', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'],
    '2/15': ['Pilier de Bar', 'beer', '<path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M9 12v6"/><path d="M13 12v6"/><path d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z"/><path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/>'],
    '2/51': ['Sylvestre', 'trees', '<path d="M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z"/><path d="M7 16v6"/><path d="M13 19v3"/><path d="M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5"/>'],
    '2/9': ['Vif', 'zap', '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>'],
    '2/13': ['Violent', 'angry', '<circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><path d="M7.5 8 10 9"/><path d="m14 9 2.5-1"/><path d="M9 10h.01"/><path d="M15 10h.01"/>'],
    '2/2': ['Volontaire', 'target', '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'],
    // Politique (14)
    '3/1': ['Agitateur', 'megaphone', '<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/>'],
    '3/10': ['Belliciste', 'x-tank', '<rect x="2" y="13" width="19" height="8" rx="4"/><path d="M6 13V6h8v7M14 9h8"/><circle cx="7" cy="17" r="1.1" fill="currentColor" stroke="none"/><circle cx="11.5" cy="17" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="17" r="1.1" fill="currentColor" stroke="none"/>'],
    '3/13': ['Bureaucrate', 'files', '<path d="M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/><path d="M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706z"/><path d="M5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1"/>'],
    '3/8': ['Démagogue', 'mic-vocal', '<path d="m11 7.601-5.994 8.19a1 1 0 0 0 .1 1.298l.817.818a1 1 0 0 0 1.314.087L15.09 12"/><path d="M16.5 21.174C15.5 20.5 14.372 20 13 20c-2.058 0-3.928 2.356-6 2-2.072-.356-2.775-3.369-1.5-4.5"/><circle cx="16" cy="7" r="5"/>'],
    '3/15': ['Laxiste', 'door-open', '<path d="M11 20H2"/><path d="M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561z"/><path d="M11 4H8a2 2 0 0 0-2 2v14"/><path d="M14 12h.01"/><path d="M22 20h-3"/>'],
    '3/4': ['Légaliste', 'gavel', '<path d="m14 13-8.381 8.38a1 1 0 0 1-3.001-3l8.384-8.381"/><path d="m16 16 6-6"/><path d="m21.5 10.5-8-8"/><path d="m8 8 6-6"/><path d="m8.5 7.5 8 8"/>'],
    '3/12': ['Magouilleur', 'x-bribe', '<circle cx="10" cy="6" r="4"/><path d="M16 2.3a4 4 0 0 1 0 7.4M2 16l4-2 6 2 7-3c2.5-1 4 1 2 2.5L13 22H2Z"/>'],
    '3/14': ['Moraliste', 'list-checks', '<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/>'],
    '3/16': ['Obscurantiste', 'eye-off', '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>'],
    '3/11': ['Pacifiste', 'x-peace', '<circle cx="12" cy="12" r="10"/><path d="M12 2V22M12 12L5 19M12 12L19 19"/>'],
    '3/17': ['Rationaliste', 'lightbulb', '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>'],
    '3/2': ['Réactionnaire', 'undo-2', '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>'],
    '3/3': ['Révolutionnaire', 'flag', '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>'],
    '3/6': ['Syndicaliste', 'x-crowd', '<circle cx="12" cy="7" r="3.5"/><path d="M6.5 21a5.5 5.5 0 0 1 11 0"/><circle cx="4" cy="9.5" r="2"/><circle cx="20" cy="9.5" r="2"/><path d="M1.5 18.5a3 3 0 0 1 2.5-3M22.5 18.5a3 3 0 0 0-2.5-3"/>'],
    // Combat (10)
    '4/1': ['Lutteur', 'x-fist', '<path d="M6 22V18L3 13Q2 10 5 10L7 12V6Q7 3 10 4V3Q12 1 14 3V5Q17 3 18 6V7Q21 5 21 9V13Q21 17 17 19V22Z M7 12H14Q17 12 17 10H11M10 4V9M14 5V9M18 7V11"/>'],
    '4/2': ['Arts Martiaux', 'x-kick', '<circle cx="6" cy="4" r="2"/><path d="m8 9 2 5 11-7M10 14v8M3 13l5-4 5-1"/>'],
    '4/11': ['Lame Rapide', 'x-fast', '<path d="M10 16 21 5V3h-2L8 14M5 12l7 7M8 16l-5 5M2 4h9M2 8h5"/>'],
    '4/12': ['Lame Précise', 'x-precise', '<path d="M12 2v20M8 18h8M8.5 3.5a6.5 6.5 0 0 0 0 11M15.5 3.5a6.5 6.5 0 0 1 0 11M2 9h4M18 9h4"/>'],
    '4/13': ['Lame Défensive', 'x-defense', '<path d="m13 13 4.5-2 4.5 2v3c0 3-2 4.5-4.5 6-2.5-1.5-4.5-3-4.5-6ZM2 21 15 3M2 14l7 5"/>'],
    '4/14': ['Lame Violente', 'x-heavy', '<path d="M5 13 15 3h6v6L11 19ZM3 11l10 10M8 16l-6 6"/>'],
    '4/15': ['Lame avec Panache', 'x-style', '<path d="M7 17c9-1 14-6 14-14-4 6-8 9-13 10M4 12c0 5 3 8 8 8M7 17l-5 5M7 2v6M4 5h6"/>'],
    '4/21': ['Tireur d\'Élite', 'crosshair', '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>'],
    '4/23': ['Guérilla', 'x-rifle', '<path d="M2 21v-7h20M2 21l7-7M14 14c0 3 1 5 3 7M12 9C7 9 5 7 4 2c5 0 8 2 8 7ZM12 9c5 0 7-2 8-7-5 0-8 2-8 7Z"/>'],
    '4/24': ['Desperado', 'x-revolver', '<rect x="7" y="4" width="6" height="8" rx="1.5"/><path d="M13 5h9v4h-9M7 6 4 3M7 10c-3 2-4 6-4 11h5c0-4 .5-6 2-9M9 16h2c3 0 4-2 4-7"/>'],
    // Pouvoirs, sorcellerie (12)
    '5/1': ['Abjuration', 'shield', '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>'],
    '5/2': ['Nécromancie', 'skull', '<path d="m12.5 17-.5-1-.5 1h1z"/><path d="M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="12" r="1"/>'],
    '5/3': ['Illusion', 'x-spiral', '<path d="M12 12a2 2 0 0 1 4 0 4.5 4.5 0 0 1-9 0 6.5 6.5 0 0 1 13 0 8.5 8.5 0 0 1-17 0 9 9 0 0 1 3-7"/>'],
    '5/4': ['Enchantement', 'x-ring', '<circle cx="12" cy="16" r="6"/><path d="M9 2h6l2 3-5 5-5-5ZM2 4l1.5 1.5M22 4l-1.5 1.5"/>'],
    '5/5': ['Magie Vitale', 'heart-pulse', '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>'],
    '5/6': ['Métamorphose', 'x-butterfly', '<path d="M12 7Q5 1 2 5Q0 11 8 12Q2 13 4 19Q7 23 12 15Q17 23 20 19Q22 13 16 12Q24 11 22 5Q19 1 12 7ZM12 7V16M10 4L12 7L14 4"/>'],
    '5/7': ['Altération', 'flask-conical', '<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2"/><path d="M6.453 15h11.094"/><path d="M8.5 2h7"/>'],
    '5/11': ['Élémentalisme - Feu', 'flame', '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>'],
    '5/12': ['Élémentalisme - Eau', 'droplet', '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>'],
    '5/13': ['Élémentalisme - Air', 'wind', '<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/><path d="M9.8 4.4A2 2 0 1 1 11 8H2"/>'],
    '5/14': ['Élémentalisme - Terre', 'mountain', '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>'],
    '5/31': ['Métamagie', 'layers', '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>'],
    // Pouvoirs, magie divine (11)
    '5/51': ['Divination', 'x-crystal', '<circle cx="12" cy="10" r="8"/><path d="M9 18L5 22H19L15 18M8 6Q5 9 7 12"/>'],
    '5/52': ['Démonologie', 'x-demon', '<path d="M5 10Q1 5 3 2L8 7M19 10Q23 5 21 2L16 7M5 13Q5 6 12 6Q19 6 19 13L16 19 12 22 8 19Z M7 12L10 14M17 12L14 14M9 18H15"/>'],
    '5/53': ['Hasard', 'x-dice', '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5" fill="currentColor" stroke="none"/><circle cx="16" cy="8" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="8" cy="16" r="1.5" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r="1.5" fill="currentColor" stroke="none"/>'],
    '5/54': ['Charme', 'heart', '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>'],
    '5/55': ['Druidisme', 'sprout', '<path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"/><path d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"/><path d="M5 21h14"/>'],
    '5/56': ['Chamanisme', 'x-drum', '<ellipse cx="12" cy="11" rx="9" ry="3"/><path d="M3 11v7c0 2 4 4 9 4s9-2 9-4v-7M9 8 5 2M15 8l4-6M8 14l4 7 4-7"/>'],
    '5/57': ['Spiritisme', 'ghost', '<path d="M9 10h.01"/><path d="M15 10h.01"/><path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"/>'],
    '5/58': ['Paladinat', 'x-paladin', '<path d="M4 21V10a8 8 0 0 1 16 0v11l-6-3v-5h3M4 21l6-3v-5H7M12 2v6"/>'],
    '5/60': ['Bouletitude', 'x-duck', '<path d="M9 11Q5 10 5 6Q5 2 9 2Q14 2 14 7Q14 11 19 12L22 10Q24 18 17 21H8Q1 20 2 15Q3 12 9 11ZM5 5L1 7 5 9"/><circle cx="9" cy="5.5" r=".7" fill="currentColor" stroke="none"/>'],
    '5/62': ['Cailloumancie', 'x-stone', '<path d="m2 19 2-9 6-5 7 2 5 7v5ZM10 5l2 7 10 2M12 12l-4 7"/>'],
    '5/63': ['Appel de Magmor', 'x-tentacles', '<path d="M7 17c0-5-4-5-4-9 0-3 4-3 4 0M12 17c0-5-2-6 0-11 1-4 7-4 7-.5 0 3-4 3-4 .5M17 17c0-3 4-3 4-6M2 21q2.5-2 5 0t5 0 5 0 5 0"/>'],
    // Pouvoirs psychiques (3)
    '5/101': ['Télépathie', 'x-telepathy', '<circle cx="5" cy="14" r="2.5"/><circle cx="19" cy="14" r="2.5"/><path d="M1.5 22a3.5 3.5 0 0 1 7 0M15.5 22a3.5 3.5 0 0 1 7 0M4 7a11 11 0 0 1 16 0M8.5 9.5a5 5 0 0 1 7 0"/>'],
    '5/102': ['Télékinésie', 'x-levitate', '<path d="m12 2 6 3v6l-6 3-6-3V5ZM6 5l6 3 6-3M12 8v6M8 18q4 2 8 0M4 20.5q8 3.5 16 0"/>'],
    '5/106': ['Projection Astrale', 'x-astral', '<circle cx="7" cy="13" r="3"/><path d="M2 22a5 5 0 0 1 10 0"/><circle cx="17" cy="5" r="3"/><path d="M14.5 12.5a5 5 0 0 1 7.5 4.5"/>'],
  };

  // ─── Styles ────────────────────────────────────────────────────────────────────────────────────

  // Carte d'un joueur : ni bouton PNJ, ni image de PNJ, d'objet ou de bâtiment
  const PLAYER_CARD = 'td > a.ds_game:not(:has(button.xmini, '
    + 'img.pull-left:is([src*="/2/npc/"], [src*="/2/mat/"], [src*="/2/map/"])))';
  // Grand drapeau (flag8.gif, 200 × 140) de chaque petit drapeau du site (f8.png, 20 × 13)
  const flagCss = (selector, property, layer = '::before') => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `
    ${selector}:has(img[src$="/2/world/f${n}.png"])${layer} { ${property}: url("//img7.kraland.org/2/world/flag${n}.gif"); }`).join('');
  // Poste, drapeau et barre de vie, à droite de la carte d'un joueur
  const PLAYER_SIDE = PLAYER_CARD + ' > .mention:has(img[src*="/2/world/f"])';

  // Cartes des groupes. Tout en CSS pour les avatars et les drapeaux : les groupes rechargés suivent d'eux-mêmes.
  // Un niveau inconnu garde l'image du site
  const LIFE = [1, 2, 3, 4, 5].map((n) => `img[src*="/2/pdv${n}."][height="8"]`).join(', ');

  const LIFE_CSS = `
    /* Barre de vie sous le drapeau : un trait fin et arrondi, comme les PV. L'image du site (20 × 8, pixelisée, à tour
       blanc) est poussée hors de son cadre, et la barre est peinte en fond. Son numéro donne le niveau, de 1 (plein) à 5 (vide). */
    ${LIFE} {
      --krr-vide: rgba(127, 127, 127, .35); object-fit: none; object-position: 200px 0; clip-path: inset(4px 0 0 round 2px);
      background: linear-gradient(var(--krr-vie, transparent) 0 0) 0 0 / var(--krr-niveau, 0) 100% no-repeat var(--krr-vide);
    }
    .krr-sombre :is(${LIFE}) { --krr-vide: #1c1e22; }
    img[src*="/2/pdv1."] { --krr-vie: #62c462; --krr-niveau: 100%; }
    img[src*="/2/pdv2."] { --krr-vie: #f2c94c; --krr-niveau: 75%; }
    img[src*="/2/pdv3."] { --krr-vie: #f89406; --krr-niveau: 50%; }
    img[src*="/2/pdv4."] { --krr-vie: #e5534b; --krr-niveau: 25%; }
    ${PLAYER_SIDE} :is(${LIFE}) { width: 52px; height: 5px; max-width: none; clip-path: inset(0 round 3px); }
  `;

  const AVATAR_CSS = `
    /* Avatar des joueurs en 50 × 50 au lieu de 32 × 32. La marge le centre dans la carte, haute de 60. */
    ${PLAYER_CARD} > img.pull-left[width="32"] {
      width: 50px; height: 50px; margin-top: -6px; margin-bottom: -6px; object-fit: cover;
    }
  `;

  const FLAG_CSS = `
    /* Drapeau du joueur en fond, estompé : par-dessus la couleur de la carte (survol compris), sous son contenu.
       Un peu plus large que la carte, pour cacher le bord sombre de l'image.
       À 15 %, le statut sous le nom garde un contraste d'au moins 4,5 sur les neuf drapeaux. */
    ${PLAYER_CARD} { position: relative; isolation: isolate; }
    ${PLAYER_CARD}::before {
      content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit;
      background: center / 106% auto no-repeat; opacity: .15;
    }${flagCss(PLAYER_CARD, 'background-image')}
  `;

  // À droite de la carte d'un joueur : sert à l'icône du poste et à la barre de vie
  const SIDE_CSS = `
    /* Icône du poste et drapeau en deux carrés égaux, et la barre de vie dessous, sur la largeur des deux (même sans poste,
       pour que les barres se comparent). Le petit drapeau (20 × 13) est flou à cette taille : le grand le recouvre, symbole au centre.
       S'il ne se charge pas, le petit reste visible. */
    ${PLAYER_SIDE} { display: grid; grid-template-columns: 24px 24px; gap: 4px; margin-top: 1px; }
    ${PLAYER_SIDE} > div { display: contents; }
    ${PLAYER_SIDE} br { display: none; }
    ${PLAYER_SIDE} :is(.krr-poste, img[src*="/2/world/f"]) { grid-area: 1 / 1; width: 24px; height: 24px; border-radius: 3px; }
    ${PLAYER_SIDE} img[src*="/2/world/f"] { grid-column: 2; object-fit: cover; object-position: center; }
    ${PLAYER_SIDE} img[src*="/2/pdv"] { grid-area: 2 / 1 / auto / span 2; justify-self: end; }
    ${PLAYER_SIDE}::after {
      content: ""; grid-area: 1 / 2; width: 24px; height: 24px; border-radius: 3px; background: center / cover no-repeat;
    }${flagCss(PLAYER_SIDE, 'background-image', '::after')}
  `;

  const GROUP_CSS = `
    /* Avatars centrés entre le bord de la carte et le nom, qui ne bouge pas : le site laisse 16 px à gauche
       et 3 à droite (posés dans la balise, d'où !important) */
    td > a.ds_game > img.pull-left[width="32"]:not([src*="/2/mat/"], [src*="/2/map/"]) {
      margin-left: -6px; margin-right: 9px !important;
    }
    /* Joueurs présents, en haut du Plateau */
    .krr-presents-plier { cursor: pointer; }
    .krr-presents > .panel-body:not([hidden]) { display: grid; grid-template-columns: repeat(auto-fill, minmax(34px, 1fr)); gap: 6px; }
    .krr-presents > .panel-body::before, .krr-presents > .panel-body::after { display: none; }
    .krr-present {
      aspect-ratio: 1; min-width: 0; padding: 0; overflow: hidden; cursor: pointer;
      border: 0; border-bottom: 3px solid var(--krr-empire); border-radius: 4px; background: none;
    }
    .krr-present { position: relative; }
    .krr-present > img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top; }
    .krr-present:is(:hover, :focus-visible) { outline: 2px solid #fff; outline-offset: 1px; }
    html:not(.krr-sombre) .krr-present:is(:hover, :focus-visible) { outline-color: #333; }
    @keyframes krr-vise { 0%, 60% { outline-color: #f2c94c; } 100% { outline-color: transparent; } }
    .krr-vise { outline: 3px solid transparent; outline-offset: -3px; animation: krr-vise 2.4s; }
    /* Dédicace Paninaar. !important : au survol, le site passe tout le texte de la carte en blanc */
    .krr-dedicace { display: inline-block; margin-left: 6px; color: #f2c94c !important; white-space: nowrap; cursor: pointer; }
    .krr-dedicace.krr-attente { color: #9aa0a6 !important; }
    html:not(.krr-sombre) .krr-dedicace { color: #b8860b !important; }
    html:not(.krr-sombre) .krr-dedicace.krr-attente { color: #767b80 !important; }
    .krr-dedicace > svg { width: 18px; height: 18px; vertical-align: -4px; }
    .krr-dedicace > .fa { margin-left: 3px; color: inherit !important; font-size: 11px; }
    .krr-fiche-nom > .krr-dedicace { margin-left: 0; }
    .krr-present-dedicace { position: absolute; top: 2px; right: 2px; width: 10px; height: 10px; border: 1px solid #1c1e22; border-radius: 50%; background: #f2c94c; }
    .krr-present-dedicace.krr-attente { background: #9aa0a6; }
    .krr-masque { display: none !important; }
    /* Vocations : notre icône à la place de l'image */
    img[data-krr-voc]:not([data-krr-voc=""]) { display: none !important; }
    .krr-voc { display: inline-block; vertical-align: middle; }
    .krr-type-court { display: none; }
    /* Bouton PNJ neutre : le site l'écrit en blanc sur presque blanc. !important : au survol, il repasse le texte en blanc. */
    :is(h4, .krr-fiche-nom) > .btn-secondary.xmini { background-color: #f0f0f0 !important; color: #272b30 !important; text-shadow: none; }
    .krr-employe.btn { pointer-events: none; cursor: default; background-image: none; text-shadow: none; box-shadow: none; }
    /* !important : au survol, le site passe tout le texte de la carte en blanc */
    .krr-employe.krr-rouge { background-color: #e5534b !important; border-color: #e5534b !important; color: #fff !important; }
    .krr-employe.krr-jaune { background-color: #f2c94c !important; border-color: #f2c94c !important; color: #272b30 !important; }
    /* Matériel : étoile dans un cadre de sa couleur */
    .krr-employe.krr-objet { background: none !important; }
    .krr-employe.krr-objet.krr-jaune { color: #f2c94c !important; }
    .krr-employe.krr-objet.krr-rouge { color: #e5534b !important; }
  `;

  const STAT_CSS = `
    .krr-stat-barre, .krr-stat-origine { display: none; }
    .krr-stat-colonne { float: none; clear: none; width: auto; overflow: hidden; }
    .krr-stat-colonne > .btn-group-xs { display: block; }
    /* Points de bâtiment : le bouton de la maison reste devant, sur toute la largeur du cadre */
    .krr-stat-colonne:has(.alert41) { padding-right: 15px !important; }
    .krr-stat-colonne > .btn-group-xs:has(> .alert41) { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .krr-stat.alert41 { flex: 1; }
    .krr-stat.btn {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; float: none;
      padding: 1px 0 6px; font-size: 12px; line-height: 18px; color: inherit;
      background: none; border: 0; box-shadow: none; text-shadow: none;
    }
    .krr-stat.btn:hover, .krr-stat.btn:focus { background: rgba(127, 127, 127, .15); }
    .krr-stat-compte > b { font-size: 14px; }
    .krr-stat-trait.progress { flex: 0 0 100%; height: 5px; margin: 1px 0 0; }
    .krr-stat-trait > .progress-bar { display: block; height: 100%; }
  `;

  // Traits et fonds en gris transparent, pour convenir au thème clair comme au thème sombre
  const CARD_CSS = `
    .krr-carte {
      background: var(--krr-carte-fond); border: 1px solid rgba(0, 0, 0, .4); border-radius: 6px;
    }
    .krr-carte > .panel-body { padding: 0; margin: 0; border: 0; background: none; box-shadow: none; }
    .krr-carte > .panel-body > * { margin: 0; border: 0; border-top: 1px solid rgba(127, 127, 127, .25); border-radius: 0; }
    .krr-carte > .panel-body > :is(br, .krr-carte-reste) { display: none; }
    /* En-tête : drapeau entier, puis tout est centré dessous. L'avatar passe devant, assez bas
       pour laisser voir l'emblème. Le drapeau est moins large que la carte : on découpe ses côtés unis
       (38 px sur 200) et eux seuls sont étirés ; le milieu, avec l'emblème, garde ses proportions.
       L'image déborde un peu de la bannière, qui en cache ainsi le bord sombre. */
    .krr-carte > .krr-carte-entete {
      display: flex; flex-direction: column; align-items: center; gap: 5px; isolation: isolate;
      padding: 30px 14px 12px; border: 0; background: none; text-shadow: none; color: inherit;
    }
    .krr-carte-entete::before {
      content: ""; position: absolute; inset: 0 0 auto; height: 110px; z-index: -1; clip-path: inset(0 round 5px 5px 0 0);
      background: rgba(127, 127, 127, .25); opacity: .85;
      border: 0 solid; border-image-slice: 0 38 fill; border-image-width: 0 calc(50% - 52px);
      border-image-outset: 4px 16px;
    }${flagCss('.krr-carte-entete', 'border-image-source')}
    /* Avatar entier : 100 de large, hauteur selon l'image (le site impose 79 × 79 dans la balise).
       Sans fond : une image transparente laisse voir la carte et le drapeau.
       Hauteur minimale : même avec une image très basse, le nom reste sous la bannière. */
    .krr-carte-entete > .btn.alert100 { background: none; box-shadow: none; border-radius: 8px; }
    .krr-carte-entete > .btn.alert100 > div { width: 100px !important; height: auto !important; min-height: 80px; }
    .krr-carte-entete > .btn.alert100 img { width: 100px; max-width: none; height: auto; padding: 0; border: 0; border-radius: 8px; background: none; }
    .krr-carte-nom { font-size: 17px; font-weight: bold; line-height: 1.2; text-align: center; }
    .krr-carte-entete > .btn.alert106 {
      padding: 0 4px; border: 0; background: none; box-shadow: none; text-shadow: none; color: inherit; white-space: normal;
    }
    .krr-carte-entete > .btn.alert106:hover { background: rgba(127, 127, 127, .15); }
    .krr-carte-poste { width: 22px; height: 22px; border-radius: 3px; object-fit: fill; vertical-align: middle; }
    .krr-carte-poste + img { display: none; }
    .krr-carte-entete > .mini { margin: 0; }
    .krr-carte-entete .fa-coins { color: #e0a030; }
    /* Icônes de classes : sans cadre de bouton, réparties sur toute la largeur d'un même bandeau */
    .krr-carte-entete > .krr-carte-classes {
      display: flex; align-self: stretch; justify-content: space-around; margin: 4px 0 0 !important; padding: 6px 4px;
      border-radius: 6px; background: rgba(127, 127, 127, .15);
    }
    .krr-carte-classes > .btn { margin: 0 !important; border: 0; background: none; box-shadow: none; text-shadow: none; color: inherit; }
    .krr-carte-classes > .btn > :is(img, .krr-voc) { display: block; border-radius: 4px; }
    .krr-carte-classes > .btn > .krr-voc { width: 30px; height: 30px; }
    /* Six segments de 4 px, espacés d'1 px */
    .krr-niveau {
      display: block; width: 29px; height: 4px; margin: 5px auto 0;
      background: linear-gradient(90deg, currentColor calc(var(--krr-niveau) * 5px), rgba(127, 127, 127, .45) 0);
      mask: repeating-linear-gradient(90deg, #000 0 4px, transparent 4px 5px);
    }
    .krr-carte-classes > .btn:hover > :is(img, .krr-voc) { outline: 2px solid; outline-offset: 2px; }
    /* Dans les coins de la bannière : l'étoile et la croix */
    .krr-carte-entete > :is(.btn.alert107, #slide-submenu) {
      position: absolute; top: 8px; width: 24px; height: 24px; padding: 0 !important; border: 0; border-radius: 4px;
      background: rgba(0, 0, 0, .55); box-shadow: none; color: #fff; font-size: 13px; line-height: 24px; text-align: center;
    }
    .krr-carte-entete > .btn.alert107 { left: 8px; }
    .krr-carte-entete > #slide-submenu { right: 8px; }
    .krr-carte :is(.krr-carte-classes, .krr-carte-etat)::before,
    .krr-carte :is(.krr-carte-classes, .krr-carte-etat)::after { display: none; }
    /* Caractéristiques : une seule bande */
    .krr-carte .krr-carte-caracs { display: grid; grid-template-columns: repeat(6, 1fr); padding: 10px 8px; }
    .krr-carte-caracs > .btn {
      float: none; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; text-shadow: none;
      color: inherit; line-height: 1.35;
    }
    /* Caractéristique boostée ou en malus : le vert ou le rouge du site passe sur le chiffre seul */
    .krr-carte-caracs > :is(.btn-success, .green) > strong { color: #2e8b2e; }
    .krr-carte-caracs > :is(.btn-danger, .red) > strong { color: #c9302c; }
    .krr-sombre .krr-carte-caracs > :is(.btn-success, .green) > strong { color: #6fcf6f; }
    .krr-sombre .krr-carte-caracs > :is(.btn-danger, .red) > strong { color: #f07b76; }
    .krr-carte-caracs > .btn ~ .btn { border-left: 1px solid rgba(127, 127, 127, .25); }
    .krr-carte-caracs > .btn:hover { background: rgba(127, 127, 127, .15); }
    .krr-carte-caracs strong { font-size: 16px; }
    .krr-carte .panel-default { background: none; box-shadow: none; }
    .krr-carte .panel-default > .panel-heading { padding: 9px 14px; border: 0; background: none; }
    .krr-carte .panel-default .panel-title { font-size: 14px; }
    /* Horloge, PV, PM et PP */
    .krr-carte .krr-carte-etat { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 18px; align-items: center; padding: 10px 14px !important; }
    .krr-carte-etat > * { float: none; width: auto; padding: 0; }
    /* Deux moitiés égales : l'horloge centrée dans la première, et la faim ou la charge sous chacune */
    .krr-carte-etat > :has(> .c100) { justify-self: center; }
    .krr-carte-etat .row { margin: 0; }
    .krr-carte-etat .krr-stat-colonne { padding: 0; }
    .krr-carte .c100 { margin: 0; background-color: rgba(127, 127, 127, .3); }
    /* Le cercle du site (80 px), en pixels entiers : 7 + 66 + 7. Son tour d'origine, de 6,4 px, arrondi par le navigateur,
       laissait dépasser le fond gris d'un côté. */
    .krr-carte .c100 :is(.bar, .fill) { width: 66px; height: 66px; border-width: 7px; }
    .krr-carte .c100::after { top: 7px; left: 7px; width: 66px; height: 66px; background-color: var(--krr-carte-fond); }
    .krr-carte .c100 > span { color: inherit; }
    /* Faim et charge : comme les PV, avec une icône à la place du nom */
    .krr-jauge { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; min-height: 25px; font-size: 12px; line-height: 18px; cursor: help; }
    .krr-jauge:empty { cursor: auto; }
    .krr-jauge > i { font-size: 11px; }
    .krr-jauge-success > i { color: #2e8b2e; }
    .krr-jauge-warning > i { color: #d97800; }
    .krr-jauge-danger > i { color: #c9302c; }
    .krr-sombre .krr-jauge-success > i { color: #6fcf6f; }
    .krr-sombre .krr-jauge-warning > i { color: #f89406; }
    .krr-sombre .krr-jauge-danger > i { color: #f07b76; }
    /* Actions : quatre par ligne, toutes de la même taille */
    .krr-carte .krr-carte-actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 12px 14px; }
    .krr-carte-actions > hr { display: none; }
    .krr-carte-actions > :not(.btn) { grid-column: 1 / -1; }
    .krr-carte-actions > .btn { padding: 6px 1px 5px; font-size: 11px; line-height: 1.3; white-space: normal; }
    .krr-carte-actions > .btn > i { display: block; margin-bottom: 3px; font-size: 16px; }
  `;

  // PV, PM et PP du site dans la carte redessinée, plus étroite : le bouton et sa barre côte à côte
  const STATS_OFF_CSS = `
    .krr-carte-etat .row { display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: 4px 6px; align-items: center; margin-bottom: 4px; }
    .krr-carte-etat .row::before, .krr-carte-etat .row::after { display: none; }
    .krr-carte-etat .row > * { float: none; width: auto; padding: 0; }
    .krr-carte-etat .row .btn { padding: 1px 4px; font-size: 11px; line-height: 1.5; }
    .krr-carte-etat .row .progress { margin: 0; }
  `;

  // Roue dentée et sa fenêtre
  const OPTIONS_CSS = `
    .krr-roue { float: right; margin: 0 10px 0 0; padding: 0; border: 0; background: none; color: inherit; line-height: inherit; cursor: pointer; }
    .krr-carte-entete > .krr-roue {
      position: absolute; top: 8px; right: 38px; width: 24px; height: 24px; margin: 0; border-radius: 4px;
      background: rgba(0, 0, 0, .55); color: #fff; font-size: 13px; line-height: 24px; text-shadow: none;
    }
    .krr-roue:hover > .fa { transform: rotate(45deg); }
    .krr-roue > .fa { transition: transform .2s; }
    .krr-options {
      box-sizing: border-box; width: 680px; max-width: calc(100vw - 20px); max-height: calc(100vh - 40px); margin: auto; padding: 0; overflow: hidden;
      border: 1px solid rgba(0, 0, 0, .5); border-radius: 8px; background: var(--krr-options-fond, #fff); color: inherit; box-shadow: 0 10px 40px rgba(0, 0, 0, .5);
    }
    .krr-options[open] { display: flex; flex-direction: column; }
    .krr-options::backdrop { background: rgba(0, 0, 0, .55); }
    .krr-options-titre, .krr-options-bas { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; background: rgba(127, 127, 127, .15); }
    .krr-options-titre > h3 { margin: 0; font-size: 17px; line-height: 1.3; }
    .krr-options-fermer { padding: 2px 6px; border: 0; background: none; color: inherit; font-size: 15px; opacity: .75; }
    .krr-options-fermer:hover { opacity: 1; }
    .krr-options-liste { flex: 1; min-height: 0; overflow: auto; padding: 4px 16px 14px; columns: 2; column-gap: 28px; }
    .krr-options fieldset { min-width: 0; margin: 0; padding: 12px 0 0; border: 0; break-inside: avoid; }
    .krr-options legend { float: left; width: 100%; margin: 0 0 4px; padding: 0; border: 0; color: inherit; font-size: 12px; line-height: 16px; opacity: .75; }
    .krr-option { clear: both; display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0; padding: 5px 0; font-weight: normal; cursor: pointer; }
    .krr-option-liee { padding-left: 14px; }
    .krr-option:has(:disabled) { opacity: .45; cursor: default; }
    .krr-option b { display: block; font-size: 13.5px; line-height: 1.3; }
    .krr-option small { display: block; font-size: 11.5px; line-height: 1.3; opacity: .75; }
    .krr-option > input {
      appearance: none; flex: none; position: relative; width: 34px; height: 18px; margin: 0; border-radius: 9px;
      background: rgba(127, 127, 127, .6); cursor: inherit; transition: background .15s;
    }
    .krr-option > input::before {
      content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .15s;
    }
    .krr-option > input:checked { background: #3d9a50; }
    .krr-option > input:checked::before { left: 18px; }
    .krr-option > input:focus { outline: none; }
    .krr-option > input:focus-visible { outline: 2px solid #5bc0de; outline-offset: 2px; }
    @media (max-width: 600px) { .krr-options-liste { columns: 1; } }
    @media (prefers-reduced-motion: reduce) { .krr-roue > .fa, .krr-option > input, .krr-option > input::before { transition: none; } }
  `;

  // Boutons des pages « Jouer », sous la carte
  const PAGES_CSS = `
    .krr-jouer > .dropdown-menu, .krr-jouer > a > .caret { display: none !important; }
    /* Toujours la largeur de la carte. Un nom long (« Personnage ») élargit un peu son bouton au lieu d'en sortir. */
    .krr-pages {
      container-type: inline-size; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(min-content, 1fr);
      gap: 4px; margin: -10px 0 20px;
    }
    .krr-page {
      padding: 9px 4px 7px; border: 1px solid rgba(0, 0, 0, .4); border-bottom: 3px solid var(--krr-page-couleur); border-radius: 6px;
      background: linear-gradient(rgba(255, 255, 255, .13), rgba(255, 255, 255, 0)) var(--krr-pages-fond);
      color: inherit; font-size: 11px; line-height: 1.3; text-align: center;
    }
    /* Carte fermée par sa croix : le site réduit la colonne (col-md-1). Les boutons s'empilent sous « Fiche »,
       au lieu de passer derrière les cadres ; sous 992 px, la colonne garde toute la largeur de la page. */
    .col-md-1 > .krr-pages { margin-top: 4px; }
    .mini-submenu.krr-page {
      box-sizing: border-box; width: 70px; border-color: rgba(0, 0, 0, .4); border-bottom-color: var(--krr-page-couleur); cursor: pointer;
      font-size: 10px;
    }
    .mini-submenu.krr-page > .icon-bar { display: none; }
    @media (min-width: 992px) {
      /* 70 px : la colonne en fait 50 à 70 selon la fenêtre, et la gouttière de 30 px qui suit absorbe l'écart */
      .col-md-1 > .krr-pages { width: 70px; grid-auto-flow: row; grid-auto-columns: auto; grid-template-columns: 100%; }
    }
    /* Carte étroite (220 px dans une fenêtre moyenne) */
    @container (max-width: 260px) { .krr-page { padding-left: 1px; padding-right: 1px; font-size: 10px; } }
    .krr-page > i { display: block; margin-bottom: 5px; font-size: 19px; color: var(--krr-page-couleur); }
    .krr-page:hover, .krr-page:focus { color: inherit; text-decoration: none; filter: brightness(1.2); }
  `;

  const ITEMS_CSS = `
    .krr-materiel {
      background: var(--krr-materiel-fond); border: 1px solid rgba(0, 0, 0, .4); border-radius: 6px; overflow: hidden;
      margin-bottom: 20px;
    }
    .krr-materiel > .panel { margin: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
    .krr-materiel > .panel + .panel { border-top: 1px solid rgba(127, 127, 127, .25); }
    /* Titre aéré dessus comme dessous quand la catégorie est repliée ; ouverte, ses objets remontent un peu */
    .krr-materiel > .panel > .panel-heading { padding: 10px 14px; border: 0; background: none; }
    .krr-materiel > .panel > .panel-heading > .panel-title { font-size: 12px; line-height: 16px; opacity: .75; }
    .krr-materiel > .panel > .panel-body { margin: -6px 0 0; padding: 0 6px 6px; border: 0; background: none; box-shadow: none; }
    /* Charge totale, comme les PV */
    .krr-charge.well { padding: 10px 14px; }
    .krr-charge-ligne { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; font-size: 13px; line-height: 18px; }
    .krr-charge-ligne b { font-size: 15px; }
    .krr-charge-ligne > .krr-stat-trait.progress { margin-top: 3px; }
    .krr-charge-reste { margin-top: 8px; font-size: 12px; line-height: 16px; opacity: .75; }
    .krr-surcharge .krr-stat-compte { color: #e5534b; }
    /* Une ligne : image, nom (et note dessous), charge et étoile */
    .krr-materiel .krr-ligne.ds_game {
      display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; column-gap: 10px; align-items: center; align-content: center;
      min-height: 48px; margin: 0; padding: 4px 8px; border: 0; border-radius: 4px; background: none; box-shadow: none;
    }
    .krr-materiel .krr-ligne.ds_game:hover { background: rgba(127, 127, 127, .15); }
    .krr-materiel .krr-ligne::before, .krr-materiel .krr-ligne::after { display: none; }
    /* !important : le site pose ses marges dans la balise, et ses flottants avec !important */
    .krr-ligne > img {
      grid-area: 1 / 1 / span 2 / 2; float: none !important; box-sizing: content-box; margin: 0 !important; padding: 3px;
      border: 1px solid rgba(127, 127, 127, .25); border-radius: 5px; background: none;
    }
    .krr-ligne:has(.krr-jaune) > img { border-color: #f2c94c; }
    .krr-ligne:has(.krr-rouge) > img { border-color: #e5534b; }
    .krr-ligne > h4 { grid-area: 1 / 2 / span 2 / 3; margin: 0; font-size: 15px; line-height: 1.25; text-wrap: balance; }
    .krr-ligne > p { display: none; }
    .krr-ligne-note > h4 { grid-row: 1; }
    .krr-ligne-note > p { display: block; grid-area: 2 / 2; margin: 0; font-size: 12px; line-height: 1.3; opacity: .75; }
    .krr-ligne > .mention { grid-area: 1 / 3 / span 2 / 4; float: none !important; white-space: nowrap; }
    /* Objet à étoile : sa note (artiste, qualité) passe sous la charge, pour tenir sur une ligne */
    .krr-ligne-note:has(.krr-objet) > .mention { grid-row: 1; }
    .krr-ligne-note:has(.krr-objet) > p { grid-column: 2 / 4; }
    /* Ajout d'un autre script (contenu d'un véhicule…) : dessous, sur toute la largeur, et non dans la colonne de l'image */
    .krr-ligne > :is(:not(img, h4, p, .mention), img ~ img, h4 ~ h4, p ~ p, .mention ~ .mention) { grid-area: auto / 1 / auto / -1; min-width: 0; }
    .krr-ligne > p ~ p { display: block; }
  `;

  // Numéro de l'icône de base de chaque type d'objet, d'après la « Liste du Matériel » des règles
  const ITEM_ICONS = `
    1000 Trésor|1011 Or|1021 Bois|1031 Pierre|1051 Métal|1052 Uranium|1061 Cuir|1062 Laine|1071 Pétrole|
    1072 Logique Brute|1101 Légume|1102 Fruit|1103 Céréale|1106 Poisson|1107 Viande|1108 Poisson Exceptionnel|
    1111 Tarte à la Crème|1112 Bonbon|1113 Tarte à la Crème Enchantée|1121 Ration de Survie|1137 Champignon|
    1138 Champignonz|1152 Fenouil|1154 Speculoos|1156 Oiseau Rare|1158 Gousse d'Ail|1166 Loukoum|1183 Œuf Mutant|
    1184 Pomme Transgénique|1191 Œuf de Pâques|1201 Salade|1202 Repas avec Poisson|1203 Repas avec Viande|
    1204 Repas de Luxe|1205 Petit Déjeuner|1206 Glace|1211 Tambouille|1212 Soupe Populaire|1235 Hamburger|
    1237 Omelette aux Champignons|1250 Soupe de Homard et Tortue|1264 Plat de Spaghettis|1265 Pizza|
    1301 Jus de Fruit|1311 Café|1312 Thé|1321 Bière|1322 Vin|1331 Whisky|1337 Pikron|1344 Liqueur de Banane|
    1349 Alcool de Cactus|1350 Zubrowkra|1351 Vodka|1354 Gnôle|1355 Thé du Grand Jardin|1356 Alcool de Patates|
    1358 Shlibuvsky|1359 Pourprovilloise|1360 Vin Pourpre|1369 Liqueur Moldave|1382 Tequila|1393 Rhum|1601 Fleur|
    1602 Bruyère|1603 Jasmin|1604 Jonquille|1605 Myosotis|1606 Œillet|1607 Rose|1608 Fleur des Glaces|
    1611 Plante Médicinale|1621 Plante Magique|1701 Mouton|1702 Vache|1703 Téteux Parasite|1704 Cheval|2011 Lingot|
    2021 Planche|2022 Papier|2031 Poudre Noire|2032 Brique|2033 Verre|2034 Caillou|2041 Acier|2051 Plastique|
    2052 Caoutchouc|2061 Textile|2076 Carte Electronique|2081 Pneu|2082 Moteur|2101 Corde|
    2102 Matériel de Faussaire|2103 Jumelles|2104 Équipement de Survie|2105 Outils de Voleur|2106 Trappe|2107 Lime|
    2108 Stéthoscope|2109 Truelle|2110 Casque de Chantier|2111 Canne à Pêche|2112 Pioche|2121 Lanterne|
    2122 Machine à Pomper|2198 Gadget|2199 Clef Vierge|2201 Cadenas|2202 Grille|2203 Porte Blindée|
    2204 Alarme Électronique|2205 Défense Laser|2206 Coffre-Fort|2210 Porte Barricadée|2211 Télévision|2212 Caméra|
    2213 Extincteur|2214 Mobilier|2215 Armature Antisismique|2216 Climatiseur|2231 Nain de Jardin|2241 Autel|
    2291 Cour|2292 Infirmerie|2293 Cabine Téléphonique|2501 Manuel de Baratin|2502 Livre de Comptes|
    2503 Code Juridique|2504 Livre Saint|2505 Manuel des Mystères|2506 Petit Livre Rouge de Red*Star|
    2507 Recueil des Slogans du Palladium|2508 Collection de Cartes Bishônens|2509 Codex Evgueni|
    2510 Prospectus Électoral|2511 Livre|2512 Jeu de Cartes|2513 Manuel de bricolage|2514 Réglementation|2515 Plan|
    2520 Avion en Papier|2521 Journal|2531 Livre de Cuisine|2532 Portrait de la Grande Déesse|
    2533 Plan de Cambrousse|2599 Faux Papiers|2601 Médicament Anti-Paralysie|2602 Médicament Anti-Mystiphrénie|
    2603 Médicament Anti-Putréfaction|2604 Médicament Anti-Bolopolisme|2605 Médicament Anti-Elmérisme|
    2606 Médicament Anti-Cécité|2607 Médicament Anti-Anorexie|2608 Médicament Anti-Dépression|
    2609 Médicament Anti-Iglootisme|2610 Médicament Anti-Allergie Magique|2611 Médicament Anti-Stress|
    2612 Médicament Anti-Malignisme|2619 Médicament Anti-Drogue|2620 Vaccin|2621 Baume de Soins|2622 Poison|
    2623 Virus|2624 Poudre de Silence|2625 Gaz Lacrymogène|2626 Vitamine Jukramine|2627 Poison Lent|2631 Drogue|
    2632 Acide|2633 Fiole de Vomi Sbleune|2710 Lettre d'Auguste à Auguste|2711 Lettre|2712 Carte|2721 Enveloppe|
    2722 Colis|3041 Santiags à Roulettes|3042 Oreiller|3043 Patins à Glace|3044 Écharpe du Tovaritch Football Club|
    3045 Manteau en Poils de Yak|3046 Uniforme Warrior 3000|3051 Chaussures de Combat|3053 Panoplie de Discrétion|
    3054 Trousse de Maquillage|3055 Cape|3056 Vêtement Chic|3057 Cagoule|3058 Chaussette Monarchique|3061 Sac à Dos|
    3062 Valise|3071 Tente|3075 Filet de pêche|3081 Parfum|3082 Shampoing Goréal|3083 Peinture Viridienne|
    3084 Huile de Massage|3091 Fausse Main|3501 Détonateur|3502 Ordinateur|3503 Trousse Médicale|
    3504 Agenda Électronique|3505 Radio|3506 Montre|3507 Téléphone Portable|3508 Localisateur|3509 Mouchard|
    3510 Lunette de Visée|3521 Déflecteur Anti-Termondique|4001 Bâton|4002 Couteau|4003 Épée Courte|4004 Hache|
    4005 Épée Longue|4006 Hallebarde|4011 Épée Magique|4021 Machette|4091 Rasoir|4099 Polochon|4101 Fronde|4111 Arc|
    4112 Arc Long|4121 Revolver|4131 Fusil|4132 Mitraillette|4133 Fusil de Chasse|4141 Lance-Roquettes|
    4151 Lance-Flammes|4191 Fouet|4201 Pierre de Fronde|4202 Flèche|4203 Balle|4204 Roquette|4251 Bombe|
    4301 Bouclier|4302 Casque|4303 Gilet Pare-Balles|4304 Cuirasse|4351 Plaque de Protection|4401 Missile|
    4402 Missile Nucléaire|5101 Voiture|5102 Voiture de Sport|5103 Camionnette|5104 Camion|5105 Bus|5106 Moto|
    5107 Moto de Course|5108 Vélo|5111 Cheval Dressé|5201 Kayak|5202 Vedette|5203 Voilier|5204 Caravelle|5205 Cargo|
    5211 Radeau|5301 Montgolfière|5302 Hélicoptère|5303 Jet Privé|5401 Composant de Véhicule Militaire|
    5411 Composant de Navire de Guerre|5421 Composant d'Avion Militaire|5501 Essence|5511 Énergie (Homme)|
    5512 Énergie (Bois)|5513 Énergie (Déchet)|5514 Énergie (Pétrole)|5515 Énergie (Uranium)|
    5601 Siège Supplémentaire|5602 Système Antivol|5603 Réservoir Supplémentaire|5604 Catalyseur|
    6001 Pentacle de Naar|6002 Anneau en Or|6003 Bague|6004 Collier en Or|6101 Guitare|6102 Ukulele|6103 Harmonica|
    6104 Tambour|6105 Ocarina|6901 Boîte Kra20Kra|6902 Mini-Lexpagette Articulée|6903 Boule à Neige de Tokyo-3|
    6904 Écran Magique Dukisse|6905 Canard en Plastique|6906 Cube Capsien|6907 Badge Libère ta Liberté|
    6908 Statuette de Shneider Phineras|6909 Norgakra en Plastique|6910 Ours en Peluche|6911 Photo Érotique|
    6912 Tableau|6913 Tchou Râleur|6914 Karash en Peluche|6915 Cigare|6916 Sculpture|6917 Petite Voiture|
    6918 Petit Poney|6921 Objet Souvenir|6930 Savonnette|6931 Enclume|6932 Parapluie Blindé|
    6933 Paire de Boules Quiès|6934 Crâne de Démon|6935 Banane Sauteuse|6936 Punching-Ball|6937 Bille de Verre|
    6938 Chenille en Chiffon|6939 Anneaux de Couleur|6940 Insigne Militaire du Valégro|
    6941 Insigne Militaire Kralandais|6942 Insigne Militaire Brun|6943 Insigne Militaire Palladionaute|
    6944 Insigne Militaire Seelien|6945 Insigne Militaire Paradigmien|6946 Insigne Militaire Elmérien|
    6947 Insigne Militaire Confédéré|6948 Insigne Militaire Ruthvène|6949 Insigne Militaire Rose|6950 Ossements|
    6951 Vieille Godasse|6952 Œil Arraché|6953 Ballot de Thé|6961 Objet|6962 Déchet|6998 Objet Inconnu|
    6999 Cadeau de Noël|7001 Pioche miniature de mineur kralandais|7002 Casque Ranger Jaune|
    7003 Carte de membre redstarlinien|7004 Slip neuf sous blister 1er Elu|7005 Jambe de bois de Woodenleg|
    7006 Canard de Bouletie|7007 Yahourt Appleburry|7008 Palladollar en Chocolat|7009 Masque de la Darkette|
    7010 String de chasteté|7011 Boule à facettes|7012 Code honneur elmérien|7013 Sbleune rouge|7014 Sbleune vert|
    7015 Sbleune jaune|7016 Cactus en pot|7017 Briquet rouge|7018 Briquet brun|7019 Briquet jaune|7020 Briquet bleu|
    7021 Briquet vert|7022 Briquet mauve|7023 Briquet gris|7024 Briquet noir|7025 Peluche troll|
    7027 Langue de Bolo Polo|7028 Bouby|7029 Bateau dans une bouteille|7030 Carotte des glaces|7031 Clef de Bunker|
    7032 Masque éco-terroriste (no 1)|7033 Masque éco-terroriste (no 2)|7034 Grenade en plastique|7035 Bishônen n°1|
    7036 Bishônen n°2|7037 Bishônen n°3|7038 Bishônen n°4|7039 Bishônen n°5|7040 Bishônen n°6|7041 Bishônen n°7|
    7042 Bishônen n°8|7043 Poungi Articulé|7044 Ecrou de la machine Krapulax|7045 Marqueur poisse|
    7046 Bat Boomerang|7047 Bûcher portatif|7048 Dark bougie naariste|7049 Plante carnivore en plastique|
    7050 Bonnet de Noël|7051 Flocon de neige en cristal|7052 Poupée gonflable Mère Noël|
    7053 Petit Papa Noël du Désert|7054 Père Vert, Grinch|7055 Fausse Moustache|7056 Nounours Blofeld II|
    7057 Nœud rose|7058 Lunettes Ma vie en Rose|7059 Carte membre de l´Empire Rose Rechargé|7060 wPhone 4000|
    7061 Marionnette de chat pour ventriloque|7062 La Perfection à l´État rose|
    7063 Action Emperor Ernst Blofeld 2 pour officiers|7064 Action Emperor Ernst Blofeld 2 pour enfants|
    7065 Cyber-télécommande|7066 Casque de Clone Warrior 4000|7067 Pinceau de peinture Rose|
    7068 Clone d´Ernst Blofeld II|7069 Collier à clochette|7070 Gros bouton rose|7071 Kit-à-ondes|
    7072 Boule de Noël de l´Empire Rose|7101 Vraie Résine de Démon Brun|7102 Potion de Soins|
    7103 Potion de Rapidité|7104 Potion Neutralisante|7105 Potion Amnésique|7106 Élixir de Vision|
    7107 Philtre d'Amour|7108 Potion de Lenteur|7111 Poudre d'Escampette|7199 Potion Inconnue|
    7201 Bracelet de Force|7202 Diadème Psychique|7203 Collier de Charme|7204 Anneau de Pouvoir|
    7205 Arcane de la Connaissance|7206 Globe de Cristal|7207 Collier de Protection|7221 Repoussoir à Monstres|
    7222 Baguette Magique|7231 Pierre de Pouvoir (I)|7232 Pierre de Pouvoir (II)|7233 Pierre de Pouvoir (III)|
    7299 Parchemin|7301 Encens|7302 Cierge|7501 Calice Nabla|7503 Siège Sacré de Naar|7505 Pièce Porte-Bonheur|
    7507 Petite Culotte Sacrée|7509 Fleur Éternelle|7510 Vase Florissant|7511 Ovule Sacré|7513 Bâton de Vérité|
    7514 Casque de Saint-Evgueni|7515 Saint Kraal|7516 Couronne de Ruthvénie|7519 L'Art de Gouverner Elmer Caps|
    7520 Sceptre Décarboné de Sibéria|7521 Canard en Plastique de Chambou|7527 Rounne d'Acc|
    7533 Bouteille de Gontrand de la Mortandière|7535 Manuscrit Original de Banshee!!!|
    7539 Gravures Érotiques d'Hélène Nipournicontre|7540 Décret d'Annexion Préventive|7541 Perruque Cache-Misère|
    7542 Dosimètre du Dernier Vivant|7547 Fourchette du Goûteur Royal|7551 Turban d'Iznogoud|7552 Lampe à Mysti|
    7553 Unaussprechlichen Strukturen von Shinsei|7558 Arcanes Stratégiques de Franck le Mégalo|
    7559 L'Art Diplomatique de Shinji|7560 Philosophie Syncrétique de Franck Mysti|7567 Bouton Airpé|
    7571 Nuisette de Disco|7572 Armure d'Or|7575 Traité de Propriété du Niarkalistan|
    7576 Méta-Concepts de Bolo Polo|7577 Clef de la Prison des Mystères|7578 Bretelles de Donjon|
    7580 Statistiques du Pr. Jhiday|8101 Billet de Loterie|8102 Billet de Musée|8110 Action|
    8111 Bon d'État - Kraland|8112 Bon d'État - Empire Brun|8113 Action Palladium Corp|
    8114 Bon d'État - Théocratie Seelienne|8115 Bon d'État - Paradigme Vert|8116 Bon d'État - Khanat Elmérien|
    8117 Bon d'État - Confédération Libre|8118 Bon d'État - Royaume de Ruthvénie|9101 Prostituée|9102 Prostitué|
    9103 Courtisane|9104 Bishônen|9110 Chambre|9111 Soin|9112 Soutien Psychologique|9121 Discussion Philosophique|
    9131 Voyage en Bateau|9132 Voyage en Train|9133 Voyage en Avion|9199 Épuration|9401 Stage - Baratin|
    9402 Stage - Combat Mains Nues|9403 Stage - Combat Contact|9404 Stage - Combat Distance|9405 Stage - Commerce|
    9406 Stage - Démolition|9407 Stage - Discrétion|9408 Stage - Éloquence|9409 Stage - Falsification|
    9410 Stage - Foi|9411 Stage - Informatique|9412 Stage - Médecine|9413 Stage - Observation|
    9414 Stage - Organisation|9415 Stage - Pouvoir|9416 Stage - Séduction|9417 Stage - Survie|9418 Stage - Vol|
    9501 Implant - Baratin|9502 Implant - Combat Mains Nues|9503 Implant - Combat Contact|
    9504 Implant - Combat Distance|9505 Implant - Commerce|9506 Implant - Démolition|9507 Implant - Discrétion|
    9508 Implant - Éloquence|9509 Implant - Falsification|9510 Implant - Foi|9511 Implant - Informatique|
    9512 Implant - Médecine|9513 Implant - Observation|9514 Implant - Organisation|9515 Implant - Pouvoir|
    9516 Implant - Séduction|9517 Implant - Survie|9518 Implant - Vol|9801 Artefact Sans Effet|
    9802 Artefact Utilisable|9803 Artefact Consommable|9804 Artefact de Téléportation|9805 Coffre|
    9806 Clef du Coffre|9807 Artefact de Position|9808 Artefact Installable|9811 Artefact Force +1|
    9812 Artefact Volonté +1|9813 Artefact Charme +1|9814 Artefact Gestion +1|9815 Artefact Intelligence +1|
    9816 Artefact Perception +1|9821 Artefact Baratin +1|9822 Artefact Combat Mains Nues +1|
    9823 Artefact Combat Contact +1|9824 Artefact Combat Distance +1|9825 Artefact Commerce +1|
    9826 Artefact Démolition +1|9827 Artefact Discrétion +1|9828 Artefact Éloquence +1|
    9829 Artefact Falsification +1|9830 Artefact Foi +1|9831 Artefact Informatique +1|9832 Artefact Médecine +1|
    9833 Artefact Observation +1|9834 Artefact Organisation +1|9835 Artefact Pouvoir +1|9836 Artefact Séduction +1|
    9837 Artefact Survie +1|9838 Artefact Vol +1|9841 Artefact de Temps|9842 Artefact de Moral|
    9843 Artefact de Soin|9844 Artefact de Puissance|9845 Artefact de Confort|9846 Artefact de Bonne Santé|
    9847 Artefact Majeur de Temps|9848 Artefact Majeur de Moral|9849 Artefact Majeur de Soin|
    9850 Artefact Majeur de Puissance|9851 Artefact Majeur de Confort|9852 Artefact Majeur de Bonne Santé|
    9998 Vieille Clef|9999 Clef
  `;

  const INSTALL_CSS = `
    .krr-installations { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 14px; }
    .krr-installations::before, .krr-installations::after { display: none; }
    .krr-installations > .krr-installation {
      display: flex; margin: 0; padding: 3px; border: 1px solid rgba(127, 127, 127, .25); border-radius: 5px; background: none; box-shadow: none;
    }
    .krr-installations > .krr-installation:is(:hover, :focus-visible) { background: rgba(127, 127, 127, .25); }
    .krr-installation > :not(img) { display: none; }
    .krr-installation > img { margin: 0 !important; background: none; }
    .krr-installation:has(.krr-jaune) { border-color: #f2c94c !important; }
    .krr-installation:has(.krr-rouge) { border-color: #e5534b !important; }
    /* Tableaux et sculptures : la charge est un simple texte, à côté de l'étoile, qui reste */
    .krr-oeuvre > .mention { font-size: 0; }
    .krr-oeuvre > .mention > .krr-employe { font-size: 10px; }
    /* Leur ligne d'origine, sous les images */
    .krr-installations > a.ds_game:not(.krr-installation) { order: 1; flex: 0 0 100%; margin: 0; border-radius: 4px; }
  `;

  // En-tête de la fenêtre d'un personnage : drapeau en fond pour un joueur, comme sur sa carte
  const SHEET_CSS = `
    h3.krr-fiche {
      position: relative; isolation: isolate; display: flex; align-items: center; gap: 14px; overflow: hidden;
      margin: 14px 0 0; padding: 10px 12px; border-radius: 6px 6px 0 0; background: rgba(127, 127, 127, .12); font-size: 14px; line-height: 1.43;
    }
    .krr-fiche-joueur::before { content: ""; position: absolute; inset: 0; z-index: -1; background: center / 106% auto no-repeat; opacity: .28; }
    ${flagCss('.krr-fiche-joueur', 'background-image')}
    .krr-fiche > .pull-right { float: none !important; flex: none; }
    .krr-fiche > .pull-right > img { display: block; width: 80px; height: 80px; border-radius: 6px; object-fit: cover; }
    .krr-fiche-pnj > .pull-right > img { width: 64px; height: 64px; }
    .krr-fiche-infos { flex: 1; min-width: 0; }
    .krr-fiche-nom { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 7px; font-size: 20px; font-weight: bold; line-height: 1.2; overflow-wrap: anywhere; }
    .krr-fiche-nom > .btn { pointer-events: none; }
    .krr-fiche-nom > .btn-secondary { border-color: rgba(127, 127, 127, .5); }
    .krr-fiche-statut { overflow-wrap: anywhere; }
    .krr-fiche-etat { display: flex; align-items: center; gap: 5px; margin-top: 6px; }
    .krr-fiche-etat > .krr-poste, .krr-fiche-drapeau { flex: none; width: 22px; height: 22px; border-radius: 3px; }
    /* Le grand drapeau recouvre le petit, flou à cette taille */
    .krr-fiche-drapeau { position: relative; overflow: hidden; }
    .krr-fiche-drapeau > img { display: block; width: 22px; height: 22px; object-fit: cover; }
    .krr-fiche-drapeau::after { content: ""; position: absolute; inset: 0; background: center / cover no-repeat; }
    ${flagCss('.krr-fiche-drapeau', 'background-image', '::after')}
    .krr-fiche-vie, .krr-fiche-pv { width: 130px; margin-left: 4px; }
    .krr-fiche-vie { display: flex; }
    .krr-fiche-vie > :is(${LIFE}) { width: 130px; height: 5px; clip-path: inset(0 round 3px); }
    .krr-fiche-pv { display: flex; flex-wrap: wrap; justify-content: space-between; font-size: 12px; font-weight: normal; line-height: 16px; }
    /* Groupe, profil et kramail */
    .krr-fiche > .krr-fiche-liens { order: 1; align-self: flex-start; display: flex; gap: 6px; margin: 0 !important; }
    .krr-fiche-liens > a, .krr-fiche-liens > a.btn {
      display: flex; align-items: center; justify-content: center; box-sizing: border-box; width: 28px; height: 28px; padding: 0;
      border: 0; border-radius: 5px; background: rgba(0, 0, 0, .5); box-shadow: none; color: #fff; font-size: 12px; text-decoration: none;
    }
    .krr-fiche-liens > a:is(:hover, :focus-visible) { background: rgba(0, 0, 0, .75); color: #fff; }
    .krr-fiche-liens > a > .fa { color: inherit; font-size: 12px; }
    /* Description */
    .krr-fiche-lire {
      display: block; width: 100%; padding: 7px; border: 0; border-radius: 0 0 6px 6px; background: rgba(127, 127, 127, .2);
      color: inherit; font-size: 12px; line-height: 16px; text-align: center;
    }
    .krr-fiche-lire:hover { background: rgba(127, 127, 127, .32); }
    .krr-fiche-lire > .fa { margin: 0 5px; font-size: 11px; }
    .krr-fiche-lire[aria-expanded="true"] { border-radius: 0; }
    .krr-fiche-texte:not([hidden]) {
      min-height: 0 !important; max-height: 40vh; overflow: auto; padding: 10px 14px; border-radius: 0 0 6px 6px;
      background: rgba(127, 127, 127, .1); overflow-wrap: anywhere;
    }
    /* Paragraphe vide du site, qui écarterait la description de son bouton */
    .krr-fiche-texte[hidden], .krr-fiche-lire + p:empty { display: none; }
    .krr-fiche-texte img { max-width: 100%; height: auto; }
    .krr-fiche ~ .panel { margin-top: 14px; }
    @media (max-width: 480px) {
      h3.krr-fiche { flex-wrap: wrap; }
      .krr-fiche > .krr-fiche-liens { order: 0; margin-left: auto !important; }
      .krr-fiche-infos { flex: 0 0 100%; }
    }
  `;

  // Fenêtres d'action (« Donner »…) : la liste du nombre d'objets garde sa largeur. Sinon un nom d'objet très long
  // l'écrase, et le chiffre choisi ne se voit plus.
  const WINDOW_CSS = `
    .modal td > select.form-control[name^="c["] { width: auto; }
    /* Un nom long sans espace se coupe, au lieu de sortir de la fenêtre */
    .modal td:has(> select.form-control[name^="c["]) + td { overflow-wrap: anywhere; }
  `;

  const SHOP_CSS = `
    /* Une ligne : image, nom (et nom personnalisé dessous), stock, prix, second prix.
       Les colonnes sont celles du cadre, partagées par toutes les lignes : stocks et prix restent alignés. */
    .krr-commerce.panel-body {
      display: grid; grid-template-columns: 38px minmax(0, 1fr) auto auto auto; column-gap: 10px; align-content: start;
      padding: 4px 6px 6px; container-type: inline-size;
    }
    .krr-commerce.panel-body::before, .krr-commerce.panel-body::after { display: none; }
    .krr-commerce > * { grid-column: 1 / -1; min-width: 0; }
    .krr-commerce > .krr-article {
      display: grid; grid-template-columns: subgrid;
      align-items: center; align-content: center;
      min-height: 34px; margin: 0; padding: 3px 8px; border: 0; border-radius: 4px; background: none; box-shadow: none;
    }
    .krr-commerce > .krr-article:hover { background: rgba(127, 127, 127, .15); }
    .krr-commerce > .krr-article-cache { display: none; }
    .krr-commerce > .krr-article::before, .krr-commerce > .krr-article::after { display: none; }
    .krr-article > img {
      grid-area: 1 / 1 / span 2 / 2; float: none !important; width: 28px; height: 28px; margin: 0 !important;
      border-radius: 4px; background: none;
    }
    .krr-article > h4 { grid-area: 1 / 2 / span 2 / 3; margin: 0; font-size: 14px; line-height: 1.2; }
    .krr-article > h4 > i { font-size: 11px; opacity: .55; margin-left: 3px; }
    .krr-article > h4 > .fa-square { display: none; }
    .krr-article > p { display: none; }
    .krr-article-note > h4 { grid-row: 1; }
    .krr-article-note > p { display: block; grid-area: 2 / 2; margin: 0; font-size: 11.5px; line-height: 1.2; opacity: .65; }
    .krr-stock {
      grid-area: 1 / 3 / span 2 / 4; min-width: 64px; padding: 0 7px; border-radius: 9px;
      background: linear-gradient(rgba(135, 210, 140, .42), rgba(135, 210, 140, .42)) no-repeat 0 0 / var(--krr-stock) 100% rgba(127, 127, 127, .22);
      color: var(--krr-commerce-texte); font-size: 11.5px; line-height: 18px; text-align: center; white-space: nowrap;
    }
    .krr-stock-zero { background: #c9413a; color: #fff; }
    /* Titres des colonnes, tant qu'un article avec un stock est visible */
    .krr-entete {
      display: grid; grid-template-columns: subgrid; padding: 4px 8px 0; color: var(--krr-commerce-texte);
      font-size: 10.5px; line-height: 14px; text-align: right; white-space: nowrap;
    }
    .krr-entete > span { opacity: .65; cursor: help; }
    .krr-entete > :first-child { grid-column: 3; text-align: center; }
    /* Déborde vers « Stock » au lieu d’élargir la colonne, ce qui prendrait de la place aux noms */
    .krr-entete > :nth-child(2) { margin-left: -24px; }
    .krr-commerce:not(:has(> .krr-article:not(.krr-article-cache) > .krr-stock)) > .krr-entete { display: none; }
    /* Les deux prix côte à côte, chacun dans sa colonne */
    .krr-article > .mention {
      display: grid; grid-template-columns: subgrid; align-items: baseline;
      grid-area: 1 / 4 / span 2 / 6; float: none !important; color: var(--krr-commerce-texte); font-size: 14px; text-align: right; white-space: nowrap;
    }
    .krr-article > .mention > br { display: none; }
    .krr-article > .mention > .xmini { margin-left: -4px; font-size: 12px; opacity: .65; }
    .krr-article:not(:has(.krr-stock)) > .mention:empty { display: none; }
    /* Caisse : ni stock, ni prix, le texte prend toute la ligne */
    .krr-article:not(:has(> .krr-stock, > .mention:not(:empty))) > :is(h4, p) { grid-column: 2 / -1; }
    /* Colonne étroite : le second prix repasse sous le premier, pour laisser la place au nom */
    @container (max-width: 340px) {
      .krr-commerce > .krr-article { column-gap: 6px; padding: 3px 4px; }
      .krr-stock { min-width: 0; }
      .krr-entete { column-gap: 6px; padding: 4px 4px 0; }
      .krr-entete > :nth-child(2) { grid-column: 4 / 6; }
      .krr-entete > :nth-child(3) { grid-area: 2 / 4 / auto / 6; }
      .krr-article > .mention { display: block; line-height: 1.2; }
      .krr-article > .mention > .xmini { display: block; margin: 0; }
    }
    /* Titre de catégorie */
    .krr-commerce > .krr-rayon {
      display: flex; align-items: center; gap: 6px; margin: 6px 0 0; padding: 7px 8px 5px; cursor: pointer; user-select: none;
      border: 0; border-top: 1px solid rgba(127, 127, 127, .25); border-radius: 0; background: none; box-shadow: none;
    }
    .krr-commerce > .krr-rayon:first-child { margin-top: 0; border-top: 0; }
    .krr-rayon > h4 { margin: 0; font-size: 12px; line-height: 16px; opacity: .75; }
    .krr-rayon:hover > h4 { opacity: 1; }
    .krr-rayon-nombre { font-size: 12px; opacity: .55; }
    .krr-rayon > .fa { margin-left: auto; font-size: 10px; opacity: .75; }
    .krr-rayon[aria-expanded="false"] > .fa { transform: rotate(180deg); }
  `;

  // Les boutons reprennent les classes Bootstrap du site, donc son thème.
  // Si le site ne stylise pas .btn, on leur donne un style neutre.
  const ICONS_OFF_CSS = `
    table tr > .krr-icone { display: none; }
  `;

  const REPORT_CSS = `
    /* Lignes colorées par le site : ses teintes foncées, faites pour un fond clair, sont illisibles en thème sombre */
    .krr-sombre .table-condensed tr.green { color: #6fcf6f; }
    .krr-sombre .table-condensed tr.red { color: #f07b76; }
    /* Intervention de l'Animation : une étiquette, du bleu que le site donne à ces lignes, remplace la couleur du texte. En CSS : elle n'entre ni dans les filtres, ni dans l'export. */
    .table-condensed tr[data-krr-anim] { color: inherit; }
    tr[data-krr-anim] > td:last-child::before {
      content: 'Anim'; display: inline-block; margin-right: 6px; padding: 1px 6px; border-radius: 3px;
      background: #0000a0; color: #fff; font-size: 11px; line-height: 1.4;
    }
    .krr-bar { display: inline-flex; gap: .3em; margin-left: .4em; vertical-align: baseline; white-space: nowrap; }
    .krr-bar .btn, .krr-global .btn { margin: 0; }
    .krr-global .krr-all .fa { margin-right: .4em; }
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
    table tr > .krr-icone .fa { font-size: 117%; }
    table tr > .krr-icone .krr-svg { font-size: 130%; vertical-align: -.15em; }
    .krr-vide { margin: .4em 0; font-style: italic; opacity: .8; }
    /* Jour en en-tête, heure seule (en retrait si elle répète la précédente) */
    .krr-jour-cache { display: none; }
    /* Colonne Heure à la largeur de son contenu, quoi que demande la page */
    table tr > td.krr-date, table tr > th.krr-col-heure { width: 1% !important; white-space: nowrap; }
    .krr-heure.krr-meme { opacity: .35; }
    /* Jour : bande grise, collée en haut de l'écran pendant qu'on fait défiler sa journée */
    tr.krr-jour > td {
      font-weight: bold; position: sticky; top: var(--krr-jour-haut, 0); z-index: 2;
      background: var(--krr-jour-fond, rgba(127, 127, 127, .22)) !important;
    }
    tr.krr-jour[hidden] { display: none; }
    .krr-fisc { opacity: .55; font-size: 90%; }
    .krr-echec, .krr-echec .fa-percentage { color: #d9534f !important; }
    .krr-reussite, .krr-reussite .fa-percentage { color: #5f9e6e !important; }
    table tr > .krr-pct {
      width: 1%; padding-left: .2em !important; padding-right: .25em !important;
      text-align: center; white-space: nowrap; border-left: 0; border-right: 0;
    }
    table tr > .krr-pct:empty { padding: 0 !important; }
    /* Lignes du rapport plus serrées */
    tr[data-krr-moi] > td { padding-top: 2px !important; padding-bottom: 2px !important; }
    tr.krr-jour > td { padding-top: 4px !important; padding-bottom: 4px !important; }
    td.krr-trajet > .krr-trajet-texte { display: none; }
    td.krr-trajet::before { content: attr(data-krr-trajet); }
    tr[data-krr-trajet-masque] { display: none; }
    .krr-global { display: flex; flex-wrap: wrap; gap: .4em; margin: .4em 0; }

    /* Site sans Bootstrap */
    .krr-sans-theme :is(.krr-btn, .krr-all, .krr-moves, .krr-export) {
      font: inherit; font-size: 85%; font-weight: normal; line-height: 1.3;
      padding: 0 .45em; border: 1px solid currentColor; border-radius: 3px;
      background: rgba(0, 0, 0, .08); color: inherit; cursor: pointer; opacity: .8;
    }
    .krr-sans-theme :is(.krr-btn, .krr-all, .krr-moves, .krr-export):is(:hover, :focus-visible) { opacity: 1; }
    .krr-sans-theme :is(.krr-btn, .krr-all, .krr-moves).active { background: rgba(0, 0, 0, .2); }
  `;

  start();
})();
