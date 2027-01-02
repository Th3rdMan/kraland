// Tests du userscript sur test/fixture-rapport.html. Lancement : npm test
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'rapport-repliable.user.js');
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixture-rapport.html'));
// Page 2 du rapport, pour l'export. La page 3 renvoie la même chose, comme le site après la dernière page.
const PAGE_2 = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><table class="table table-condensed">'
  + '<tr><th>Date</th><th>Évènement</th></tr>'
  + '<tr><td>09/12 (23:50)</td><td>Hector Lune a dit à tous ceux présents : « Bonne nuit ! »</td></tr>'
  + '<tr><td>09/12 (23:40)</td><td>Vous avez dormi.<div class="text-muted mini">[PV] +2</div></td></tr>'
  + '<tr><td>09/12 (23:30)</td><td>Lina Cœurdor a dit : « Regarde ! » <img src="/image-page-2.gif" alt=":)"></td></tr>'
  + '</table></body></html>';
const pagesAsked = [];

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(['ok', name]);
  } catch (err) {
    results.push(['ÉCHEC', name, err]);
  }
}

// Texte visible d'une cellule, sans les boutons ni les panneaux fermés
const visibleText = (page, id) => page.$eval(`#${id} td:last-child`, (td) => {
  const clone = td.cloneNode(true);
  clone.querySelectorAll('.krr-bar, .krr-panel:not(.krr-open)').forEach((n) => n.remove());
  return clone.textContent.replace(/\s+/g, ' ').trim();
});
// Boutons d'une ligne : ▾ ouvert ou ▸ fermé, puis leur nom (ils n'affichent qu'une icône)
const buttons = (page, id) => page.$$eval(`#${id} .krr-btn`, (bs) => bs.map((b) => (b.getAttribute('aria-expanded') === 'true' ? '▾ ' : '▸ ')
  + b.getAttribute('aria-label')));
const isShown = (page, sel) => page.$eval(sel, (n) => getComputedStyle(n).display !== 'none');

