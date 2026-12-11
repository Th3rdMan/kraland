// ==UserScript==
// @name         Kraland – Rapport repliable
// @namespace    https://github.com/Th3rdMan/kraland
// @author       Th3rD
// @version      1.3.0
// @description  Rapport d'évènements : l'action et sa date restent visibles, le texte et les détails (effets, longues listes de noms) se déplient avec deux boutons ; un onglet « Seulement moi » filtre ce qui vous concerne.
// @match        http://www.kraland.org/report*
// @match        https://www.kraland.org/report*
// @match        http://kraland.org/report*
// @match        https://kraland.org/report*
// @icon         data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAADXUlEQVR4AcyVT0tUURjG3zdXfoDaVLowoT+0C9om7VoIugzUUfoOQWFIUtAncBM640TtHHLRIkijVkG7IApxoZkLyUUFCcIw3d91nuO5tzvTpEkN/u57zvOec97nvvfOeMz+8ef/MrCwsNAYHBw8UqgRNz10gES5XLZSqXSkUINaMhEMkCglxfv7+uwooQa1fjEggXiqp8fgdG+v5UE/KJydJ3Qgn2DeaDRMjI6OGoyNjRmQ/xu0NaAC7p4OK5WKCUxAmmhzcd/b22pJoQF3N3cPe+gCE3e35eVlhh0b0d50U8Gl0ADrtJG7BDQewcDAQDCB9qcdYU9MSwPuHrpAkfn5+fSuMaO3WN3gQNYAeUCLcfd4GsYZA93d3SFBB0DC0tJSOqQIUAQjMqFIDshDuqnNJWNgZ2cnLJ2YmDDQYa1ajwkK5fMcxHeeHONWZAzEHWDDyMhI+MptrK8jpehumWAQKIQZtBhMcCOxFo8zBuIOzM3NWbVaDT/LtycnjQIY4ZdSJhQxARhBY8x6itXrdUJK/iYzBtIV0SXeWEp+pgEjwLK8GbQiurq6ghzfJGKhAb18vPm6CxYDJojoMsI8D+akxTfSUQfc974yMqKD4nhvetogNpFvvdYfuAPubvFma37oggpjgm7Ed9xcFkLcgSA2B4WPwH2/A7Ozs0aB5voQSsk7gQkIYjLIG+FF5lEmqcK/QgNa6e7h11BaHDEBsXZnairtmiK58fFxAzQM0dWhoaEGuYyB/AvCOwAsbAcm4k7cPXfBYvrfvM3Myem8jAF9RVTU3Y2W6jkXPQodFMfG128mquWK3Xj5wojSiFqfMSDR3dPhp7W1NHLBBGAC0FpR/7Jt8KhWs1vv36XLrj2uGnN0SMXkUmgg0S0uzlxgAjAB0nkMmm9vbdmT169Cca3BBDp5aRkDegdaFdcmIiaAogIdnn/8YA8+7//vQBOYIK95xoDeASU7iZiI0Z6bJ3vs/vmLmqbx2fURg3TSvGQMNLVDh4HjJwyKDkIH5YIBPcOV1VUTG5ubYSztd5GDv+/uGjDOgw7Sg4Hh4WGXCT3TmZkZ07jTyME/kgskwXgMD69cDa1HB3IQDDDBxOLioh8Gznl69ozByuVLlgcdWAcZAwiHpVareUy7MbV+AgAA//+yckmvAAAABklEQVQDAP8+qF/bmN+BAAAAAElFTkSuQmCC
// @run-at       document-idle
// @grant        none
// @downloadURL  https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js
// @updateURL    https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js
// ==/UserScript==

