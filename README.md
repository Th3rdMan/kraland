# ✨ Kralifting

![Version](https://img.shields.io/badge/Version-1.36.0-blue)
![License](https://img.shields.io/badge/License-GPLv3-teal)
[![Installer depuis Greasy Fork](https://img.shields.io/badge/Install-Greasy%20Fork-670000.svg)](https://greasyfork.org/fr/scripts/610192-kraland-rapport-%C3%A9pur%C3%A9)
[![Installer depuis GitHub](https://img.shields.io/badge/Install-GitHub-red.svg)](https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js)  
[![Author: Th3rD](https://img.shields.io/badge/github-Th3rdMan-181717?logo=github)](https://github.com/Th3rdMan)

**Kralifting** donne un coup de neuf à [Kraland Interactif](http://www.kraland.org).

- 📜 **Rapport** : chaque entrée tient en une ligne. Le texte et les détails s’ouvrent d’un clic, et l’onglet **Seulement moi** ne garde que ce qui te concerne.
- 👥 **Groupes** : on voit tout de suite qui est joueur, PNJ ou employé, avec son empire, son poste et sa vie.
- 🧍 **Ton personnage** : carte redessinée, avec PV, PM, PP, faim et charge en barres.
- 🎒 **Matériel et commerces** : une ligne par objet, rangée et alignée.

Le script s’appelait « Kraland – Rapport épuré » jusqu’à la 1.10.1, puis « Kraland Confort » jusqu’à la 1.31.0.

---

## 🔍 Fonctionnalités

- ⚙️ **Options**  
  La roue dentée, en haut de la carte de ton personnage, ouvre la liste des fonctions à activer ou désactiver : carte redessinée, barres, joueurs présents, drapeaux, matériel, commerces, rapport… Tout est actif d’office. **Appliquer** enregistre tes choix et rouvre la page ; fermer la fenêtre ne change rien. Une fonction coupée rend l’affichage du site (les dédicaces disparaissent aussi du cadre des joueurs présents), et ne lit plus les pages dont elle seule avait besoin.

- 📝 **Texte repliable**  
  Ce que dit ou écrit le personnage passe derrière un bouton **bulle**.

- 📋 **Détails repliables**  
  Les effets (qui a apprécié la tournée), le bilan chiffré (`[PM] -10`, `[Co] 342 - 13 = 329`) et les longues listes de noms passent derrière un bouton **liste**, avec le nombre d’éléments.  
  Dans l’action, une liste de spectateurs devient « applaudi (147 noms) ».

- 🏷️ **Icône par type d’action**  
  Une colonne discrète, entre la date et l’action, affiche une icône : bulle pour dire ou chuchoter, poignée de main, chopes qui trinquent pour une tournée, verre adapté à la boisson, caisse enregistreuse pour une vente, pioche pour une extraction de matières premières (pousse pour les récoltes de la ferme, bûche pour le bois, baril pour le pétrole, pièces si l’or est converti), patte pour l’élevage d’un animal, diable chargé d’un carton pour un don au stock d’un bâtiment, paquet cadeau pour un don ou le passage du Père Noël, train, bateau ou avion pour un voyage, valise pour un objet mis dans une valise ou retiré, sac à dos pour un sac, coffre-fort pour l’ouvrir, le fermer ou y ranger un objet, main tendue pour un objet montré, loupe sur un repère pour une localisation à l’auberge, fourche et torche pour la vindicte populaire, visage en colère quand une ambiance hostile règne dans une pièce, caillou lancé pour une lapidation, porte qui résonne quand on y frappe, professeur au tableau et toque pour produire ou suivre un stage, sonnette de service pour une chambre à l’auberge, puce pour un implant, lit pour dormir, œil barré pour se cacher ou semer une fausse piste, masque pour un vol ou un détournement d’argent, trophée pour un combat gagné, tarte lancée pour un entartage, palette pour une œuvre d’art (la créer, la regarder, entrer au musée), baguette pour un sort ou un pouvoir, boule de cristal pour un horoscope, organigramme pour une organisation (candidature, départ), journal pour un message en page d’accueil, ruban pour un deuil national, pierre tombale pour une cérémonie d’hommage au cimetière, livre ouvert pour une recherche dans les rayons d’une bibliothèque, mur de briques pour une construction, billet et pièce pour la loterie (achat du billet, gain), tournevis pour un objet installé ou retiré (Téléportation…), bouclier pour la police, face du dé lancé, objet avec lequel tu as joué (guitare, nounours, cartes… cheval à bascule pour les autres jouets), étoile pour un objet personnalisé, téléphone pour un appel, personne qui monte pour le recours à un employé, balance pour une plainte, mégaphone pour un discours, champignon atomique pour une explosion nucléaire, ADN pour la recherche, flamme pour un incendie, courbe pour une compétence qui progresse, mains jointes pour une prière ou une discussion religieuse, tambour pour l’entrain au travail, peau tendue pour dépecer, hache dans la souche pour arracher ou planter un arbre, et pour les postes officiels : carte d’identité (naturalisation, prime à l’immigration), balance (justice), billet (finances publiques), sac avec % (impôts et taxes), drapeau (diplomatie), avion de chasse (militaire), médaille (décorations, récompenses), bouclier (ordre public, duels ou chasse autorisés ou interdits), urne (élections), mégaphone (propagande), porte pour un changement de pièce, cadenas fermé ou ouvert quand tu verrouilles ou rouvres une pièce (bureau, commerce, chambre), clé quand tu changes la serrure d’un bâtiment, panneau pour une ville ou une province… Dès qu’une action te fait rechercher par la police, c’est un gyrophare qui s’affiche, quelle que soit l’action. Survole l’icône pour voir son nom. Une action non reconnue n’a pas d’icône.  
  Les icônes viennent de Font Awesome, déjà chargé par le site. Quand il n’a pas la bonne, le script la dessine (révérence, grappe de la débauche, porte où l’on frappe, tarte lancée, fourche et torche de la vindicte) ou la reprend d’un jeu d’icônes libre (voir **Crédits des icônes** plus bas).

- 👤 **Onglet Seulement moi**  
  Ajouté entre « Rapport » et « Combats », avec son icône. Il garde les entrées qui citent ton personnage dans l’action ou le texte, et celles écrites à la 2ᵉ personne (« vous », « votre », « vos ») ailleurs que dans une réplique.  
  « (dans la même pièce que vous) » ne compte pas : ça dit seulement que tu étais là.  
  Si tu n’apparais que dans les effets (la tournée d’un autre), l’entrée reste mais n’affiche que ta ligne d’effet et le bilan.  
  Figurer dans une longue liste de noms (les spectateurs du spectacle d’un autre) ne suffit pas.  
  Le nom est lu dans le menu déroulant des personnages. « Rapport » réaffiche tout, et le choix est mémorisé.

- 📅 **Lecture par jour**  
  Le jour passe en en-tête (« Lundi 14/12 »), sur une bande grise qui reste en haut de l’écran tant que tu fais défiler sa journée, et chaque ligne, plus serrée, ne garde que l’heure, grisée quand elle répète celle du dessus. Les parenthèses d’impôts (« (et payé 50 Co d’impôts) ») sont en retrait, et le % de chance affiché par le site, aligné dans sa propre colonne, passe en rouge quand le jet a échoué, en vert quand il a réussi (survole-le pour voir le jet et la chance).

- 🧭 **Trajets en une ligne**  
  Quand tu sors d’un bâtiment et entres dans un autre à la même minute, les deux lignes n’en font plus qu’une : « Carrière « Le Caillou Mauve » → Petite Briqueterie », avec l’icône de la route. Le texte d’origine s’affiche au survol.

- 🚪 **Masquer les changements de pièces**  
  Un bouton cache les changements de pièces (« Vous êtes entré dans le bureau. », « Vous êtes allé à l’extérieur. »), les tiens et ceux du chef de ton groupe (« X, qui dirige votre groupe, est entrée dans le commerce. »), et affiche leur nombre.  
  Les entrées et sorties de bâtiment, de ville et de province restent affichées, comme toute ligne où il se passe autre chose. Le choix est mémorisé, et vaut aussi dans **Seulement moi**.

- ↕️ **Tout déplier, tout replier**  
  **Déplier les textes** et **Déplier les détails** ouvrent ou ferment tout d’un coup ; ils portent les mêmes icônes que les boutons de chaque entrée. Le choix est mémorisé pour les pages suivantes.

- 💾 **Export JSON**  
  Le bouton à l’icône de fichier, au bout de la barre du haut, télécharge tout le rapport dans un fichier JSON, y compris les lignes que les filtres masquent : date, type d’action, action, texte, détails, jet de % et si l’entrée te concerne (voir **Format de l’export** plus bas).  
  La page affichée est lue sur place, puis les autres pages du rapport sont chargées une à une, une par seconde, avec la progression sur le bouton (« 3/6 »). Le fichier reste sur ton ordinateur.  
  Si l’export s’arrête avant la fin (coupure réseau, session expirée…), les pages déjà lues sont quand même enregistrées et le bouton affiche **Incomplet** ; survole-le pour savoir pourquoi.

  Tous les boutons tiennent sur une ligne, même dans une fenêtre étroite.

- 🎨 **Thème du site**  
  Les boutons reprennent le style des boutons du site et suivent le thème choisi. À défaut, ils prennent un style neutre.  
  En thème sombre, les lignes que le site colore en vert ou rouge foncé sont éclaircies pour rester lisibles.

- 🔵 **Étiquette « Anim »**  
  Les interventions de l’Animation, que le site écrit en bleu foncé, reprennent la couleur normale du texte et sont signalées par une étiquette **Anim** du même bleu. Les actions de « [HRP] Shinji », membre de l’équipe, la reçoivent aussi.

- 🔄 **Défilement infini**  
  Les entrées ajoutées en cours de route (par exemple par le script Eleven) sont traitées aussi, filtre compris.

- 🏷️ **Étiquette « Employé »** (hors rapport)  
  Dans les cartes des groupes, l’étoile jaune ou rouge des employés devient une étiquette **Employé** de la même couleur, à la taille du bouton **PNJ**. L’étoile est seulement masquée, et les groupes rechargés sans changer de page sont retouchés aussi. Sur le matériel, la même étoile, jaune ou rouge, est redessinée dans un cadre de sa couleur.

- 🖼️ **Avatars des joueurs en 50 × 50** (hors rapport)  
  Dans les cartes des groupes, l’avatar des joueurs passe de 32 × 32 à 50 × 50, sans changer la hauteur de la carte. Les avatars, PNJ compris, sont centrés entre le bord de la carte et le nom. Les PNJ, les objets et les bâtiments restent en 32 × 32.

- 🪪 **Type des PNJ en toutes lettres** (hors rapport)  
  Dans les groupes, un PNJ renommé garde son type en petit et abrégé après son nom : « Serveuse [Paysanne Eff.] ». Il passe sous le nom, en entier : **[Paysanne Effarouchée]**, comme la fonction d’un Carrosse. Les noms complets viennent du bestiaire du site ; un type que le script ne connaît pas reste abrégé.

- 🏳️ **Drapeau en fond de carte** (hors rapport)  
  Dans les groupes, la carte d’un joueur reprend en fond, très estompé, le drapeau de son empire. Les cartes des PNJ ne changent pas.

- 🏅 **Poste des joueurs** (hors rapport)  
  Dans les groupes, l’icône du poste actuel d’un joueur s’affiche à gauche de son drapeau, à la même taille, avec la barre de vie dessous sur toute la largeur : chef du gouvernement, ministre, directeur des Services Secrets, général, ambassadeur, chef de province ou de ville, capitaine, intendant, procureur, juge, sergent, commissaire… Le titre est au survol. Le poste vient de la liste des citoyens de son empire, et non du texte sous le nom, que chacun écrit comme il veut. Sur la carte de ton personnage, l’icône de ton poste remplace le petit drapeau, déjà montré par la bannière.

- 👥 **Joueurs présents** (hors rapport)  
  En haut du Plateau, dès que 5 joueurs sont là, un cadre montre leurs avatars, soulignés de la couleur de leur empire, et compte joueurs et PNJ. Au survol : le nom et le poste. Un clic fait défiler la page jusqu’à la carte du joueur, qui s’éclaire un instant ; il ne fait rien d’autre. Le cadre se replie comme ceux des groupes, et le choix est mémorisé.

- 🎴 **Carte de personnage** (hors rapport)  
  Sur les pages « Jouer », la carte de ton personnage est redessinée : le drapeau de ton empire, en entier, en bannière, puis l’avatar en entier (100 pixels de large), le nom, la fonction en entier, l’argent et les icônes de classes ; les caractéristiques en une bande ; les actions en boutons de même taille. Ce sont toujours les boutons du site, avec leurs clics et leurs infobulles. Sur la page Employés, où le site affiche « Employés » à la place de ton nom, le script remet le nom du personnage en cours, quel qu’il soit, en le lisant sur la page Bâtiments.

- 🧩 **Icônes de vocation** (hors rapport)  
  Les 96 vocations (carrières, types, politique, combat, pouvoirs) ont chacune une icône au trait, dans un même style et à la couleur du texte, à la place des images du site : sur la carte de ton personnage, où elles occupent toute la largeur, et dans les pages des règles. Sur la carte, six segments sous chaque icône montrent ton niveau, de 1 à 6. L’image d’origine est masquée, pas supprimée. Une vocation inconnue du script garde la sienne.

- 🧭 **Menu « Jouer » en boutons** (hors rapport)  
  Sur les pages « Jouer », les pages Plateau, Matériel, Personnage, Bâtiments et Employés passent en boutons sous la carte de ton personnage, sauf celle où tu es déjà. Sur tout le site (forum, règles… compris), « Jouer » n’a plus de menu déroulant : un clic mène droit au Plateau. Quand tu fermes la carte, les boutons passent à la verticale, sous un bouton « Fiche » qui la rouvre (à la place des trois traits du site).

- 🎒 **Page Matériel** (hors rapport)  
  Chaque colonne devient une seule carte, avec un objet par ligne : l’image dans un petit cadre sans fond, le nom, puis la charge. Le cadre d’un objet personnalisé prend la couleur de son étoile. Ce qu’un autre script ajoute à un objet (le contenu d’un véhicule, par exemple) s’affiche dessous, sur toute la largeur. L’inventaire tient ainsi sur bien moins de hauteur, sans rien masquer ; l’ordre des objets, les clics et le repli des catégories restent ceux du site. Ta charge totale s’affiche en barre, comme les PV : verte jusqu’à 60 %, orange jusqu’à 90 %, rouge au-delà ; en surcharge, le chiffre passe en rouge aussi.

- 🏨 **Nom du bâtiment en entier** (hors rapport)  
  Le cadre du bâtiment où tu es porte son type en titre (« Hôtel »), et dessous son nom seul, en entier même quand le site le coupe.

- 🔒 **Installations en images** (hors rapport)  
  Les installations du bâtiment (cadenas, grille, caméra, extincteur…) se réduisent à leurs images, côte à côte. Le nom est au survol, et un clic fait la même chose qu’avant. Les tableaux et les sculptures gardent leur ligne, avec leur titre et leur artiste, sans la charge.

- 🖼️ **Images mortes remplacées** (hors rapport)  
  Quand l’image d’un objet personnalisé n’existe plus, l’icône de base de son type prend sa place, dans l’inventaire, les installations et les commerces. Le nom et l’étoile restent. Un hébergeur qui renvoie une image « introuvable » à la place de la tienne ne peut pas être repéré.

- 🔢 **Nombre d’objets toujours visible** (hors rapport)  
  Dans les fenêtres d’action comme « Donner », un objet au nom très long écrasait les listes, et le chiffre choisi ne se voyait plus. Elles gardent maintenant leur largeur.

- 🃏 **Dédicaces Paninaar** (hors rapport)  
  Sur [Paninaar](https://metord.tech/paninaar/), un personnage signe sa carte en te lançant une tarte à la crème. Une petite carte suit le nom de ceux que tu croises : **dorée** s’il reste une dédicace à demander, **grise avec un sablier** si elle est demandée (date limite dans l’infobulle), rien si ta carte est signée ou si tu ne l’as pas. Elle est aussi dans la fenêtre du personnage, en pastille dans le cadre des joueurs présents, et un clic ouvre ton album.  
  Pour la mettre à jour, ouvre ton album Paninaar : le script passe un instant par **Toutes les cartes** pour lire la liste, puis revient au livre. Une demande déjà en cours n’est connue qu’en ouvrant la fiche de la carte.

- 🪪 **Fenêtre d’un personnage** (hors rapport)  
  Quand tu cliques sur un personnage, l’en-tête de la fenêtre reprend sa carte du Plateau : avatar, nom, statut, poste, empire et vie, avec le drapeau en fond pour un joueur. Les boutons groupe, profil et kramail sont réunis à droite. Les PV de tes employés, que le site écrit dans leur nom, deviennent une barre. La description s’ouvre en cliquant sur « Description », et le reste quand tu changes d’onglet. Ses couleurs trop proches du fond sont éclaircies (ou foncées en thème clair). Pour un personnage absent du Plateau, il n’y a que ce que dit la fenêtre.

- 🛒 **Commerces compacts** (hors rapport)  
  Dans un bâtiment, chaque article du commerce tient sur une ligne : image, nom, stock dans une étiquette qui se remplit de vert selon la quantité (rouge à zéro) et prix côte à côte. Des titres de colonnes disent ce que sont ces chiffres : stock, prix d’achat et de vente, et prix moyens dans le cybermonde (explication au survol). Un clic sur le titre d’une catégorie (Nourriture, Repas…) la replie, et le choix est mémorisé. Les clics sur les articles et leurs infobulles restent ceux du site.

- 📊 **PV, PM et PP avec leur maximum** (hors rapport)  
  Sur le plateau, les trois stats de ton personnage affichent leur valeur et leur maximum (« PM 16 / 25 ») au-dessus d’un trait : vert au-dessus de 60 %, orange au-dessus de 30 %, rouge en dessous. Les points du bâtiment où tu es (PdB) ont la même présentation. Un clic dessus fait la même chose qu’avant.

- 🍗 **Faim et charge** (hors rapport)  
  Sur la carte de ton personnage, deux barres de plus, avec leur chiffre. Sous l’horloge du CT, la faim montre les heures de CT déjà gagnées en mangeant depuis ton dernier sommeil. Le maximum est de 5 heures, ou 6 pour le type Gourmand. L’icône est verte quand la barre est pleine, rouge quand elle est vide, orange entre les deux. Au survol : le chiffre, et ce que tu peux encore gagner avant de dormir. Sous les PV, PM et PP, la charge de ton matériel : verte jusqu’à 60 %, orange jusqu’à 90 %, rouge au-delà.

- ❤️ **Barre de vie en trait fin** (hors rapport)  
  Dans les groupes, la barre de vie sous le drapeau devient un trait fin et arrondi, comme tes PV, à la place de l’image pixelisée du site. Elle garde ses cinq niveaux : pleine en vert, trois quarts en jaune, moitié en orange, un quart en rouge, puis vide.

---

## 🎯 Objectif

Kralifting ne change que l’affichage. Il reste volontairement simple et passif :

- **rien n’est supprimé** : tout est replié ou masqué ;
- **aucune donnée envoyée ailleurs** : les réglages, et le nom et l’avatar de ton personnage, restent dans le `localStorage` du navigateur. Les options de la roue dentée et la liste de tes dédicaces Paninaar restent dans le stockage de l’extension, commun à toutes les adresses de Kraland et à Paninaar.

Il est actif sur tout `kraland.org`, et sur Paninaar, où il ne fait que lire ton album. Les filtres et les icônes d’action n’agissent que sur la page Rapport. Sur la page Combats, l’onglet **Seulement moi** est là aussi et mène au rapport filtré.

### Ce que le script lit sur le site

Pour compléter l’affichage, il lit quelques pages de Kraland sans les ouvrir :

| Page lue | Quand | Pour |
| --- | --- | --- |
| Bâtiments | à l’ouverture des pages Employés et Personnage | retrouver ton nom |
| Fenêtre « Dormir » | à chaque page « Jouer », si l’option « Faim et charge » est active | la barre de faim |
| Matériel | à chaque page « Jouer », si l’option « Faim et charge » est active | la barre de charge |
| Fenêtre du bâtiment où tu es | quand son nom est coupé | l’afficher en entier |
| Citoyens de chaque empire des joueurs présents | une fois par heure au plus et par empire | l’icône de leur poste |
| Pages du rapport, une à une | quand tu demandes l’export | le fichier JSON |

Les drapeaux, les icônes de poste et les icônes de base des objets viennent du serveur d’images du site.

---

## ⚙️ Découpage d’une entrée

Le script traite les lignes des tableaux `table.table-condensed` dont la première cellule commence par une date au format `10/12 (18:27)`. Dans la dernière cellule :

- les **listes à puces** (effets) et le **bilan chiffré** (`<div class="text-muted mini">`) vont dans Détails ;
- une **énumération entre parenthèses** d’au moins 6 éléments séparés par des virgules va aussi dans Détails, et l’action affiche leur nombre à sa place ; les énumérations plus courtes, comme « (Jus de Fruit) », restent en place ;
- le **texte** commence au premier de ces repères, s’il reste une action avant : la réplique `: « …`, une citation (`blockquote`), un retour à la ligne ou une image juste après les deux-points (l’image d’un objet personnalisé) ;
- tout ce qui précède reste visible, et les boutons se placent juste après.

Une entrée sans texte ni détails n’est pas modifiée.

---

## 💾 Format de l’export

Un objet JSON, avec une entrée par ligne du rapport, dans l’ordre du site : la page 1 (la plus récente en haut), puis la 2, etc. :

```json
{
  "format": "kraland-rapport/1",
  "exporte": "2026-12-27T19:14",
  "personnage": "Gaspard Tournesol",
  "complet": true,
  "pages": [
    { "page": 1, "adresse": "/report", "lignes": 50 },
    { "page": 2, "adresse": "/report/gaspard-tournesol-2/2", "statut": 200, "lignes": 50 },
    { "page": 3, "adresse": "/report/gaspard-tournesol-2/3", "statut": 404, "lignes": 0, "fin": "aucune ligne" }
  ],
  "entrees": [
    {
      "date": "2026-12-10T17:12",
      "type": "Œuvre",
      "action": "Vous avez achevé l'œuvre Sculpture « Le Penseur » (la qualité baisse de 1%).",
      "texte": null,
      "details": ["[PM] -10"],
      "jet": { "tirage": 62, "chance": 75, "reussi": true },
      "moi": true
    }
  ]
}
```

- `format` change si un champ change de nom ou de sens.
- `complet` vaut `false` s’il manque des pages : l’export s’est arrêté avant la fin du rapport.
- `pages` dit ce que chaque page a donné et pourquoi l’export s’est arrêté (`fin`) ; pour une page sans ligne, il note aussi son titre et le nombre de tableaux trouvés. Si le fichier te semble incomplet, c’est là qu’il faut regarder.
- `type` est le nom de l’icône (celui qui s’affiche au survol), `null` pour une action non reconnue.
- `texte` est le contenu du bouton **Texte** (la bulle), avec ses retours à la ligne, ou `null`.
- `details` donne une ligne par effet ou par bilan chiffré. Les listes de noms restent dans `action`, et un trajet fusionné redevient ses deux lignes.
- `jet` vaut `null` sans % de chance. Si l’infobulle ne donne pas le tirage, `tirage` et `chance` valent `null` et `reussi` suit la tournure.
- `moi` suit la même règle que l’onglet **Seulement moi**.

Le fichier contient tes messages et des noms de joueurs : ne le partage pas tel quel.

---

## ⚠️ Limites connues

- Les règles de découpage viennent de captures d’écran et d’une page du rapport : tous les types d’évènements n’ont pas été vus.
- Comptent comme changements de pièces : « entré dans… », « sorti du… » et « allé à l’extérieur », pour toi ou pour le chef de ton groupe, sauf si la ligne parle d’un bâtiment, d’une ville ou d’une province. Ce sont les seules formes vues jusqu’ici. Les déplacements des autres restent affichés.
- Les icônes sont choisies d’après le premier verbe reconnu dans l’action (« a dit », « a serré la main », « a fouillé »…) : un type d’action jamais vu n’en a pas, et une tournure inhabituelle peut tromper le script. Un mot-clé avec une majuscule en pleine phrase est pris pour un nom (« Hector Police ») et ne compte qu’en dernier recours. Pour une partie des ordres (prier, soigner, donner, ligoter, boire une potion, recevoir un appel, voyager, jouer avec un autre objet que la guitare, la plupart des prérogatives, poser un implant, vendre, planter un arbre…), la tournure a été déduite de la [liste des ordres](http://www.kraland.org/regles/ordres) sans avoir été vue dans un rapport. Seuls sont gardés les types qui correspondent à un ordre des [règles](http://www.kraland.org/regles) ou à une ligne vue dans un rapport.
- Le filtre reconnaît des mots, pas le sens. Un surnom, un prénom seul ou « les occupants du commerce » ne sont pas reconnus, et « rendez-vous » compte comme « vous ».
- Le rapport ne donne pas l’année : le jour de la semaine et les dates de l’export supposent l’année en cours, ou la précédente si la date tombe plus tard qu’après-demain. Une ligne de plus d’un an aurait une année fausse.
- L’export suit les adresses des pages du rapport (`/report`, puis `/report/<personnage>/2`, `/3`…, le personnage étant lu dans les liens de pagination) et s’arrête à la première page vide, introuvable ou identique à la précédente. Si le site change ces adresses, il n’exporte plus que la page affichée. Avec le défilement infini, les pages déjà affichées ne sont pas exportées deux fois. Une ligne arrivée pendant l’export peut apparaître deux fois, en bas d’une page et en haut de la suivante.
- La couleur du % suit le jet de l’infobulle (« 13/38% » : réussi si le jet ne dépasse pas la chance). Si le site change ce format, le script se rabat sur la tournure (« n’avez pas réussi », « bafouillé », « tenté de »…), et une autre formulation compte alors comme une réussite.
- Les cartes Paninaar sont reliées aux personnages par leur numéro, dans une table relevée le 2 janvier 2027, puis par leur nom. Un personnage recréé sous un autre nom n’est pas reconnu.
- Seuls tes trajets sont regroupés (« Vous êtes sorti du bâtiment… » puis « Vous êtes entré dans le bâtiment… », à une minute près) ; ceux du chef de groupe restent sur deux lignes.
- Comme le script est actif sur tout le site, un autre tableau `table-condensed` dont les lignes commencent par une date `jj/mm (hh:mm)` serait replié lui aussi.

Une entrée mal découpée ou mal filtrée ? Copie son HTML (clic droit sur l’entrée → Inspecter → sur la ligne `<tr>` : Copy → Copy outerHTML) et ouvre une issue avec.

---

## 📦 Installation

1. Installe une extension de userscripts comme [Tampermonkey](https://www.tampermonkey.net) ou [Violentmonkey](https://violentmonkey.github.io).
2. Active le mode développeur si ton navigateur ou Tampermonkey le demande.
3. Installe le script, au choix :
   - depuis [Greasy Fork](https://greasyfork.org/fr/scripts/610192-kraland-rapport-%C3%A9pur%C3%A9) : clique sur **Installer ce script** ;
   - depuis GitHub : ouvre le [script](https://raw.githubusercontent.com/Th3rdMan/kraland/main/rapport-repliable.user.js), l’extension propose de l’installer.

Une seule source suffit : c’est le même script, et l’extension le met ensuite à jour toute seule depuis celle choisie.

Tu avais déjà « Kraland Confort » ? S’il ne passe pas tout seul à la 1.32.0, installe Kralifting, puis supprime l’ancien dans ton extension : c’est le même script. Tant que les deux sont là, les boutons marchent quand même.

À défaut, crée un nouveau script dans Tampermonkey et colles-y le contenu de [`rapport-repliable.user.js`](rapport-repliable.user.js).

---

## 🧭 Utilisation

1. Ouvre ton rapport sur Kraland : chaque entrée n’affiche plus que la date et l’action.
2. Clique sur la **bulle** (texte) ou la **liste** (détails) pour déplier une entrée, ou sur les boutons du haut pour tout déplier.
3. Clique sur l’onglet **Seulement moi** pour ne garder que ce qui te concerne ; **Rapport** réaffiche tout.
4. Clique sur **Masquer les changements de pièces** pour les cacher ; les entrées et sorties de bâtiment, de ville et de province restent affichées.
5. Clique sur le bouton à l’icône de fichier, au bout de la barre du haut, pour télécharger tout le rapport en JSON.

![Aperçu du rapport replié](apercu.png)

*Actions tirées d’un vrai rapport, noms inventés.*

---

## 🧪 Tests

Les tests tournent sur des pages reconstituées (`test/fixture-rapport.html` pour le rapport, une page de groupes pour l’étiquette « Employé » et les avatars : structure relevée sur le site, noms et textes inventés) :

```bash
npm install
npx playwright install chromium
npm test
```

---

## 🖼️ Crédits des icônes

Les icônes que Font Awesome 5.6.3 (la version chargée par le site) n’a pas sont intégrées au script en SVG, à la couleur du texte :

- **Lèvres** (bisou) : émoji 💋 de [Noto Emoji](https://github.com/googlefonts/noto-emoji), Google, licence [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0), passé en une seule couleur.
- **Verre, appel passé, appel reçu, étoile barrée, sac à dos, menottes, bague, cartes, nounours, sac avec %, personne qui monte, puce, pioche, coffre-fort, boule de cristal** : [Material Design Icons](https://pictogrammers.com/library/mdi/), Pictogrammers, licence [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0).
- **Sachet de thé, épée, gyrophare, bûche** : [Phosphor Icons](https://phosphoricons.com), licence [MIT](https://github.com/phosphor-icons/core/blob/main/LICENSE).
- **Fiole** (potion), **cheval à bascule**, **pousse** : [Tabler Icons](https://tabler.io/icons), licence [MIT](https://github.com/tabler/tabler-icons/blob/main/LICENSE).
- **Tonneau, bouteille, tambour, canard en plastique, bille, bûcher, jambes, peau tendue, mur de briques** : [game-icons.net](https://game-icons.net), par Delapouite, licence [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- **Champignon atomique, hache dans la souche, caillou (traits de vitesse ajoutés), pierre tombale** : [game-icons.net](https://game-icons.net), par Lorc, licence [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- **Baril** (pétrole) : [game-icons.net](https://game-icons.net), par Skoll, licence [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- **Chopes qui trinquent** (tournée) : deux chopes de [Font Awesome Free](https://fontawesome.com/license/free), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), inclinées et rapprochées.
- **Billet et pièce** (loterie) : billet de [Font Awesome Free](https://fontawesome.com/license/free), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), avec une pièce ajoutée.
- **Vocations** : 61 icônes de [Lucide](https://lucide.dev) 1.8.0, licence [ISC](https://lucide.dev/license) (dont boussole, réticule, cible et terminal, venus de [Feather](https://feathericons.com), licence MIT), et 35 dessinées pour ce script (noms en « x- » dans la table `VOCATIONS`).
- **Révérence, grappe de raisin, porte où l’on frappe, tarte lancée, fourche et torche** : dessinées pour ce script, sous sa licence.

---

## ✍️ Auteur

**Th3rD**  
👁️‍🗨️ [https://github.com/Th3rdMan](https://github.com/Th3rdMan)

---

> 📘 Script libre sous licence GPLv3. Contributions, suggestions et pull requests bienvenues.
