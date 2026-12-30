// ==UserScript==
// @name         Kraland – Retouches
// @namespace    https://github.com/Th3rdMan/kraland
// @author       Th3rD
// @license      GPL-3.0-or-later
// @version      1.0.0
// @description  Petites retouches de l'interface de Kraland : l'étoile des employés, dans les groupes, devient une étiquette « Employé » de la même couleur. Rien n'est supprimé.
// @match        http://www.kraland.org/*
// @match        https://www.kraland.org/*
// @match        http://kraland.org/*
// @match        https://kraland.org/*
// @icon         http://img7.kraland.org/2/star0.gif
// @run-at       document-idle
// @grant        none
// @downloadURL  https://raw.githubusercontent.com/Th3rdMan/kraland/main/retouches.user.js
// @updateURL    https://raw.githubusercontent.com/Th3rdMan/kraland/main/retouches.user.js
// ==/UserScript==

(function () {
  'use strict';

  // Étoiles des employés : star0.gif jaune, star1.gif rouge (les deux seules du serveur d'images)
  const STAR_RE = /\/2\/star([01])\.gif$/;
  const STARS = '.ki-cg-card img[src*="star"]';
  const COLORS = { 0: 'krt-jaune', 1: 'krt-rouge' };

  const CSS = `
    .krt-masque { display: none !important; }
    .krt-employe.btn { pointer-events: none; cursor: default; background-image: none; text-shadow: none; box-shadow: none; }
    .krt-employe.krt-rouge { background-color: #e5534b; border-color: #e5534b; color: #fff; }
    .krt-employe.krt-jaune { background-color: #f2c94c; border-color: #f2c94c; color: #272b30; }
  `;

  function addStyle() {
    if (document.getElementById('krt-style')) return;
    const style = document.createElement('style');
    style.id = 'krt-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  // L'étoile est masquée, pas supprimée ; l'étiquette prend sa place, à la taille du bouton PNJ.
  function replaceStar(img) {
    const m = img.src.match(STAR_RE);
    let label = img.nextElementSibling;
    if (!label || !label.classList.contains('krt-employe')) label = null;
    if (!m) {
      img.classList.remove('krt-masque');
      if (label) label.remove();
      return;
    }
    if (!label) {
      label = document.createElement('span');
      label.className = 'krt-employe btn btn-xs xmini';
      label.textContent = 'Employé';
      img.after(label);
    }
    label.classList.remove('krt-jaune', 'krt-rouge');
    label.classList.add(COLORS[m[1]]);
    img.classList.add('krt-masque');
  }

  function scan(root) {
    if (root.matches && root.matches(STARS)) replaceStar(root);
    if (root.querySelectorAll) root.querySelectorAll(STARS).forEach(replaceStar);
  }

  addStyle();
  scan(document);
  // Les groupes se rechargent sans changer de page
  new MutationObserver((mutations) => {
    for (const mu of mutations) {
      if (mu.type === 'attributes') {
        // Une étoile déjà remplacée dont l'image change : on suit, même si ce n'est plus une étoile
        if (mu.target.classList.contains('krt-masque')) replaceStar(mu.target);
        else scan(mu.target);
      } else mu.addedNodes.forEach((n) => n.nodeType === 1 && scan(n));
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
})();