(function () {
  'use strict';

  const STORE_KEY = 'krr-defauts';
  const ONLY_ME_KEY = 'krr-seulement-moi';

  // Deux-points suivis d'un guillemet : début d'une réplique (X a payé une tournée : « Bonjour ! »).
  const QUOTE_RE = /:\s*«/;
  // La première cellule d'une ligne d'évènement contient une date « 10/12 (18:27) ».
  const DATE_RE = /\d{1,2}\/\d{1,2}|\d{1,2}[:h]\d{2}/;
  // Une énumération entre parenthèses passe dans Détails à partir de ce nombre d'éléments
  // (les spectateurs d'un spectacle, par exemple).
  const LONG_LIST_MIN = 6;
  // … et si chaque élément est court : au-delà, c'est une phrase, pas une liste de noms.
  const LIST_ITEM_MAX = 40;
  // « vous », « votre », « vos » hors réplique : l'évènement vous concerne.
  const SECOND_PERSON_RE = /(^|[^\p{L}])(vous|votre|vos)(?!\p{L})/iu;
  // « (dans la même pièce que vous) » dit seulement où vous êtes, pas que l'action vous vise.
  const PRESENCE_RE = /\(\s*dans\s[^()]*\sque\s+vous\s*\)/giu;
  // Bilan chiffré de Kraland sous l'évènement : « [PM] -10 », « [Co] 342 - 13 = 329 ».
  const STAT_RE = /\[[^\]]+\]/g;
  // Enveloppes qu'on peut supprimer si elles deviennent vides après découpage
  // (seulement sans classe : <i class="fa …"> vide est une icône).
  const WRAPPERS = new Set(['B', 'STRONG', 'I', 'EM', 'SPAN', 'FONT', 'U', 'SMALL', 'P', 'DIV']);

  let uid = 0;
  const defaults = loadDefaults();
  // Lignes laissées telles quelles → longueur de leur texte à ce moment-là. Si leur contenu
  // change ensuite, elles sont réexaminées.
  const skipped = new WeakMap();
  // Lignes classées pour « Seulement moi » → longueur de leur texte à ce moment-là.
  const classified = new WeakMap();

  // « Seulement moi » : onglets du rapport, nom du personnage actif, filtre mémorisé.
  const tabs = reportTabs();
  const myName = characterName(tabs);
  const myNameRe = myName
    ? new RegExp('(^|[^\\p{L}])' + escapeRegExp(myName).replace(/ /g, '\\s+') + '(?!\\p{L})', 'iu')
    : null;
  let onlyMe = loadOnlyMe();

  injectStyle();
  addOnlyMeTab();
  scan();
  applyOnlyMe();
  // Les scripts qui chargent la page suivante au défilement ajoutent des tables : on les traite aussi.
  // Les changements internes aux boutons ne relancent pas l'examen.
  let pending = false;
  new MutationObserver((mutations) => {
    if (mutations.every((m) => isOwnUi(m.target))) return;
    // Filtre actif : classer tout de suite, avant que les nouvelles lignes s'affichent.
    if (onlyMe) { scan(); return; }
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; scan(); }, 50);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  // Phase de capture : le clic sur nos boutons ne déclenche pas les actions éventuelles de la ligne.
  document.addEventListener('click', onClick, true);

  // ---------------------------------------------------------------- repérage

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
      classify(row);
    }
    // Sans onglets reconnus, la barre porte le bouton « Seulement moi » : elle est utile
    // même quand rien n'est à replier.
    const anchor = document.querySelector('tr[data-krr="1"]') || (!tabs && document.querySelector('tr[data-krr-moi]'));
    if (anchor) ensureGlobalBar(anchor.closest('table'));
    updateNotice();
  }

  // Classe (ou reclasse, si son texte a changé) une ligne pour « Seulement moi ».
  function classify(row) {
    const size = row.textContent.length;
    if (classified.get(row) === size) return;
    classified.set(row, size);
    if (row.dataset.krr === '1' || isEventRow(row)) {
      row.dataset.krrMoi = concernsMe(row.cells[row.cells.length - 1]);
    } else {
      delete row.dataset.krrMoi;
    }
  }

  // Le rapport est une table « table-condensed » (structure relevée dans le script Eleven).
  // Si la page n'en contient aucune, on se rabat sur toutes ses tables.
  function reportRows() {
    const report = document.querySelectorAll('table.table-condensed');
    const tables = report.length ? report : document.querySelectorAll('table');
    return [...tables].flatMap((t) => [...t.rows]);
  }

  function isOwnUi(node) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return !!(element && element.closest('.krr-bar, .krr-global, .krr-moi-tab, .krr-vide'));
  }

  function isEventRow(row) {
    const table = row.closest('table');
    // Une table imbriquée dans une cellule fait partie du contenu d'un évènement.
    if (table.parentElement && table.parentElement.closest('td, th')) return false;
    if (row.cells.length < 2) return false;
    const first = row.cells[0].textContent.trim();
    return first.length > 0 && first.length < 40 && DATE_RE.test(first);
  }

  // ---------------------------------------------------------------- découpage

  function enhance(cell) {
    const lists = effectLists(cell);
    const effectCount = lists.reduce((n, l) => n + l.querySelectorAll(':scope > li').length, 0);
    lists.forEach((l) => l.remove());

    // Le bilan chiffré est un détail, pas du texte : on le sort avant de chercher le texte.
    const stats = statBlocks(cell);
    const statCount = stats.reduce((n, s) => n + Math.max(1, (s.textContent.match(STAT_RE) || []).length), 0);
    stats.forEach((s) => s.remove());

    const textFragment = extractText(cell);
    // Seulement dans l'action : une liste dans le texte est déjà repliée avec lui.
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

  // Listes à puces de premier niveau, hors citations : ce sont les effets de l'action.
  function effectLists(cell) {
    return [...cell.querySelectorAll('ul, ol')].filter((l) => {
      const outer = l.parentElement.closest('ul, ol, blockquote');
      return !(outer && cell.contains(outer));
    });
  }

  // Bilans chiffrés (<div class="text-muted mini">) de premier niveau, hors citations.
  function statBlocks(cell) {
    return [...cell.querySelectorAll('.text-muted.mini')].filter((d) => {
      if (!d.textContent.trim()) return false;
      const outer = d.parentElement.closest('.text-muted.mini, blockquote');
      return !(outer && cell.contains(outer));
    });
  }

  // Retire de la cellule tout ce qui suit l'action et le renvoie (ou null s'il n'y a rien).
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

  // Le texte commence au premier de ces repères, à condition qu'il reste une action avant
  // et du contenu après : la réplique « … », une citation, ou un retour à la ligne.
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

  // Position du « qui suit « : », même si les deux sont dans des nœuds texte différents.
  function findQuote(cell) {
    const { text, pointAt } = textIndex(cell);
    const m = QUOTE_RE.exec(text);
    return m ? pointAt(m.index + m[0].length - 1) : null;
  }

  // Remplace chaque longue énumération entre parenthèses par « N noms » et renvoie son contenu
  // (images et liens compris) : « applaudi (Léa, Hugo, …) » devient « applaudi (147 noms) ».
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
    // De la dernière à la première : extraire une liste ne décale pas les positions qui la précèdent.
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

  // Découpe aux virgules qui ne sont pas elles-mêmes entre parenthèses.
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

  // Texte d'un conteneur mis bout à bout (citations exclues), avec pour chaque position
  // le nœud texte et le décalage correspondants.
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

  // Les boutons se placent juste après le dernier mot de l'action, sur la même ligne.
  function placeBar(cell, bar) {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    let last = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data.trim()) last = n;
    if (!last) { cell.appendChild(bar); return; }
    // Un lien englobe le résumé « N noms » s'il y en a un dedans : on se place après le lien.
    const outer = (selector) => {
      const hit = last.parentElement.closest(selector);
      return hit && cell.contains(hit) ? hit : null;
    };
    (outer('a') || outer('.krr-compte') || last).after(bar);
  }

  // Supprime espaces, <br> et enveloppes vides au début ou à la fin d'un conteneur.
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

  // ---------------------------------------------------------------- boutons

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
    const mine = e.target.closest('.krr-moi-tab a, .krr-all-moi');
    // Avec le filtre actif, l'onglet Rapport revient au rapport complet sans recharger la page.
    const backToReport = onlyMe && tabs && tabs.rapport.contains(e.target);
    if (mine || backToReport) {
      e.preventDefault();
      e.stopPropagation();
      setOnlyMe(!!mine && !onlyMe);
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

  // Barre au-dessus du rapport : tout déplier ou tout replier. Le choix est mémorisé
  // et s'applique aux pages suivantes.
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
    // Sans onglets reconnus, « Seulement moi » rejoint cette barre.
    if (!tabs) {
      const btn = el('button', 'krr-all-moi btn btn-default btn-sm');
      btn.type = 'button';
      btn.textContent = 'Seulement moi';
      btn.title = onlyMeTitle();
      bar.appendChild(btn);
    }
    table.before(bar);
    applyOnlyMe();
  }

  function labelGlobal(btn) {
    const open = defaults[btn.dataset.krrKind];
    btn.textContent = (open ? 'Replier tous les ' : 'Déplier tous les ') + btn.dataset.krrNoun;
    btn.setAttribute('aria-pressed', String(open));
    btn.classList.toggle('active', open);
  }

  // ---------------------------------------------------------------- seulement moi

  // Onglets « Rapport » / « Combats » au-dessus du rapport.
  function reportTabs() {
    for (const list of document.querySelectorAll('ul.nav')) {
      const rapport = [...list.children].find((li) => li.textContent.replace(/\s+/g, ' ').trim() === 'Rapport');
      if (rapport) {
        const link = rapport.querySelector('a');
        return {
          list,
          rapport,
          activeLi: rapport.classList.contains('active'),
          activeLink: !!(link && link.classList.contains('active')),
        };
      }
    }
    return null;
  }

  // Nom du personnage actif : l'option choisie dans le menu déroulant au-dessus des onglets
  // (<select name="top"> sur Kraland). À défaut, le dernier menu avant les onglets.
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

  // '1'     : l'action ou son texte vous concerne ;
  // 'effet' : vous n'apparaissez que dans la liste des effets (la tournée d'un autre, par exemple) :
  //           « Seulement moi » n'en garde que votre ligne et le bilan chiffré ;
  // '0'     : rien, ou seulement votre nom dans une longue liste (les spectateurs d'un autre).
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

  // Votre nom, ou la 2ᵉ personne ailleurs que dans une réplique ou une citation (« je vous
  // salue » s'adresse à tout le monde) et que dans « (dans la même pièce que vous) ».
  // Le récit replié dans « Texte » compte : « Une tempête éclate. Vous perdez 2 PdV. »
  function mentionsMe(node) {
    const clone = node.cloneNode(true);
    if (myNameRe && myNameRe.test(clone.textContent)) return true;
    clone.querySelectorAll('blockquote').forEach((n) => n.remove());
    return SECOND_PERSON_RE.test(withoutQuotes(clone.textContent).replace(PRESENCE_RE, ' '));
  }

  // Retire les répliques « … », imbriquées comprises ; une réplique non refermée court jusqu'au bout.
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
    if (!tabs) return;
    const li = document.createElement('li');
    li.className = (tabs.rapport.className.replace(/\bactive\b/g, '') + ' krr-moi-tab').trim();
    const link = document.createElement('a');
    const model = tabs.rapport.querySelector('a');
    if (model) link.className = model.className.replace(/\bactive\b/g, '').trim();
    // Adresse complète : la page a une balise <base>, « # » mènerait à l'accueil du site.
    link.href = location.href.replace(/#.*$/, '') + '#';
    link.setAttribute('role', 'button');
    link.title = onlyMeTitle();
    link.append(el('i', 'fa fa-user'), ' Seulement moi');
    li.appendChild(link);
    tabs.rapport.after(li);
  }

  function setOnlyMe(on) {
    onlyMe = on;
    try { localStorage.setItem(ONLY_ME_KEY, on ? '1' : '0'); } catch (_) { /* stockage indisponible */ }
    applyOnlyMe();
  }

  function applyOnlyMe() {
    document.documentElement.classList.toggle('krr-seulement-moi', onlyMe);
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
    const fallback = document.querySelector('.krr-all-moi');
    if (fallback) {
      fallback.classList.toggle('active', onlyMe);
      fallback.setAttribute('aria-pressed', String(onlyMe));
    }
    updateNotice();
  }

  // Message quand le filtre ne laisse aucune entrée sur la page.
  function updateNotice() {
    let notice = document.querySelector('.krr-vide');
    const rows = document.querySelectorAll('tr[data-krr-moi]');
    const empty = onlyMe && rows.length > 0 && !document.querySelector('tr[data-krr-moi="1"], tr[data-krr-moi="effet"]');
    if (!empty) {
      if (notice) notice.hidden = true;
      return;
    }
    if (!notice) {
      notice = el('p', 'krr-vide');
      notice.textContent = 'Aucun évènement de cette page ne vous concerne.';
      rows[0].closest('table').before(notice);
    }
    notice.hidden = false;
  }

  function loadOnlyMe() {
    try { return localStorage.getItem(ONLY_ME_KEY) === '1'; } catch (_) { return false; }
  }

  // ---------------------------------------------------------------- outils

  function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function loadDefaults() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      // « effects » : nom du réglage avant la version 1.2.0.
      const details = 'details' in saved ? saved.details : saved.effects;
      return { text: saved.text === true, details: details === true };
    } catch (_) {
      return { text: false, details: false };
    }
  }

  // Relit ce qui est enregistré avant d'écrire : un autre onglet a pu changer l'autre réglage.
  function saveDefault(kind, value) {
    const saved = loadDefaults();
    saved[kind] = value;
    // « effects » recopie « details » : un onglet resté en 1.1.0 lit et réécrit ce nom-là
    // sans effacer le choix fait ici.
    saved.effects = saved.details;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(saved)); } catch (_) { /* stockage indisponible */ }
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

  // Les boutons portent les classes Bootstrap du site (btn btn-default) : ils prennent
  // l'apparence du thème choisi. Si la page ne les met pas en forme, un style neutre
  // les remplace (classe krr-sans-theme sur <html>).
  function injectStyle() {
    const style = document.createElement('style');
    style.textContent = `
      .krr-bar { display: inline-flex; gap: .3em; margin-left: .4em; vertical-align: baseline; white-space: nowrap; }
      .krr-bar .btn, .krr-global .btn { margin: 0; }
      .krr-bar .btn:focus:not(:focus-visible), .krr-global .btn:focus:not(:focus-visible),
      .krr-moi-tab a:focus:not(:focus-visible) { outline: none; }
      .krr-panel { margin: .3em 0 .2em; }
      .krr-panel:not(.krr-open) { display: none; }
      .krr-text { padding-left: .6em; border-left: 2px solid rgba(127, 127, 127, .5); }
      .krr-liste { margin-bottom: .3em; }
      .krr-compte { font-style: italic; opacity: .8; }
      .krr-seulement-moi tr[data-krr-moi="0"] { display: none; }
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-details { display: block; }
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-details > ul > li:not(.krr-moi),
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-details > ol > li:not(.krr-moi),
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-liste,
      .krr-seulement-moi tr[data-krr-moi="effet"] .krr-btn[data-krr-kind="details"] { display: none; }
      .krr-vide { margin: .4em 0; font-style: italic; opacity: .8; }
      .krr-global { display: flex; flex-wrap: wrap; gap: .4em; margin: .4em 0; }

      .krr-sans-theme .krr-btn, .krr-sans-theme .krr-all, .krr-sans-theme .krr-all-moi {
        font: inherit; font-size: 85%; font-weight: normal; line-height: 1.3;
        padding: 0 .45em; border: 1px solid currentColor; border-radius: 3px;
        background: rgba(0, 0, 0, .08); color: inherit; cursor: pointer; opacity: .8;
      }
      .krr-sans-theme .krr-btn:hover, .krr-sans-theme .krr-btn:focus-visible,
      .krr-sans-theme .krr-all:hover, .krr-sans-theme .krr-all:focus-visible,
      .krr-sans-theme .krr-all-moi:hover, .krr-sans-theme .krr-all-moi:focus-visible { opacity: 1; }
      .krr-sans-theme .krr-btn.active, .krr-sans-theme .krr-all.active,
      .krr-sans-theme .krr-all-moi.active { background: rgba(0, 0, 0, .2); }
    `;
    document.head.appendChild(style);
    if (!siteStylesButtons()) document.documentElement.classList.add('krr-sans-theme');
  }

  // Bootstrap affiche .btn en inline-block ; sans sa feuille de style, un <span> reste inline.
  function siteStylesButtons() {
    const probe = el('span', 'btn btn-default btn-xs');
    probe.style.visibility = 'hidden'; // pas de position absolue : elle forcerait display à block
    document.body.appendChild(probe);
    const styled = getComputedStyle(probe).display === 'inline-block';
    probe.remove();
    return styled;
  }
})();
