# kraland

Userscripts (Tampermonkey, Violentmonkey) pour [kraland.org](http://www.kraland.org).

## Rapport repliable

Fichier : [`rapport-repliable.user.js`](rapport-repliable.user.js)

Sur le rapport d'évènements d'un personnage (`kraland.org/report`), chaque entrée n'affiche plus que sa date et l'action. Le reste se déplie à la demande :

- **▸ Texte** : ce que dit ou écrit le personnage, s'il y en a ;
- **▸ Effets (N)** : la liste à puces des effets (par exemple qui a apprécié la tournée), avec leur nombre.

Les boutons reprennent le style des boutons du site et suivent donc le thème choisi. Si la page ne fournit pas ce style, ils prennent un style neutre.

Au-dessus du rapport, **Déplier tous les textes** et **Déplier tous les effets** ouvrent ou ferment tout d'un coup. Ce choix est mémorisé dans le navigateur et s'applique aux pages suivantes. Le script traite aussi les entrées ajoutées pendant le défilement, par exemple par le script Eleven.

### Installation

1. Installer [Tampermonkey](https://www.tampermonkey.net/) (ou Violentmonkey).
2. Ouvrir <https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js> : Tampermonkey propose d'installer le script et le mettra à jour tout seul.

À défaut, créer un nouveau script dans Tampermonkey et y coller le contenu du fichier.

### Découpage d'une entrée

Le script traite les lignes du tableau du rapport (`table.table-condensed`, ou toutes les tables de la page s'il n'y en a aucune) dont la première cellule contient une date (`10/12 (18:27)`). Dans la dernière cellule :

- les **listes à puces** sont les effets ;
- le **texte** commence au premier de ces repères, s'il reste une action avant : la réplique `: « …`, une citation (`blockquote`), ou un retour à la ligne ;
- tout ce qui précède reste visible, et les deux boutons se placent juste après.

Une entrée sans texte ni effets n'est pas modifiée.

Ces règles ont été écrites à partir d'une capture d'écran, pas du HTML réel du site. Si une entrée est mal découpée, copier son HTML (clic droit sur l'entrée → Inspecter → sur la ligne `<tr>` : Copy → Copy outerHTML) et ouvrir une issue avec.

### Tests

Les tests tournent sur une page reconstituée (`test/fixture-rapport.html`, noms et textes inventés) :

```bash
npm install
npx playwright install chromium
npm test
```
