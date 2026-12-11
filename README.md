# kraland

Userscripts (Tampermonkey, Violentmonkey) pour [kraland.org](http://www.kraland.org).

## Rapport repliable

Fichier : [`rapport-repliable.user.js`](rapport-repliable.user.js)

Le script est actif sur tout `kraland.org`, mais n'agit que sur les tableaux du rapport d'évènements. Sur le rapport d'un personnage (`kraland.org/report`), chaque entrée n'affiche plus que sa date et l'action. Le reste se déplie à la demande :

- **▸ Texte** : ce que dit ou écrit le personnage, s'il y en a ;
- **▸ Détails (N)** : la liste à puces des effets (par exemple qui a apprécié la tournée), le bilan chiffré (`[PM] -10`, `[Co] 342 - 13 = 329`) et les longues listes de noms (par exemple les spectateurs d'un spectacle), avec le nombre d'éléments.

Les boutons reprennent le style des boutons du site et suivent donc le thème choisi. Si la page ne fournit pas ce style, ils prennent un style neutre.

L'onglet **Seulement moi**, ajouté entre « Rapport » et « Combats », ne garde que les entrées qui vous concernent : celles qui citent votre personnage dans l'action ou le texte, et celles écrites à la 2ᵉ personne (« vous », « votre », « vos ») ailleurs que dans une réplique. « (dans la même pièce que vous) » ne compte pas : cela dit seulement que vous étiez là. Quand vous n'apparaissez que dans les effets (la tournée d'un autre), l'entrée reste mais n'affiche que votre ligne d'effet et le bilan chiffré, sans les autres. Figurer dans une longue liste de noms (les spectateurs du spectacle d'un autre) ne suffit pas. Le nom du personnage est lu dans le menu déroulant au-dessus des onglets. L'onglet « Rapport » réaffiche tout ; le choix est mémorisé. Le filtre n'existe que sur la page qui porte ces onglets : ailleurs sur le site, rien n'est masqué.

Au-dessus du rapport, **Déplier tous les textes** et **Déplier tous les détails** ouvrent ou ferment tout d'un coup. Ce choix est mémorisé dans le navigateur et s'applique aux pages suivantes. Le script traite aussi les entrées ajoutées pendant le défilement, par exemple par le script Eleven.

### Installation

1. Installer [Tampermonkey](https://www.tampermonkey.net/) (ou Violentmonkey).
2. Ouvrir <https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js> : Tampermonkey propose d'installer le script et le mettra à jour tout seul.

À défaut, créer un nouveau script dans Tampermonkey et y coller le contenu du fichier.

### Découpage d'une entrée

Le script traite les lignes des tableaux `table.table-condensed` dont la première cellule commence par une date au format `10/12 (18:27)`. Dans la dernière cellule :

- les **listes à puces** (effets) et le **bilan chiffré** (`<div class="text-muted mini">`) vont dans Détails ;
- une **énumération entre parenthèses** d'au moins 6 éléments séparés par des virgules va aussi dans Détails, et l'action affiche à sa place leur nombre : « applaudi (147 noms) » ; les énumérations plus courtes, comme « (Jus de Fruit) », restent en place ;
- le **texte** commence au premier de ces repères, s'il reste une action avant : la réplique `: « …`, une citation (`blockquote`), ou un retour à la ligne ;
- tout ce qui précède reste visible, et les deux boutons se placent juste après.

Une entrée sans texte ni détails n'est pas modifiée.

Ces règles ont été écrites à partir de captures d'écran et d'une page du rapport ; tous les types d'évènements n'ont pas été vus. Si une entrée est mal découpée, copier son HTML (clic droit sur l'entrée → Inspecter → sur la ligne `<tr>` : Copy → Copy outerHTML) et ouvrir une issue avec.

### Tests

Les tests tournent sur une page reconstituée (`test/fixture-rapport.html` : structure relevée sur le site, noms et textes inventés) :

```bash
npm install
npx playwright install chromium
npm test
```
