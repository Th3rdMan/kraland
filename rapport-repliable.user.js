// ==UserScript==
// @name         Kraland – Rapport épuré
// @namespace    https://github.com/Th3rdMan/kraland
// @author       Th3rD
// @license      GPL-3.0-or-later
// @version      1.6.7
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
  // Icône (Font Awesome, déjà chargé par le site) selon le type d'action.
  // C'est le premier mot-clé trouvé dans l'action qui compte :
  // "Vous avez dormi. ... vous percevez ces mots" -> dormir. À égalité, la première règle gagne.
  const word = (words) => new RegExp('(^|[^\\p{L}])(' + words + ')(?!\\p{L})', 'iu');
  const ICON_RULES = [
    // Chute d'enclume au Valégro : la règle part du début de la phrase, pour passer
    // devant « blessé » (combat) quand les deux mots sont dans la même phrase.
    ['weight-hanging', 'Chute d\'enclume', word('\\p{L}[^.!?]*?enclumes?')],
    ['map-signs', 'Ville ou province', word('(êtes|est)\\s+(entré|sorti)e?s?\\s+(dans\\s+la|de\\s+la)\\s+(ville|province)')],
    ['building', 'Bâtiment', word('(êtes|est)\\s+(entré|sorti)e?s?\\s+(dans\\s+le|du)\\s+bâtiment')],
    ['door-open', 'Changement de pièce', word('(êtes|est)\\s+(entré|sorti|allé)e?s?')],
    ['comment', 'Parole', word('dit|chuchoté|chuchote|chuchoter|parlé|murmuré|murmurer|répond|répondu|demandé|bavardé|parlementé')],
    ['broadcast-tower', 'Rumeur', word('rumeurs?')],
    ['hand-paper', 'Salut ou révérence', word('salue|saluez|salué|saluée|saluer|incliné|inclinée|inclinés|révérence')],
    ['handshake', 'Poignée de main', word('serré\\s+la\\s+main')],
    ['kiss-wink-heart', 'Bisou', word('bisou')],
    ['feather-alt', 'Action roleplay', word('roleplay')],
    ['beer', 'Tournée', word('payé\\s+(une|sa)\\s+tournée|tournée')],
    ['glass-cheers', 'Débauche', word('débauche')],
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
    ['running', 'Fuite', word('fui|fuir|enfui|enfuie')],
    ['medkit', 'Soins', word('soigné|soignée|soigner|soins|diagnostiqué')],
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
    ['dumbbell', 'Entraînement', word('entraînement')],
    ['sign-out-alt', 'Démission', word('démissionné|démissionnée|démission')],
    ['user-minus', 'Renvoi', word('renvoyé|renvoyée')],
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
    ['flag', 'Allégeance', word('allégeance')],
    ['crown', 'Nomination', word('nommer|nommée?')],
    ['house-damage', 'Catastrophe naturelle', word('tremblement\\s+de\\s+terre|cyclone|déluge|pluie\\s+de\\s+pierres')],
  ];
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
      const icon = el('i', 'fa fa-' + found[0]);
      icon.setAttribute('aria-hidden', 'true');
      target.appendChild(icon);
    }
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
      if (!best || at < best.at) best = { at, found: [icon, title] };
    }
    return best ? best.found : null;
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

    const valid = candidates.filter((c) => {
      const head = rangeBetween(cell, 0, c.node, c.offset).toString().replace(/[\s:]+$/, '');
      return head.length > 0 && hasContent(rangeBetween(c.node, c.offset, cell, cell.childNodes.length).cloneContents());
    });
    if (!valid.length) return null;
    valid.sort((a, b) => collapsed(a).compareBoundaryPoints(Range.START_TO_START, collapsed(b)));
    return valid[0];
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
      table tr > .krr-icone .fa { font-size: 90%; }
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
