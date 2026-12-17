Le composant MolViewer affiche une molécule en trois dimensions, avec [3Dmol.js](https://3dmol.csb.pitt.edu/). L'élève la fait tourner en la faisant glisser, et la zoome avec la molette ou en pinçant l'écran. C'est un composant d'affichage, pas un champ de réponse : il illustre une question posée avec un autre composant, comme dans les exemples en bas de page.

### Donner la molécule

`value` contient la molécule, dans le format indiqué par `format` :

| `format`          | Contenu de `value`                                         | Géométrie 3D                         |
| ----------------- | ---------------------------------------------------------- | ------------------------------------ |
| `smiles` (défaut) | un SMILES : `O`, `CCO`, `c1ccccc1`                         | calculée dans le navigateur          |
| `mol`             | un MOLfile, par exemple la réponse de `wc-molecule-editor` | la sienne, ou calculée s'il est plan |
| `pdb`             | un bloc PDB (lignes `ATOM` ou `HETATM`, puis `END`)        | la sienne                            |
| `xyz`             | un bloc XYZ (nombre d'atomes, titre, une ligne par atome)  | la sienne                            |

Le plus simple est le SMILES : le composant ajoute les hydrogènes et calcule une géométrie plausible avec [OpenChemLib](https://github.com/cheminfo/openchemlib-js), toujours la même pour une même molécule. Un MOLfile dessiné à plat, sans coordonnées en z, est traité de la même façon. Une géométrie précise (cristallographie, calcul quantique) se donne en MOLfile 3D, en PDB ou en XYZ : le composant l'affiche telle quelle.

Un SMILES, un MOLfile ou un bloc PDB ou XYZ illisible affiche un message d'erreur à la place de la molécule. Une molécule vide n'affiche rien.

### Style, hydrogènes, légende et rotation

- `style` : `ballstick` (boules et bâtonnets, par défaut), `stick` (bâtonnets) ou `sphere` (sphères, le modèle compact).
- `showHydrogens` : afficher les hydrogènes (oui par défaut), quel que soit le format. Un SMILES ou un MOLfile plan reçoit les siens avec le calcul de sa géométrie ; un MOLfile 3D, un bloc PDB ou XYZ montre ceux qu'il contient. Masquez-les pour alléger une grosse molécule.
- `label` : le nom de la molécule, affiché sous la vue et lu par les lecteurs d'écran. Laissez-le vide quand l'exercice demande de reconnaître la molécule.
- `spin` : la molécule tourne sur elle-même. La rotation reste arrêtée pour une personne qui a demandé moins d'animations à son système.
- `height` : la hauteur de la vue (`320px` par défaut), en valeur CSS ou en pixels si c'est un nombre. La largeur suit celle de l'exercice.

Le fond de la vue suit le thème de PLaTon.

### Accessibilité

La vue ne se manipule ni au clavier ni avec un lecteur d'écran, qui annonce seulement « Modèle 3D » suivi de `label`. Quand la question porte sur la forme de la molécule, décrivez dans l'énoncé ce que la vue montre, ou proposez une autre façon d'y répondre.

### Chargement

3Dmol.js n'est chargé que lorsqu'une vue 3D s'affiche, par un import dynamique. Pour un SMILES ou un MOLfile plan, le composant charge aussi OpenChemLib et ses tables de géométrie (environ 470 ko compressés), une seule fois par page.
