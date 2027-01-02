// Étiquette « Employé » à la place de l'étoile, avatars des joueurs et barre de vie, sur une page de groupes fictive. Lancement : npm test
'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const SCRIPT = path.join(__dirname, '..', 'rapport-repliable.user.js');

// Cartes de groupe reprises de la structure du site, avec des noms inventés
const card = (id, name, extra, pnj, star) => `<a id="${id}" class="list-group-item ds_game ki-cg-card" href="#" data-toggle="tooltip"`
  + ` data-original-title="${name} (50/50 PV)"><div class="ki-cg-avatar"><img src="/2/npc/1.jpg" width="32" height="32" alt=""></div>`
  + `<div class="ki-cg-body"><div class="ki-cg-header"><h4 class="ki-cg-name">${name} ${extra}`
  + `<button type="button" class="btn ${pnj} btn-xs xmini">PNJ</button> <img src="/2/star${star}.gif" alt="r"></h4>`
  + '<div class="ki-cg-actions"><a href="#" class="btn btn-default btn-xs"><i class="fa fa-id-card"></i></a></div></div>'
  + '<div class="ki-qa-speak"><a href="#" class="btn btn-default btn-xs">Parler</a></div></div></a>';

// Carte telle que le site l'affiche sans refonte (classes ds_game et list-group-item-heading du site)
const siteCard = (id, name, extra, pnj, star) => `<a id="${id}" class="list-group-item ds_game alert1" href="#" data-toggle="tooltip"`
  + ` data-original-title="${name} (50/50 PV)"><img src="/2/npc/1.jpg" width="32" height="32" class="pull-left" alt="">`
  + `<h4 class="list-group-item-heading">${name} ${extra}<button type="button" class="btn ${pnj} btn-xs xmini">PNJ</button>`
  + ` <img src="/2/star${star}.gif" alt="r"></h4><p class="list-group-item-text">[Garde du Port]</p></a>`;

// Cartes à avatar, dans un tableau comme sur le site : [id, image, bouton PNJ]
const AVATARS = [
  ['joueur', '/avatars/joueur.gif', false],
  ['pnj', '/2/npc/1.jpg', true],
  ['pnj-image-perso', '/avatars/pnj.gif', true],
  ['pnj-sans-bouton', '/2/npc/1.jpg', false],
  ['objet', '/2/mat/10/1000.gif', false],
  ['batiment', '/2/map/1/4024.gif', false],
];
const avatarRow = ([id, src, pnj]) => `<tr><td><a id="av-${id}" class="list-group-item ds_game alert1" href="#">`
  + `<img src="${src}" width="32" height="32" class="pull-left" alt="" style="margin-right:3px;"><h4 class="list-group-item-heading">Nom `
  + `${pnj ? '<button type="button" class="btn btn-danger btn-xs xmini">PNJ</button>' : ''}</h4><div style="position:absolute; right:9px; top:9px"><img src="/2/world/f8.png" alt="8"></div></a></td></tr>`;

// PNJ renommés : [id, image, type affiché par le site, fonction, ligne attendue sous le nom]
const TYPES = [
  ['serveuse', '/2/npc/296.jpg', '[Paysanne Eff.]', '&nbsp;', '[Paysanne Effarouchée]'],
  ['court', '/2/npc/124.jpg', '[Valet]', '&nbsp;', '[Valet]'],
  ['feminin', '/2/npc/124.jpg', '[Femme de cha.]', '&nbsp;', '[Femme de chambre]'],
  ['fonction', '/2/npc/236.jpg', '[Kanard Hosti.]', '[Roi]', '[Kanard Hostile] [Roi]'],
  ['mage', '/2/npc/333.jpg', '[Primitif Elm.]', '&nbsp;', '[Primitif Elmérien Mage]'],
  ['image-perso', '/avatars/pnj.gif', '[Paysanne Eff.]', '&nbsp;', '[Paysanne Effarouchée]'],
  ['ambigu', '/avatars/pnj.gif', '[Primitif Elm.]', '&nbsp;', '[Primitif Elm.]'],
  ['inconnu', '/2/npc/999.jpg', '[Machin Inconn.]', '&nbsp;', '[Machin Inconn.]'],
];
const typeRow = ([id, src, type, job]) => `<tr><td><a id="ty-${id}" class="list-group-item ds_game alert1" href="#">`
  + `<img src="${src}" width="32" height="32" class="pull-left" alt=""><h4 class="list-group-item-heading">Nom `
  + `<span class="mini"><sup>${type}</sup></span> <button type="button" class="btn btn-danger btn-xs xmini">PNJ</button></h4>`
  + `<p class="list-group-item-text">${job}</p></a></td></tr>`;

// PV, PM et PP du personnage : [numéro du bouton, nom, valeur, ce qui manque]
const statRow = ([n, name, value, missing]) => `<div class="col-sm-4"><div class="btn-group-xs"><a class="btn btn-default alert${n} mini" href="#"`
  + ` data-original-title="Stat ${value}"><i class=""></i> ${name}&nbsp; ${value}</a></div></div><div class="col-sm-8"><div class="progress" style="height:10px">`
  + `<div class="progress-bar progress-bar-success" style="width: 50%"><span class="sr-only">${value}</span></div>`
  + `<div class="progress-bar progress-bar-warning" style="width: 50%"><span class="sr-only">${missing}</span></div></div></div>`;
const STATS = [[141, 'PV', 30, 0], [142, 'PM', 16, 9], [143, 'PP', 72, 78]];

// Carte du personnage, structure relevée sur le site
const link = (n, inner, title, kind = 'default') => `<a class="btn btn-${kind} alert${n} mini" href="#" title="${title}">${inner}</a>`;
const CARD = '<div id="col-left"><div class="list-group"><span class="list-group-item active"> Gaspard Tournesol '
  + '<span class="pull-right" id="slide-submenu"><i class="fa fa-times"></i></span></span><div class="panel panel-body"><div><div class="col-sm-4">'
  + link(100, '<div style="width:79px;height:79px;"><img src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22260%22 height=%22455%22/%3E" alt="" class="img-thumbnail"></div>', 'Gestion du personnage') + '</div><div class="col-sm-8"><div class="row center">'
  + link(107, '<i class="fa fa-star"></i>', '1 PA') + link(101, '<img src="/2/voc/1/14.png">', 'Artiste 6') + '</div><div class="row center">'
  + link(106, '<img src="/2/world/f3.png"> Ministre Informat...', 'Ministre de l\'Information')
  + '<div class="mini t"><i class="fa fa-coins"></i> 3738 Co</div></div></div></div><div class="btn-group-xs center">'
  + ['FOR', 'VOL', 'CHA', 'GES', 'INT', 'PER'].map((c, i) => link(121 + i, `<i class=""></i> ${c}<br><strong>${i + 1}</strong>`, c)).join('')
  + '</div><br><div class="panel panel-default"><div class="panel-heading"><h3 class="panel-title">Compétences</h3></div></div>'
  + '<div class="t row"><div class="col-sm-4"><div class="c100 p44 small"><span>10:37</span></div></div><div class="col-sm-8"></div></div><div class="t">'
  + link(11, '<i class="fa fa-bed"></i> Dormir', 'Dormir') + link(12, '<i class="fa fa-pray"></i> Prier', 'Prier', 'primary')
  + link(14, '<i class="fa fa-star"></i> Pouvoir', 'Pouvoir', 'primary') + '<hr>' + link(1103, '<i class="fab"></i> Fouiller', 'Fouiller', 'primary')
  + '</div></div></div></div>';

const PAGE = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Groupes</title><style>'
  + 'body { font: 14px sans-serif; } h4 { font-size: 18px; }'
  + '.btn { display: inline-block; padding: 6px 12px; font-size: 14px; line-height: 1.42857; border: 1px solid transparent; border-radius: 4px; }'
  + '.btn-xs { padding: 1px 5px; font-size: 12px; line-height: 1.5; border-radius: 3px; }'
  + '.xmini { font-size: 10px; } .btn-warning { background: #f89406; color: #fff; }'
  + '#avatars a { display: block; width: 300px; box-sizing: border-box; height: 60px; padding: 10px 15px; border: 1px solid; background: #32383e; } .pull-left { float: left; }'
  + '.img-thumbnail { box-sizing: border-box; padding: 4px; border: 1px solid; background: #fff; }'
  + 'a.ds_game:hover { background-color: #ab6361; } a.ds_game:hover * { color: #FFF; }'
  + '</style></head><body><div class="list-group" id="groupe">'
  + card('rouge', 'Diligence', '', 'btn-warning', 1)
  + card('jaune', 'Le Héron', '<span class="mini"><sup>[Ligue des Hérons]</sup></span> ', 'btn-secondary', 0)
  + '</div><div class="list-group" id="groupe-site">'
  + siteCard('site-rouge', 'Fiacre', '', 'btn-warning', 1)
  + siteCard('site-jaune', 'Pépin Lefort', '<span class="mini"><sup>[Ligue des Hérons]</sup></span> ', 'btn-secondary', 0)
  + '</div><div class="list-group" id="materiel">' + [['Vêtement Chic', 0], ['Tableau', 1]].map(([type, n]) => `<a class="list-group-item ds_game" href="#" title="${type}">`
    + `<span class="mention pull-right">charge 1 <img src="/2/star${n}.gif" alt="r"></span><h4>${type} « Tableau noir »</h4></a>`).join('')
  + '</div><table><tr><td id="ailleurs">Classement <img src="/2/star1.gif" alt="r"></td></tr></table>'
  + '<table id="avatars">' + AVATARS.map(avatarRow).join('') + '</table>'
  + CARD + '<div id="stats" style="width:170px">' + STATS.map(statRow).join('') + '</div>'
  + '<table id="types">' + TYPES.map(typeRow).join('') + '</table>'
  + '<div id="vie" style="position:absolute; top:0; right:0; background:#ff00ff"><img style="display:block" src="/2/pdv1.png" width="20" height="8" alt=""></div></body></html>';

// Page Matériel, structure relevée sur le site : [nom, étoile, note sous le nom]
const itemLink = ([name, star, note]) => `<a class="list-group-item ds_game alert9" href="#" title="Objet"><span class="mention pull-right">charge 1${star === null ? '' : ` <img src="/2/star${star}.gif" alt="r">`}</span>`
  + ` <img src="/2/mat/10/1000.gif" width="32" height="32" class="pull-left" alt="" style="margin-right:3px;"> <h4 class="list-group-item-heading nomargin">${name}</h4> <p class="list-group-item-text">${note || '&nbsp;'}</p></a>`;
const itemPanel = (title, items) => `<div class="panel panel-default"><div class="panel-heading"><h3 class="panel-title">${title}</h3></div><div class="panel-body">${items.map(itemLink).join('')}</div></div>`;
const ITEMS_PAGE = PAGE.replace(/<body>[^]*/, '<body><style>h3 { margin: 0; } * { box-sizing: border-box; } .panel { margin-bottom: 20px; background: #2e3338; } .panel-body { padding: 15px; } .pull-right { float: right !important; } .list-group-item { display: block; padding: 10px 15px; }</style>'
  + '<div id="col-right" style="width:405px"><div class="dashboard">'
  + itemPanel('Outils', [['Truelle', null], ['Vêtement « Habit de Gaspard »', 0]])
  + itemPanel('Divers', [['Tableau « Zoé Martel, ou l\'effet du matin »', 1, 'Artiste : Gaspard Tournesol · Qualité 100%'], ['Clef Villa', null, 'Port Brume [4,6]']])
  + '</div></div></body></html>');

// Menu « Jouer » du site, puis une page avec ou sans carte de personnage
const MENU = '<div class="navbar"><ul><li class="dropdown active"><a href="/jouer" class="dropdown-toggle" data-toggle="dropdown" aria-expanded="false">Jouer <span class="caret"></span></a><ul class="dropdown-menu">'
  + [['plateau', 'Plateau'], ['materiel', 'Matériel'], ['perso', 'Personnage'], ['bat', 'Bâtiments'], ['pnj', 'Employés']].map(([p, n]) => `<li><a href="/jouer/${p}">${n}</a></li>`).join('') + '</ul></li></ul></div>';
const menuPage = (body) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>nav { position: absolute; bottom: 0; width: 100%; } #col-left { position: relative; width: 270px; } .list-group { margin-bottom: 20px; }</style></head><body>${MENU}${body}</body></html>`;

// Commerce d'un bâtiment, structure relevée sur le site : [nom, prix, second prix, icône, nom personnalisé]
const shopRow = ([name, price, second, icon, note]) => `<a class="list-group-item ds_game alert5" href="#" title="Article"><span class="mention pull-right">${price}${second ? `<br><span class="xmini">${second}</span>` : ''}</span>`
  + ` <img src="/2/mat/11/1111.gif" width="32" height="32" class="pull-left" alt="" style="margin-right:3px;"> <h4 class="list-group-item-heading nomargin">${name}</h4> <p class="list-group-item-text">${icon ? `<i class="far fa-${icon}"></i> ` : ''}${note || ''}</p></a>`;
const installed = (type, name, note) => shopRow([name, 'charge 1', '', '', note]).replace('alt=""', `alt="${type}"`);
const INSTALLED = ['Cadenas', 'Grille', 'Caméra'].map((name) => installed(name, name, '&nbsp;'));
const aisle = (name) => `<div class="list-group-item ds_forum"><h4 class="list-group-item-heading nomargin">${name}</h4></div>`;
const shopPanel = (icon, body) => `<div class="panel panel-default"><div class="panel-heading"><h3 class="panel-title"><i class="fa fa-${icon}"></i> Titre</h3></div><div class="panel-body">${body}</div></div>`;
const SHOP_BODY = shopRow(['Caisse', '', '', '', '100 Co']) + aisle('Nourriture') + shopRow(['Légume (102/200)', '187/125', '166/110', 'square']) + shopRow(['Tarte (0/40)', '187/125', '146/97', 'minus-square'])
  + aisle('Repas') + shopRow(['Salade (79/80)', '17/10', '14/9', 'minus-square', 'Salade du port']) + shopRow(['Billet', '50', '', 'square']);
const SHOP_PAGE = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>* { box-sizing: border-box; } body { font-family: Arial, sans-serif; } .pull-right { float: right !important; } .list-group-item { display: block; padding: 10px 15px; }</style></head><body><div id="col-right" style="width:405px">'
  + shopPanel('hand-holding-usd', SHOP_BODY) + shopPanel('home', SHOP_BODY) + '</div></body></html>';

const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(['ok', name]);
  } catch (err) {
    results.push(['ÉCHEC', name, err]);
  }
}

// État d'une carte : étoile visible ?, étiquettes, couleur
const state = (page, id) => page.$eval(`#${id} h4`, (h4) => {
  const img = h4.querySelector('img[src*="star"]');
  const labels = [...h4.querySelectorAll('.krr-employe')];
  return {
    etoile: getComputedStyle(img).display !== 'none',
    etiquettes: labels.map((l) => l.textContent),
    couleur: labels[0] ? ['krr-rouge', 'krr-jaune'].filter((c) => labels[0].classList.contains(c)) : [],
    apresEtoile: !!labels[0] && img.nextElementSibling === labels[0],
  };
});