(async () => {
  const server = http.createServer((req, res) => {
    const page = req.url.match(/^\/report\/[^/]+\/(\d+)$/);
    if (page || req.url.startsWith('/image')) pagesAsked.push(req.url);
    // Personnage « sans-rapport » : ses pages n'ont pas de tableau, comme une page de connexion
    if (page && req.url.startsWith('/report/sans-rapport-1/')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><head><title>Connexion</title></head><body><form></form></body></html>');
      return;
    }
    // Personnage « sur-page-2 » : on ouvre sa page 2 (la page de test) ; sa page 1 est courte, il n'a pas de page 3
    if (page && req.url.startsWith('/report/sur-page-2-5/') && page[1] !== '3') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(page[1] === '1' ? PAGE_2 : FIXTURE);
      return;
    }
    if (page && (!['2', '3'].includes(page[1]) || req.url.startsWith('/report/sur-page-2-5/'))) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(page ? PAGE_2 : FIXTURE);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/report`;

  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e));

  await page.goto(url);
  // Rien ne doit être perdu ni dupliqué. On compare les caractères triés,
  // car une longue liste de noms change de place (de l'action vers Détails).
  const chars = (s) => [...s.replace(/\s+/g, '')].sort().join('');
  const original = await page.$$eval('tr', (rows) => rows.map((r) => [r.id, r.cells[r.cells.length - 1].textContent]));
  await page.addScriptTag({ path: SCRIPT });

  await test('aucun texte perdu ni dupliqué', async () => {
    // Les en-têtes de jour sont ajoutés par le script
    const after = await page.$$eval('tr:not(.krr-jour)', (rows) => rows.map((r) => {
      const clone = r.cells[r.cells.length - 1].cloneNode(true);
      clone.querySelectorAll('.krr-bar, .krr-compte').forEach((n) => n.remove());
      return [r.id, clone.textContent];
    }));
    assert.deepEqual(after.map(([id, t]) => [id, chars(t)]), original.map(([id, t]) => [id, chars(t)]));
  });

  await test('tournée : action visible, texte et détails repliés', async () => {
    assert.equal(await visibleText(page, 'r-tournee'),
      "Barnabé le Repenti a payé une tournée générale dans l'auberge (Jus de Fruit) :");
    assert.deepEqual(await buttons(page, 'r-tournee'), ['▸ Texte', '▸ Détails (8)']);
    assert.equal(await isShown(page, '#r-tournee .krr-text'), false);
    assert.equal(await isShown(page, '#r-tournee .krr-details'), false);
  });

  await test('tournée : les boutons déplient puis replient', async () => {
    await page.click('#r-tournee .krr-btn[data-krr-kind="text"]');
    assert.equal(await isShown(page, '#r-tournee .krr-text'), true);
    const text = await page.$eval('#r-tournee .krr-text', (n) => n.textContent.trim());
    assert.match(text, /^« Je salue toutes les personnes/);
    assert.match(text, /par pur hasard !\s+»$/);
    assert.equal(await page.$eval('#r-tournee .krr-text', (n) => !!n.querySelector('img')), true);

    await page.click('#r-tournee .krr-btn[data-krr-kind="details"]');
    assert.equal(await isShown(page, '#r-tournee .krr-details'), true);
    assert.equal(await page.$$eval('#r-tournee .krr-details li', (l) => l.length), 8);
    assert.deepEqual(await buttons(page, 'r-tournee'), ['▾ Texte', '▾ Détails (8)']);

    await page.click('#r-tournee .krr-btn[data-krr-kind="text"]');
    assert.equal(await isShown(page, '#r-tournee .krr-text'), false);
    assert.equal(await isShown(page, '#r-tournee .krr-details'), true);
  });

  await test('action seule : rien ne change', async () => {
    assert.deepEqual(await buttons(page, 'r-arrivee'), []);
    assert.equal(await visibleText(page, 'r-arrivee'), 'Ophélie Durand est arrivée dans la zone.');
  });

  await test('boutons en icônes : bulle pour le texte, liste et nombre pour les détails, nom au survol', async () => {
    const shown = (sel) => page.$$eval(sel, (bs) => bs.map((b) => [b.querySelector('i').className, b.textContent.trim(), b.title]));
    assert.deepEqual(await shown('#r-tournee .krr-btn'),
      [['fa fa-comment-dots', '', 'Texte'], ['fa fa-list-ul', '8', 'Détails (8)']]);
    assert.deepEqual((await shown('.krr-all')).map((b) => b[0]), ['fa fa-comment-dots', 'fa fa-list-ul']);
  });

  await test('effets sans texte : seulement le bouton Détails', async () => {
    assert.deepEqual(await buttons(page, 'r-repas'), ['▸ Détails (1)']);
    assert.equal(await visibleText(page, 'r-repas'), 'Ophélie Durand a mangé un Ragoût.');
  });

  await test('texte sur plusieurs lignes sans guillemets : coupé au premier retour à la ligne', async () => {
    assert.deepEqual(await buttons(page, 'r-fouille'), ['▸ Texte']);
    assert.equal(await visibleText(page, 'r-fouille'), 'Gaspard Tournesol a fouillé la zone.');
    assert.equal(await page.$eval('#r-fouille .krr-text', (n) => n.textContent.trim()), 'Il a trouvé 3 MO.');
  });

  await test('réplique dans une autre balise que les deux-points', async () => {
    assert.equal(await visibleText(page, 'r-cri'), 'Hector Lune crie :');
    assert.equal(await page.$eval('#r-cri td:last-child', (td) => td.innerHTML.split('<span class="krr-bar">')[0]),
      '<b>Hector Lune</b> crie :');
    assert.equal(await page.$eval('#r-cri .krr-text', (n) => n.innerHTML.trim()), "<i>« À l'aide ! »</i>");
  });

  await test('citation (blockquote) repliée dans Texte', async () => {
    assert.deepEqual(await buttons(page, 'r-kramail'), ['▸ Texte']);
    assert.equal(await visibleText(page, 'r-kramail'), 'Kramail de Zoé Martel');
    assert.equal(await page.$eval('#r-kramail .krr-text', (n) => !!n.querySelector('blockquote')), true);
  });

  await test('image juste après le « : » : repliée avec le texte', async () => {
    assert.deepEqual(await buttons(page, 'r-perso-image'), ['▸ Texte']);
    assert.equal(await visibleText(page, 'r-perso-image'), 'Vous avez personnalisé 1 Vêtement Chic « Habit de Pépin » :');
    assert.equal(await page.$eval('#r-perso-image td:last-child', (td) => td.querySelectorAll('img').length), 1);
    assert.equal(await page.$eval('#r-perso-image .krr-text', (n) => n.querySelectorAll('img').length), 1);
    assert.match(await page.$eval('#r-perso-image .krr-text', (n) => n.textContent), /Chapeau à plume verte/);
  });

  await test('image seule, dans un lien, juste après le « : » : repliée avec son lien', async () => {
    assert.deepEqual(await buttons(page, 'r-perso-lien'), ['▸ Texte']);
    assert.equal(await visibleText(page, 'r-perso-lien'), 'Vous avez personnalisé 1 Épée « Lame de Pépin » :');
    assert.equal(await page.$eval('#r-perso-lien .krr-text', (n) => !!n.querySelector('a > img')), true);
  });

  await test('le bouton est placé après le lien, pas dedans', async () => {
    assert.equal(await page.$eval('#r-kramail .krr-bar', (b) => !b.closest('a')), true);
  });

  await test('un clic sur un bouton ne déclenche pas le clic de la ligne', async () => {
    await page.click('#r-clic .krr-btn');
    assert.equal(await page.evaluate(() => window.rowClicked === true), false);
    assert.equal(await isShown(page, '#r-clic .krr-text'), true);
  });

  await test('longue liste de noms entre parenthèses : résumée, et rangée dans Détails', async () => {
    assert.deepEqual(await buttons(page, 'r-spectacle'), ['▸ Texte', '▸ Détails (10)']);
    assert.equal(await visibleText(page, 'r-spectacle'),
      'Vous avez donné un spectacle distrayant dans le bâtiment Hôtel « Chez Ophélie et Gaspard ». '
      + "Vous avez gagné 151 Co. Les spectateurs ont applaudi (10 noms), mais vous avez déjà subi l'effet d'un spectacle :");
    const list = await page.$eval('#r-spectacle .krr-details .krr-liste', (n) => ({
      text: n.textContent, images: n.querySelectorAll('img').length,
    }));
    assert.match(list.text, /^Léa Rousseau, Hugo Martin, .*Femme de chambre, Maître d'Armes$/);
    assert.equal(list.images, 2);
    assert.equal(await page.$eval('#r-spectacle .krr-text', (n) => n.textContent.trim()), 'Votre moral ne remonte pas.');
  });

  await test('phrase entre parenthèses (éléments longs) : intacte', async () => {
    assert.deepEqual(await buttons(page, 'r-prose'), []);
    assert.match(await visibleText(page, 'r-prose'), /^Le barde chante \(une très longue ballade/);
  });

  await test('liste dans un lien : bouton placé après le lien', async () => {
    assert.deepEqual(await buttons(page, 'r-lien'), ['▸ Détails (6)']);
    assert.equal(await page.$eval('#r-lien .krr-bar', (b) => !b.closest('a')), true);
    assert.equal(await page.$eval('#r-lien a', (a) => a.textContent), '(6 noms)');
  });

  await test('courte énumération entre parenthèses : intacte', async () => {
    assert.deepEqual(await buttons(page, 'r-courte'), []);
    assert.equal(await visibleText(page, 'r-courte'), 'Ophélie Durand a acheté trois objets (Pain, Vin, Fromage).');
  });

  await test('deux-points sans réplique : rien ne change', async () => {
    assert.deepEqual(await buttons(page, 'r-vote'), []);
    assert.equal(await visibleText(page, 'r-vote'), 'Lina Cœurdor a voté : pour.');
  });

  await test("ligne d'en-tête ignorée", async () => {
    assert.equal(await page.$eval('#r-head', (r) => r.dataset.krr), undefined);
    assert.deepEqual(await buttons(page, 'r-head'), []);
  });

  await test('table hors du rapport : intacte', async () => {
    assert.equal(await page.$eval('#r-autre', (r) => r.cells[1].innerHTML), 'Agenda<br>Réunion du conseil');
  });

  await test('barre globale unique, placée avant le rapport', async () => {
    assert.equal(await page.$$eval('.krr-global', (n) => n.length), 1);
    assert.equal(await page.$eval('.krr-global', (n) => n.nextElementSibling.tagName), 'TABLE');
    assert.deepEqual(await page.$$eval('.krr-all', (bs) => bs.map((b) => b.textContent)),
      ['Déplier les textes', 'Déplier les détails']);
  });

  await test('table ajoutée après coup (page suivante) : traitée aussi', async () => {
    await page.evaluate(() => {
      const t = document.createElement('table');
      t.className = 'table table-condensed';
      t.innerHTML = '<tr id="r-suite"><td>09/12 (23:59)</td><td>Pépin Lefort a bu un verre : « Hips ! »'
        + '<ul><li>Pépin Lefort : C\'était bon.</li><li>Zoé Martel : C\'était bon.</li></ul></td></tr>';
      document.getElementById('content').appendChild(t);
    });
    await page.waitForSelector('#r-suite .krr-btn', { timeout: 2000 });
    assert.deepEqual(await buttons(page, 'r-suite'), ['▸ Texte', '▸ Détails (2)']);
  });

  await test('ligne complétée après un premier examen : traitée', async () => {
    await page.evaluate(() => {
      const row = document.querySelector('#r-vote').cloneNode(true);
      row.id = 'r-tardive';
      row.lastElementChild.textContent = 'Pépin Lefort chante';
      document.querySelector('#r-vote').after(row);
    });
    await page.waitForTimeout(200);
    assert.deepEqual(await buttons(page, 'r-tardive'), []);
    await page.evaluate(() => document.querySelector('#r-tardive').lastElementChild.append(' : « La la la ! »'));
    await page.waitForSelector('#r-tardive .krr-btn', { timeout: 2000 });
    assert.equal(await visibleText(page, 'r-tardive'), 'Pépin Lefort chante :');
  });

  await test('« Déplier les détails » : appliqué partout et mémorisé', async () => {
    await page.click('.krr-all[data-krr-kind="details"]');
    const shown = await page.$$eval('.krr-details', (ps) => ps.map((p) => getComputedStyle(p).display !== 'none'));
    assert.equal(shown.length, 8);
    assert.equal(shown.every(Boolean), true);
    assert.equal(await page.$eval('.krr-all[data-krr-kind="details"]', (b) => b.textContent), 'Replier les détails');

    await page.reload();
    await page.addScriptTag({ path: SCRIPT });
    assert.equal(await isShown(page, '#r-tournee .krr-details'), true);
    assert.equal(await isShown(page, '#r-tournee .krr-text'), false);
    assert.deepEqual(await buttons(page, 'r-tournee'), ['▸ Texte', '▾ Détails (8)']);
  });

  await test("deux onglets : le réglage de l'un n'efface pas celui de l'autre", async () => {
    const other = await context.newPage();
    await other.goto(url);
    await other.addScriptTag({ path: SCRIPT });
    await other.click('.krr-all[data-krr-kind="text"]');
    await page.click('.krr-all[data-krr-kind="details"]');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('krr-defauts')));
    assert.deepEqual(saved, { text: true, details: false });
    await other.close();
  });

  await test('réglage enregistré avant la 1.2.0 (« effects ») : repris pour Détails', async () => {
    const other = await context.newPage();
    await other.goto(url);
    await other.evaluate(() => localStorage.setItem('krr-defauts', JSON.stringify({ text: false, effects: true })));
    await other.reload();
    await other.addScriptTag({ path: SCRIPT });
    assert.equal(await isShown(other, '#r-tournee .krr-details'), true);
    assert.equal(await other.$eval('.krr-all[data-krr-kind="details"]', (b) => b.textContent), 'Replier les détails');
    await other.close();
  });

  await test('boutons aux classes Bootstrap du site, « active » quand déplié', async () => {
    const classes = () => page.$eval('#r-tournee .krr-btn[data-krr-kind="text"]', (b) => b.className);
    assert.equal(await classes(), 'krr-btn btn btn-default btn-xs');
    await page.click('#r-tournee .krr-btn[data-krr-kind="text"]');
    assert.equal(await classes(), 'krr-btn btn btn-default btn-xs active');
    assert.match(await page.$eval('.krr-all[data-krr-kind="details"]', (b) => b.className), /\bbtn btn-default btn-sm\b/);
  });

  await test('page sans Bootstrap : style de secours', async () => {
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('krr-sans-theme')), true);
  });

  await test('page avec Bootstrap : pas de style de secours', async () => {
    const other = await context.newPage();
    await other.goto(url);
    await other.addStyleTag({ content: '.btn { display: inline-block; }' });
    await other.addScriptTag({ path: SCRIPT });
    assert.equal(await other.evaluate(() => document.documentElement.classList.contains('krr-sans-theme')), false);
    assert.equal(await other.$$eval('.krr-btn', (bs) => bs.length > 0), true);
    await other.close();
  });

  const hidden = (pg, id) => pg.$eval(`#${id}`, (r) => getComputedStyle(r).display === 'none');
  const openPage = async (setup, arg) => {
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e));
    await p.goto(url);
    if (setup) await p.evaluate(setup, arg);
    await p.addScriptTag({ path: SCRIPT });
    return p;
  };

  await test('onglet « Seulement moi » entre Rapport et Combats', async () => {
    const labels = await page.$$eval('ul.nav-tabs > li', (lis) => lis.map((li) => li.textContent.trim()));
    assert.deepEqual(labels, ['Rapport', 'Seulement moi', 'Combats']);
    assert.equal(await page.$eval('.krr-moi-tab a', (a) => a.title),
      'Évènements écrits à la 2ᵉ personne ou citant Gaspard Tournesol');
  });

  await test('repérage : votre nom (Détails compris) ou « vous » hors réplique', async () => {
    const mine = await page.$$eval('tr[data-krr-moi="1"]', (rs) => rs.map((r) => r.id));
    assert.deepEqual(mine.sort(), ['r-attaque', 'r-batiment-entree', 'r-batiment-sortie', 'r-dormir', 'r-entree',
      'r-exterieur', 'r-fouille', 'r-groupe-batiment', 'r-groupe-entree', 'r-oeuvre', 'r-perso-image', 'r-perso-lien',
      'r-province', 'r-rage', 'r-spectacle', 'r-tempete', 'r-ville']);
    assert.equal(await page.$eval('#r-autre-entree', (r) => r.dataset.krrMoi), '0');
    assert.equal(await page.$eval('#r-tournee', (r) => r.dataset.krrMoi), 'effet', 'cité seulement dans les effets');
    assert.equal(await page.$eval('#r-public', (r) => r.dataset.krrMoi), '0', 'cité seulement parmi les spectateurs');
    assert.equal(await page.$eval('#r-discours', (r) => r.dataset.krrMoi), '0');
    assert.equal(await page.$eval('#r-piece', (r) => r.dataset.krrMoi), '0', '« (dans la même pièce que vous) »');
    assert.equal(await page.$eval('#r-imbrique', (r) => r.dataset.krrMoi), '0', 'réplique imbriquée');
    assert.equal(await page.$eval('#r-homonyme', (r) => r.dataset.krrMoi), '0');
  });

  await test('« Seulement moi » masque le reste, « Rapport » réaffiche tout', async () => {
    await page.click('.krr-moi-tab a');
    assert.equal(await hidden(page, 'r-arrivee'), true);
    assert.equal(await hidden(page, 'r-discours'), true);
    assert.equal(await hidden(page, 'r-fouille'), false);
    assert.equal(await hidden(page, 'r-attaque'), false);
    assert.equal(await hidden(page, 'r-head'), false);
    assert.equal(await hidden(page, 'r-tournee'), false);
    assert.deepEqual(await page.$$eval('#r-tournee .krr-details li',
      (lis) => lis.filter((li) => getComputedStyle(li).display !== 'none').map((li) => li.textContent)),
    ['Gaspard Tournesol : C\'était délicieux et remonte le moral.']);
    assert.equal(await isShown(page, '#r-tournee .krr-details'), true);
    assert.equal(await isShown(page, '#r-tournee .krr-btn[data-krr-kind="details"]'), false);
    assert.equal(await isShown(page, '#r-tournee .krr-btn[data-krr-kind="text"]'), true);
    assert.deepEqual(await page.$$eval('ul.nav-tabs > li', (lis) => lis.map((li) => li.classList.contains('active'))),
      [false, true, false]);

    await page.click('ul.nav-tabs > li:first-child a');
    assert.equal(await hidden(page, 'r-arrivee'), false);
    assert.equal(await page.$$eval('#r-tournee .krr-details li', (lis) => lis.every((li) => getComputedStyle(li).display !== 'none')), true);
    assert.equal(await isShown(page, '#r-tournee .krr-btn[data-krr-kind="details"]'), true);
    assert.deepEqual(await page.$$eval('ul.nav-tabs > li', (lis) => lis.map((li) => li.classList.contains('active'))),
      [true, false, false]);
    assert.equal(await page.evaluate(() => location.hash), '');
  });

  await test('« Seulement moi » : mémorisé au rechargement', async () => {
    await page.click('.krr-moi-tab a');
    await page.reload();
    await page.addScriptTag({ path: SCRIPT });
    assert.equal(await hidden(page, 'r-arrivee'), true);
    assert.equal(await page.$eval('.krr-moi-tab', (li) => li.classList.contains('active')), true);
    await page.click('ul.nav-tabs > li:first-child a');
    assert.equal(await hidden(page, 'r-arrivee'), false);
  });

  await test('« Seulement moi » sans entrée vous concernant : message', async () => {
    const p = await openPage(() => {
      localStorage.setItem('krr-seulement-moi', '1');
      ['r-tournee', 'r-fouille', 'r-spectacle', 'r-attaque', 'r-tempete', 'r-oeuvre', 'r-dormir', 'r-entree', 'r-exterieur',
        'r-batiment-sortie', 'r-batiment-entree', 'r-ville', 'r-province', 'r-rage', 'r-groupe-entree', 'r-groupe-batiment',
        'r-perso-image', 'r-perso-lien']
        .forEach((id) => document.getElementById(id).remove());
    });
    assert.equal(await p.$eval('.krr-vide', (n) => !n.hidden && n.textContent), 'Aucun évènement de cette page ne vous concerne.');
    await p.click('ul.nav-tabs > li:first-child a');
    assert.equal(await p.$eval('.krr-vide', (n) => n.hidden), true);
    await p.close();
  });

  await test('nom du personnage introuvable : seulement la 2ᵉ personne', async () => {
    const p = await openPage(() => document.getElementById('perso').remove());
    assert.equal(await p.$eval('#r-fouille', (r) => r.dataset.krrMoi), '0');
    assert.equal(await p.$eval('#r-attaque', (r) => r.dataset.krrMoi), '1');
    assert.match(await p.$eval('.krr-moi-tab a', (a) => a.title), /introuvable/);
    await p.close();
  });

  await test('« vous » dans le récit replié sous « Texte » : vous concerne', async () => {
    assert.match(await page.$eval('#r-tempete .krr-text', (n) => n.textContent), /Vous perdez/);
    assert.equal(await page.$eval('#r-tempete', (r) => r.dataset.krrMoi), '1');
  });

  await test('« Seulement moi » : « Jean » n\'est ni « Jean-Pierre » ni « Jeanne »', async () => {
    const p = await openPage(() => {
      document.querySelector('select[name="top"]').selectedOptions[0].textContent = 'Jean';
      const model = document.getElementById('r-arrivee');
      ['Jean', 'Jean-Pierre', 'Marie-Jean', 'Jeanne'].forEach((name) => {
        const row = model.cloneNode(true);
        row.id = 'r-nom-' + name;
        row.lastElementChild.textContent = name + ' est arrivé dans la zone.';
        model.before(row);
      });
    });
    const got = await p.$$eval('[id^="r-nom-"]', (rs) => rs.map((r) => r.dataset.krrMoi));
    await p.close();
    assert.deepEqual(got, ['1', '0', '0', '0']);
  });

  await test('entrée remplacée par un texte de même longueur : reclassée', async () => {
    const p = await openPage();
    await p.$eval('#r-attaque td:last-child', (td) => { td.textContent = td.textContent.replace('attaqué.', 'saluée !'); });
    await p.waitForFunction(() => document.querySelector('#r-attaque .krr-icone').title === 'Salut', null, { timeout: 3000 });
    await p.close();
  });

  await test('clic avec Ctrl sur « Rapport » : laissé au navigateur, le filtre reste', async () => {
    const p = await openPage(() => localStorage.setItem('krr-seulement-moi', '1'));
    const prevented = await p.$eval('ul.nav-tabs > li:first-child a', (a) => {
      const e = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
      let seen;
      document.addEventListener('click', (ev) => { seen = ev.defaultPrevented; ev.preventDefault(); }, { once: true });
      a.dispatchEvent(e);
      return [seen, document.documentElement.classList.contains('krr-seulement-moi')];
    });
    await p.evaluate(() => localStorage.setItem('krr-seulement-moi', '0'));
    await p.close();
    assert.deepEqual(prevented, [false, true]);
  });

  await test('entrée modifiée après coup : reclassée', async () => {
    const p = await openPage();
    assert.equal(await p.$eval('#r-cri', (r) => r.dataset.krr + r.dataset.krrMoi), '10');
    await p.$eval('#r-cri td:last-child', (td) => td.append(' (pour Gaspard Tournesol)'));
    await p.waitForFunction(() => document.getElementById('r-cri').dataset.krrMoi === '1');
    await p.close();
  });

  await test('filtre actif : une entrée ajoutée est classée avant affichage', async () => {
    const p = await openPage(() => localStorage.setItem('krr-seulement-moi', '1'));
    const state = await p.evaluate(async () => {
      const add = (id, text) => {
        const row = document.querySelector('#r-courte').cloneNode(true);
        row.id = id;
        row.lastElementChild.textContent = text;
        document.querySelector('#r-courte').after(row);
        return row;
      };
      const other = add('r-ajout-autre', 'Lina Cœurdor est partie.');
      const mine = add('r-ajout-moi', 'Lina Cœurdor vous a salué.');
      // L'observateur passe avant cette microtâche, donc avant l'affichage
      await new Promise((r) => queueMicrotask(r));
      return [getComputedStyle(other).display, getComputedStyle(mine).display];
    });
    assert.deepEqual(state, ['none', 'table-row']);
    await p.close();
  });

  await test('bilan chiffré « [PM] -10 » : dans Détails, pas dans Texte', async () => {
    const labels = async (id) => (await buttons(page, id)).map((b) => b.slice(2));
    assert.deepEqual(await labels('r-oeuvre'), ['Détails (1)']);
    assert.equal(await page.$eval('#r-oeuvre .krr-details', (n) => n.textContent.trim()), '[PM] -10');
    assert.equal(await page.$$eval('#r-oeuvre td:last-child > .text-muted', (ns) => ns.length), 0, 'pas de bloc vide laissé');
    assert.deepEqual(await labels('r-dormir'), ['Texte', 'Détails (4)']);
    assert.equal(await page.$eval('#r-dormir .krr-text', (n) => n.textContent.trim()), '« Bonsoir ! »');
    assert.match(await page.$eval('#r-dormir .krr-details', (n) => n.textContent), /\[CT\] \+20:00/);
  });

  await test('menu du personnage : <select name="top">, même avec un autre menu avant les onglets', async () => {
    const p = await openPage(() => {
      const leurre = document.createElement('select');
      leurre.innerHTML = '<option selected>Tri par date</option>';
      document.getElementById('myTab').before(leurre);
    });
    assert.match(await p.$eval('.krr-moi-tab a', (a) => a.title), /citant Gaspard Tournesol$/);
    await p.close();
  });

  await test('onglet « Seulement moi » : lien vers la page elle-même malgré <base>', async () => {
    const p = await openPage(() => {
      const base = document.createElement('base');
      base.href = 'http://exemple.invalid/';
      document.head.prepend(base);
    });
    assert.equal(await p.$eval('.krr-moi-tab a', (a) => a.href), url + '#');
    await p.close();
  });

  await test('changements de pièces : les miens et ceux du chef de groupe, pas bâtiment, ville ni province', async () => {
    const moves = await page.$$eval('tr[data-krr-deplacement]', (rs) => rs.map((r) => r.id));
    assert.deepEqual(moves, ['r-entree', 'r-exterieur', 'r-groupe-entree']);
  });

  await test('« Masquer les changements de pièces » : masque, compte, mémorisé', async () => {
    const p = await openPage(() => {
      localStorage.setItem('krr-sans-deplacements', '0');
      localStorage.setItem('krr-seulement-moi', '0');
    });
    const label = () => p.$eval('.krr-moves', (b) => b.textContent);
    // Les deux premiers dépendent du réglage laissé par les tests précédents
    assert.deepEqual(await p.$$eval('.krr-global button', (bs) => bs.map((b) => b.textContent.replace(/^\S+ /, ''))),
      ['les textes', 'les détails', 'les changements de pièces (3)', '']);
    assert.equal(await label(), 'Masquer les changements de pièces (3)');
    assert.equal(await hidden(p, 'r-entree'), false);

    await p.click('.krr-moves');
    assert.equal(await label(), 'Afficher les changements de pièces (3)');
    assert.equal(await hidden(p, 'r-entree'), true);
    assert.equal(await hidden(p, 'r-exterieur'), true);
    assert.equal(await hidden(p, 'r-groupe-entree'), true);
    assert.equal(await hidden(p, 'r-batiment-sortie'), false, 'sortie de bâtiment');
    assert.equal(await hidden(p, 'r-batiment-entree'), false, 'entrée dans un bâtiment');
    assert.equal(await hidden(p, 'r-groupe-batiment'), false, 'le chef de groupe sort du bâtiment');
    assert.equal(await hidden(p, 'r-ville'), false, 'entrée dans une ville');
    assert.equal(await hidden(p, 'r-province'), false, 'passage de la ville à la province');
    assert.equal(await hidden(p, 'r-rage'), false);
    assert.equal(await hidden(p, 'r-autre-entree'), false, 'déplacement de quelqu\'un hors du groupe');
    assert.equal(await hidden(p, 'r-arrivee'), false);
    assert.equal(await hidden(p, 'r-attaque'), false);

    await p.reload();
    await p.addScriptTag({ path: SCRIPT });
    assert.equal(await hidden(p, 'r-entree'), true, 'mémorisé');
    await p.click('.krr-moi-tab a');
    assert.equal(await hidden(p, 'r-entree'), true, 'aussi avec « Seulement moi »');
    assert.equal(await hidden(p, 'r-attaque'), false);
    await p.click('ul.nav-tabs > li:first-child a');

    await p.click('.krr-moves');
    assert.equal(await label(), 'Masquer les changements de pièces (3)');
    assert.equal(await hidden(p, 'r-entree'), false);
    assert.equal(await p.evaluate(() => localStorage.getItem('krr-sans-deplacements')), '0');
    await p.close();
  });

  await test('changements de pièces masqués : une ligne ajoutée est masquée avant affichage, et comptée', async () => {
    const p = await openPage(() => localStorage.setItem('krr-sans-deplacements', '1'));
    const display = await p.evaluate(async () => {
      const row = document.querySelector('#r-entree').cloneNode(true);
      row.id = 'r-ajout-entree';
      row.lastElementChild.textContent = 'Vous êtes entrée dans la chambre.';
      document.querySelector('#r-entree').after(row);
      await new Promise((r) => queueMicrotask(r));
      return getComputedStyle(row).display;
    });
    assert.equal(display, 'none');
    assert.equal(await p.$eval('.krr-moves', (b) => b.textContent), 'Afficher les changements de pièces (4)');
    await p.evaluate(() => localStorage.setItem('krr-sans-deplacements', '0'));
    await p.close();
  });

  await test('rien que des changements de pièces, masqués : message', async () => {
    const p = await openPage(() => {
      localStorage.setItem('krr-sans-deplacements', '1');
      document.querySelectorAll('tr[id^="r-"]').forEach((r) => {
        if (!['r-head', 'r-entree', 'r-exterieur', 'r-fiche'].includes(r.id)) r.remove();
      });
    });
    assert.equal(await p.$$eval('.krr-moves', (bs) => bs.length), 1, 'bouton présent sans rien à replier');
    assert.equal(await p.$eval('.krr-vide', (n) => !n.hidden && n.textContent), 'Rien d\'autre que des changements de pièces sur cette page.');
    await p.click('.krr-moves');
    assert.equal(await p.$eval('.krr-vide', (n) => n.hidden), true);
    await p.close();
  });

  await test('hors de la page du rapport (pas d\'onglet « Rapport ») : aucun filtre', async () => {
    const p = await openPage(() => {
      localStorage.setItem('krr-seulement-moi', '1');
      localStorage.setItem('krr-sans-deplacements', '1');
      const tabs = document.getElementById('myTab');
      tabs.className = 'nav navbar-nav';
      tabs.querySelector('li:last-child').remove();
    });
    assert.equal(await p.$$eval('.krr-moi-tab, .krr-all-moi', (ns) => ns.length), 0);
    assert.equal(await p.evaluate(() => document.documentElement.classList.contains('krr-seulement-moi')), false);
    assert.equal(await hidden(p, 'r-arrivee'), false);
    assert.equal(await hidden(p, 'r-entree'), false);
    assert.equal(await p.$$eval('.krr-moves', (bs) => bs.length), 0);
    assert.equal(await p.$$eval('.krr-icone', (cs) => cs.length), 0, 'pas de colonne d\'icônes');
    assert.equal(await p.$$eval('tr[data-krr-moi], tr[data-krr-deplacement]', (rs) => rs.length), 0);
    assert.equal(await p.$$eval('#r-tournee .krr-btn', (bs) => bs.length), 2, 'le repli fonctionne toujours');
    assert.equal(await p.evaluate(() => localStorage.getItem('krr-seulement-moi')), '1', 'choix conservé pour le rapport');
    await p.evaluate(() => {
      localStorage.setItem('krr-seulement-moi', '0');
      localStorage.setItem('krr-sans-deplacements', '0');
    });
    await p.close();
  });

  // Page Combats : mêmes onglets, Combats actif, lien Rapport vers une autre page
  const combatsPage = (onlyMe) => openPage((flag) => {
    localStorage.setItem('krr-seulement-moi', flag);
    const [rapport, combats] = document.querySelectorAll('#myTab > li');
    rapport.classList.remove('active');
    rapport.querySelector('a').setAttribute('href', '/report?vue=rapport');
    combats.classList.add('active');
  }, onlyMe);

  await test('page Combats : onglet « Seulement moi » présent, mais aucun filtre', async () => {
    const p = await combatsPage('1');
    assert.deepEqual(await p.$$eval('ul.nav-tabs > li', (lis) => lis.map((li) => li.textContent.trim())),
      ['Rapport', 'Seulement moi', 'Combats']);
    assert.deepEqual(await p.$$eval('ul.nav-tabs > li', (lis) => lis.map((li) => li.classList.contains('active'))),
      [false, false, true]);
    assert.equal(await p.$eval('.krr-moi-tab a', (a) => a.href), new URL('/report?vue=rapport', url).href);
    assert.equal(await p.evaluate(() => document.documentElement.classList.contains('krr-seulement-moi')), false);
    assert.equal(await hidden(p, 'r-arrivee'), false);
    assert.equal(await p.$$eval('.krr-moves, tr[data-krr-moi]', (ns) => ns.length), 0);
    await p.close();
  });

  await test('page Combats : « Seulement moi » ouvre le rapport filtré, « Rapport » le rapport complet', async () => {
    const p = await combatsPage('0');
    await Promise.all([p.waitForURL(/vue=rapport/), p.click('.krr-moi-tab a')]);
    assert.equal(await p.evaluate(() => localStorage.getItem('krr-seulement-moi')), '1');
    await p.addScriptTag({ path: SCRIPT });
    assert.equal(await hidden(p, 'r-arrivee'), true, 'arrivé sur le rapport, filtre actif');
    await p.close();

    const q = await combatsPage('1');
    await Promise.all([q.waitForURL(/vue=rapport/), q.click('ul.nav-tabs > li:first-child a')]);
    assert.equal(await q.evaluate(() => localStorage.getItem('krr-seulement-moi')), '0');
    await q.close();
  });

  await test('onglet « Rapport » inactif sans onglet Combats actif : pas d\'onglet ajouté', async () => {
    const p = await openPage(() => {
      document.querySelector('#myTab > li').classList.remove('active');
      const autre = document.createElement('li');
      autre.className = 'active';
      autre.innerHTML = '<a href="#autre">Autre</a>';
      document.getElementById('myTab').append(autre);
    });
    assert.equal(await p.$$eval('.krr-moi-tab', (ns) => ns.length), 0);
    await p.close();
  });

  // Nom de l'icône : classe Font Awesome sans « fa fa- », ou clé du SVG dessiné par le script
  const icons = (pg) => pg.$$eval('tr[data-krr-moi]', (rs) => Object.fromEntries(rs.map((r) => {
    const c = r.querySelector(':scope > .krr-icone');
    return [r.id, c ? c.dataset.krrIcone || '' : ''];
  })));

  await test('icônes : une colonne entre la date et l\'action, en-tête compris', async () => {
    assert.deepEqual(await page.$$eval('#r-head > *', (cs) => cs.map((c) => c.tagName + (c.className ? '.' + c.className : ''))),
      ['TH.krr-col-heure', 'TH.krr-pct', 'TH.krr-icone', 'TH']);
    assert.deepEqual(await page.$$eval('#r-tournee > td', (cs) => cs.map((c) => c.className)), ['krr-date', 'krr-pct', 'krr-icone', '']);
    assert.equal(await page.$eval('#r-tournee .krr-icone', (c) => c.title), 'Tournée');
  });

  await test('icônes : type d\'action des lignes du rapport', async () => {
    const got = await icons(page);
    const expected = {
      'r-tournee': 'chopes', 'r-arrivee': '', 'r-repas': 'utensils', 'r-fouille': 'search', 'r-cri': '',
      'r-kramail': '', 'r-clic': 'chopes', 'r-vote': 'vote-yea', 'r-spectacle': 'theater-masks', 'r-prose': '',
      'r-lien': '', 'r-discours': 'comment', 'r-attaque': 'fist-raised', 'r-tempete': '',
      'r-piece': 'comment', 'r-imbrique': 'comment', 'r-oeuvre': 'palette', 'r-dormir': 'bed', 'r-public': 'theater-masks',
      'r-homonyme': '', 'r-courte': 'shopping-basket', 'r-perso-image': 'star', 'r-perso-lien': 'star', 'r-entree': 'door-open', 'r-exterieur': 'door-open',
      'r-batiment-sortie': 'building', 'r-batiment-entree': 'building', 'r-ville': 'map-signs', 'r-province': 'map-signs',
      'r-groupe-entree': 'door-open', 'r-groupe-batiment': 'building', 'r-autre-entree': 'door-open',
    };
    for (const [id, icon] of Object.entries(expected)) assert.equal(got[id], icon, id);
  });

  await test('icônes : autres types d\'action', async () => {
    const cases = [
      ['Hector Lune a serré la main de Lina Cœurdor (dans la même pièce que vous).', 'handshake'],
      ['Lina Cœurdor a chuchoté à Hector Lune (dans la même pièce que vous) :« Psst ! »', 'comment'],
      ['Un ivrogne vous répond « Hector Lune se trouve dans ce bâtiment. »', 'search-location'],
      ['Vous avez parlé à tous ceux présents sans réussir à masquer votre identité :« Miaou ! »', 'comment'],
      ['Vous avez fait un bisou à tous ceux présents.', 'levres'],
      ['Zoé Martel a effectué une action roleplay avec Hector Lune (dans la même pièce que vous) :« *salue* »', 'dice-d20'],
      ['Hector Lune a entraîné dans la débauche les occupants du commerce.', 'raisin'],
      ['Vous avez épié la chambre du bâtiment Hôtel « Le Gros Pain ».', 'eye'],
      ['Vous n\'avez pas réussi à épier la chambre du bâtiment Hôtel « Le Gros Pain ».', 'eye'],
      ['Vous avez engagé 1 Carrosse.', 'user-plus'],
      ['Vous avez fabriqué 1 Tableau.', 'hammer'],
      ['Le Ministre de l\'Économie Igor de Valbrume a versé 500 Co au Ministère de l\'Information.', 'coins'],
      ['Vous avez prêté allégeance envers Le Roi du Royaume de Valmont Hector Lune.', 'crown'],
      ['Le Roi du Royaume de Valmont Hector Lune a décidé de vous nommer au poste de Ministre de la Recherche.', 'id-badge'],
      ['Vous avez fait réparer l\'unique hôpital endommagé dans l\'empire.', 'tools'],
      ['Vous avez consommé 1 Chambre au prix de 17 Co (-3 Co d\'impôts sur la vente).', 'concierge-bell'],
      ['Vous avez loué une chambre à l\'auberge.', 'concierge-bell'],
      ['Vous avez consommé 1 Implant - Baratin au prix de 500 Co.', 'puce'],
      ['Vous avez porté plainte contre Hector Lune.', 'balance-scale'],
      ['Vous avez dépecé 1 Mouton.', 'peau'],
      ['Vous avez semé une fausse piste dans le bâtiment Hôtel « Chez Zoé ».', 'eye-slash'],
      ['Vous avez détourné de l\'argent de votre budget', 'mask'],
      ['Vous n\'avez pas réussi à détourner de l\'argent. Vous êtes à présent recherché par la police pour vol.', 'gyrophare'],
      ['Vous avez détourné la conversation.', ''],
      ['Vous avez arraché un arbre en [5,10].', 'souche-hache'],
      ['Vous avez planté un arbre en [5,10].', 'souche-hache'],
      ['Vous n\'avez pas réussi à arracher un arbre en [5,10]. Vous êtes à présent recherchée par la police du Paradigme Vert pour ce délit politique.', 'gyrophare'],
      ['Vous avez volé 3 Co à Hector Lune. Vous êtes à présent recherché par la police.', 'gyrophare'],
      ['Vous avez tenté d\'aider la recherche de votre pays mais vos efforts n\'ont rien donné.', 'dna'],
      ['Vous avez frappé à la porte du bâtiment Campus Universitaire « Centre du Val » depuis l\'intérieur : « En avant ! »', 'porte-coups'],
      ['Hector Lune frappe à la porte du bâtiment.', 'porte-coups'],
      ['Vous avez frappé Hector Lune.', 'fist-raised'],
      ['Vous avez entamé un duel contre Hector Lune.', 'fist-raised'],
      ['Vous avez produit 1 Stage - Pouvoir Hasard.', 'chalkboard-teacher'],
      ['Vous avez consommé 1 Stage - Pouvoir Hasard.', 'graduation-cap'],
      ['Vous avez produit 6 Briques et vous avez touché 27 Co (et payé 3 Co d\'impôts).', 'cogs'],
      ['Vous avez vendu 6 Briques au prix de 570 Co.', 'cash-register'],
      ['Vous avez acheté 6 Briques au prix de 570 Co (-3 Co d\'impôts sur la vente).', 'shopping-basket'],
      ['Vous avez donné de l\'entrain au travail dans le bâtiment Carrière', 'tambour'],
      ['Vous n\'avez pas réussi à donner de l\'entrain au travail dans le bâtiment Carrière', 'tambour'],
      ['Vous avez tenté d\'aider la recherche de votre pays mais vos efforts n\'ont rien donné.', 'dna'],
      ['Vous avez fait progresser la science de l\'Empire Mauve (+1 à la technologie n°1) et vous avez touché 10 MØ.', 'dna'],
      ['Une explosion nucléaire se produit dans la ville Bourg-Lune et vous subissez des radiations !', 'champignon-atomique'],
      ['Vous vous êtes fait greffer un Implant - Foi.', 'puce'],
      ['Vous avez consommé 2 Salades au prix de 6 Co.', 'shopping-basket'],
      ['Vous êtes désormais caché.', 'eye-slash'],
      ['Gaspard Tournesol s\'est caché avec son groupe', 'eye-slash'],
      ['Vous n\'avez pas réussi à vous cacher.', 'eye-slash'],
      ['Vous avez fouillé la pièce et il vous semble qu\'il n\'y a personne caché.', 'search'],
      ['Gaspard Tournesol a gagné le combat !', 'trophy'],
      ['Hector Lune a perdu le combat.', 'fist-raised'],
      ['Vous n\'avez pas réussi à voler 1 Textile dans le stock du bâtiment Vendeur de Tissu. Vous êtes à présent '
        + 'recherché par la police pour ce délit. Vous avez quitté votre cachette.', 'gyrophare'],
      ['Vous avez volé 20 Co à Hector Lune.', 'mask'],
      ['Vous avez donné un spectacle distrayant. Vous avez gagné 151 Co.', 'theater-masks'],
      ['Vous avez donné 2 Pains à Lina Cœurdor.', 'gift'],
      ['Le Père Noël est passé ! Vous découvrez un paquet cadeau dans votre matériel...', 'gift'],
      ['Vous découvrez 2 paquets cadeaux dans votre matériel.', 'gift'],
      ['Vous avez donné 10 Briques (le magasin a payé 90 Co d\'impôts sur le don).', 'dolly'],
      ['Hector Lune a donné 10 Briques (90 Co d\'impôts sur le don).', 'dolly'],
      ['Vous avez prié votre divinité.', 'praying-hands'],
      ['Vous avez soigné Hector Lune (+2 PV).', 'medkit'],
      ['Vous avez entarté Hector Lune.', 'tarte'],
      ['Vous avez regardé le Tableau « Le Poids des Jours ». Cela vous remonte le moral.', 'palette'],
      ['Vous avez regardé le Tableau « Le Poids des Jours ». Cela ne vous procure aucune joie supplémentaire.', 'palette'],
      ['Vous avez regardé Artefact Installable « Le Retour du Roi - Audio ». Cela vous remonte le moral !', 'palette'],
      ['Vous avez consommé 1 Billet de Musée au prix de 50 Co. Vous pouvez désormais admirer les œuvres d\'art exposées dans le musée.', 'palette'],
      ['Vous avez regardé Hector Lune.', ''],
      ['Vous n\'avez pas réussi à entarter Hector Lune.', 'tarte'],
      ['Hector Lune a tenté de vous entarter.', 'tarte'],
      ['Vous avez ligoté Hector Lune.', 'link'],
      ['Vous vous êtes rendu à la police :', 'menottes'],
      ['Un groupe de policiers, qui se trouvait à proximité, tente d\'arrêter votre groupe car vous êtes recherché.',
        'user-shield'],
      ['Vous avez fait courir une rumeur parmi les habitants de la province :', 'broadcast-tower'],
      ['Vous avez ramassé 50 PO.', 'upload'],
      ['Vous avez déposé 3 Pierres.', 'download'],
      ['Vous avez convaincu Hector Lune de vous payer 1 Repas de Luxe au prix de 40 Co (-2 Co d\'impôts sur la vente). '
        + 'C\'était nourrissant.', 'utensils'],
      ['Lina Cœurdor vous a prodigué des soins.', 'medkit'],
      ['Vous venez de vous chuchoter .', 'comment'],
      ['Vous vous saluez vous-même .', 'hand-paper'],
      ['Gaspard Tournesol s\'est incliné devant Lina Cœurdor (dans la même pièce que vous) :', 'reverence'],
      ['Vous avez emporté l\'adhésion populaire en faveur du statut Ambiance de Fête qui affecte le bâtiment '
        + 'Hôtel « Le Lit Douillet » :', 'users'],
      ['Vous avez modifié les articles du bâtiment Bar « Le Tonneau ».', 'tags'],
      ['Une ambiance hostile règne dans la chambre du bâtiment Villa « Les Glycines ».', 'angry'],
      ['Vous avez changé la serrure du bâtiment Bijouterie « Les Trois Perles ». Vous détenez désormais la seule clef du bâtiment.', 'key'],
      ['Vous avez modifié votre statut.', 'edit'],
      ['Vous n\'avez pas réussi à lancer le sort Hoquet contre Hector Lune. La bouletitude revient vers vous.', 'magic'],
      ['Une pluie de pierres s\'abat sur la ville.', 'house-damage'],
      ['Un tremblement de terre a endommagé le bâtiment.', 'house-damage'],
      ['Une secousse sismique frappe la ville Bourg-Lune et abîme votre bâtiment Maisonnette « Chez Zoé ».', 'house-damage'],
      ['Une secousse sismique frappe la ville Bourg-Lune et vous tombez dans une crevasse !', 'house-damage'],
      ['La Bourgmestre Zoé Martel a imposé une taxe sur les taxes qui vous a coûté 3 ¢¢.', 'sac-pourcent'],
      ['Une enclume vous est tombée sur la tête. Vous êtes grièvement blessé.', 'weight-hanging'],
      ['Vous avez été grièvement blessé par une enclume tombée du ciel.', 'weight-hanging'],
      ['Hector Lune vous a attaqué. Une enclume tombe à côté de vous.', 'fist-raised'],
      // Lot 1.6.9 : formulations supposées, sauf celles relevées dans un vrai rapport (noms inventés)
      ['Vous vous êtes entraîné en Baratin.', 'dumbbell'],
      ['Vous avez bu 1 Café au prix de 8 Co (-1 Co d\'impôts sur la vente). C\'était délicieux et remonte le moral.', 'mug-hot'],
      ['Vous avez bu 1 Jus de Fruit au prix de 8 Co.', 'verre'],
      ['Vous avez bu 1 Liqueur de Banane Bananie au prix de 30 Co.', 'verre'],
      ['Vous avez bu 1 Thé au prix de 8 Co.', 'sachet-the'],
      ['Vous avez bu 1 Thé du Grand Jardin Irendol au prix de 8 Co.', 'sachet-the'],
      ['Vous avez bu 1 Bière au prix de 8 Co.', 'beer'],
      ['Vous avez bu 1 Pourprovilloise Slavonie au prix de 20 Co.', 'beer'],
      ['Vous avez bu 1 Vin Pourpre Slavonie au prix de 20 Co.', 'wine-glass-alt'],
      ['Vous avez bu 1 Pikron Bananie au prix de 20 Co.', 'wine-glass-alt'],
      ['Vous avez bu 1 Rhum Crab Key au prix de 30 Co.', 'tonneau'],
      ['Vous avez bu 1 Vodka Kraland au prix de 30 Co.', 'bouteille'],
      ['Vous avez bu 1 Potion de Soins.', 'fiole'],
      ['Vous avez acheté 1 Potion de Soins au prix de 50 Co.', 'shopping-basket'],
      ['Vous avez utilisé Téléphone Portable. Vous avez téléphoné sans révéler votre nom à Hector Lune :', 'appel-passe'],
      ['Hector Lune vous a téléphoné :', 'appel-recu'],
      ['Vous avez personnalisé 1 Vêtement Chic « Habit de Pépin » :', 'star'],
      ['Vous avez dépersonnalisé 1 Vêtement Chic.', 'etoile-barree'],
      ['Vous avez lancé un dé devant tous ceux présents en masquant votre identité (le résultat est 3).', 'dice-three'],
      ['Vous avez lancé un dé devant tous ceux présents (le résultat est 6).', 'dice-six'],
      ['Vous avez lancé un dé devant tous ceux présents.', 'dice-d6'],
      ['Vous avez ouvert 1 Colis.', 'box-open'],
      ['Vous avez fermé la pièce.', 'lock'],
      ['Vous avez ouvert la pièce.', 'lock-open'],
      ['Vous avez fermé le bureau.', 'lock'],
      ['Vous avez ouvert le bureau.', 'lock-open'],
      ['Vous avez fermé le commerce.', 'lock'],
      ['Vous avez ouvert la chambre.', 'lock-open'],
      ['Vous avez réussi à pêcher 4 Poissons.', 'fish'],
      ['Vous n\'avez pas réussi à pêcher.', 'fish'],
      ['Vous avez pêché 2 Poissons.', 'fish'],
      ['Hector Lune a dressé votre horoscope :', 'boule-cristal'],
      ['Hector Lune a tenté de dresser votre horoscope, mais sans succès :', 'boule-cristal'],
      ['Vous avez dressé l\'horoscope de Lina Cœurdor.', 'boule-cristal'],
      ['Igor de Valbrume a accepté votre candidature d\'adhésion à l\'organisation Les Trois Lanternes.', 'sitemap'],
      ['Igor de Valbrume a refusé votre candidature d\'adhésion à l\'organisation Les Trois Lanternes.', 'sitemap'],
      ['Vous avez quitté l\'organisation Les Trois Lanternes.', 'sitemap'],
      ['Zoé Martel quitte le groupe de Hector Lune (sur votre ordre).', 'user-friends'],
      ['Vous avez ouvert le coffre-fort.', 'coffre-fort'],
      ['Vous avez ouvert 1 Colis.', 'box-open'],
      ['Vous vous êtes barricadé.', 'door-closed'],
      ['Vous vous êtes délié.', 'unlink'],
      ['Vous avez mis 1 Livre dans votre Sac.', 'sac-a-dos'],
      ['Vous avez mis 1 Lanterne de Cuivre dans Valise.', 'suitcase'],
      ['Vous avez retiré 1 Lanterne de Cuivre de Valise.', 'suitcase'],
      ['Vous avez retiré 1 Livre de votre Sac.', 'sac-a-dos'],
      ['Vous avez utilisé le pouvoir Téléportation. Vous vous téléportez dans la province Val-Mauve.', 'magic'],
      ['Hector Lune a utilisé le pouvoir Téléportation.', 'magic'],
      ['Vous avez retiré 200 Co de la Banque.', ''],
      ['Vous avez retiré 1 Grille.', 'screwdriver'],
      ['Vous avez placé le message suivant en page d\'accueil :', 'newspaper'],
      ['Vous avez gagné 675 Co à la loterie.', 'loterie'],
      ['Vous avez acheté 1 Billet de Loterie au prix de 10 Co (-1 Co d\'impôts sur la vente).', 'loterie'],
      ['Vous avez acheté 5 Briques au prix de 250 Co (-50 Co d\'impôts sur la vente).', 'shopping-basket'],
      ['Vous avez décrété ce jour deuil national [PM -3] :', 'ribbon'],
      ['Vous avez organisé au cimetière une cérémonie d\'hommage à Igor de Valbrume :', 'pierre-tombale'],
      ['Vous avez fureté à travers les rayons couverts de livres et de documents poussiéreux. Vous n\'avez rien trouvé.', 'book-open'],
      ['Vous êtes entré dans le bâtiment Cimetière.', 'building'],
      ['Vous avez pris la décision d\'appliquer une prime de 0 Co à l\'immigration.', 'id-card'],
      ['Vous avez construit 5 Briques sans réclamer de salaire. Le bâtiment a progressé d\'un niveau de construction.', 'mur-briques'],
      ['Vous avez construit 5 Métaux et vous avez touché 50 Co (et payé 0 Co d\'impôts).', 'mur-briques'],
      ['Gaspard Tournesol a construit 5 Verres sans réclamer de salaire (votre commerce a cependant dû verser 0 Co d\'impôts).', 'mur-briques'],
      ['Gaspard Tournesol a construit 10 Planches et touché 100 Co.', 'mur-briques'],
      ['Vous avez installé 1 Grille dans le bâtiment Hôtel « Le Lapin Doré ».', 'screwdriver'],
      ['La Commissaire du Bonheur Lina Cœurdor vous a accordé la récompense Ruban de Val-Mauve :', 'medal'],
      ['Un ivrogne vous répond « Hector Lune se trouve dans la ville Bourg-Lune (Milieu). »', 'search-location'],
      ['Un ivrogne vous répond « Hector Lune ne se trouve pas dans cette province. »', 'search-location'],
      ['Personne ne semble avoir des renseignements.', 'search-location'],
      ['Hector Lune vous a répondu : « Volontiers. »', 'comment'],
      ['Vous avez ouvert le coffre-fort.', 'coffre-fort'],
      ['Vous avez fermé le coffre-fort.', 'coffre-fort'],
      ['Vous avez retiré 1 Code Juridique, 1 Oreiller, 1 Épée Longue, 1 Lanterne de Cuivre de Coffre-Fort.', 'coffre-fort'],
      ['Vous avez mis 1 Oreiller dans Coffre-Fort.', 'coffre-fort'],
      ['Vous avez désigné Hector Lune à la vindicte populaire.', 'vindicte'],
      ['Vous avez désigné Hector Lune à la vindicte populaire, afin que la foule le lapide.', 'caillou'],
      ['Vous avez fait lapider Hector Lune.', 'caillou'],
      ['Hector Lune vous a lancé un caillou.', 'caillou'],
      ['Vous avez acheté 1 Caillou au prix de 2 Co.', 'shopping-basket'],
      ['Zoé Martel vous a montré 1 Lettre « Plan du Moulin », 1 Lettre « Carnet de Pépin » :', 'hand-holding'],
      ['Gaspard Tournesol n\'a pas réussi à vous diagnostiquer .', 'medkit'],
      ['Vous avez sorti votre Épée de son fourreau.', 'epee'],
      ['Vous avez installé 1 Alarme dans le bâtiment.', 'screwdriver'],
      ['Vous avez produit 10 Bières.', 'cogs'],
      ['Vous avez voyagé en train jusqu\'à Bourg-Neuf.', 'train'],
      ['Vous avez voyagé en bateau jusqu\'à Bourg-Neuf.', 'ship'],
      ['Vous avez voyagé en avion jusqu\'à Bourg-Neuf.', 'plane'],
      ['Vous avez voyagé jusqu\'à Bourg-Neuf.', ''],
      ['Vous avez acheté 1 Voyage en Train (distance 1) au prix de 50 MØ. Vous êtes arrivé dans la ville Bourg-Neuf.', 'train'],
      ['Vous avez acheté 1 Voyage en Bateau (distance 2) au prix de 80 MØ.', 'ship'],
      ['Vous avez acheté 1 Voyage en Avion (distance 3) au prix de 120 MØ.', 'plane'],
      ['Vous avez produit 2 Voyages en Train et vous avez touché 50 MØ (et payé 0 MØ d\'impôts).', 'cogs'],
      ['Vous avez dressé votre tente.', 'campground'],
      ['Vous avez rejoint le groupe de Hector Lune.', 'user-friends'],
      ['Vous avez fait une déclaration aux habitants de la ville.', 'bullhorn'],
      ['Vous avez bafouillé un discours ridicule concernant le Roi Hector Lune au nom de l\'organisation Empire Mauve.', 'bullhorn'],
      ['Vous avez organisé une fête dans la ville.', 'glass-cheers'],
      ['Vous avez épousé Hector Lune.', 'bague'],
      ['Vous avez recyclé 1 Radio.', 'recycle'],
      ['Vous avez jeté 5 Viandes aux monstres.', 'drumstick-bite'],
      ['Vous vous êtes rendu à la mairie.', ''],
      ['Lina Cœurdor a fait quelque chose d\'inédit.', ''],
      // Un nom propre ne décide pas de l'icône, sauf s'il n'y a rien d'autre
      ['Hector Police vous a salué.', 'hand-paper'],
      ['La Milice du Port a dit : « Halte ! »', 'comment'],
      ['Rose Combat a acheté 1 Pain.', 'shopping-basket'],
      // Tournures vues dans un vrai rapport
      ['Vous avez dégusté 1 Repas de Luxe au prix de 40 Co (-2 Co d\'impôts sur la vente). C\'était nourrissant.', 'utensils'],
      ['Hector Lune a trouvé 1 Pain (-2 Co d\'impôts sur la vente).', ''],
      ['Vous avez pris 1 Verre (le magasin paie 38 Co d\'impôts sur la vente).', 'dolly'],
      ['Vous avez prélevé 4000 Co dans la caisse du bâtiment.', 'coins'],
      ['Votre Perception se développe.', 'chart-line'],
      ['Un incendie ravage la ville Bourg-Lune mais l\'extincteur du bâtiment vous sauve des flammes.', 'fire'],
      ['Zoé Martel a tenté sans succès de vous convertir au culte de la Lune :', 'praying-hands'],
      ['Zoé Martel a entamé une discussion théologique avec vous.', 'praying-hands'],
      ['[HRP] Zoé Martel vous a converti au culte de la Lune.', 'praying-hands'],
      ['Vous avez progressé dans votre politique : Démagogue niveau 1.', 'chart-line'],
      ['Vous avez réinitialisé votre politique.', 'undo'],
      ['Hector Lune a transformé Hôtel « Chez Zoé » en dispensaire médical (pour 24 heures), soignant les occupants :', 'medkit'],
      ['Zoé Martel vous a convaincu de lui payer 1 Vin au prix de 20 MØ.', 'wine-glass-alt'],
      ['Vous avez convaincu Zoé Martel de vous payer 1 Repas de Luxe au prix de 40 Co (-2 Co d\'impôts sur la vente).', 'utensils'],
    ];
    const p = await openPage((texts) => {
      const model = document.getElementById('r-courte');
      texts.forEach((text, n) => {
        const row = model.cloneNode(true);
        row.id = 'r-cas-' + n;
        row.lastElementChild.textContent = text;
        model.before(row);
      });
    }, cases.map(([text]) => text));
    const got = await icons(p);
    cases.forEach(([text, icon], n) => assert.equal(got['r-cas-' + n], icon, text));
    await p.close();
  });

  await test('jouer : l\'icône suit l\'objet, cheval à bascule pour les autres jouets', async () => {
    const cases = [
      ['Vous avez joué avec votre Guitare.', 'guitar'],
      ['Vous avez joué avec votre Guitare « Ours en peluche de Zoé ».', 'guitar'],
      ['Vous avez joué avec votre Ukulele.', 'guitar'],
      ['Vous avez joué avec votre Tambour.', 'tambour'],
      ['Vous avez joué avec votre Harmonica.', 'music'],
      ['Vous avez joué avec votre Ocarina.', 'music'],
      ['Vous avez joué avec votre Jeu de Cartes.', 'cartes'],
      ['Vous avez joué avec votre Collection de Cartes Bishônens.', 'cartes'],
      ['Vous avez joué avec votre Ours en Peluche.', 'nounours'],
      ['Vous avez joué avec votre Karash en Peluche.', 'nounours'],
      ['Vous avez joué avec votre Bouby.', 'nounours'],
      ['Vous avez joué avec votre Mini-Lexpagette Articulée.', 'jambes'],
      ['Vous avez joué avec votre Petite Voiture.', 'car-side'],
      ['Hector Lune a joué avec sa Petite Voiture.', 'car-side'],
      ['Vous avez joué avec votre Petit Poney.', 'horse'],
      ['Vous avez joué avec votre Canard en Plastique.', 'canard'],
      ['Vous avez joué avec votre Boule à Neige de Tokyo-3.', 'snowflake'],
      ['Vous avez joué avec votre Cube Capsien.', 'cube'],
      ['Vous avez joué avec votre Bille de Verre.', 'bille'],
      ['Vous avez joué avec votre Bûcher portatif.', 'bucher'],
      ['Vous avez joué avec votre Norgakra en Plastique.', 'cheval-bascule'],
      ['Vous avez joué avec votre Tchou Râleur.', 'cheval-bascule'],
      ['Vous avez joué avec votre Boîte Kra20Kra.', 'cheval-bascule'],
      ['Vous avez joué avec votre Banane Sauteuse.', 'cheval-bascule'],
      ['Vous avez joué un mauvais tour à Pépin Lefort.', ''],
    ];
    const p = await openPage((texts) => {
      const model = document.getElementById('r-courte');
      texts.forEach((text, n) => {
        const row = model.cloneNode(true);
        row.id = 'r-jeu-' + n;
        row.lastElementChild.textContent = text;
        model.before(row);
      });
    }, cases.map(([text]) => text));
    const got = await icons(p);
    cases.forEach(([text, icon], n) => assert.equal(got['r-jeu-' + n], icon, text));
    const svg = await p.$eval('#r-jeu-20 .krr-icone > svg', (s) => s.getAttribute('class'));
    assert.equal(svg, 'krr-svg');
    await p.close();
  });

  await test('prérogatives, recours à un employé, changement de groupe', async () => {
    const cases = [
      ['Vous avez accepté Gaspard Tournesol au sein du Royaume de Ruthvénie (taxe de 50 Co) :', 'id-card'],
      ['Vous avez refusé Gaspard Tournesol au sein du Royaume de Ruthvénie.', 'id-card'],
      ['Vous avez rejeté la demande de naturalisation de Zoé Martel.', 'id-card'],
      ['Vous avez infligé une amende de 100 Co à Pépin Lefort.', 'balance-scale'],
      ['Vous avez condamné Pépin Lefort à 3 jours de prison.', 'balance-scale'],
      ['Vous avez torturé Pépin Lefort.', 'balance-scale'],
      ['Vous avez accordé une remise de peine à Pépin Lefort.', 'balance-scale'],
      ['Vous avez payé une amende de 100 Co.', 'balance-scale'],
      ['Vous avez fixé la taxe foncière à 5 %.', 'sac-pourcent'],
      ['Vous avez modifié le taux d\'imposition de la province.', 'sac-pourcent'],
      ['Vous avez lancé un contrôle fiscal contre Hector Lune.', 'sac-pourcent'],
      ['Vous avez accordé une subvention de 500 Co à la province.', 'money-bill-wave'],
      ['Vous avez modifié le budget des ministères.', 'money-bill-wave'],
      ['Vous avez versé une subvention de 500 Co au Ministère de la Guerre.', 'money-bill-wave'],
      ['Vous avez proposé la paix à l\'Empire Brun.', 'flag'],
      ['Vous avez envoyé un tribut de 1000 Co à l\'Empire Brun.', 'flag'],
      ['Vous avez versé un tribut de 1000 Co à l\'Empire Brun.', 'flag'],
      ['Vous avez versé 100 Co à Lina Cœurdor.', 'coins'],
      ['Vous avez extrait 10 Pierres (et payé 50 Co d\'impôts).', 'pioche'],
      ['Vous avez extrait 1 Or.', 'pioche'],
      ['Vous avez extrait 1 Plante Magique (et payé 5 Co d\'impôts).', 'pousse'],
      ['Vous avez extrait 3 Légumes.', 'pousse'],
      ['Vous avez extrait 2 Céréales.', 'pousse'],
      ['Vous avez extrait 6 Bois (et payé 3 Co d\'impôts).', 'buche'],
      ['Vous avez extrait 1 Pétrole (et payé 5 Co d\'impôts).', 'baril'],
      ['Vous avez élevé 1 Mouton (et payé 5 Co d\'impôts).', 'paw'],
      ['Vous avez élevé 2 Poules.', 'paw'],
      ['Vous avez relâché 1 Pépin le Bélier qui est désormais sauvage.', 'user-minus'],
      ['Vous avez été relâché.', ''],
      ['Vous avez converti 1 Or en 80 Co (et payé 20 Co d\'impôts sur la conversion).', 'coins'],
      ['Vous avez extrait 2 Ors que vous avez converti en 160 Co (et payé 40 Co d\'impôts sur la conversion).', 'coins'],
      ['Vous avez converti 1 Or en 80 Co.', 'coins'],
      ['Vous avez extrait 2 Ors que vous avez converti en 160 Co.', 'coins'],
      ['Vous avez modifié la description du commerce.', 'edit'],
      ['Vous avez lancé un missile sur la ville de Port-Lune.', 'fighter-jet'],
      ['Vous avez organisé un défilé militaire.', 'fighter-jet'],
      ['Vous avez remis la Médaille du Mérite à Lina Cœurdor.', 'medal'],
      ['Lina Cœurdor vous a remis la Croix de Guerre.', 'medal'],
      ['Vous avez décrété le couvre-feu dans la ville.', 'shield-alt'],
      ['Vous avez perquisitionné la maison de Pépin Lefort.', 'shield-alt'],
      ['Vous avez dressé une contravention à Pépin Lefort.', 'shield-alt'],
      ['Vous avez autorisé les duels :', 'shield-alt'],
      ['Vous avez interdit les duels :', 'shield-alt'],
      ['Vous avez interdit la chasse :', 'shield-alt'],
      ['Vous avez autorisé la possibilité de nourrir les monstres :', 'shield-alt'],
      ['Vous avez chassé 1 Sanglier.', 'crosshairs'],
      ['Vous avez convoqué des élections.', 'vote-yea'],
      ['Vous avez désigné Hector Lune comme successeur.', 'vote-yea'],
      ['Vous avez diffusé une émission de propagande.', 'bullhorn'],
      ['Vous avez recouru à Femme de chambre, ce qui vous offre certains bénéfices :', 'personne-monte'],
      ['Vous avez recouru aux services de Zoé Martel.', 'personne-monte'],
      ['Zoé Martel quitte le groupe de Hector Lune (sur votre ordre).', 'user-friends'],
      ['Zoé Martel rejoint le groupe de Hector Lune.', 'user-friends'],
      ['Vous avez quitté le groupe de Hector Lune.', 'user-friends'],
      ['Vous avez écouté une émission de Radio K.R.A.', ''],
      ['Vous avez à peine dormi.', 'bed'],
    ];
    const p = await openPage((texts) => {
      const model = document.getElementById('r-courte');
      texts.forEach((text, n) => {
        const row = model.cloneNode(true);
        row.id = 'r-prerog-' + n;
        row.lastElementChild.textContent = text;
        model.before(row);
      });
    }, cases.map(([text]) => text));
    const got = await icons(p);
    cases.forEach(([text, icon], n) => assert.equal(got['r-prerog-' + n], icon, text));
    await p.close();
  });

  await test('icônes : SVG en ligne à la couleur du texte, masque propre à chaque icône', async () => {
    const p = await openPage(() => {
      const model = document.getElementById('r-courte');
      ['Hector Lune s\'est incliné devant Lina Cœurdor.', 'Lina Cœurdor s\'est inclinée devant Hector Lune.'].forEach((text, n) => {
        const row = model.cloneNode(true);
        row.id = 'r-svg-' + n;
        row.lastElementChild.textContent = text;
        model.before(row);
      });
    });
    const svgs = await p.$$eval('#r-svg-0 .krr-icone > svg, #r-svg-1 .krr-icone > svg', (ss) => ss.map((s) => ({
      ns: s.namespaceURI, fill: s.getAttribute('fill'), hidden: s.getAttribute('aria-hidden'),
      mask: s.querySelector('mask').id, uses: s.querySelector('[mask]').getAttribute('mask'),
      width: s.getBoundingClientRect().width,
    })));
    assert.equal(svgs.length, 2);
    for (const s of svgs) {
      assert.equal(s.ns, 'http://www.w3.org/2000/svg');
      assert.equal(s.fill, 'currentColor');
      assert.equal(s.hidden, 'true');
      assert.equal(s.uses, `url(#${s.mask})`);
      assert.ok(s.width > 0, 'affichée');
    }
    assert.notEqual(svgs[0].mask, svgs[1].mask);
    assert.equal(await p.$$eval('#r-dormir .krr-icone > i.fa.fa-bed', (n) => n.length), 1, 'Font Awesome inchangé');
    await p.close();
  });

  await test('icônes : 30 % plus grandes qu\'en 1.6.9 (Font Awesome 117 %, SVG 130 % du texte)', async () => {
    const ratio = (sel) => page.$eval(sel, (n) => parseFloat(getComputedStyle(n).fontSize)
      / parseFloat(getComputedStyle(n.closest('.krr-icone')).fontSize));
    assert.equal((await ratio('#r-dormir .krr-icone > .fa')).toFixed(2), '1.17');
    assert.equal((await ratio('#r-tournee .krr-icone > .krr-svg')).toFixed(2), '1.30');
  });

  await test('icônes : ligne ajoutée ou modifiée après coup, icône mise à jour', async () => {
    const p = await openPage();
    await p.evaluate(() => {
      const row = document.getElementById('r-vote').cloneNode(true);
      row.id = 'r-copie';
      row.lastElementChild.textContent = 'Pépin Lefort a dormi.';
      document.getElementById('r-vote').after(row);
    });
    await p.waitForFunction(() => !!document.querySelector('#r-copie .krr-icone .fa-bed'));
    assert.equal(await p.$$eval('#r-copie > .krr-icone', (cs) => cs.length), 1, 'une seule case');
    await p.$eval('#r-copie td:last-child', (td) => { td.textContent = 'Pépin Lefort a mangé un Ragoût.'; });
    await p.waitForFunction(() => !!document.querySelector('#r-copie .krr-icone .fa-utensils'));
    await p.close();
  });

  // Lignes de plusieurs jours, ajoutées à la fin du rapport de test
  const layoutRows = () => {
    const table = document.getElementById('r-tournee').closest('table');
    const pct = '<span data-toggle="tooltip" class="text-primary"><i class="fas fa-percentage"></i></span>';
    [
      ['m-extrait', '09/12 (22:13)', 'Vous avez extrait 10 Pierres (et payé 50 Co d\'impôts).'],
      ['m-arrivee', '09/12 (22:13)', 'Vous êtes entré dans le bâtiment Petite Briqueterie « Brique à brique ».'],
      ['m-depart', '09/12 (22:13)', 'Vous êtes sorti du bâtiment Carrière « Le Caillou Mauve ».'],
      ['m-echec', '09/12 (22:12) ' + pct, 'Vous n\'avez pas réussi à donner de l\'entrain au travail dans le bâtiment Carrière « Le Caillou Mauve ».'],
      ['m-arrivee2', '09/12 (22:05)', 'Vous êtes entré dans le bâtiment Hôtel de Ville.'],
      ['m-depart2', '09/12 (21:50)', 'Vous êtes sorti du bâtiment Hôtel « Le Lapin Doré ».'],
      ['m-veille', '08/12 (23:40)', 'Vous avez dormi.'],
      ['m-bureau', '07/12 (10:00)', 'Vous êtes entré dans le bureau.'],
    ].forEach(([id, date, text]) => {
      const tr = document.createElement('tr');
      tr.id = id;
      tr.innerHTML = '<td>' + date + '</td><td></td>';
      tr.cells[1].textContent = text;
      table.append(tr);
    });
  };
  const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const weekday = (day, month) => {
    const now = new Date();
    let d = new Date(now.getFullYear(), month - 1, day);
    if (d > new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2)) d = new Date(now.getFullYear() - 1, month - 1, day);
    return DAY_NAMES[d.getDay()];
  };

  await test('jour en en-tête, heure seule dans la colonne', async () => {
    const p = await openPage(layoutRows);
    assert.deepEqual(await p.$$eval('tr.krr-jour', (hs) => hs.map((h) => h.textContent)),
      [[10, 12], [9, 12], [8, 12], [7, 12]].map(([d, m]) => weekday(d, m) + ' ' + String(d).padStart(2, '0') + '/' + m));
    assert.equal(await p.$eval('#r-tournee', (r) => r.previousElementSibling.className), 'krr-jour');
    assert.equal(await p.$eval('#m-extrait', (r) => r.previousElementSibling.dataset.krrJour), '09/12');
    assert.equal(await p.$eval('tr.krr-jour td', (td) => td.colSpan), 4);
    // Bande grise opaque, distincte du fond de la page
    const fond = await p.$eval('tr.krr-jour td', (td) => getComputedStyle(td).backgroundColor);
    assert.match(fond, /^rgb\(\d+, \d+, \d+\)$/);
    assert.notEqual(fond, await p.evaluate(() => getComputedStyle(document.body).backgroundColor));
    // Collée en haut de l'écran pendant qu'on fait défiler sa journée
    await p.setViewportSize({ width: 900, height: 200 });
    await p.evaluate(() => {
      const r = document.getElementById('m-arrivee2');
      window.scrollTo(0, r.getBoundingClientRect().top + window.scrollY - 60);
    });
    const haut = await p.$eval('tr.krr-jour[data-krr-jour="09/12"] > td', (td) => td.getBoundingClientRect().top);
    assert.ok(Math.abs(haut) < 1, 'en-tête du 09/12 à ' + haut + 'px du haut');
    assert.equal(await p.$eval('#r-head th', (th) => th.textContent), 'Heure');
    // Seule l'heure se voit, le texte de la cellule ne change pas
    assert.equal(await p.$eval('#r-tournee td', (td) => td.innerText.trim()), '18:27');
    assert.equal(await p.$eval('#r-tournee td', (td) => td.textContent.trim()), '10/12 (18:27)');
    // Heure en retrait quand elle répète celle du dessus
    const muted = (id) => p.$eval('#' + id + ' .krr-heure', (s) => s.classList.contains('krr-meme'));
    assert.equal(await muted('r-entree'), false);
    assert.equal(await muted('r-exterieur'), true);
    assert.equal(await muted('r-batiment-sortie'), false);
    await p.close();
  });

  await test('colonne Heure à la largeur de l\'heure, même si la page en impose une autre', async () => {
    const p = await openPage(() => { document.querySelector('#r-head th').style.width = '160px'; });
    const width = await p.$eval('#r-head th', (th) => th.getBoundingClientRect().width);
    const time = await p.$eval('#r-dormir .krr-heure', (s) => s.getBoundingClientRect().width);
    assert.ok(width < time + 20, `colonne de ${width}px pour une heure de ${time}px`);
    assert.ok(await p.$eval('#r-head th', (th) => th.classList.contains('krr-col-heure')));
    await p.close();
  });

  await test('impôts en retrait, % rouge si le jet a échoué, vert sinon', async () => {
    const p = await openPage(layoutRows);
    assert.deepEqual(await p.$$eval('#m-extrait .krr-fisc', (ss) => ss.map((s) => s.textContent)), ['(et payé 50 Co d\'impôts)']);
    assert.equal(await p.$$eval('#r-courte .krr-fisc', (ss) => ss.length), 0, 'parenthèse sans impôts');
    assert.equal(await p.$eval('#m-echec .fa-percentage', (i) => getComputedStyle(i).color), 'rgb(217, 83, 79)');
    assert.equal(await p.$eval('#r-oeuvre .fa-percentage', (i) => i.parentElement.classList.contains('krr-echec')), false);
    // Réussie : vert pastel foncé
    assert.equal(await p.$eval('#r-oeuvre .fa-percentage', (i) => getComputedStyle(i).color), 'rgb(95, 158, 110)');
    // Le jet de l'infobulle prime sur la formulation (jet ≤ chance : réussi)
    await p.evaluate(() => {
      const table = document.getElementById('r-tournee').closest('table');
      for (const [id, attrs, text] of [
        ['m-jet-ok', 'title="13/38%"', 'Vous n\'avez pas réussi à donner de l\'entrain au travail.'],
        ['m-jet-pile', 'title="38/38%"', 'Vous avez soigné Hector Lune.'],
        ['m-jet-rate', 'title="" data-original-title="84/75%"', 'Vous avez soigné Hector Lune.']]) {
        const tr = document.createElement('tr');
        tr.id = id;
        tr.innerHTML = '<td>09/12 (08:00) <span data-toggle="tooltip" class="text-primary" ' + attrs
          + '><i class="fas fa-percentage"></i></span></td><td></td>';
        tr.cells[1].textContent = text;
        table.append(tr);
      }
    });
    await p.waitForFunction(() => document.querySelector('#m-jet-rate .krr-pct .krr-echec'));
    const outcome = (id) => p.$eval('#' + id + ' .krr-pct > span', (s) => s.className.match(/krr-(echec|reussite)/)[1]);
    assert.equal(await outcome('m-jet-ok'), 'reussite');
    assert.equal(await outcome('m-jet-pile'), 'reussite');
    assert.equal(await outcome('m-jet-rate'), 'echec');
    // Le % dans sa colonne : tous alignés, quelle que soit la largeur de l'heure
    const center = (id) => p.$eval('#' + id + ' .fa-percentage', (i) => {
      const r = i.getBoundingClientRect();
      return r.left + r.width / 2;
    });
    assert.equal(await p.$eval('#m-echec .fa-percentage', (i) => i.closest('td').className), 'krr-pct');
    assert.ok(Math.abs(await center('m-echec') - await center('r-oeuvre')) < 0.5);
    // Lignes serrées
    assert.equal(await p.$eval('#r-vote td', (td) => getComputedStyle(td).paddingTop), '2px');
    // Un peu d'air entre l'heure et le %
    assert.ok(await p.$eval('#r-oeuvre', (r) => r.querySelector('.fa-percentage').getBoundingClientRect().left
      - r.querySelector('.krr-heure').getBoundingClientRect().right) >= 4);
    await p.close();
  });

  await test('trajet : sortie puis entrée dans un bâtiment à la même minute, une seule ligne', async () => {
    const p = await openPage(layoutRows);
    assert.equal(await p.$eval('#m-arrivee td:last-child', (td) => getComputedStyle(td, '::before').content),
      '"Carrière « Le Caillou Mauve » → Petite Briqueterie « Brique à brique »"');
    assert.equal(await isShown(p, '#m-depart'), false);
    assert.equal(await isShown(p, '#m-arrivee .krr-trajet-texte'), false);
    assert.equal(await p.$eval('#m-arrivee > .krr-icone', (td) => td.dataset.krrIcone + ' ' + td.title), 'route Trajet');
    assert.equal(await p.$eval('#m-arrivee td:last-child', (td) => td.title),
      'Vous êtes sorti du bâtiment Carrière « Le Caillou Mauve ».\nVous êtes entré dans le bâtiment Petite Briqueterie « Brique à brique ».');
    assert.equal(await p.$eval('#m-arrivee td:last-child', (td) => td.textContent),
      'Vous êtes entré dans le bâtiment Petite Briqueterie « Brique à brique ».');
    // Un quart d'heure d'écart, ou l'entrée avant la sortie : deux lignes
    for (const id of ['m-arrivee2', 'm-depart2', 'r-batiment-sortie', 'r-batiment-entree']) {
      assert.equal(await isShown(p, '#' + id), true, id);
      assert.equal(await p.$eval('#' + id + ' td:last-child', (td) => td.classList.contains('krr-trajet')), false, id);
      assert.equal(await p.$eval('#' + id + ' > .krr-icone', (td) => td.dataset.krrIcone), 'building', id);
    }
    // Ligne ajoutée après coup (page suivante) : le trajet se forme aussi
    await p.evaluate(() => {
      const table = document.getElementById('r-tournee').closest('table');
      for (const [id, date, text] of [['m-gare', '06/12 (10:01)', 'Vous êtes entrée dans le bâtiment Gare.'],
        ['m-biblio', '06/12 (10:00)', 'Vous êtes sortie du bâtiment Bibliothèque.']]) {
        const tr = document.createElement('tr');
        tr.id = id;
        tr.innerHTML = '<td>' + date + '</td><td></td>';
        tr.cells[1].textContent = text;
        table.append(tr);
      }
    });
    await p.waitForFunction(() => document.querySelector('#m-gare td:last-child').dataset.krrTrajet === 'Bibliothèque → Gare');
    assert.equal(await isShown(p, '#m-biblio'), false);
    assert.equal(await p.$eval('#m-gare > .krr-icone', (td) => td.dataset.krrIcone), 'route');
    assert.equal(await p.$$eval('tr.krr-jour', (hs) => hs.filter((h) => h.dataset.krrJour === '06/12').length), 1);
    await p.close();
  });

  await test('trajet à cheval sur minuit : fusionné aussi', async () => {
    const p = await openPage(() => {
      const add = (id, date, text) => document.getElementById('r-tournee').insertAdjacentHTML('beforebegin',
        '<tr id="' + id + '"><td>' + date + '</td><td>' + text + '</td></tr>');
      add('r-minuit-in', '11/12 (00:00)', 'Vous êtes entré dans le bâtiment Hôtel « B ».');
      add('r-minuit-out', '10/12 (23:59)', 'Vous êtes sorti du bâtiment Mairie.');
    });
    const got = await p.$eval('#r-minuit-in td:last-child', (td) => td.dataset.krrTrajet);
    await p.close();
    assert.equal(got, 'Mairie → Hôtel « B »');
  });

  await test('filtres : un jour entièrement masqué perd son en-tête', async () => {
    const p = await openPage(layoutRows);
    const header = (key) => p.$eval(`tr.krr-jour[data-krr-jour="${key}"]`, (h) => getComputedStyle(h).display !== 'none');
    assert.equal(await header('07/12'), true);
    await p.click('.krr-moves');
    assert.equal(await header('07/12'), false, 'que des changements de pièces');
    assert.equal(await header('08/12'), true);
    // La ligne du dessus est masquée : l'heure n'est plus en retrait
    assert.equal(await p.$eval('#r-batiment-sortie .krr-heure', (s) => s.classList.contains('krr-meme')), false);
    await p.click('.krr-moves');
    assert.equal(await header('07/12'), true);
    await p.close();
  });

  await test('autre tableau « table-condensed » sans date « jj/mm (hh:mm) » : intact', async () => {
    assert.equal(await page.$eval('#r-fiche', (r) => r.cells[1].innerHTML), 'Points de vie<br>stables');
    assert.equal(await page.$eval('#r-fiche', (r) => r.dataset.krr || r.dataset.krrMoi || ''), '');
  });

  await test('export JSON : toutes les pages, découpées comme à l\'affichage, page intacte', async () => {
    pagesAsked.length = 0;
    // Avec des lignes masquées : l'export les garde
    const hidden = () => page.$$eval('tr[data-krr-moi]', (rows) => rows.filter((r) => getComputedStyle(r).display === 'none').length);
    const toggled = !(await hidden());
    if (toggled) await page.click('.krr-moves');
    assert.ok((await hidden()) > 0);
    const rowsBefore = await page.$$eval('tr', (rows) => rows.length);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.krr-global .krr-export')]);
    if (toggled) await page.click('.krr-moves');
    assert.match(dl.suggestedFilename(), /^rapport-kraland-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert.equal(data.format, 'kraland-rapport/1');
    assert.equal(data.personnage, 'Gaspard Tournesol');
    assert.equal(data.complet, true);
    assert.match(data.exporte, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    // Page affichée (lignes masquées comprises, trajets non fusionnés), puis la page 2.
    // Le personnage vient du menu (« gaspard-tournesol-2 ») ; la page 3, identique à la 2, arrête l'export.
    // Aucune image des pages lues n'est téléchargée
    assert.deepEqual(pagesAsked, ['/report/gaspard-tournesol-2/2', '/report/gaspard-tournesol-2/3']);
    const shown = await page.$$eval('tr[data-krr-moi]', (rows) => rows.length);
    assert.equal(data.entrees.length, shown + 3);
    assert.deepEqual(data.pages, [
      { page: 1, adresse: '/report', lignes: shown },
      { page: 2, adresse: '/report/gaspard-tournesol-2/2', statut: 200, lignes: 3 },
      { page: 3, adresse: '/report/gaspard-tournesol-2/3', statut: 200, lignes: 3, fin: 'identique à la précédente' },
    ]);
    const [nuit, dodo, regarde] = data.entrees.slice(shown);
    assert.equal(regarde.texte, '« Regarde ! » :)');
    assert.match(nuit.date, /^\d{4}-12-09T23:50$/);
    assert.equal(nuit.texte, '« Bonne nuit ! »');
    assert.deepEqual(dodo.details, ['[PV] +2']);
    const by = (start) => data.entrees.find((e) => e.action.startsWith(start));
    assert.deepEqual(by('Vous avez achevé l\'œuvre'), {
      date: by('Vous avez achevé l\'œuvre').date,
      type: 'Œuvre',
      action: 'Vous avez achevé l\'œuvre Sculpture « Le Penseur » (la qualité baisse de 1%).',
      texte: null,
      details: ['[PM] -10'],
      jet: { tirage: 62, chance: 75, reussi: true },
      moi: true,
    });
    assert.match(by('Vous avez achevé l\'œuvre').date, /^\d{4}-12-10T17:12$/);
    const tournee = by('Barnabé le Repenti a payé une tournée générale');
    assert.equal(tournee.type, 'Tournée');
    assert.ok(tournee.texte.startsWith('« Je salue toutes les personnes présentes'));
    assert.ok(tournee.texte.includes('!\n\nC\'est réellement un plaisir'));
    assert.equal(tournee.details.length, 8);
    assert.equal(tournee.details[3], 'Hector Lune : C\'était mauvais au point de rendre malade.');
    assert.equal(by('Kramail de Zoé Martel').texte, 'Coucou, on se voit à l\'auberge ?');
    // Les listes de noms restent dans l'action, sans « (10 noms) »
    const spectacle = by('Vous avez donné un spectacle distrayant');
    assert.ok(spectacle.action.includes('applaudi (Léa Rousseau, Hugo Martin, Zoé Martel'));
    assert.ok(!spectacle.action.includes('noms)'));
    assert.deepEqual(by('Ophélie Durand est arrivée'), {
      date: by('Ophélie Durand est arrivée').date, type: null, action: 'Ophélie Durand est arrivée dans la zone.',
      texte: null, details: [], jet: null, moi: false,
    });
    assert.equal(by('Igor de Valbrume vous a attaqué').moi, true);
    assert.ok(by('Vous êtes sorti du bâtiment Hôtel'));
    assert.ok(by('Vous êtes entré dans le bâtiment Restaurant'));
    // La page affichée n'a pas bougé
    assert.equal(await page.$$eval('tr', (rows) => rows.length), rowsBefore);
    assert.equal(await page.$eval('.krr-export', (b) => b.innerHTML + (b.disabled ? ' (inactif)' : '')),
      '<i class="fa fa-file-download" aria-hidden="true"></i>');
  });

  await test('export JSON : une page de connexion arrête l\'export, le fichier et le bouton le disent', async () => {
    await page.$eval('select[name="top"]', (s) => { s.selectedOptions[0].value = 'sans-rapport-1'; });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.krr-global .krr-export')]);
    await page.$eval('select[name="top"]', (s) => { s.selectedOptions[0].value = 'gaspard-tournesol-2'; });
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert.deepEqual(data.pages[1], {
      page: 2, adresse: '/report/sans-rapport-1/2', statut: 200, lignes: 0,
      titre: 'Connexion', tableaux: 0, rangees: 0, fin: 'ce n\'est pas une page du rapport (session expirée ?)',
    });
    assert.equal(data.complet, false);
    const button = await page.$eval('.krr-export', (b) => [b.textContent.trim(), b.title, b.disabled]);
    assert.equal(button[0], 'Incomplet');
    assert.match(button[1], /page 2 .*session expirée/);
    assert.equal(button[2], false);
    assert.equal(data.pages.length, 2);
    assert.equal(data.entrees.length, data.pages[0].lignes);
  });

  await test('export JSON : personnage lu dans les liens de pagination, pas dans un lien isolé', async () => {
    await page.evaluate(() => {
      const nav = document.createElement('ul');
      nav.id = 'pagination-test';
      nav.innerHTML = '<li><a href="/report/autre-perso-9/4">autre</a></li>'
        + '<li><a href="/report/hector-lune-7/2">2</a></li><li><a href="/report/hector-lune-7/3">3</a></li>'
        + '<li><a href="/report/hector-lune-7/2">»</a></li>';
      document.querySelector('table.table-condensed').after(nav);
    });
    pagesAsked.length = 0;
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.krr-global .krr-export')]);
    await page.evaluate(() => document.getElementById('pagination-test').remove());
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert.deepEqual(pagesAsked, ['/report/hector-lune-7/2', '/report/hector-lune-7/3']);
    assert.equal(data.pages[2].fin, 'identique à la précédente');
  });

  await test('export JSON depuis la page 2 : la page 1 d\'abord, arrêt sur la page 3 introuvable', async () => {
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => errors.push(e));
    await p2.goto(url.replace(/\/report$/, '/report/sur-page-2-5/2'));
    await p2.evaluate(() => {
      const link = document.createElement('a');
      link.href = '/report/sur-page-2-5/1';
      link.textContent = '1';
      document.body.appendChild(link);
    });
    await p2.addScriptTag({ path: SCRIPT });
    pagesAsked.length = 0;
    const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('.krr-global .krr-export')]);
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    const shown = await p2.$$eval('tr[data-krr-moi]', (rows) => rows.length);
    await p2.close();
    assert.deepEqual(pagesAsked, ['/report/sur-page-2-5/1', '/report/sur-page-2-5/3']);
    assert.deepEqual(data.pages, [
      { page: 1, adresse: '/report/sur-page-2-5/1', statut: 200, lignes: 3 },
      { page: 2, adresse: '/report/sur-page-2-5/2', lignes: shown },
      { page: 3, adresse: '/report/sur-page-2-5/3', statut: 404, lignes: 0, fin: 'aucune ligne' },
    ]);
    assert.equal(data.entrees.length, 3 + shown);
    assert.equal(data.entrees[0].texte, '« Bonne nuit ! »');
  });

  await test('export JSON : coupure réseau en route, les pages déjà lues sont gardées', async () => {
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => errors.push(e));
    await p2.route('**/report/gaspard-tournesol-2/3', (r) => r.abort());
    await p2.goto(url);
    await p2.addScriptTag({ path: SCRIPT });
    const [dl] = await Promise.all([p2.waitForEvent('download', { timeout: 8000 }), p2.click('.krr-global .krr-export')])
      .finally(() => p2.unrouteAll());
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    const button = await p2.$eval('.krr-export', (b) => b.textContent.trim());
    await p2.close();
    assert.equal(data.complet, false);
    assert.equal(data.pages.length, 3);
    assert.equal(data.entrees.length, data.pages[0].lignes + 3);
    assert.equal(button, 'Incomplet');
  });

  await test('export JSON depuis la page 2 sans lien vers la 1 : jamais les lignes d\'un autre personnage', async () => {
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => errors.push(e));
    const send = (body) => (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body });
    await p2.route('**/report/sur-page-2-5', send(PAGE_2));
    await p2.goto(url.replace(/\/report$/, '/report/sur-page-2-5/2'));
    await p2.addScriptTag({ path: SCRIPT });
    const run = async () => {
      const [dl] = await Promise.all([p2.waitForEvent('download', { timeout: 8000 }), p2.click('.krr-global .krr-export')]);
      return JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    };
    const data = await run();
    assert.equal(data.pages[0].adresse, '/report/sur-page-2-5');
    assert.equal(data.complet, true);
    // Si le site répond quand même avec un autre personnage, ses lignes n'entrent pas dans le fichier
    await p2.route('**/report/sur-page-2-5/3', send(PAGE_2.replace('<body>',
      '<body><select name="top"><option value="ophelie-durand-1" selected>Ophélie Durand</option></select>')));
    const mixed = await run();
    await p2.close();
    assert.equal(mixed.complet, false);
    assert.equal(mixed.pages[2].fin, 'rapport d\'un autre personnage');
    assert.equal(mixed.entrees.length, data.entrees.length);
  });

  await test('export JSON : <base> vers un autre hôte, et pages déjà affichées par le défilement infini', async () => {
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => errors.push(e));
    await p2.goto(url);
    // La page 2 a été ajoutée au tableau affiché
    await p2.evaluate((html) => {
      document.head.insertAdjacentHTML('afterbegin', '<base href="http://autre-hote.invalid/">');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      document.querySelector('table.table-condensed tbody').append(...[...doc.querySelectorAll('tr')].slice(1));
    }, PAGE_2);
    await p2.addScriptTag({ path: SCRIPT });
    const [dl] = await Promise.all([p2.waitForEvent('download', { timeout: 8000 }), p2.click('.krr-global .krr-export')]);
    const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    await p2.close();
    assert.equal(data.complet, true);
    assert.equal(data.pages.length, 3);
    assert.equal(data.entrees.filter((e) => e.texte === '« Bonne nuit ! »').length, 1);
    assert.equal(data.entrees.length, data.pages[0].lignes);
  });

  await test('une ligne qui échoue garde son contenu et ne bloque pas les autres', async () => {
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => errors.push(e));
    await p2.goto(url);
    const content = (id) => p2.$eval('#' + id, (r) => r.cells[r.cells.length - 1].innerHTML);
    const before = await content('r-dormir');
    // Panne simulée pendant le découpage, une fois le bilan chiffré déjà retiré de la ligne
    await p2.evaluate(() => {
      const orig = Range.prototype.extractContents;
      Range.prototype.extractContents = function () {
        if (this.commonAncestorContainer.parentElement.closest('#r-dormir')) throw new Error('panne simulée');
        return orig.call(this);
      };
    });
    await p2.addScriptTag({ path: SCRIPT });
    const after = await content('r-dormir');
    const next = await p2.$$('#r-public .krr-btn');
    await p2.click('#r-tournee .krr-btn[data-krr-kind="text"]');
    const open = await p2.$eval('#r-tournee .krr-text', (n) => getComputedStyle(n).display !== 'none');
    const bar = await p2.$$('.krr-global .krr-export');
    await p2.close();
    assert.equal(after, before);
    assert.equal(next.length, 1);
    assert.equal(open, true);
    assert.equal(bar.length, 1);
  });

  await test('lignes colorées par le site : « Anim » pour les bleues, les autres éclaircies en thème sombre seulement', async () => {
    const colors = async (text) => {
      const p2 = await openPage((color) => {
        document.head.insertAdjacentHTML('beforeend', '<style>body { color: ' + color + '; } .blue { color: #0000A0; } .red { color: #A00000; } .green { color: #008000; }</style>');
        ['r-dormir', 'r-public', 'r-tournee'].forEach((id, n) => { document.getElementById(id).className = ['blue', 'green', 'red'][n]; });
      }, text);
      const out = await p2.$$eval('#r-dormir, #r-public, #r-tournee', (rows) => rows.map((r) => {
        const label = getComputedStyle(r.lastElementChild, '::before');
        return [r.className, getComputedStyle(r).color, label.content === 'none' ? '' : label.content + label.backgroundColor + label.color].join(' ').trim();
      }).sort());
      await p2.close();
      return out;
    };
    const anim = '"Anim"rgb(0, 0, 160)rgb(255, 255, 255)';
    assert.deepEqual(await colors('#c8c8c8'), [`blue rgb(200, 200, 200) ${anim}`, 'green rgb(111, 207, 111)', 'red rgb(240, 123, 118)']);
    assert.deepEqual(await colors('#333'), [`blue rgb(51, 51, 51) ${anim}`, 'green rgb(0, 128, 0)', 'red rgb(160, 0, 0)']);
  });

  await test('étiquette « Anim » : actions de [HRP] Shinji, pas celles qui le citent ni celles des autres', async () => {
    const cases = [
      ['[HRP] Shinji vous a converti au culte de la Lune.', true],
      ['[HRP] Shinji a dit : « Bonjour »', true],
      ['[HRP] Shinjiro a quitté votre organisation.', false],
      ['[HRP] Zoé Martel a quitté votre organisation.', false],
      ['Vous avez salué [HRP] Shinji.', false],
      ['Shinji vous a salué.', false],
    ];
    const p2 = await openPage((texts) => {
      const model = document.getElementById('r-courte');
      texts.forEach((text, n) => {
        const row = model.cloneNode(true);
        row.id = 'r-anim-' + n;
        row.cells[row.cells.length - 1].textContent = text;
        model.after(row);
      });
    }, cases.map(([text]) => text));
    const out = await p2.evaluate((n) => Array.from({ length: n }, (_, i) => getComputedStyle(document.getElementById('r-anim-' + i).lastElementChild, '::before').content !== 'none'), cases.length);
    await p2.close();
    assert.deepEqual(out, cases.map(([, expected]) => expected));
  });

  await test('barre du haut sur une seule ligne, même à 600 px de large', async () => {
    const size = page.viewportSize();
    await page.setViewportSize({ width: 600, height: size.height });
    const tops = await page.$$eval('.krr-global button', (bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
    await page.setViewportSize(size);
    assert.equal(tops.length, 4);
    assert.equal(new Set(tops).size, 1, 'boutons sur plusieurs lignes : ' + tops.join(', '));
  });

  await test('ancienne copie « Kraland Confort » encore installée : un clic ouvre, le suivant referme', async () => {
    const source = require('fs').readFileSync(SCRIPT, 'utf8');
    // L'ancienne copie ne se sait pas en double, et écoute les clics sur le document
    const old = source.replace('if (alreadyRunning()) return;', '').replace("document.documentElement.dataset.krrActif = '1';", '').replace("window.addEventListener('click', onClick", "document.addEventListener('click', onClick");
    assert.ok(!/if \(alreadyRunning|krrActif = |window\.addEventListener\('click'/.test(old));
    for (const copies of [[source, old], [old, source], [source, source]]) {
      const p2 = await browser.newPage();
      await p2.goto(page.url());
      await p2.evaluate(() => localStorage.clear());
      for (const content of copies) await p2.addScriptTag({ content });
      const btn = p2.locator('#r-tournee .krr-btn[data-krr-kind="text"]');
      const seen = [await btn.count()];
      for (let i = 0; i < 2; i++) {
        await btn.click();
        seen.push(await btn.getAttribute('aria-expanded'));
      }
      await p2.close();
      assert.deepEqual(seen, [1, 'true', 'false']);
    }
  });

  await test('options : icônes coupées, le rapport reste replié ; rapport coupé, la page du site est intacte', async () => {
    const look = async (off) => {
      const p2 = await browser.newPage(); // stockage à part
      await p2.goto(page.url());
      await p2.evaluate((keys) => localStorage.setItem('krr-options-coupees', JSON.stringify(keys)), off);
      const before = await p2.evaluate(() => document.body.innerHTML);
      const image = (await p2.screenshot({ fullPage: true })).toString('base64');
      await p2.addScriptTag({ path: SCRIPT });
      const result = await p2.evaluate((html) => ({
        boutons: !!document.querySelector('.krr-btn'),
        icones: [...document.querySelectorAll('.krr-icone')].some((i) => i.offsetWidth > 0),
        intacte: document.body.innerHTML === html,
      }), before);
      // L'image aussi : des styles peuvent changer la page sans toucher à son contenu
      result.intacte = result.intacte && (await p2.screenshot({ fullPage: true })).toString('base64') === image;
      await p2.close();
      return result;
    };
    assert.deepEqual(await look([]), { boutons: true, icones: true, intacte: false });
    assert.deepEqual(await look(['icones']), { boutons: true, icones: false, intacte: false });
    assert.deepEqual(await look(['rapport']), { boutons: false, icones: false, intacte: true });
  });

  await test('aucune erreur JavaScript', async () => {
    assert.deepEqual(errors.map(String), []);
  });

  if (process.env.SCREENSHOT) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.addScriptTag({ path: SCRIPT });
    await page.setViewportSize({ width: 1000, height: 420 });
    await page.screenshot({ path: process.env.SCREENSHOT + '-replie.png' });
    await page.click('#r-tournee .krr-btn[data-krr-kind="text"]');
    await page.click('#r-tournee .krr-btn[data-krr-kind="details"]');
    await page.setViewportSize({ width: 1000, height: 640 });
    await page.screenshot({ path: process.env.SCREENSHOT + '-deplie.png' });
  }

  await browser.close();
  server.close();

  for (const [status, name, err] of results) {
    console.log(`${status} - ${name}`);
    if (err) console.log('   ' + String(err.message).split('\n').join('\n   '));
  }
  const failed = results.filter((r) => r[0] !== 'ok').length;
  console.log(`\n${results.length - failed}/${results.length} réussis`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