(async () => {
  const server = http.createServer((req, res) => {
    if (/^\/2\/star[01]\.gif$/.test(req.url) || req.url === '/2/autre.gif') {
      res.writeHead(200, { 'Content-Type': 'image/gif' });
      res.end(GIF);
      return;
    }
    if (/^\/2\/pdv[1-5]\.png$/.test(req.url)) {
      // Même découpe que l'image du site : 2 lignes blanches, puis la jauge
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="8"><path fill="#fff" d="M0 0h20v2H0z"/><path fill="#333" d="M0 2h20v6H0z"/></svg>');
      return;
    }
    if (req.url === '/jouer/materiel' || req.url === '/jouer/autre') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(ITEMS_PAGE);
      return;
    }
    if (req.url === '/jouer/commerce') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(SHOP_PAGE);
      return;
    }
    if (req.url === '/jouer/perso' || req.url.startsWith('/jouer/plateau') || req.url === '/forum') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(menuPage(req.url === '/forum' ? '' : CARD));
      return;
    }
    if (req.url !== '/groupes') {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/groupes`;

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e));
  // Grands drapeaux du serveur d'images du site : un aplat magenta, sans passer par le réseau
  await page.route('**/2/world/flag*.gif', (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><path fill="#f0f" d="M0 0h200v140H0z"/></svg>',
  }));
  await page.goto(url);
  await page.addScriptTag({ path: SCRIPT });

  await test('étoile rouge : étiquette « Employé » rouge à sa place, étoile masquée mais gardée', async () => {
    assert.deepEqual(await state(page, 'rouge'), { etoile: false, etiquettes: ['Employé'], couleur: ['krr-rouge'], apresEtoile: true });
  });

  await test('étoile jaune : étiquette « Employé » jaune', async () => {
    assert.deepEqual(await state(page, 'jaune'), { etoile: false, etiquettes: ['Employé'], couleur: ['krr-jaune'], apresEtoile: true });
  });

  await test('cartes du site, sans refonte : étoiles rouge et jaune remplacées', async () => {
    assert.deepEqual(await state(page, 'site-rouge'), { etoile: false, etiquettes: ['Employé'], couleur: ['krr-rouge'], apresEtoile: true });
    assert.deepEqual(await state(page, 'site-jaune'), { etoile: false, etiquettes: ['Employé'], couleur: ['krr-jaune'], apresEtoile: true });
  });

  await test('au survol de la carte, l\'étiquette jaune garde son texte sombre', async () => {
    await page.hover('#site-jaune h4');
    const color = await page.$eval('#site-jaune .krr-employe', (l) => getComputedStyle(l).color);
    await page.mouse.move(0, 0);
    assert.equal(color, 'rgb(39, 43, 48)');
  });

  await test('matériel : étoile dans un cadre de sa couleur, sans le mot « Employé »', async () => {
    const out = await page.$$eval('#materiel .mention', (list) => list.map((m) => {
      const label = m.querySelector('.krr-employe');
      const css = getComputedStyle(label);
      return [m.innerText.trim(), !!label.querySelector('.fa-star'), css.backgroundColor, css.borderTopColor, css.color, getComputedStyle(m.querySelector('img')).display];
    }));
    assert.deepEqual(out, ['rgb(242, 201, 76)', 'rgb(229, 83, 75)'].map((c) => ['charge 1', true, 'rgba(0, 0, 0, 0)', c, c, 'none']));
  });

  await test('page Matériel : lignes alignées, note de l\'œuvre sur une ligne, cadre de la couleur de l\'étoile', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/materiel'));
    await p2.addScriptTag({ path: SCRIPT });
    const read = () => p2.$$eval('#col-right a.ds_game', (list) => list.map((a) => {
      const box = (sel) => a.querySelector(sel).getBoundingClientRect();
      const img = getComputedStyle(a.querySelector('img.pull-left')).borderTopColor;
      const note = a.querySelector('p');
      return {
        hauteur: a.offsetHeight, cadre: img, note: note.offsetHeight ? Math.round(note.offsetHeight / 15.6) : 0,
        ordre: box('img.pull-left').right < box('h4').left && box('h4').right <= box('.mention').left,
        dedans: box('.mention').right <= a.getBoundingClientRect().right,
      };
    }));
    const gray = 'rgba(127, 127, 127, 0.25)';
    const row = (cadre, note) => ({ hauteur: 48, cadre, note, ordre: true, dedans: true });
    const out = await read();
    assert.ok(out[2].hauteur < 70, `tableau : ${out[2].hauteur}`);
    assert.deepEqual(out, [row(gray, 0), row('rgb(242, 201, 76)', 0), { ...row('rgb(229, 83, 75)', 1), hauteur: out[2].hauteur }, row(gray, 1)]);
    assert.equal(await p2.$eval('#col-right h4 >> nth=1', (h) => h.textContent), 'Vêtement «\u00a0Habit de Gaspard\u00a0»');
    assert.equal(await p2.$eval('.dashboard', (d) => getComputedStyle(d).backgroundColor), 'rgb(46, 51, 56)');
    // Catégorie repliée : autant d'air sous son titre qu'au-dessus
    const air = await p2.$eval('.dashboard > .panel:last-child', (panel) => {
      const body = panel.querySelector('.panel-body');
      body.style.display = 'none';
      const [p, t] = [panel, panel.querySelector('.panel-title')].map((n) => n.getBoundingClientRect());
      body.style.display = '';
      return [t.top - p.top, p.bottom - t.bottom].map(Math.round);
    });
    assert.ok(air[1] >= 10 && Math.abs(air[0] - air[1]) <= 1, `air : ${air}`);
    // Catégorie rechargée ou ajoutée après coup
    await p2.evaluate((html) => document.querySelector('.dashboard').insertAdjacentHTML('beforeend', html), itemPanel('Livres', [['Manuel', null]]));
    await p2.waitForFunction(() => document.querySelectorAll('.krr-ligne').length === 5);
    assert.deepEqual(await p2.$$eval('.krr-ligne > img', (l) => [...new Set(l.map((i) => getComputedStyle(i).backgroundColor))]), ['rgba(0, 0, 0, 0)']);
    assert.deepEqual((await read())[4], row(gray, 0));
    await p2.close();
  });

  await test('page Matériel : ce qu’un autre script ajoute à un objet passe dessous, sur toute la largeur', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/materiel'));
    await p2.addScriptTag({ path: SCRIPT });
    await p2.waitForSelector('.krr-ligne');
    const out = await p2.$$eval('#col-right a.ds_game', (list) => list.map((a) => {
      const top = () => ['img.pull-left', 'h4', '.mention'].map((s) => a.querySelector(s).getBoundingClientRect()).map((b) => [b.left, b.top, b.width].map(Math.round).join());
      const before = top();
      a.insertAdjacentHTML('beforeend', '<div>Énergie (essence) : 120 / 250<ul><li>Bois</li><li>Clef Vierge (5)</li></ul></div><div><input><button>Déposer</button></div><p>Note ajoutée</p><img width="20" height="20">');
      const [content, form, note, image] = [...a.children].slice(-4).map((n) => n.getBoundingClientRect());
      const css = getComputedStyle(a);
      const inner = a.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const low = Math.max(...['img.pull-left', 'h4', 'p', '.mention'].map((s) => a.querySelector(s).getBoundingClientRect().bottom));
      return [top().join() === before.join(), Math.round(content.width - inner), Math.round(form.width - inner), content.top >= low - 1, form.top >= content.bottom - 1,
        Math.round(note.width - inner), note.height > 0 && note.top >= form.bottom - 1, image.top >= note.bottom - 1];
    }));
    assert.deepEqual(out, out.map(() => [true, 0, 0, true, true, 0, true, true]));
    assert.equal(out.length, 4);
    await p2.close();
  });

  await test('page Matériel : charge en barre, couleur selon le poids, texte du site gardé', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/materiel'));
    const well = (text) => p2.evaluate((t) => {
      const old = document.querySelector('.dashboard > .well');
      if (old) old.remove();
      document.querySelector('.dashboard').insertAdjacentHTML('afterbegin', `<div class="well panel panel-default"> ${t} </div>`);
    }, text);
    const read = () => p2.$eval('.dashboard > .well', (w) => [
      w.innerText.replace(/\s+/g, ' ').trim(), w.querySelector('.progress-bar').className.split('-').pop(), w.querySelector('.progress-bar').style.width,
      getComputedStyle(w.querySelector('.krr-stat-compte')).color === 'rgb(229, 83, 75)', w.querySelector('.krr-stat-origine').textContent.trim(),
    ]);
    await well('Charge 11.52/30 · Armure 1 point');
    await p2.addScriptTag({ path: SCRIPT });
    const cases = [['11.52', 'success', '38%'], ['18', 'success', '60%'], ['18.3', 'warning', '61%'], ['27', 'warning', '90%'], ['28.4', 'danger', '95%'], ['30', 'danger', '100%'], ['33.1', 'danger', '100%', true]];
    for (const [value, level, width, over = false] of cases) {
      const text = `Charge ${value}/30 · Armure 1 point`;
      await well(text);
      await p2.waitForSelector('.krr-charge .krr-stat-trait', { state: 'attached' });
      assert.deepEqual(await read(), [`Charge ${value} / 30 Armure 1 point`, level, width, over, text]);
    }
    // Le site récrit le texte sur place : la barre suit
    await p2.$eval('.dashboard > .well', (w) => { w.textContent = 'Charge 3/30'; });
    await p2.waitForSelector('.krr-charge .krr-stat-trait', { state: 'attached' });
    assert.deepEqual(await read(), ['Charge 3 / 30', 'success', '10%', false, 'Charge 3/30']);
    // Texte inconnu : rien n'est touché
    await well('Entrepôt');
    await p2.waitForTimeout(300);
    assert.equal(await p2.$eval('.dashboard > .well', (w) => w.innerHTML.trim()), 'Entrepôt');
    await p2.close();
  });

  await test('mise en page du matériel : seulement sur la page Matériel', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/autre'));
    await p2.addScriptTag({ path: SCRIPT });
    const count = await p2.$$eval('.krr-ligne, .krr-materiel', (n) => n.length);
    const stars = await p2.$$eval('.krr-objet', (n) => n.length);
    await p2.close();
    assert.deepEqual([count, stars], [0, 2]);
  });

  await test('commerce : une ligne par article, stock et prix alignés, seulement dans le commerce', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/commerce'));
    await p2.addScriptTag({ path: SCRIPT });
    for (const [width, tallest] of [[405, 40], [290, 60]]) {
      await p2.$eval('#col-right', (c, w) => { c.style.width = w + 'px'; }, width);
      const out = await p2.$$eval('.krr-article', (list, max) => list.map((a) => {
        const stock = a.querySelector('.krr-stock');
        const [row, name, price] = [a, a.querySelector('h4'), a.querySelector('.mention')].map((n) => n.getBoundingClientRect());
        const note = a.querySelector('p');
        const icon = a.querySelector('i');
        return [
          a.querySelector('h4').textContent.trim(), stock && stock.textContent, !!stock && stock.classList.contains('krr-stock-zero'),
          note.offsetHeight ? note.textContent.trim() : null, !!icon && getComputedStyle(icon).display !== 'none',
          row.height <= max && price.right <= row.right && (!stock || (name.right <= stock.getBoundingClientRect().left && stock.getBoundingClientRect().right <= price.left)),
        ];
      }), tallest);
      assert.deepEqual(out, [
        ['Caisse', null, false, '100 Co', false, true], ['Légume', '102 / 200', false, null, false, true],
        ['Tarte', '0 / 40', true, null, true, true], ['Salade', '79 / 80', false, 'Salade du port', true, true], ['Billet', null, false, null, false, true],
      ], `largeur ${width}`);
      // Étiquettes de même largeur, l'une sous l'autre, et prix alignés malgré des seconds prix de longueurs différentes
      const columns = await p2.$$eval('.krr-article:has(.krr-stock)', (list) => list.map((a) => {
        const box = a.querySelector('.krr-stock').getBoundingClientRect();
        const range = document.createRange();
        range.selectNode(a.querySelector('.mention').firstChild);
        return [box.left, box.right, range.getBoundingClientRect().right, a.querySelector('.xmini').getBoundingClientRect().right].map(Math.round).join();
      }));
      assert.equal(new Set(columns).size, 1, `largeur ${width} : ${columns.join(' | ')}`);
    }
    assert.equal(await p2.$$eval('.krr-commerce', (n) => n.length), 1);
    // Étiquette remplie selon le stock
    assert.deepEqual(await p2.$$eval('.krr-stock:not(.krr-stock-zero)', (list) => list.map((n) => getComputedStyle(n).backgroundSize)), ['51% 100%', '99% 100%']);
    await p2.close();
  });

  await test('commerce : titres des colonnes, une seule fois, masqués quand tout est replié', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/commerce'));
    await p2.addScriptTag({ path: SCRIPT });
    const read = () => p2.$$eval('.krr-entete', (l) => l.map((h) => [h.previousElementSibling.textContent.includes('Caisse'), ...[...h.children].filter((c) => c.offsetWidth).map((c) => c.textContent)]));
    assert.deepEqual(await read(), [[true, 'Stock', 'Achat/Vente', 'Moy.']]);
    // Chaque titre au-dessus de sa colonne
    const aligned = await p2.evaluate(() => {
      const right = (n) => Math.round(n.getBoundingClientRect().right);
      const [stock, price, mean] = document.querySelector('.krr-entete').children;
      const row = document.querySelector('.krr-article:has(.krr-stock)');
      const range = document.createRange();
      range.selectNode(row.querySelector('.mention').firstChild);
      return [right(stock) === right(row.querySelector('.krr-stock')), right(price) === right(range), right(mean) === right(row.querySelector('.xmini'))];
    });
    assert.deepEqual(aligned, [true, true, true]);
    await p2.$eval('#col-right', (c) => { c.style.width = '290px'; });
    assert.deepEqual(await read(), [[true, 'Stock', 'Achat/Vente', 'Moy.']]);
    // Cadre étroit : « Moy. » passe sous « Achat/Vente », comme les prix
    assert.ok(await p2.$eval('.krr-entete', (h) => {
      const [stock, price, mean] = [...h.children].map((c) => c.getBoundingClientRect());
      return stock.top === price.top && mean.top >= price.bottom && Math.round(mean.right) === Math.round(price.right);
    }));
    await p2.evaluate((html) => { document.querySelector('.krr-commerce').insertAdjacentHTML('beforeend', html); }, shopRow(['Fruit (1/2)', '3/2', '2/1', 'square']));
    await p2.waitForTimeout(50);
    assert.equal((await read()).length, 1);
    for (const aisleTitle of await p2.$$('.krr-rayon')) await aisleTitle.click();
    assert.deepEqual(await read(), [[true]]);
    // Articles avec stock ajoutés après coup : les titres se placent au-dessus
    const order = () => p2.$$eval('.krr-commerce > *', (l) => l.map((n) => (n.matches('.krr-entete') ? 'TITRES' : n.querySelector('h4').textContent.trim())));
    const add = async (where, html) => {
      await p2.evaluate(([w, h]) => { document.querySelector('.krr-commerce').insertAdjacentHTML(w, h); }, [where, html]);
      await p2.waitForTimeout(50);
    };
    await p2.evaluate((html) => { document.querySelector('.krr-commerce').innerHTML = html; }, shopRow(['Billet', '50', '', 'square']));
    await p2.waitForTimeout(50);
    assert.deepEqual(await order(), ['Billet']);
    await add('beforeend', shopRow(['Fruit (1/2)', '3/2', '2/1', 'square']));
    assert.deepEqual(await order(), ['Billet', 'TITRES', 'Fruit']);
    await add('afterbegin', shopRow(['Pain (1/2)', '3/2', '2/1', 'square']));
    assert.deepEqual(await order(), ['TITRES', 'Pain', 'Billet', 'Fruit']);
    await p2.close();
  });

  await test('fenêtre d’un personnage : en-tête, vie, liens, description ouverte d’un clic', async () => {
    const p2 = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await p2.route('**/2/world/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"/>' }));
    await p2.goto(url);
    const unit = (id, name, { type = '', badge = '', line = '&nbsp;', life = 1, star = '' } = {}) => `<tr><td><a class="list-group-item ds_game alert3${id}" href="#"><span class="mention pull-right"><div><img src="/2/world/f5.png"><br><img src="/2/pdv${life}.png" width="20" height="8"></div></span>`
      + `<img src="${badge ? '/2/npc/236.jpg' : '/avatars/a.gif'}" width="32" height="32" class="pull-left"><h4 class="list-group-item-heading">${name} ${type}${badge ? `<button type="button" class="btn ${badge} btn-xs xmini">PNJ</button>` : ''}${star}</h4><p class="list-group-item-text">${line}</p></a></td></tr>`;
    const sheet = (id, name, { text = 'Bonjour', player = false, size = 80 } = {}) => `<form onsubmit="window.envoi = 1; return false"><select name="top"><option value="${id}" selected>x</option></select><h3><div class="pull-right"><img src="/avatars/a.gif" width="${size}" height="${size}"> `
      + (player ? '<div class="mini center" style="margin-top:2px;"><a href="communaute/membres/x-2-1" target="_blank"><i class="fa fa-user f7"></i></a> <a href="kramail/post/x-10-1" target="_blank"><i class="fa fa-envelope f7"></i></a> </div>' : '')
      + ` </div><a class="btn btn-default btn-xs" href="javascript:window.boutonGroupe=1;void 0"><i class="fa fa-user-friends"></i></a> ${name}</h3><p></p><div style="min-height:50px;">${text}</div><p></p><div class="panel"><ul class="nav nav-tabs"><li><a class="onglet" href="#">Donner</a></li></ul></div></form>`;
    await p2.evaluate((rows) => {
      document.body.style.background = '#272b30';
      document.body.style.color = '#c8c8c8';
      document.body.insertAdjacentHTML('beforeend', '<table>' + rows + '</table><div class="modal"><div class="modal-content" style="background:#2e3338;width:560px"><div id="ajax-order"></div></div></div>');
    }, unit(182757, 'Zoé Martel', { line: '[Libraire]', life: 2 }) + unit(284212, 'Le Héron', { type: '<span class="mini"><sup>[Kanard Hosti.]</sup></span> ', badge: 'btn-secondary', star: ' <img src="/2/star0.gif">' })
      + unit(286187, 'Paysanne', { badge: 'btn-secondary' }) + unit(286190, 'Paysanne', { badge: 'btn-secondary', life: 4 }));
    await p2.addScriptTag({ path: SCRIPT });
    const show = async (html) => {
      await p2.evaluate((h) => { document.getElementById('ajax-order').innerHTML = h; }, html);
      await p2.waitForTimeout(60);
      return p2.evaluate(() => {
        const q = (s) => document.querySelector('#ajax-order ' + s);
        const t = (s) => (q(s) ? q(s).textContent.replace(/\s+/g, ' ').trim() : null);
        return {
          nom: t('.krr-fiche-nom'), statut: t('.krr-fiche-statut'), pv: t('.krr-fiche-pv'), vie: q('.krr-fiche-vie img') && q('.krr-fiche-vie img').getAttribute('src'),
          liens: document.querySelectorAll('#ajax-order .krr-fiche-liens > a').length, drapeau: !!q('.krr-fiche-drapeau'), ouverte: !!q('.krr-fiche-texte') && q('.krr-fiche-texte').offsetHeight > 0, bouton: !!q('.krr-fiche-lire'),
        };
      });
    };
    const blue = sheet(182757, 'Zoé Martel', { player: true, text: '<span style="color:#22c">Bleu</span> <span style="color:#22c;background:#fff">Fond</span> <b style="color:#fff">Blanc</b>' });
    assert.deepEqual(await show(blue), { nom: 'Zoé Martel', statut: '[Libraire]', pv: null, vie: '/2/pdv2.png', liens: 3, drapeau: true, ouverte: false, bouton: true });
    assert.ok(await p2.$eval('.krr-fiche-joueur', (h) => getComputedStyle(h, '::before').backgroundImage.includes('flag5')));
    // La description s'ouvre sans envoyer le formulaire, et le reste après un changement d'onglet, pour ce personnage seulement
    await p2.click('.krr-fiche-lire');
    assert.equal(await p2.evaluate(() => window.envoi), undefined);
    // Comme « updateAjax » sur le site : l'onglet remplace le contenu de la fenêtre
    await p2.evaluate((html) => {
      document.addEventListener('click', (e) => {
        if (!e.target.matches('.onglet')) return;
        e.preventDefault();
        document.getElementById('ajax-order').innerHTML = html + '<p id="donner">Donner</p>';
      });
    }, blue);
    await p2.click('.onglet');
    await p2.waitForSelector('#donner');
    await p2.waitForTimeout(60);
    assert.equal(await p2.$eval('.krr-fiche-texte', (d) => d.offsetHeight > 0), true);
    const colors = await p2.$$eval('.krr-fiche-texte > *', (l) => l.map((n) => getComputedStyle(n).color));
    const rgb = colors[0].match(/\d+/g).map(Number);
    const luminance = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (luminance(rgb) + 0.05) / (luminance([0x2e, 0x33, 0x38]) + 0.05);
    assert.ok(contrast >= 4.5 && rgb[2] > rgb[0] + 40 && rgb[0] === rgb[1], colors[0] + ' : ' + contrast); // lisible, et toujours bleu
    assert.deepEqual(colors.slice(1), ['rgb(34, 34, 204)', 'rgb(255, 255, 255)']);
    // Employé : PV sortis du nom, type en entier, étiquettes ; le bouton du groupe marche encore
    assert.deepEqual(await show(sheet(284212, 'Le Héron (12/30 PV)')), { nom: 'Le Héron PNJ Employé', statut: '[Kanard Hostile]', pv: 'PV12 / 30', vie: null, liens: 1, drapeau: true, ouverte: false, bouton: true });
    await p2.click('.krr-fiche-liens > a');
    await p2.waitForFunction(() => window.boutonGroupe === 1, null, { timeout: 3000 });
    // Deux PNJ du même nom : chacun sa vie
    assert.deepEqual([(await show(sheet(286187, 'Paysanne'))).vie, (await show(sheet(286190, 'Paysanne'))).vie], ['/2/pdv1.png', '/2/pdv4.png']);
    // Fenêtre fermée puis rouverte sur le même personnage : description refermée
    await show(blue);
    assert.equal(await p2.$eval('.krr-fiche-texte', (d) => d.offsetHeight > 0), true);
    await p2.evaluate(() => { window.fenetre = document.querySelector('.modal'); window.fenetre.remove(); });
    await p2.waitForTimeout(60);
    await p2.evaluate(() => { document.getElementById('ajax-order') || document.body.append(window.fenetre); });
    assert.equal((await show(blue)).ouverte, false);
    // Carte arrivée après l'ouverture, puis changée : l'en-tête suit, sans doublon
    const late = sheet(777, 'Tardif');
    assert.equal((await show(late)).statut, null);
    const header = () => p2.evaluate(() => ['.krr-fiche-nom', '.krr-fiche-statut', '.krr-fiche-vie img'].map((s) => [...document.querySelectorAll('#ajax-order ' + s)].map((n) => n.getAttribute('src') || n.textContent).join('+')));
    await p2.evaluate((row) => { document.body.insertAdjacentHTML('beforeend', '<table id="tard">' + row + '</table>'); }, unit(777, 'Tardif', { badge: 'btn-secondary', line: '[Valet]' }));
    await p2.waitForTimeout(60);
    assert.deepEqual(await header(), ['Tardif PNJ', '[Valet]', '/2/pdv1.png']);
    await p2.evaluate((row) => { document.getElementById('tard').innerHTML = row; }, unit(777, 'Tardif', { badge: 'btn-secondary', line: '[Garde]', life: 3 }));
    await p2.waitForTimeout(60);
    assert.deepEqual((await header()).map((x) => x.trim().replace(/\s+/g, ' ')), ['Tardif PNJ', '[Garde]', '/2/pdv3.png']);
    // Absent du Plateau, sans description ; puis un groupe, qui ne change pas
    assert.deepEqual(await show(sheet(999, 'Inconnu', { text: '' })), { nom: 'Inconnu', statut: null, pv: null, vie: null, liens: 1, drapeau: false, ouverte: false, bouton: false });
    await show(sheet(300, 'Groupe', { size: 32 }));
    assert.equal(await p2.$$eval('.krr-fiche, .krr-fiche-lire', (l) => l.length), 0);
    await p2.close();
  });

  await test('bouton PNJ neutre : texte foncé, même si le site le passe en blanc', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url);
    await p2.addStyleTag({ content: '.btn { color: #fff; } a.ds_game:hover * { color: #fff !important; }' });
    await p2.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<a class="ds_game" href="#"><h4 id="pnj">Nom <button class="btn btn-secondary btn-xs xmini">PNJ</button> <button class="btn btn-warning btn-xs xmini">PNJ</button></h4></a>'); });
    await p2.addScriptTag({ path: SCRIPT });
    const colors = () => p2.$$eval('#pnj, #pnj > button', (l) => l.map((b) => getComputedStyle(b).color));
    assert.deepEqual((await colors()).slice(1), ['rgb(39, 43, 48)', 'rgb(255, 255, 255)']);
    await p2.hover('#pnj');
    assert.deepEqual(await colors(), ['rgb(255, 255, 255)', 'rgb(39, 43, 48)', 'rgb(255, 255, 255)']); // le survol a bien lieu
    await p2.close();
  });

  await test('installations : images seules, côte à côte, encore cliquables', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/commerce'));
    await p2.evaluate((rows) => {
      const column = document.getElementById('col-right');
      const panel = (icon) => '<div class="panel panel-default"><div class="panel-heading"><h3 class="panel-title"><i class="fa fa-' + icon + '"></i> Titre</h3></div><div class="panel-body">' + rows + '</div></div>';
      column.innerHTML = '<div class="dashboard">' + panel('charging-station') + panel('home') + '</div>';
      column.addEventListener('click', (e) => { window.clics = (window.clics || 0) + !!e.target.closest('a.ds_game'); });
    }, INSTALLED.join(''));
    await p2.addScriptTag({ path: SCRIPT });
    assert.equal(await p2.$$eval('.krr-installation', (l) => l.length), 3);
    const read = (n) => p2.$$eval(`.panel:nth-child(${n}) a.ds_game`, (list) => ({
      lignes: new Set(list.map((a) => a.getBoundingClientRect().top)).size,
      visibles: list.map((a) => [...a.children].filter((c) => c.offsetWidth).map((c) => c.tagName).join()),
      taille: list.map((a) => Math.round(a.getBoundingClientRect().width) + 'x' + Math.round(a.getBoundingClientRect().height)),
    }));
    assert.deepEqual(await read(1), { lignes: 1, visibles: Array(3).fill('IMG'), taille: Array(3).fill('40x40') });
    const other = await read(2);
    assert.deepEqual([other.lignes, other.visibles[0].includes('H4')], [3, true]); // les autres cadres ne changent pas
    await p2.click('.panel:first-child a.ds_game:nth-child(2)');
    assert.equal(await p2.evaluate(() => window.clics), 1);
    // Tableaux et sculptures : ligne complète, sans la charge, sous les images ; seuls, le cadre garde sa liste. Le mobilier est en image, son nom au survol.
    const art = [installed('Tableau', 'Tableau « Le Port »', 'Artiste : Zoé'), installed('Sculpture', 'Sculpture', '')];
    const show = async (rows) => {
      await p2.evaluate((html) => { document.querySelector('.panel .panel-body').innerHTML = html; }, rows.join(''));
      await p2.waitForTimeout(50);
      return p2.$$eval('.panel:first-child a.ds_game', (list) => list.map((a) => [a.querySelector('img').alt, a.querySelector('h4').offsetWidth > 0, a.querySelector('.mention').offsetWidth > 0 && getComputedStyle(a.querySelector('.mention')).fontSize !== '0px', Math.round(a.getBoundingClientRect().top)]));
    };
    const mixed = await show([...art, installed('Mobilier', 'Mobilier « Le Divan »', ''), ...INSTALLED]);
    assert.deepEqual(mixed.map((r) => r.slice(0, 3)), [['Tableau', true, false], ['Sculpture', true, false], ['Mobilier', false, false], ['Cadenas', false, false], ['Grille', false, false], ['Caméra', false, false]]);
    assert.ok(mixed[2][3] < mixed[0][3] && mixed[0][3] < mixed[1][3]);
    assert.equal(await p2.$eval('.panel:first-child a.ds_game:nth-child(3)', (a) => a.title), 'Mobilier « Le Divan »');
    assert.equal(await p2.$eval('.krr-oeuvre h4', (h) => h.textContent), 'Tableau «\u00a0Le Port\u00a0»'); // guillemets jamais seuls en bout de ligne
    // Une installation remplacée par un tableau, dans la même ligne, reprend sa présentation d'origine
    await p2.$eval('.panel:first-child a.ds_game:nth-child(4) h4', (h) => { h.textContent = 'Tableau « Le Quai »'; });
    await p2.waitForTimeout(50);
    assert.ok(await p2.$eval('.panel:first-child a.ds_game:nth-child(4) h4', (h) => h.offsetWidth > 0));
    assert.ok((await show(art)).every((r) => r[1] && !r[2])); // le titre, mais pas la charge
    assert.equal(await p2.$$eval('.krr-installations', (l) => l.length), 0);
    await p2.close();
  });

  await test('images mortes : icône de base du type, avant comme après le démarrage', async () => {
    const p2 = await browser.newPage();
    const asked = [];
    const svg = { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>' };
    await p2.route('**/mort*', (route) => route.fulfill({ status: 404, body: '' }));
    await p2.route('**/vivant*', (route) => route.fulfill(svg));
    await p2.route('**/2/mat/**', (route) => { asked.push(route.request().url()); return route.request().url().includes('/2205') ? route.abort() : route.fulfill(svg); });
    await p2.goto(url.replace('/groupes', '/jouer/commerce'));
    const row = (type, src) => installed(type, type + ' « Perso »', '').replace('/2/mat/11/1111.gif', src);
    await p2.evaluate((rows) => { document.getElementById('col-right').innerHTML = '<div class="dashboard"><div class="panel"><div class="panel-body">' + rows + '</div></div></div>'; },
      row('Alarme Électronique', '/mort1.png') + row('Mobilier', '/vivant.png') + row('Objet inconnu', '/mort2.png') + row('Défense Laser', '/mort3.png') + row('Clef Villa', '/mort5.png'));
    await p2.waitForFunction(() => [...document.querySelectorAll('#col-right a.ds_game > img')].every((i) => i.complete));
    asked.length = 0;
    await p2.addScriptTag({ path: SCRIPT });
    await p2.evaluate((html) => document.querySelector('#col-right .panel-body').insertAdjacentHTML('beforeend', html), row('Œuf de Pâques', '/mort4.png'));
    await p2.waitForFunction(() => document.querySelector('#col-right a.ds_game:last-child > img').src.includes('/2/mat/'));
    await p2.waitForTimeout(100);
    assert.deepEqual(await p2.$$eval('#col-right a.ds_game > img', (l) => l.map((i) => i.src.replace(/^.*?\/\/[^/]+/, ''))),
      ['/2/mat/22/2204.gif', '/vivant.png', '/mort2.png', '/2/mat/22/2205.gif', '/2/mat/99/9999.gif', '/2/mat/11/1191.gif']);
    // Type lu dans le nom si « alt » est vide, image perso rangée avec celles du site, image morte avant son ajout
    await p2.route('**/2/mat/mort*', (route) => route.fulfill({ status: 404, body: '' }));
    const late = (html) => p2.evaluate(async (h) => {
      const box = document.createElement('div');
      box.innerHTML = h;
      const img = box.querySelector('a > img');
      await new Promise((done) => { if (img.complete) done(); else img.onerror = done; });
      document.querySelector('#col-right .panel-body').append(box.firstElementChild);
    }, html);
    const last = (part) => p2.waitForFunction((x) => document.querySelector('#col-right a.ds_game:last-child > img').src.endsWith(x), part, { timeout: 3000 });
    await late(row('Grille', '/mort6.png').replace('alt="Grille"', 'alt=""'));
    await last('/2202.gif');
    await late(row('Caméra', '/2/mat/mort7.png'));
    await p2.waitForFunction(() => /\/2\/mat\/\d\d\/\d{4}\.gif$/.test(document.querySelector('#col-right a.ds_game:last-child > img').src), null, { timeout: 3000 });
    // Une nouvelle image valide, posée juste avant l'erreur de la précédente, reste
    await p2.evaluate(() => { const i = document.querySelector('#col-right a.ds_game:last-child > img'); i.src = '/vivant2.png'; i.dispatchEvent(new Event('error')); });
    await p2.waitForTimeout(150);
    await last('/vivant2.png');
    assert.equal(asked.filter((u) => u.includes('/2205')).length, 1); // une icône de base en échec n'est pas retentée
    await p2.close();
  });

  await test('fenêtre « Donner » : un nom très long n’écrase plus les listes', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/commerce'));
    await p2.addStyleTag({ content: '* { box-sizing: border-box; } .form-control { display: block; width: 100%; padding: 6px 12px; font-size: 14px; }' });
    await p2.evaluate(() => {
      const row = (name) => '<tr><td><select name="c[1]" class="form-control"><option>0</option><option>1</option></select></td><td>' + name + '</td></tr>';
      document.body.insertAdjacentHTML('beforeend', '<div class="modal"><div style="width:433px"><table>' + row('Truelle') + row('Tableau « ' + 'Un nom interminable '.repeat(6) + '»') + '</table></div></div>');
    });
    const width = () => p2.$eval('.modal select', (s) => s.offsetWidth);
    const natural = await p2.evaluate(() => {
      const s = document.querySelector('.modal select').cloneNode(true);
      s.style.cssText = 'width:auto;display:inline-block';
      document.body.append(s);
      const w = s.offsetWidth;
      s.remove();
      return w;
    });
    assert.ok(await width() < natural);
    await p2.addScriptTag({ path: SCRIPT });
    assert.equal(await width(), natural);
    assert.ok(await p2.$eval('.modal table', (t) => t.offsetWidth <= 433));
    await p2.$eval('.modal tr:last-child td:last-child', (td) => { td.textContent = 'Interminable'.repeat(12); });
    assert.equal(await width(), natural);
    assert.ok(await p2.$eval('.modal table', (t) => t.offsetWidth <= 433));
    await p2.close();
  });

  await test('commerce : catégorie repliée au clic ou au clavier, choix gardé après rechargement', async () => {
    const context = await browser.newContext();
    const p2 = await context.newPage();
    const open = async () => {
      await p2.goto(url.replace('/groupes', '/jouer/commerce'));
      await p2.addScriptTag({ path: SCRIPT });
    };
    const read = () => p2.evaluate(() => [
      [...document.querySelectorAll('.krr-article')].filter((a) => a.offsetHeight).map((a) => a.querySelector('h4').textContent.trim()),
      [...document.querySelectorAll('.krr-rayon')].map((r) => r.querySelector('.krr-rayon-nombre').textContent + r.getAttribute('aria-expanded')),
    ]);
    const folded = [['Caisse', 'Salade', 'Billet'], ['(2)false', '(2)true']];
    const all = [['Caisse', 'Légume', 'Tarte', 'Salade', 'Billet'], ['(2)true', '(2)true']];
    await open();
    assert.deepEqual(await read(), all);
    await p2.click('.krr-rayon');
    assert.deepEqual(await read(), folded);
    await open();
    assert.deepEqual(await read(), folded);
    // Commerce rechargé par le site, sans changer de page
    await p2.evaluate((html) => { document.querySelector('.krr-commerce').innerHTML = html; }, SHOP_BODY);
    await p2.waitForFunction(() => document.querySelectorAll('.krr-rayon').length === 2);
    assert.deepEqual(await read(), folded);
    await p2.focus('.krr-rayon');
    await p2.keyboard.press('Enter');
    assert.deepEqual(await read(), all);
    await context.close();
  });

  await test('page Employés : nom remis quel que soit le personnage, même sans l\'avoir vu avant', async () => {
    const context = await browser.newContext();
    const p2 = await context.newPage();
    // Le site répond avec le personnage en cours ; null : la page ne répond pas
    let current = 'Gaspard Tournesol';
    const withName = (html, name) => html.replace(/(list-group-item active[^>]*>\s*)[^<]+/, (_, start) => start + name + ' ');
    await context.route('**/jouer/bat', (route) => (current
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage(withName(CARD, current)) })
      : route.abort()));
    await context.route('**/jouer/pnj', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage(withName(CARD, 'Employés')) }));
    const open = async (expected) => {
      await p2.goto(url.replace('/groupes', '/jouer/pnj'));
      await p2.addScriptTag({ path: SCRIPT });
      await p2.waitForFunction((n) => document.querySelector('.krr-carte-nom').textContent === n, expected, { timeout: 3000 });
    };
    await open('Gaspard Tournesol');
    // Autre personnage, avec le même avatar
    current = 'Zoé Martel';
    await open('Zoé Martel');
    current = null;
    await open('Zoé Martel');
    // La page Personnage a le même défaut
    current = 'Hector Lune';
    await context.route('**/jouer/pnj', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage(withName(CARD, 'Personnage')) }));
    await open('Hector Lune');
    current = null;
    await context.unroute('**/jouer/pnj');
    await context.route('**/jouer/pnj', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage(withName(CARD, 'Employés')) }));
    await p2.evaluate(() => localStorage.clear());
    await open('Employés');
    await context.close();
  });

  const readMenu = (p) => p.evaluate(() => {
    const play = document.querySelector('.navbar li > a');
    return {
      jouer: play.getAttribute('data-toggle') || new URL(play.href).pathname,
      menu: getComputedStyle(document.querySelector('.dropdown-menu')).display !== 'none',
      boutons: [...document.querySelectorAll('.krr-pages > a')].map((a) => [a.textContent, a.pathname]),
      sousLaCarte: [...document.querySelectorAll('.krr-carte + .krr-pages')].some((n) => {
        const [card, box] = [n.previousElementSibling, n].map((e) => e.getBoundingClientRect());
        return box.top >= card.bottom && box.width === card.width;
      }),
    };
  });
  const pageButtons = {
    jouer: '/jouer/plateau', menu: false, sousLaCarte: true,
    boutons: [['Plateau', '/jouer/plateau'], ['Matériel', '/jouer/materiel'], ['Bâtiments', '/jouer/bat'], ['Employés', '/jouer/pnj']],
  };

  await test('menu « Jouer » : lien vers le Plateau, autres pages en boutons sous la carte, une seule fois après un rechargement', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/perso'));
    await p2.addScriptTag({ path: SCRIPT });
    assert.deepEqual(await readMenu(p2), pageButtons);
    // Carte seule rechargée, puis toute la colonne
    for (const html of [CARD.replace('<div id="col-left">', '').replace(/<\/div>$/, ''), CARD]) {
      await p2.evaluate(([h, all]) => {
        document.querySelector(all ? '#col-left' : '#col-left > .list-group').outerHTML = h;
      }, [html, html === CARD]);
      await p2.waitForFunction(() => document.querySelector('.krr-carte + .krr-pages'));
      assert.deepEqual(await readMenu(p2), pageButtons);
    }
    await p2.close();
  });

  await test('menu « Jouer » : sur le Plateau, même avec une suite dans l’adresse, les quatre autres pages', async () => {
    for (const path of ['/jouer/plateau', '/jouer/plateau/200002-1234-41-5678']) {
      const p2 = await browser.newPage();
      await p2.goto(url.replace('/groupes', path));
      await p2.addScriptTag({ path: SCRIPT });
      const { boutons } = await readMenu(p2);
      await p2.close();
      assert.deepEqual(boutons.map(([name]) => name), ['Matériel', 'Personnage', 'Bâtiments', 'Employés'], path);
    }
  });

  await test('carte : chiffre vert pour une caractéristique boostée, rouge pour un malus, sans cadre', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/jouer/perso'));
    // Le thème du site, réduit à ce qui compte ici
    await p2.addStyleTag({ content: `.btn-default { color: #111; background: #eee; } .btn-success { color: #fff; background: rgb(0, 128, 0); }
      .btn-danger { color: #fff; background: rgb(200, 0, 0); } .green { color: rgb(0, 128, 0); }` });
    await p2.evaluate(() => {
      const set = (n, cls) => { const a = document.querySelector('a.alert' + n); a.classList.remove('btn-default'); a.classList.add('btn', ...cls); };
      set(121, ['btn-success']); set(122, ['btn-danger']); set(123, ['btn-default', 'green']); set(124, ['btn-default']);
    });
    await p2.addScriptTag({ path: SCRIPT });
    const out = await p2.evaluate(() => [121, 122, 123, 124].map((n) => {
      const a = document.querySelector('.krr-carte-caracs > a.alert' + n);
      const style = getComputedStyle(a);
      const normal = getComputedStyle(a.parentElement).color;
      return [style.backgroundColor, ...[a, a.querySelector('strong')].map((n) => getComputedStyle(n).color).map((c) => (c === normal ? 'normal' : c))];
    }));
    await p2.close();
    const none = 'rgba(0, 0, 0, 0)';
    assert.deepEqual(out, [[none, 'normal', 'rgb(46, 139, 46)'], [none, 'normal', 'rgb(201, 48, 44)'], [none, 'normal', 'rgb(46, 139, 46)'], [none, 'normal', 'normal']]);
  });

  await test('menu « Jouer » : boutons de la largeur de la carte, et noms dans leur bouton, carte large ou étroite', async () => {
    const p2 = await browser.newPage();
    // Sur le Plateau, « Personnage », le nom le plus long, est là
    await p2.goto(url.replace('/groupes', '/jouer/plateau'));
    await p2.addStyleTag({ content: '* { box-sizing: border-box; } body { font-family: Arial, sans-serif; }' });
    await p2.addScriptTag({ path: SCRIPT });
    for (const width of [220, 270, 350, 750]) {
      const out = await p2.evaluate((w) => {
        document.querySelector('#col-left').style.width = w + 'px';
        const nav = document.querySelector('.krr-pages');
        const buttons = [...nav.children];
        return {
          largeur: nav.offsetWidth,
          dernier: Math.round(buttons.at(-1).getBoundingClientRect().right - nav.getBoundingClientRect().left),
          debordent: buttons.filter((a) => {
            const range = document.createRange();
            range.selectNodeContents(a);
            const [text, box] = [range, a].map((x) => x.getBoundingClientRect());
            return text.left < box.left + 1 || text.right > box.right - 1;
          }).map((a) => a.textContent),
        };
      }, width);
      assert.deepEqual(out, { largeur: width, dernier: width, debordent: [] });
    }
    await p2.close();
  });

  await test('menu « Jouer » : boutons empilés quand la carte est fermée, en ligne quand elle revient', async () => {
    const p2 = await browser.newPage();
    await p2.setViewportSize({ width: 1280, height: 800 });
    await p2.goto(url.replace('/groupes', '/jouer/plateau'));
    await p2.evaluate(() => {
      document.querySelector('#col-left').insertAdjacentHTML('afterbegin', '<div class="mini-submenu" style="display:none"><span class="icon-bar">-</span><span class="icon-bar">-</span></div>');
      document.querySelector('.mini-submenu').onclick = () => { window.rouvre = (window.rouvre || 0) + 1; };
    });
    await p2.addStyleTag({ content: '* { box-sizing: border-box; } body { font-family: Arial, sans-serif; } @media (min-width: 992px) { .col-md-1 { width: 51px; } .col-md-3 { width: 270px; } }' });
    await p2.addScriptTag({ path: SCRIPT });
    // Ce que fait le site quand on ferme puis rouvre la carte
    // Fermée, la colonne peut ne faire que 51 px : les boutons débordent un peu, mais restent dans la gouttière de 30 px
    const read = (open) => p2.evaluate((o) => {
      const column = document.querySelector('#col-left');
      column.className = o ? 'col-md-3' : 'col-md-1';
      document.querySelector('.krr-carte').style.display = o ? '' : 'none';
      const boxes = [...document.querySelectorAll('.krr-pages > a')].map((a) => a.getBoundingClientRect());
      return { lignes: new Set(boxes.map((b) => b.top)).size, depasse: Math.max(...boxes.map((b) => b.right)) > column.getBoundingClientRect().right + (o ? 0 : 29) || [...document.querySelectorAll('.krr-pages > a')].some((a) => a.scrollWidth > a.clientWidth) };
    }, open);
    assert.deepEqual(await read(true), { lignes: 1, depasse: false });
    assert.deepEqual(await read(false), { lignes: 4, depasse: false });
    // Les trois traits du site deviennent « Fiche », à la largeur des autres boutons ; un clic rouvre toujours la carte
    await p2.$eval('.mini-submenu', (b) => { b.style.display = 'block'; });
    assert.deepEqual(await p2.$eval('.mini-submenu', (b) => [b.innerText.trim(), b.offsetWidth === document.querySelector('.krr-pages > a').offsetWidth, b.querySelectorAll('.fa-id-card').length]), ['Fiche', true, 1]);
    await p2.click('.mini-submenu');
    assert.equal(await p2.evaluate(() => window.rouvre), 1);
    await p2.$eval('.mini-submenu', (b) => { b.style.display = 'none'; });
    assert.deepEqual(await read(true), { lignes: 1, depasse: false });
    await p2.setViewportSize({ width: 800, height: 800 });
    assert.deepEqual(await read(false), { lignes: 1, depasse: false });
    await p2.close();
  });

  await test('menu « Jouer » : lien direct vers le Plateau aussi sur les pages sans carte, ou si la carte n’est pas redessinée', async () => {
    const p2 = await browser.newPage();
    await p2.goto(url.replace('/groupes', '/forum'));
    await p2.addScriptTag({ path: SCRIPT });
    const forum = await readMenu(p2);
    // Sans l'horloge, la carte garde l'affichage du site, donc sans boutons dessous
    await p2.goto(url.replace('/groupes', '/jouer/perso'));
    await p2.evaluate(() => document.querySelector('.c100').remove());
    await p2.addScriptTag({ path: SCRIPT });
    const unknown = await readMenu(p2);
    await p2.close();
    assert.deepEqual(forum, { jouer: '/jouer/plateau', menu: false, boutons: [], sousLaCarte: false });
    assert.deepEqual(unknown, forum);
  });

  await test('une étoile hors des groupes reste telle quelle', async () => {
    const out = await page.$eval('#ailleurs', (td) => ({
      etoile: getComputedStyle(td.querySelector('img')).display !== 'none',
      etiquettes: td.querySelectorAll('.krr-employe').length,
    }));
    assert.deepEqual(out, { etoile: true, etiquettes: 0 });
  });

  await test('avatars : 50 × 50 pour les joueurs seulement, centrés, même après un rechargement du groupe', async () => {
    const sizes = () => page.$$eval('#avatars a', (cards) => Object.fromEntries(cards.map((a) => {
      const card = a.getBoundingClientRect();
      const img = a.querySelector('img').getBoundingClientRect();
      return [a.id.slice(3), [img.width, img.height, card.height, img.top >= card.top && img.bottom <= card.bottom]];
    })));
    const small = [32, 32, 60, true];
    const expected = { joueur: [50, 50, 60, true], pnj: small, 'pnj-image-perso': small, 'pnj-sans-bouton': small, objet: small, batiment: small };
    assert.deepEqual(await sizes(), expected);
    await page.$eval('#avatars', (t) => { t.innerHTML = String(t.innerHTML); });
    assert.deepEqual(await sizes(), expected);
  });

  await test('avatars centrés entre le bord et le nom, joueurs et PNJ ; objets inchangés', async () => {
    const gaps = await page.$$eval('#avatars a', (cards) => Object.fromEntries(cards.map((a) => {
      const img = a.querySelector('img').getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(a.querySelector('h4').firstChild);
      return [a.id.slice(3), [img.left - a.getBoundingClientRect().left, text.getBoundingClientRect().left - img.right].map(Math.round)];
    })));
    const centered = [10, 9];
    const site = [16, 3];
    assert.deepEqual(gaps, { joueur: centered, pnj: centered, 'pnj-image-perso': centered, 'pnj-sans-bouton': centered, objet: site, batiment: site });
  });

  await test('barre de vie : trait fin, longueur et couleur selon le niveau, image du site cachée, taille inchangée', async () => {
    const dark = await page.evaluate(() => { const c = document.documentElement.classList; const had = c.contains('krr-sombre'); c.add('krr-sombre'); return had; });
    const colors = ['98,196,98', '242,201,76', '248,148,6', '229,83,75', null];
    for (const [k, color] of colors.entries()) {
      await page.$eval('#vie img', (img, n) => { img.src = `/2/pdv${n}.png`; return img.decode(); }, k + 1);
      const shot = await page.locator('#vie img').screenshot();
      const { size, row, column, corners } = await page.evaluate(async (data) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + data;
        await img.decode();
        const ctx = Object.assign(document.createElement('canvas'), { width: 20, height: 8 }).getContext('2d');
        ctx.drawImage(img, 0, 0);
        const at = (x, y) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3).join();
        return { size: [img.width, img.height], row: Array.from({ length: 20 }, (_, x) => at(x, 5)), column: Array.from({ length: 8 }, (_, y) => at(10, y)), corners: [at(0, 4), at(19, 4), at(0, 7), at(19, 7)] };
      }, shot.toString('base64'));
      assert.deepEqual(size, [20, 8]);
      // Colonnes de la couleur du niveau (sans les deux bouts, arrondis), puis le fond de la barre ; rien de l'image du site (#fff et #333)
      const full = [20, 15, 10, 5, 0][k];
      assert.deepEqual(row.slice(1, -1), row.slice(1, -1).map((_, x) => (x + 1 < full ? color : '28,30,34')), `niveau ${k + 1} : ${row}`);
      assert.ok(!corners.some((c) => [color, '28,30,34'].includes(c)), 'coins arrondis : ' + corners);
      assert.deepEqual(column.map((c) => c === '255,0,255'), [true, true, true, true, false, false, false, false]);
    }
    if (!dark) await page.evaluate(() => document.documentElement.classList.remove('krr-sombre'));
  });

  await test('drapeau en fond : cartes des joueurs seulement, sous le contenu', async () => {
    const flags = await page.$$eval('#avatars a', (cards) => Object.fromEntries(cards.map((a) => {
      const before = getComputedStyle(a, '::before');
      const flag = /flag\d\.gif/.exec(before.backgroundImage);
      return [a.id.slice(3), flag && [flag[0], before.zIndex, before.opacity]];
    })));
    assert.deepEqual(flags, { joueur: ['flag8.gif', '-1', '0.15'], pnj: null, 'pnj-image-perso': null, 'pnj-sans-bouton': null, objet: null, batiment: null });
    const other = await page.$eval('#av-joueur', (a) => {
      a.querySelector('img[src*="/world/"]').src = '/2/world/f3.png';
      return getComputedStyle(a, '::before').backgroundImage;
    });
    assert.match(other, /flag3\.gif/);
  });

  await test('poste des joueurs : icône à gauche du drapeau selon la liste des citoyens, lue une fois par empire', async () => {
    const context = await browser.newContext();
    const p2 = await context.newPage();
    const asked = [];
    const player = (name, flag, text = '', pnj = '') => `<tr><td><a class="list-group-item ds_game alert1" href="#" style="display:block;width:300px;height:60px"><span class="mention pull-right" style="float:right"><div style="font-size:4px;">`
      + `<img src="/2/world/f${flag}.png" alt="${flag}" width="20" height="13"><br><img src="/2/pdv1.png" width="20" height="8"></div></span>`
      + `<img src="/avatars/x.gif" width="32" height="32" class="pull-left" alt=""><h4 class="list-group-item-heading nomargin">${name}${pnj}</h4><p class="list-group-item-text">${text}</p></a></td></tr>`;
    const body = '<!DOCTYPE html><meta charset="utf-8"><style>img { object-fit: cover; object-position: left top; }</style><table id="g">' + player('Gaspard <i></i>Tournesol', 8) + player('Zoé Lune', 8) + player('Léon Sable', 8, '[Ministre de la Guerre]')
      + player('Ana Brume', 1) + player('Carriole', 8, '[Roi]', ' <button class="xmini">PNJ</button>') + player('Hugo Vent', 9) + player('Casse Image', 8) + '</table>';
    const citizen = ([name, code, title]) => `<tr><td><a href="#">${name}</a></td><td><span class="invisible">2</span></td><td><span class="invisible">${code}</span>${title}</td><td></td></tr>`;
    const lists = {
      ruthvenie: [['Gaspard Tournesol', 1008, 'Ministre de l\'Information'], ['Zoé Lune', 1052, 'Capitaine Lunaire'], ['Léon Sable', 2000, ''], ['Carriole', 1001, 'Roi'], ['Casse Image', 1101, 'Comte Sable']],
      kraland: [['Ana Brume', 1051, 'Gouverneure Brume']],
    };
    await context.route('**/groupes', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    await context.route('**/monde/citoyens/*', (route) => {
      const empire = route.request().url().split('/').pop();
      asked.push(empire);
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<table><tr><th>Nom</th><th>Sexe</th><th>Fonction</th></tr>' + lists[empire].map(citizen).join('') + '</table>' });
    });
    await context.route('**/2/world/*', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="13"/>' }));
    await context.route('**/2/rank/*', (route) => (route.request().url().includes('/101_') ? route.abort()
      : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>' })));
    const read = async () => {
      await p2.waitForFunction(() => document.querySelectorAll('.krr-poste').length === 3);
      return p2.$$eval('#g a', (cards) => cards.map((a) => {
        const icon = a.querySelector('.krr-poste');
        if (!icon) return null;
        const [i, f] = [icon, a.querySelector('[src*="/world/"]')].map((n) => n.getBoundingClientRect());
        const v = a.querySelector('[src*="/pdv"]').getBoundingClientRect();
        // Deux carrés égaux côte à côte, et 4 px dessous la barre, d'un bord à l'autre
        return [icon.src.split('/rank/')[1], icon.title, i.width === 24 && i.height === 24 && f.width === 24 && f.height === 24
          && getComputedStyle(a.querySelector('[src*="/world/"]')).objectPosition === '50% 50%' && i.top === f.top && i.right < f.left && v.left === i.left && v.right === f.right && v.top === f.bottom + 4 && v.height === 5];
      }));
    };
    const expected = [['8_8.png', 'Ministre de l\'Information', true], ['52.png', 'Capitaine Lunaire', true], null, ['51_1.png', 'Gouverneure Brume', true], null, null, null];
    // La deuxième visite se sert des listes gardées
    for (let visit = 0; visit < 2; visit++) {
      await p2.goto(url);
      await p2.addScriptTag({ path: SCRIPT });
      assert.deepEqual(await read(), expected);
      // Groupe rechargé par le site
      await p2.evaluate(() => { const g = document.querySelector('#g'); g.querySelectorAll('.krr-poste').forEach((n) => n.remove()); g.innerHTML = String(g.innerHTML); });
      assert.deepEqual(await read(), expected);
      assert.deepEqual([...asked].sort(), ['kraland', 'ruthvenie']);
    }
    // Sans poste, le drapeau et la barre restent alignés sur les autres ; la carte d'un PNJ ne change pas
    const sides = await p2.$$eval('#g a', (cards) => [0, 2, 4].map((n) => ['world', 'pdv'].map((s) => { const r = cards[n].querySelector(`[src*="/${s}"]`).getBoundingClientRect(); return [r.left, r.width, r.height, r.top - cards[n].getBoundingClientRect().top].join(); })));
    // Le grand drapeau recouvre le petit, qui reste dessous au cas où il ne se charge pas
    assert.deepEqual(await p2.$$eval('#g .mention', (list) => [0, 3, 4].map((n) => [/flag\d/.exec(getComputedStyle(list[n], '::after').backgroundImage)?.[0], getComputedStyle(list[n].querySelector('[src*="/world/"]')).content])),
      [['flag8', 'normal'], ['flag1', 'normal'], [undefined, 'normal']]);
    assert.deepEqual(sides[1], sides[0]);
    assert.ok(sides[2][0].includes(',20,13,') && sides[2][1].includes(',20,8,'), String(sides[2]));
    // Niveau de vie inconnu : l'image du site garde sa taille et n'est pas repeinte
    assert.deepEqual(await p2.$eval('#g a [src*="/pdv"]', (img) => { img.src = '/2/pdv6.png'; const c = getComputedStyle(img); return [c.width, c.height, c.objectPosition, c.backgroundImage]; }), ['20px', '8px', '0% 0%', 'none']);
    // Plus d'une heure après : relues, et le poste perdu n'est plus affiché
    lists.kraland = [['Ana Brume', 2000, '']];
    lists.ruthvenie.push(['Léon Sable', 1002, 'Ministre de la Guerre']);
    lists.ruthvenie.splice(2, 1);
    await p2.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('krr-postes-2'));
      Object.values(all).forEach((e) => { e.date -= 3700000; });
      localStorage.setItem('krr-postes-2', JSON.stringify(all));
    });
    await p2.goto(url);
    await p2.addScriptTag({ path: SCRIPT });
    assert.deepEqual((await read()).map((r) => r && r[0]), ['8_8.png', '52.png', '2_8.png', null, null, null, null]);
    assert.equal(asked.length, 4);
    await context.close();
  });

  await test('joueurs présents : cadre dès 5 joueurs sur le Plateau, à jour, et clic qui mène à la carte', async () => {
    const context = await browser.newContext({ viewport: { width: 900, height: 500 }, reducedMotion: 'reduce' });
    const p2 = await context.newPage();
    const player = (name, flag, pnj = '') => `<tr><td><a class="list-group-item ds_game alert1" href="#" style="display:block;height:60px"><span class="mention pull-right"><div><img src="/2/world/f${flag}.png"></div></span>`
      + `<img src="/avatars/${encodeURIComponent(name)}.gif" width="32" height="32" class="pull-left"><h4 class="list-group-item-heading">${name}${pnj}</h4></a></td></tr>`;
    const group = (id, rows) => `<div class="panel" id="${id}"><div class="panel-heading">Groupe</div><div class="panel-body"><table>${rows.join('')}</table></div></div><div style="height:700px"></div>`;
    const many = group('g1', [player('Ana', 1), player('Bob', 8), player('Carriole', 8, ' <button class="xmini">PNJ</button>')]) + group('g2', [player('Cid', 2), player('Dora', 9)]) + group('g3', [player('Éva', 8)]);
    let body = many;
    await context.route('**/monde/citoyens/*', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<table><tr><td>Bob</td><td></td><td><span class="invisible">1052</span>Capitaine Lunaire</td></tr></table>' }));
    await context.route('**/2/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>' }));
    await context.route(/\/(jouer\/(plateau|pnj)|forum)/, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!DOCTYPE html><meta charset="utf-8"><style>.glyphicon { display: inline-block; width: 15px; height: 15px; }</style><div class="dashboard">' + body + '</div>' }));
    const open = async (path) => {
      await p2.goto(url.replace('/groupes', path));
      await p2.addScriptTag({ path: SCRIPT });
    };
    const read = () => p2.evaluate(() => {
      const boxes = document.querySelectorAll('.krr-presents');
      return boxes.length && [boxes.length, boxes[0].nextElementSibling.id, boxes[0].querySelector('.panel-heading > .panel-title').textContent.trim(), [...boxes[0].querySelectorAll('.krr-present')].map((b) => b.title)];
    });
    const all = [1, 'g1', 'Ici : 5 joueurs, 1 PNJ', ['Ana', 'Bob — Capitaine Lunaire', 'Cid', 'Dora', 'Éva']];
    await open('/jouer/plateau/200002-1');
    await p2.waitForFunction(() => document.querySelector('.krr-present[title*="Capitaine"]'));
    assert.deepEqual(await read(), all);
    // Groupe rechargé par le site : le clic mène à la nouvelle carte, sans ouvrir sa fenêtre
    await p2.evaluate(() => {
      const g = document.querySelector('#g3');
      g.innerHTML = String(g.innerHTML);
      window.clics = 0;
      document.querySelectorAll('a.ds_game').forEach((a) => a.addEventListener('click', () => { window.clics++; }));
    });
    await p2.click('.krr-present[title="Éva"]');
    const seen = () => p2.evaluate(() => [...document.querySelectorAll('.krr-vise')].map((n) => { const r = n.getBoundingClientRect(); return [n.id || n.textContent.trim(), r.top >= 0 && r.top < innerHeight]; }));
    assert.deepEqual(await seen(), [['Éva', true]]);
    assert.equal(await p2.evaluate(() => window.clics), 0);
    // Groupe replié : jusqu'à son titre
    await p2.evaluate(() => { document.querySelector('.krr-vise').classList.remove('krr-vise'); document.querySelector('#g2 > .panel-body').style.display = 'none'; scrollTo(0, 0); });
    await p2.click('.krr-present[title="Cid"]');
    assert.deepEqual(await seen(), [['g2', true]]);
    // Replié, et encore replié après un rechargement de la page
    const folded = () => p2.$eval('.krr-presents', (b) => [getComputedStyle(b.querySelector('.panel-body')).display === 'none', b.querySelector('.glyphicon').className]);
    await p2.click('.krr-presents-plier');
    assert.deepEqual(await folded(), [true, 'glyphicon glyphicon-chevron-down']);
    await open('/jouer/plateau');
    assert.deepEqual(await folded(), [true, 'glyphicon glyphicon-chevron-down']);
    await p2.click('.krr-presents-plier');
    assert.deepEqual(await folded(), [false, 'glyphicon glyphicon-chevron-up']);
    await p2.waitForFunction(() => document.querySelector('.krr-present[title*="Capitaine"]'));
    // Un joueur part : il n'en reste que 4, le cadre disparaît ; il revient, le cadre aussi
    const row = await p2.evaluate(() => { const r = document.querySelector('#g3 tr'); const html = r.outerHTML; r.remove(); return html; });
    await p2.waitForFunction(() => !document.querySelector('.krr-presents'));
    await p2.evaluate((html) => { document.querySelector('#g3 table').innerHTML = html; }, row);
    await p2.waitForFunction(() => document.querySelector('.krr-presents'));
    assert.deepEqual(await read(), all);
    // Ailleurs que sur le Plateau : pas de cadre
    for (const path of ['/jouer/pnj', '/forum']) {
      await open(path);
      assert.equal(await read(), 0, path);
    }
    await context.close();
  });

  await test('drapeau réellement visible, estompé, par-dessus le fond opaque de la carte', async () => {
    // Couleur affichée dans une zone vide de la carte, entre le nom et le petit drapeau
    const color = async (id) => {
      const shot = await page.locator('#av-' + id).screenshot();
      return page.evaluate(async (data) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + data;
        await img.decode();
        const ctx = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
        ctx.drawImage(img, 0, 0);
        return [...ctx.getImageData(200, 45, 1, 1).data].slice(0, 3);
      }, shot.toString('base64'));
    };
    assert.deepEqual(await color('pnj'), [50, 56, 62]);
    // 15 % de magenta sur le fond de la carte, à un arrondi près
    const player = await color('joueur');
    [81, 48, 91].forEach((v, i) => assert.ok(Math.abs(player[i] - v) <= 2, 'couleur affichée : ' + player));
  });

  await test('PNJ renommés : type complet sous le nom, y compris après un rechargement du groupe', async () => {
    const read = () => page.$$eval('#types a', (cards) => Object.fromEntries(cards.map((a) => [a.id.slice(3), {
      nom: a.querySelector('h4').innerText.replace(/\s+/g, ' ').trim(),
      dessous: a.querySelector('p').innerText.replace(/\s+/g, ' ').trim(),
    }])));
    const expected = Object.fromEntries(TYPES.map(([id, , , , line]) => [id, { nom: 'Nom PNJ', dessous: line }]));
    assert.deepEqual(await read(), expected);
    await page.evaluate((html) => { document.getElementById('types').innerHTML = html; }, TYPES.map(typeRow).join(''));
    assert.deepEqual(await read(), expected);
  });

  await test('carte de personnage : ordre, fonction en entier, bannière, bande et actions alignées', async () => {
    const card = await page.$eval('#col-left .krr-carte', (c) => {
      const box = (s) => c.querySelector(s).getBoundingClientRect();
      const tops = (s) => new Set([...c.querySelectorAll(s)].map((b) => Math.round(b.getBoundingClientRect().top))).size;
      const widths = [...c.querySelectorAll('.krr-carte-actions > a')].map((b) => Math.round(b.getBoundingClientRect().width));
      return {
        ordre: ['.alert100', '.krr-carte-nom', '.alert106', '.fa-coins', '.alert101', '.alert121', '.c100', '.alert11'].map((s) => box(s).top),
        nom: c.querySelector('.krr-carte-nom').textContent,
        fonction: c.querySelector('.alert106').textContent.trim(),
        banniere: /flag\d/.exec(getComputedStyle(c.querySelector('.krr-carte-entete'), '::before').borderImageSource)[0],
        lignes: [tops('.krr-carte-caracs > a'), tops('.krr-carte-actions > a')],
        memeLargeur: Math.max(...widths) - Math.min(...widths) <= 1,
        classes: [...c.querySelectorAll('.krr-carte-classes > a')].map((a) => a.title),
        etoileDansLeCoin: box('.alert107').top < box('.alert100').top,
        avatar: [box('.alert100 img').width, box('.alert100 img').height],
        fonds: ['.alert100', '.alert100 > div', '.alert100 img'].map((s) => getComputedStyle(c.querySelector(s)).backgroundColor),
        boutons: c.querySelectorAll('a.btn').length,
      };
    });
    assert.deepEqual(card.ordre, [...card.ordre].sort((a, b) => a - b));
    delete card.ordre;
    assert.deepEqual(card, { nom: 'Gaspard Tournesol', fonction: 'Ministre de l\'Information', banniere: 'flag3', lignes: [1, 1], memeLargeur: true, classes: ['Artiste 6'], etoileDansLeCoin: true, avatar: [100, 175], fonds: Array(3).fill('rgba(0, 0, 0, 0)'), boutons: 14 });
  });

  await test('vocations : 96 icônes uniques, nom accessible, décoratives à côté du nom', async () => {
    const card = await page.$eval('#col-left .krr-carte .alert101', (a) => {
      const [img, icon] = a.children;
      return [getComputedStyle(img).display, icon.getAttribute('role'), icon.getAttribute('aria-label'), icon.getBoundingClientRect().width, !!icon.querySelector('title')];
    });
    assert.deepEqual(card, ['none', 'img', 'Artiste', 30, false]); // le bouton a déjà son infobulle
    // Numéros et noms relevés dans les menus des règles du site
    // Niveau : six segments, tous remplis pour « Artiste 6 »
    assert.deepEqual(await page.$$eval('.krr-carte .krr-niveau', (l) => l.map((n) => [n.getAttribute('aria-label'), n.style.getPropertyValue('--krr-niveau'), n.getBoundingClientRect().width, n.previousElementSibling.matches('.krr-voc')])),
      [['niveau 6 sur 6', '6', 29, true]]);
    const names = {
      1: "27 Agriculteur|25 Architecte|14 Artiste|6 Assassin|22 Astrologue|17 Avocat|26 Cambrioleur|21 Criminel|12 Diplomate|15 Espion|3 Explorateur|20 Faussaire|19 Informaticien|2 Inquisiteur|24 Marin|23 Mécanicien|10 Médecin|9 Mentat|4 Mercenaire|8 Missionnaire|16 Négociant|1 Officier|7 Prêtre|13 Prostitué|11 Sorcier|5 Terroriste|18 Trafiquant",
      2: "53 Aérien|14 Agile|12 Ascète|11 Calme|3 Charismatique|1 Fort|4 Gestionnaire|7 Gourmand|5 Intellectuel|52 Maritime|50 Mutant|10 Mystique|6 Observateur|8 Optimiste|15 Pilier de Bar|51 Sylvestre|9 Vif|13 Violent|2 Volontaire",
      3: "1 Agitateur|10 Belliciste|13 Bureaucrate|8 Démagogue|15 Laxiste|4 Légaliste|12 Magouilleur|14 Moraliste|16 Obscurantiste|11 Pacifiste|17 Rationaliste|2 Réactionnaire|3 Révolutionnaire|6 Syndicaliste",
      4: "1 Lutteur|2 Arts Martiaux|11 Lame Rapide|12 Lame Précise|13 Lame Défensive|14 Lame Violente|15 Lame avec Panache|21 Tireur d'Élite|23 Guérilla|24 Desperado",
      5: "1 Abjuration|2 Nécromancie|3 Illusion|4 Enchantement|5 Magie Vitale|6 Métamorphose|7 Altération|11 Élémentalisme - Feu|12 Élémentalisme - Eau|13 Élémentalisme - Air|14 Élémentalisme - Terre|31 Métamagie|51 Divination|52 Démonologie|53 Hasard|54 Charme|55 Druidisme|56 Chamanisme|57 Spiritisme|58 Paladinat|60 Bouletitude|62 Cailloumancie|63 Appel de Magmor|101 Télépathie|102 Télékinésie|106 Projection Astrale",
    };
    const expected = Object.entries(names).flatMap(([d, list]) => list.split('|').map((s) => [d + '/' + s.split(' ')[0], s.slice(s.indexOf(' ') + 1)]));
    const paths = expected.map(([p]) => p);
    await page.evaluate((list) => {
      const img = (p) => '<img src="/2/voc/' + p + '.png" width="16" height="16" style="margin-top:-2px;">';
      const box = document.createElement('div');
      box.id = 'vocations';
      box.innerHTML = list.map((p) => '<a href="#" class="seule">' + img(p) + '</a>').join('')
        + '<a href="#" class="menu"><span>' + img('1/9') + '</span>Mentat</a><a href="#" class="inconnue">' + img('9/99') + '</a>';
      document.body.append(box);
    }, paths);
    await page.waitForSelector('#vocations .menu svg');
    const out = await page.$eval('#vocations', (box) => {
      const alone = [...box.querySelectorAll('.seule > svg')];
      const menu = box.querySelector('.menu svg');
      return {
        icones: alone.length,
        dessins: new Set(alone.map((s) => s.innerHTML.replace(/<title>.*<\/title>/, ''))).size,
        noms: alone.map((s) => s.getAttribute('aria-label')),
        infobulles: alone.every((s) => s.querySelector('title').textContent === s.getAttribute('aria-label')),
        cadre: alone.filter((s) => { const b = s.getBBox(); return b.x < 0 || b.y < 0 || b.x + b.width > 24 || b.y + b.height > 24; }).map((s) => s.getAttribute('aria-label')),
        menu: [menu.getAttribute('aria-hidden'), menu.getAttribute('width'), menu.style.marginTop, menu.hasAttribute('role')],
        inconnue: [box.querySelectorAll('.inconnue svg').length, getComputedStyle(box.querySelector('.inconnue img')).display !== 'none'],
      };
    });
    assert.deepEqual(out, { icones: 96, dessins: 96, noms: expected.map(([, name]) => name), infobulles: true, cadre: [], menu: ['true', '16', '-2px', false], inconnue: [0, true] });
    // L'image change après coup : l'icône suit, sans doublon
    await page.$eval('#vocations .seule > img', (img) => { img.src = '/2/voc/4/15.png'; });
    await page.waitForFunction(() => {
      const icons = document.querySelectorAll('#vocations .seule:first-child > svg');
      return icons.length === 1 && icons[0].getAttribute('aria-label') === 'Lame avec Panache';
    });
    // Élément glissé entre l'image et son icône, puis image changée : une seule icône, la bonne
    await page.$eval('#vocations .seule > img', (img) => { img.after(document.createElement('b')); img.src = '/2/voc/1/9.png'; });
    await page.waitForFunction(() => [...document.querySelectorAll('#vocations .seule:first-child svg')].map((s) => s.getAttribute('aria-label')).join() === 'Mentat');
    // Image déplacée sans son icône, avec sa propre infobulle et une largeur piégée : l'icône la suit
    await page.$eval('#vocations', (box) => {
      const img = box.querySelector('.seule > img');
      const place = document.createElement('p');
      img.title = 'Infobulle';
      img.setAttribute('width', '20" onload="window.piege = 1');
      place.className = 'ailleurs';
      place.append(img);
      box.append(place);
    });
    await page.waitForSelector('#vocations .ailleurs > svg');
    assert.deepEqual(await page.$eval('#vocations', (box) => {
      const icon = box.querySelector('.ailleurs > svg');
      return [box.querySelectorAll('.seule:first-child svg').length, icon.getAttribute('width'), icon.hasAttribute('onload'), icon.querySelector('title').textContent];
    }), [0, '20', false, 'Mentat']);
    // Script installé deux fois : les deux copies s'accordent sur une seule icône, sans boucler
    const p2 = await browser.newPage();
    await p2.goto(url);
    await p2.addScriptTag({ path: SCRIPT });
    await p2.addScriptTag({ path: SCRIPT });
    await p2.evaluate(() => { document.querySelector('.krr-carte-classes > .btn > img').src = '/2/voc/5/60.png'; });
    await p2.waitForFunction(() => [...document.querySelectorAll('.krr-carte-classes svg')].map((s) => s.getAttribute('aria-label')).join() === 'Bouletitude', null, { timeout: 5000 });
    await p2.close();
    await page.$eval('#vocations', (box) => box.remove());
  });

  await test('carte de personnage : avatar très bas, le nom reste sous la bannière', async () => {
    const gap = await page.$eval('#col-left .krr-carte-entete', (header) => {
      const img = header.querySelector('.alert100 img');
      img.style.height = '20px';
      const banner = parseFloat(getComputedStyle(header, '::before').height);
      const top = header.querySelector('.krr-carte-nom').getBoundingClientRect().top - header.getBoundingClientRect().top;
      img.style.height = '';
      return top - banner;
    });
    assert.ok(gap >= 0, `écart ${gap}`);
  });

  await test('carte de personnage : rechargée, elle est redessinée ; bloc manquant, elle reste celle du site', async () => {
    const reload = (html) => page.evaluate((h) => { document.getElementById('col-left').outerHTML = h; }, html);
    await reload(CARD);
    await page.waitForFunction(() => document.querySelector('#col-left .krr-carte'));
    await reload(CARD.replace('c100', 'autre'));
    await page.waitForTimeout(50);
    assert.equal(await page.$$eval('#col-left .krr-carte, #col-left .krr-carte-nom', (n) => n.length), 0);
  });

  const stats = () => page.$$eval('#stats a', (links) => links.map((a) => {
    const fill = a.querySelector('.krr-stat-trait > .progress-bar');
    return [a.innerText.replace(/\s+/g, ' ').trim(), fill && fill.style.width, fill && fill.className.split('-').pop()];
  }));

  await test('PV, PM et PP : valeur, maximum et trait ; ancienne barre masquée, bouton du site gardé', async () => {
    assert.deepEqual(await stats(), [['PV 30 / 30', '100%', 'success'], ['PM 16 / 25', '64%', 'success'], ['PP 72 / 150', '48%', 'warning']]);
    assert.equal(await page.$$eval('#stats .progress:not(.krr-stat-trait)', (bars) => bars.filter((b) => b.offsetParent).length), 0);
    const clicked = await page.evaluate(() => new Promise((resolve) => {
      document.addEventListener('click', (e) => { e.preventDefault(); resolve(!!e.target.closest('a.alert142')); }, { once: true });
      document.querySelector('#stats a.alert142 .krr-stat-trait').click();
    }));
    assert.equal(clicked, true);
  });

  await test('PV, PM et PP rechargés : valeurs suivies, 0 et bas en rouge ; format inconnu laissé tel quel', async () => {
    await page.evaluate((html) => { document.getElementById('stats').innerHTML = html; },
      [[141, 'PV', 0, 40], [142, 'PM', 6, 24], [143, 'PP', '?', 78]].map(statRow).join(''));
    await page.waitForFunction(() => document.querySelector('#stats .krr-stat'));
    assert.deepEqual(await stats(), [['PV 0 / 40', '0%', 'danger'], ['PM 6 / 30', '20%', 'danger'], ['PP ?', null, null]]);
    assert.equal(await page.$$eval('#stats .progress:not(.krr-stat-trait)', (bars) => bars.filter((b) => b.offsetParent).length), 1);
  });

  await test('points de bâtiment : même présentation que les PV, bouton de la maison gardé devant', async () => {
    const row = (value, max) => `<div class="row"><div class="col-sm-4" style="padding-right:0px"><div class="btn-group-xs t"><a class="btn btn-default alert40" href="#" title="Bâtiment">M</a> <a class="btn btn-default alert41" href="#" title="PdB">PdB ${value}/${max}</a></div></div>`
      + `<div class="col-sm-8" style="padding-left:0px"><div class="progress t"><div class="progress-bar"><span class="sr-only">${value}</span></div> <div class="progress-bar"><span class="sr-only">${max - value}</span></div></div></div></div>`;
    await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', '<div id="pdb" style="width:380px">' + html + '</div>'), row(250, 250) + row(100, 250));
    await page.waitForFunction(() => document.querySelectorAll('#pdb .krr-stat').length === 2);
    const out = await page.$$eval('#pdb > .row', (rows) => rows.map((r) => {
      const [home, stat] = ['.alert40', '.alert41'].map((s) => r.querySelector(s).getBoundingClientRect());
      const fill = r.querySelector('.krr-stat-trait > .progress-bar');
      return [r.querySelector('.alert41').innerText.replace(/\s+/g, ' ').trim(), fill.style.width, fill.className.split('-').pop(),
        home.width > 0 && home.right <= stat.left && home.top < stat.bottom && stat.width > 280, !r.querySelector('.col-sm-8').offsetHeight];
    }));
    await page.evaluate(() => document.getElementById('pdb').remove());
    assert.deepEqual(out, [['PdB 250 / 250', '100%', 'success', true, true], ['PdB 100 / 250', '40%', 'warning', true, true]]);
  });

  await test('bâtiment : type en titre, nom seul et en entier ; sans nom ou sans réponse, rien de perdu', async () => {
    const panel = (name) => `<div class="panel panel-default"><div class="panel-heading"><h3 class="panel-title"><i class="fa fa-home"></i> Bâtiment</h3></div><div class="panel-body"><a class="list-group-item ds_game alert201" href="#" title="${name}"><h4>${name}</h4><p>Proprio : Zoé Martel</p></a>`
      + '<div class="row"><div class="col-sm-4"><div class="btn-group-xs"><a class="btn btn-default alert41" href="#">PdB 5/5</a></div></div><div class="col-sm-8"></div></div></div></div>'
      + '<scr' + 'ipt>window.essai = [".alert41", function () { updateAjax( \'ajax-order\', \'2-1-200501-1\', \'123\' ); }];</scr' + 'ipt>';
    const context = await browser.newContext();
    const p2 = await context.newPage();
    let answer = 'Hôtel « Chez Zoé, Hector et Gaspard »';
    let calls = 0;
    await context.route('**/ajx/2-1-200501-1-*/123', (route) => {
      calls += 1;
      return answer ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<h3>' + answer + '</h3>' }) : route.abort();
    });
    const open = async (name, expected) => {
      await context.route('**/jouer/lieu', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!DOCTYPE html><body>' + panel(name) }));
      await p2.goto(url.replace('/groupes', '/jouer/lieu'));
      await p2.addScriptTag({ path: SCRIPT });
      await p2.waitForFunction((n) => document.querySelector('h4').textContent === n, expected[1], { timeout: 3000 });
      assert.deepEqual(await p2.evaluate(() => ['h3', 'h4'].map((s) => document.querySelector(s).textContent.trim())), expected);
    };
    await open('Hôtel « Chez Zoé, Hec (...) »', ['Hôtel', 'Chez Zoé, Hector et Gaspard']);
    assert.equal(await p2.$eval('a.ds_game', (a) => a.dataset.originalTitle), 'Hôtel « Chez Zoé, Hector et Gaspard »');
    assert.equal(calls, 1);
    // Nom court ou bâtiment sans nom : aucune requête
    await open('Bar « Chez Zoé »', ['Bar', 'Chez Zoé']);
    await open('Hôtel de Ville', ['Bâtiment', 'Hôtel de Ville']);
    assert.equal(calls, 1);
    // Réponse d'un autre bâtiment, puis pas de réponse
    answer = 'Hôtel « Autre »';
    await open('Hôtel « La Lune (...) »', ['Hôtel', 'La Lune (...)']);
    answer = null;
    await open('Hôtel « La Lune (...) »', ['Hôtel', 'La Lune (...)']);
    await open('Hôtel « Chez Zoé, Hec (...) »', ['Hôtel', 'Chez Zoé, Hector et Gaspard']);
    await context.close();
  });

  await test('barre de faim : heures déjà gagnées en mangeant, 6 au plus pour un Gourmand ; phrase inconnue ou pas de réponse, pas de barre', async () => {
    const script = '<scr' + 'ipt>window.essai = [".alert11", function () { updateAjax( \'ajax-order\', \'2-1-100101-1\', \'456\' ); }];</scr' + 'ipt>';
    const context = await browser.newContext();
    const p2 = await context.newPage();
    const limit = (text) => '<p>CT : 12:00 + 0:00 (Confort)</p><div class="alert">' + text + '</div><div class="alert">Vous pouvez dormir et récupérer 12h de CT.</div>';
    const full = '<strong>Limite</strong> : vous ne pouvez plus gagner du CT en mangeant avant de dormir.';
    for (const [text, type, expected] of [
      [full, 'Aucun', ['Faim : 5 / 5 h.', '100%', 'success']],
      [full, 'Gourmand 2', ['Faim : 6 / 6 h.', '100%', 'success']],
      ['<strong>Attention !</strong> vous pouvez encore gagner 03:30 en mangeant avant de dormir.', 'Aucun', ['Faim : 1:30 / 5 h.', '30%', 'warning']],
      // Presque pleine ou presque vide : orange aussi
      ['<strong>Attention !</strong> vous pouvez encore gagner 00:30 en mangeant avant de dormir.', 'Aucun', ['Faim : 4:30 / 5 h.', '90%', 'warning']],
      ['<strong>Attention !</strong> vous pouvez encore gagner 04:30 en mangeant avant de dormir.', 'Aucun', ['Faim : 0:30 / 5 h.', '10%', 'warning']],
      ['<strong>Attention !</strong> vous pouvez encore gagner 05:00 en mangeant avant de dormir.', 'Aucun', ['Faim : 0 / 5 h.', '0%', 'danger']],
      // Plus que le maximum prévu : le maximum suit
      ['<strong>Attention !</strong> vous pouvez encore gagner 06:00 en mangeant avant de dormir.', 'Aucun', ['Faim : 0 / 6 h.', '0%', 'danger']],
      ['bon appétit en mangeant.', 'Aucun', null],
      [null, 'Aucun', null],
    ]) {
      const body = menuPage(CARD.replace('alert101 mini', 'alert102 mini').replace('Artiste 6', type) + script);
      await context.unrouteAll();
      await context.route('**/jouer/perso', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
      await context.route('**/ajx/2-1-100101-1-*/456', (route) => (text ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: limit(text) }) : route.abort()));
      await p2.goto(url.replace('/groupes', '/jouer/perso'));
      const asked = p2.waitForEvent(text ? 'requestfinished' : 'requestfailed', (r) => r.url().includes('/ajx/'));
      await p2.addScriptTag({ path: SCRIPT });
      await asked;
      if (expected) await p2.waitForSelector('.krr-faim > i', { state: 'attached', timeout: 3000 });
      else await p2.waitForTimeout(200);
      const out = await p2.evaluate(() => {
        const bars = document.querySelectorAll('.krr-faim:not(:empty)');
        const [icon, count, line] = bars.length === 1 ? bars[0].children : [];
        const colors = { 'rgb(46, 139, 46)': 'success', 'rgb(111, 207, 111)': 'success', 'rgb(217, 120, 0)': 'warning', 'rgb(248, 148, 6)': 'warning', 'rgb(201, 48, 44)': 'danger', 'rgb(240, 123, 118)': 'danger' };
        const level = icon && colors[getComputedStyle(icon).color];
        return icon ? [count.textContent === bars[0].title.match(/^Faim : ([^.]*)\./)[1] && bars[0].title.match(/^[^.]*\./)[0], line.firstChild.style.width, line.firstChild.matches('.progress-bar-' + level) && level] : null;
      });
      assert.deepEqual(out, expected, String(text));
    }
    await context.close();
  });

  await test('charge sur la carte : lue sur la page Matériel, sous les PV, à la hauteur de la faim ; sans réponse, aucune place perdue', async () => {
    const context = await browser.newContext();
    const p2 = await context.newPage();
    const script = '<scr' + 'ipt>window.essai = [".alert11", function () { updateAjax( \'ajax-order\', \'2-1-100101-1\', \'456\' ); }];</scr' + 'ipt>';
    const open = async (load, food, path = '/jouer/perso', strict = false) => {
      const well = load ? `<div class="well panel panel-default"> Charge ${load} · Armure 1 point </div>` : '';
      const column = `<div id="col-right"><div class="dashboard">${well}</div></div>`;
      let asked = 0;
      await context.unrouteAll();
      await context.route('**/jouer/perso', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage(CARD + script) }));
      await context.route('**/jouer/materiel', (route) => {
        if (path !== '/jouer/materiel') asked += 1;
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage((path === '/jouer/materiel' ? CARD + script : '') + column) });
      });
      await context.route('**/ajx/**', (route) => (food ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<div class="alert">vous ne pouvez plus gagner du CT en mangeant avant de dormir.</div>' }) : route.abort()));
      await p2.goto(url.replace('/groupes', path));
      // Base vers un autre hôte, et extension qui refuse les adresses relatives
      if (strict) {
        await p2.evaluate(() => {
          document.head.insertAdjacentHTML('afterbegin', '<base href="http://autre-hote.invalid/">');
          const real = window.fetch;
          window.fetch = (to, options) => (String(to).startsWith(location.origin + '/') ? real(to, options) : Promise.reject(new TypeError('adresse refusée : ' + to)));
        });
      }
      await p2.addScriptTag({ path: SCRIPT });
      await p2.waitForTimeout(300);
      const out = await p2.evaluate(() => {
        const [food, load] = ['.krr-faim', '.krr-poids'].map((s) => document.querySelector(s));
        if (!load) return [document.querySelectorAll('.krr-jauge').length];
        const [a, b, clock, stats] = [food, load, document.querySelector('.c100'), document.querySelector('.krr-carte-etat').children[1]].map((n) => n.getBoundingClientRect());
        const bar = load.querySelector('.progress-bar');
        return [load.title, load.textContent, bar && bar.className.split('-').pop(), load.classList.contains('krr-surcharge'),
          a.top === b.top && a.height === b.height && Math.abs(a.width - b.width) < 1 && a.top >= clock.bottom && b.left === stats.left, food.childElementCount];
      });
      return [...out, asked];
    };
    assert.deepEqual(await open('11.52/30', true), ['Charge : 11.52 / 30', '11.52 / 30', 'success', false, true, 3, 1]);
    assert.deepEqual(await open('11.52/30', true, '/jouer/perso', true), ['Charge : 11.52 / 30', '11.52 / 30', 'success', false, true, 3, 1]);
    assert.deepEqual(await open('22.5/30', true), ['Charge : 22.5 / 30', '22.5 / 30', 'warning', false, true, 3, 1]);
    assert.deepEqual(await open('33.1/30', false), ['Charge : 33.1 / 30 (surcharge)', '33.1 / 30', 'danger', true, true, 0, 1]);
    // La faim seule garde sa place
    assert.deepEqual(await open(null, true), ['', '', null, false, true, 3, 1]);
    assert.deepEqual(await open(null, false), [0, 1]);
    // Sur la page Matériel, lue sur place
    assert.deepEqual(await open('28/30', true, '/jouer/materiel'), ['Charge : 28 / 30', '28 / 30', 'danger', false, true, 3, 0]);
    await context.close();
  });

  await test('poste sur la carte : icône à la place du petit drapeau, bannière gardée ; sans poste ou sans image, le drapeau reste', async () => {
    const context = await browser.newContext();
    const p2 = await context.newPage();
    const open = async (code, { title = 'Gaspard Tournesol', image = true } = {}) => {
      await context.unrouteAll();
      await context.route('**/jouer/perso', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage(CARD.replace('> Gaspard Tournesol ', `> ${title} `)) }));
      await context.route('**/jouer/bat', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: menuPage(CARD) }));
      await context.route('**/monde/citoyens/palladium', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<table><tr><td>Gaspard Tournesol</td><td></td><td><span class="invisible">${code}</span>Ministre</td></tr></table>` }));
      await context.route('**/2/rank/*', (route) => (image ? route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>' }) : route.abort()));
      await p2.goto(url.replace('/groupes', '/jouer/perso'));
      await p2.evaluate(() => localStorage.clear());
      await p2.addScriptTag({ path: SCRIPT });
      await p2.waitForTimeout(300);
      return p2.$eval('.krr-carte-entete', (head) => {
        const icon = head.querySelector('.krr-carte-poste');
        return [icon && icon.src.split('/rank/')[1], icon && icon.offsetWidth === 22 && icon.offsetHeight === 22,
          getComputedStyle(head.querySelector('.alert106 > img[src*="/world/"]')).display !== 'none',
          getComputedStyle(head, '::before').borderImageSource.includes('flag3.gif'), head.querySelector('.alert106').textContent.trim()];
      });
    };
    const job = 'Ministre de l\'Information';
    assert.deepEqual(await open(1008), ['8_3.png', true, false, true, job]);
    assert.deepEqual(await open(1052), ['52.png', true, false, true, job]);
    // Page où le site écrit son titre à la place du nom
    assert.deepEqual(await open(1008, { title: 'Personnage' }), ['8_3.png', true, false, true, job]);
    assert.deepEqual(await open(2000), [null, null, true, true, job]);
    assert.deepEqual(await open(1008, { image: false }), [null, null, true, true, job]);
    await context.close();
  });

  await test('étiquette à la hauteur du bouton PNJ, et les clics passent à la carte', async () => {
    const box = await page.$eval('#rouge .ki-cg-name', (h4) => {
      const pnj = h4.querySelector('button').getBoundingClientRect();
      const label = h4.querySelector('.krr-employe');
      const r = label.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { pnj: pnj.height, label: r.height, top: Math.round(r.top - pnj.top), clic: hit === label };
    });
    assert.equal(box.label, box.pnj);
    assert.equal(box.top, 0);
    assert.equal(box.clic, false);
  });

  await test('carte ajoutée plus tard : son étoile est remplacée aussi', async () => {
    await page.evaluate((html) => document.getElementById('groupe').insertAdjacentHTML('beforeend', html),
      card('tard', 'Gaspard Tournesol', '', 'btn-warning', 1));
    await page.waitForFunction(() => document.querySelector('#tard .krr-employe'));
    assert.deepEqual(await state(page, 'tard'), { etoile: false, etiquettes: ['Employé'], couleur: ['krr-rouge'], apresEtoile: true });
  });

  await test('étoile qui change de couleur, puis qui disparaît : l\'étiquette suit', async () => {
    await page.$eval('#jaune img[src*="star"]', (img) => { img.src = '/2/star1.gif'; });
    await page.waitForFunction(() => document.querySelector('#jaune .krr-rouge'));
    assert.deepEqual((await state(page, 'jaune')).couleur, ['krr-rouge']);
    await page.$eval('#jaune img[src*="star"]', (img) => { img.src = '/2/autre.gif'; });
    await page.waitForFunction(() => !document.querySelector('#jaune .krr-employe'));
    const shown = await page.$eval('#jaune img[src$="autre.gif"]', (img) => getComputedStyle(img).display !== 'none');
    assert.equal(shown, true);
  });

  await test('élément glissé entre l\'étoile et son étiquette : toujours une seule étiquette', async () => {
    await page.$eval('#site-rouge img[src*="star"]', (img) => {
      img.after(document.createElement('i'));
      img.src = '/2/star0.gif';
    });
    await page.waitForFunction(() => document.querySelector('#site-rouge .krr-jaune'));
    assert.deepEqual((await state(page, 'site-rouge')).etiquettes, ['Employé']);
  });

  await test('script lancé deux fois : une seule étiquette par étoile', async () => {
    await page.addScriptTag({ path: SCRIPT });
    await page.waitForTimeout(50);
    assert.deepEqual((await state(page, 'rouge')).etiquettes, ['Employé']);
  });

  await test('carte nommée après coup (classe posée plus tard) : étoile remplacée', async () => {
    // Carte construite par script, comme sur le site : les liens restent imbriqués dans la carte
    await page.evaluate((html) => {
      const a = document.createElement('a');
      a.id = 'nommee';
      a.className = 'list-group-item';
      a.innerHTML = html.replace(/^<a[^>]*>/, '').replace(/<\/a>$/, '');
      document.getElementById('groupe').appendChild(a);
      setTimeout(() => a.classList.add('ki-cg-card'), 30);
    }, card('nommee', 'Zoé Martel', '', 'btn-warning', 0));
    await page.waitForFunction(() => document.querySelector('#nommee .krr-employe'));
    assert.deepEqual(await state(page, 'nommee'), { etoile: false, etiquettes: ['Employé'], couleur: ['krr-jaune'], apresEtoile: true });
  });

  await test('une erreur dans la partie rapport ne bloque pas l\'étiquette', async () => {
    const p2 = await browser.newPage();
    const errs = [];
    p2.on('pageerror', (e) => errs.push(String(e)));
    await p2.goto(url);
    // Panne simulée au premier pas du rapport (recherche des onglets)
    await p2.evaluate(() => {
      const orig = Document.prototype.querySelectorAll;
      Document.prototype.querySelectorAll = function (sel) {
        if (sel === 'ul.nav-tabs') throw new Error('panne simulée');
        return orig.call(this, sel);
      };
    });
    await p2.addScriptTag({ path: SCRIPT });
    const st = await state(p2, 'rouge');
    await p2.close();
    assert.ok(errs.some((e) => e.includes('panne simulée')), 'la panne doit avoir eu lieu');
    assert.deepEqual(st, { etoile: false, etiquettes: ['Employé'], couleur: ['krr-rouge'], apresEtoile: true });
  });

  await test('dédicaces Paninaar : album relevé là-bas, petite carte à côté du nom ici', async () => {
    const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
    // Stockage de l'extension, commun aux deux sites : ici, gardé par le test
    let stored = '{}';
    await context.exposeFunction('garder', (value) => { stored = value; });
    await context.addInitScript(() => { window.GM_getValue = (key, empty) => window.coffre || empty; window.GM_setValue = (key, value) => { window.coffre = value; window.garder(value); }; });
    const card = (name, signed) => `<button class="mini" ${signed ? `aria-label="${name}, Dédicacée"` : ''}><span class="pied"><b>${name}</b><small>Rare</small></span></button>`;
    const views = (mine) => `<button aria-pressed="${!mine}">Classement</button><button aria-pressed="${mine}">Toutes les cartes</button>`;
    const empty = '<button class="vide"><b>001</b><span>Booker</span><small>Rare</small></button>';
    const album = (mine, cards) => `<section data-ecran="album"><div id="vues">${views(mine)}</div><div class="grille">${cards}</div></section><dialog data-fiche></dialog>`;
    await context.route('https://metord.tech/**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!DOCTYPE html><meta charset="utf-8"><body></body>' }));
    const p2 = await context.newPage();
    const errs = [];
    p2.on('pageerror', (e) => errs.push(String(e)));
    await p2.goto('https://metord.tech/paninaar/');
    await p2.evaluate(() => { window.coffre = JSON.stringify({ Booker: { etat: 'due' }, Koshka: { etat: 'due' } }); });
    await p2.addScriptTag({ path: SCRIPT });
    const draw = async (html) => {
      await p2.evaluate((h) => { document.body.innerHTML = h; }, html);
      await p2.waitForTimeout(400);
      return p2.evaluate(() => JSON.parse(window.coffre));
    };
    // L'album d'un autre, dans le classement : rien n'est lu
    assert.deepEqual(Object.keys(await draw(album(false, card('Felony')))), ['Booker', 'Koshka']);
    // Le mien : vendue (Booker) ou signée, elle disparaît ; un objet n'est pas retenu ; une seule des deux ZeOrator est signée
    const cards = [card('Noctis le Repenti'), card('Koshka'), card('Logan Komikov'), card('Alice Ravenloft', true), card('Lampe du Génie'), card('ZeOrator', true), card('ZeOrator')].join('') + empty;
    const due = { etat: 'due' };
    assert.deepEqual(await draw(album(true, cards)), { Koshka: due, 'Noctis le Repenti': due, 'Logan Komikov': due, ZeOrator: due });
    // Fiche d'une carte dont la dédicace est demandée, puis retour à la grille : l'attente est gardée
    const soon = new Date(Date.now() + 20 * 86400000);
    const end = `${soon.getDate()} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][soon.getMonth()]}`;
    const sheet = (name, text, button) => `<dialog data-fiche open aria-label="${name}"><div class="dedicace"><p>${text}</p><button>${button}</button></div></dialog>`;
    const waiting = `Dédicace demandée. En attente d’une tarte de Koshka, jusqu’au ${end}. La signature apparaît dans la demi-heure.`;
    await draw(album(true, cards).replace(/<dialog.*/, sheet('Koshka', waiting, 'Annuler la dédicace')));
    const after = (await draw(album(true, cards))).Koshka;
    assert.deepEqual([after.etat, after.fin], ['wait', end]);
    assert.ok(Math.abs(after.limite - soon.getTime()) < 2 * 86400000, 'date limite : ' + new Date(after.limite));
    // Demande annulée
    assert.deepEqual((await draw(album(true, cards).replace(/<dialog.*/, sheet('Koshka', '', 'Demander une dédicace')))).Koshka, due);
    await draw(album(true, cards).replace(/<dialog.*/, sheet('Koshka', waiting, 'Annuler la dédicace')));

    const kept = stored;
    // Ouvert sur « Le livre » : lu une fois par la grille, puis retour au livre, sans reprendre la main ensuite
    await p2.evaluate((grid) => {
      window.vues = [];
      const empty = JSON.stringify({});
      window.coffre = empty;
      document.body.innerHTML = '<section data-ecran="album" hidden></section>';
      const album = document.querySelector('section');
      window.vue = (name) => {
        window.vues.push(name);
        album.innerHTML = ['Le livre', 'Toutes les cartes'].map((n) => `<button aria-pressed="${n === name}">${n}</button>`).join('') + (name === 'Le livre' ? '<div class="emplacements"></div>' : `<div class="grille">${grid}</div>`);
        album.querySelectorAll('[aria-pressed]').forEach((b) => b.addEventListener('click', () => { window.vue(b.textContent); album.querySelector('[aria-pressed="true"]').focus(); }));
      };
      window.vue('Le livre');
    }, cards);
    await p2.waitForTimeout(400);
    assert.deepEqual(await p2.evaluate(() => [window.vues, window.coffre]), [['Le livre'], '{}']); // album encore caché
    const shown = async (hidden) => {
      await p2.evaluate((h) => { const s = document.querySelector('section'); if (s.hidden === h) s.append(document.createElement('i')); s.hidden = h; }, hidden);
      await p2.waitForTimeout(800);
      return p2.evaluate(() => [window.vues.splice(0), Object.keys(JSON.parse(window.coffre)).length, document.activeElement === document.body]);
    };
    assert.deepEqual(await shown(false), [['Le livre', 'Toutes les cartes', 'Le livre'], 4, true]);
    assert.deepEqual(await shown(false), [[], 4, true]);
    // Le joueur va lui-même sur la grille : on l'y laisse. Album quitté puis rouvert : relu
    await p2.evaluate(() => window.vue('Toutes les cartes'));
    assert.deepEqual((await shown(false))[0], ['Toutes les cartes']);
    await p2.evaluate(() => window.vue('Le livre'));
    await shown(true);
    assert.deepEqual((await shown(false))[0], ['Toutes les cartes', 'Le livre']);

    // Sur Kraland : par le numéro même si le nom a changé, sinon par le nom (personnage recréé)
    const saved = { ...JSON.parse(kept), 'Stévène': due, Felony: { etat: 'wait', fin: '1 mars', limite: 1000 } };
    const unit = (id, name, pnj = '') => `<tr><td><a class="list-group-item ds_game alert3${id}" href="#"><span class="mention pull-right"><div><img src="/2/world/f5.png"></div></span><img src="/avatars/a.gif" width="32" height="32" class="pull-left">`
      + `<h4 class="list-group-item-heading">${name}${pnj}</h4></a></td></tr>`;
    const rows = [unit(182667, 'Noctis le Sage'), unit(182841, 'Koshka'), unit(181995, 'LoganKomikov', ' <button class="xmini">PNJ</button>'), unit(182435, 'Alice Ravenloft'), unit(199999, 'Stévène'), unit(182731, 'Felony'), unit(282667, 'Mouton')];
    await context.route(/\/jouer\/plateau/, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!DOCTYPE html><meta charset="utf-8"><div class="panel"><div class="panel-heading">Groupe</div><div class="panel-body"><table>' + rows.join('') + '</table></div></div><div id="ajax-order"></div>' }));
    await context.route('**/2/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>' }));
    await p2.goto(url.replace('/groupes', '/jouer/plateau'));
    await p2.evaluate((v) => { window.coffre = JSON.stringify(v); window.ouvert = []; window.open = (u) => { window.ouvert.push(u); }; }, saved);
    await p2.addScriptTag({ path: SCRIPT });
    const marks = () => p2.$$eval('td > a.ds_game', (l) => l.map((a) => [...a.querySelectorAll('.krr-dedicace')].map((m) => m.title + (m.querySelector('.fa-hourglass-half') ? ' *' : '')).join('+')));
    const ask = 'Dédicace Paninaar à demander';
    const wait = `Dédicace Paninaar demandée : tarte attendue jusqu'au ${end} *`;
    assert.deepEqual(await marks(), [ask, wait, ask, '', ask, ask, '']);
    // Dans le cadre des joueurs présents : une pastille, et le nom reste le nom
    assert.deepEqual(await p2.$$eval('.krr-present', (l) => l.map((b) => [b.title.split(' — ')[0], b.querySelectorAll('.krr-present-dedicace').length])),
      [['Noctis le Sage', 1], ['Koshka', 1], ['Alice Ravenloft', 0], ['Stévène', 1], ['Felony', 1]]);
    // Le clic ouvre l'album, pas le personnage
    await p2.evaluate(() => { window.clics = 0; document.querySelectorAll('a.ds_game').forEach((a) => a.addEventListener('click', () => { window.clics++; })); });
    await p2.click('.krr-dedicace');
    assert.deepEqual(await p2.evaluate(() => [window.clics, window.ouvert]), [0, ['https://metord.tech/paninaar/#album']]);
    // Fenêtre du personnage : la même carte après le nom
    await p2.evaluate(() => { document.getElementById('ajax-order').innerHTML = '<form><select name="top"><option value="182841" selected>x</option></select><h3><div class="pull-right"><img src="/avatars/a.gif" width="80" height="80"></div><a class="btn" href="#"><i class="fa fa-user-friends"></i></a> Koshka</h3><div>Texte</div></form>'; });
    await p2.waitForSelector('#ajax-order .krr-fiche-nom > .krr-dedicace.krr-attente');
    // Groupe rechargé : une seule carte ; signée entre-temps, elle part au retour sur l'onglet
    await p2.evaluate(() => { const t = document.querySelector('table'); t.innerHTML = String(t.innerHTML); });
    await p2.waitForTimeout(60);
    assert.deepEqual(await marks(), [ask, wait, ask, '', ask, ask, '']);
    await p2.evaluate(() => { window.coffre = '{}'; window.dispatchEvent(new Event('focus')); });
    await p2.waitForTimeout(60);
    assert.deepEqual([(await marks()).join(''), await p2.$$eval('.krr-present-dedicace, #ajax-order .krr-dedicace', (l) => l.length)], ['', 0]);
    assert.deepEqual(errs, []);
    await context.close();
  });

  // Page avec tout ce que les options touchent ; les lectures du site restent sans réponse
  const optionPage = async (off, address = '/jouer/plateau') => {
    const context = await browser.newContext();
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => errors.push(e));
    const player = (n) => `<tr><td><a class="list-group-item ds_game alert31${n}" href="#"><img src="/avatars/${n}.gif" width="32" height="32" class="pull-left" alt=""><h4 class="list-group-item-heading">Joueur ${n}</h4>`
      + '<p class="list-group-item-text">[Libraire]</p><div class="mention"><div><img src="/2/world/f3.png" width="20" height="13"><br><img src="/2/pdv2.png" width="20" height="8"></div></div></a></td></tr>';
    const body = CARD + '<div id="stats">' + STATS.map(statRow).join('') + '</div><div class="panel"><div class="panel-heading">Groupe</div><table>' + [1, 2, 3, 4, 5].map(player).join('') + '</table></div>'
      + siteCard('employe', 'Fiacre', '', 'btn-warning', 1) + '<table>' + TYPES.slice(0, 1).map(typeRow).join('') + '</table>'
      + '<div id="col-right">' + shopPanel('hand-holding-usd', SHOP_BODY) + '<div class="dashboard">' + shopPanel('charging-station', INSTALLED.join('')) + '</div></div>'
      + '<div id="ajax-order"><form><select name="top"><option value="1">A</option></select><h3><div class="pull-right"><img src="/2/npc/1.jpg" width="80" height="80"></div><a class="btn"><i class="fa fa-user-friends"></i></a> Zoé</h3><p></p><div>Texte</div></form></div>'
      + '<table class="table table-condensed"><tr><td>10/12 (18:27)</td><td>Gaspard a dit : « Bonjour à tous »</td></tr></table>';
    await p2.route('**/jouer/**', (route) => (route.request().isNavigationRequest()
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: new URL(route.request().url()).pathname === '/jouer/materiel' ? ITEMS_PAGE : menuPage(body) })
      : route.fulfill({ status: 404, body: '' })));
    await p2.route('**/monde/citoyens/*', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<table><tr><td>Joueur 1</td><td></td><td><span class="invisible">1008</span>Ministre</td></tr></table>' }));
    await p2.route('**/2/rank/*', (route) => route.fulfill({ contentType: 'image/gif', body: GIF }));
    await p2.addInitScript((keys) => {
      // Stockage de l'extension, gardé d'une page à l'autre : les options, et une dédicace à demander à Joueur 1
      if (keys && !localStorage.getItem('gm krr-options-coupees')) localStorage.setItem('gm krr-options-coupees', JSON.stringify(keys));
      localStorage.setItem('gm paninaar-dedicaces', '{"Joueur 1":{"etat":"due"}}');
      window.GM_getValue = (key, other) => localStorage.getItem('gm ' + key) ?? other;
      window.GM_setValue = (key, value) => localStorage.setItem('gm ' + key, value);
      window.demandes = [];
      const real = window.fetch;
      window.fetch = (u, o) => { window.demandes.push(new URL(u).pathname); return real(u, o); };
    }, off);
    await p2.goto(url.replace('/groupes', address));
    await p2.addScriptTag({ path: SCRIPT });
    await p2.waitForTimeout(150);
    return { p2, context };
  };
  // Ce que chaque option laisse dans la page
  const traces = (p2) => p2.evaluate(() => {
    const has = (selector) => !!document.querySelector(selector);
    const avatar = document.querySelector('a.alert311 > img');
    return {
      carte: has('.krr-carte'), jauges: window.demandes.includes('/jouer/materiel'), stats: has('.krr-stat'), vocations: has('svg.krr-voc'),
      boutons: has('.krr-pages') && has('.krr-jouer'), presents: has('.krr-presents'), avatars: avatar.offsetWidth === 50,
      drapeaux: getComputedStyle(avatar.parentElement, '::before').backgroundImage.includes('flag3'), postes: has('a.alert311 .krr-poste'),
      vie: getComputedStyle(document.querySelector('a.alert311 img[src*="pdv"]')).height === '5px', employes: has('#employe .krr-employe') && has('.krr-type'),
      dedicaces: has('.krr-dedicace') || has('.krr-present-dedicace'), fiches: has('.krr-fiche'), commerces: has('.krr-commerce'), installations: has('.krr-installation'), rapport: has('.krr-btn'),
      icones: has('.krr-icone') && getComputedStyle(document.querySelector('.krr-icone')).display !== 'none',
    };
  });

  await test('options : chacune ne coupe que ce qu’elle annonce, et toutes sont actives d’office', async () => {
    const run = async (off) => {
      const { p2, context } = await optionPage(off);
      const result = await traces(p2);
      const gears = await p2.$$eval('.krr-roue', (g) => g.length);
      await context.close();
      assert.equal(gears, 1, 'roue dentée avec ' + off);
      return result;
    };
    const all = await run(null);
    // Les icônes du rapport n'existent que sur sa page : vérifiées dans rapport.test.cjs
    const keys = Object.keys(all).filter((key) => key !== 'icones');
    assert.deepEqual(keys.filter((key) => !all[key]), []);
    await Promise.all(keys.map(async (key) => {
      const cut = await run([key]);
      const expected = key === 'carte' ? ['carte', 'jauges'] : [key]; // la faim et la charge sont sur la carte redessinée
      assert.deepEqual(keys.filter((k) => !cut[k]), expected);
    }));
    const none = await run([...keys, 'materiel', 'icones']);
    assert.deepEqual(keys.filter((key) => none[key]), []);
  });

  await test('options : réglage abîmé, tout reste actif ; matériel coupé, lignes du site', async () => {
    const { p2, context } = await optionPage('abîmé');
    assert.equal((await traces(p2)).carte, true);
    await context.close();
    // [option coupée, lignes redessinées, étoiles redessinées] : les étoiles du matériel ne dépendent pas des employés
    for (const [off, lines, stars] of [[null, 4, 2], [['employes'], 4, 2], [['materiel'], 0, 0]]) {
      const items = await optionPage(off, '/jouer/materiel');
      assert.deepEqual(await items.p2.evaluate(() => [
        document.querySelectorAll('.krr-ligne').length, document.querySelectorAll('.krr-objet').length,
        [...document.querySelectorAll('.dashboard a.ds_game')].filter((a) => a.offsetHeight > 0 && a.querySelector('h4').offsetHeight > 0).length,
      ]), [lines, stars, 4], String(off));
      await items.context.close();
    }
  });

  await test('options : deux onglets ouverts, les choix de l’un n’effacent pas ceux de l’autre', async () => {
    const { p2, context } = await optionPage(null);
    const store = (keys) => p2.evaluate((k) => localStorage.setItem('gm krr-options-coupees', JSON.stringify(k)), keys);
    const disabled = () => p2.isDisabled('.krr-options-appliquer');
    // Coupée par l'autre onglet avant l'ouverture : la fenêtre la montre, et on peut la réactiver
    await store(['avatars']);
    await p2.click('.krr-roue');
    await p2.click('.krr-options input[name="avatars"]');
    assert.equal(await disabled(), false);
    await p2.click('.krr-options input[name="vie"]');
    // Et une autre pendant qu'elle est ouverte : gardée
    await store(['avatars', 'postes']);
    await Promise.all([p2.waitForEvent('load'), p2.click('.krr-options-appliquer')]);
    assert.deepEqual(await p2.evaluate(() => JSON.parse(localStorage.getItem('gm krr-options-coupees'))), ['postes', 'vie']);
    await context.close();
  });

  await test('options : poste et barre de vie coupés, le côté de la carte garde la place du site', async () => {
    const sides = [];
    for (const off of [null, ['vie'], ['vie', 'postes']]) {
      const { p2, context } = await optionPage(off);
      sides.push(await p2.$eval('a.alert311 > .mention', (m) => getComputedStyle(m).display));
      await context.close();
    }
    assert.deepEqual(sides, ['grid', 'grid', 'block']);
  });

  await test('roue dentée : rien d’enregistré avant « Appliquer », puis page rechargée sans la suite de l’adresse', async () => {
    const { p2, context } = await optionPage(null, '/jouer/plateau/200002-8647-1');
    const saved = () => p2.evaluate(() => localStorage.getItem('gm krr-options-coupees'));
    const box = (name) => p2.locator('.krr-options input[name="' + name + '"]');
    await p2.click('.krr-roue');
    assert.deepEqual(await p2.$$eval('.krr-options input', (l) => [l.length, l.every((i) => i.checked)]), [18, true]);
    assert.equal(await p2.isDisabled('.krr-options-appliquer'), true);
    // Une option qui dépend d'une autre est grisée avec elle
    await box('carte').click();
    assert.equal(await box('jauges').isDisabled(), true);
    assert.equal(await p2.isDisabled('.krr-options-appliquer'), false);
    await p2.click('.krr-options-tout');
    assert.equal(await p2.isDisabled('.krr-options-appliquer'), true);
    await box('presents').click();
    await p2.keyboard.press('Escape');
    await p2.waitForSelector('.krr-options', { state: 'detached' });
    assert.equal(await saved(), null);
    // Au clavier aussi
    await p2.focus('.krr-roue');
    await p2.keyboard.press('Enter');
    await box('presents').focus();
    await p2.keyboard.press('Space');
    await p2.evaluate(() => { window.anciennePage = true; });
    await Promise.all([p2.waitForURL('**/jouer/plateau'), p2.click('.krr-options-appliquer')]);
    assert.equal(await p2.evaluate(() => window.anciennePage), undefined); // vraie navigation, pas seulement l'adresse
    assert.equal(await saved(), '["presents"]');
    await p2.addScriptTag({ path: SCRIPT });
    await p2.click('.krr-roue');
    assert.equal(await box('presents').isChecked(), false);
    await context.close();
  });

  await test('aucune erreur JavaScript', async () => {
    assert.deepEqual(errors.map(String), []);
  });

  await browser.close();
  server.close();

  for (const [status, name, err] of results) {
    console.log(`${status} - ${name}`);
    if (err) console.log('   ' + String(err.stack || err).split('\n').slice(0, 6).join('\n   '));
  }
  const ok = results.filter((r) => r[0] === 'ok').length;
  console.log(`${ok}/${results.length} réussis`);
  process.exitCode = ok === results.length ? 0 : 1;
})();
