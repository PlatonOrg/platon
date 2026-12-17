Le composant MoleculeEditor permet à l'élève de dessiner une molécule : atomes, liaisons simples, doubles ou triples, cycles, charges et stéréochimie. Le dessin se fait à la souris ou au doigt, dans l'éditeur d'[OpenChemLib](https://github.com/cheminfo/openchemlib-js). Sous le dessin, le composant affiche la formule brute et le SMILES de la molécule.

### Réponse transmise au grader

À chaque modification du dessin, le composant écrit la molécule dans son état sous plusieurs formes :

| Propriété | Contenu                                                                                         | Exemple (éthanol)   |
| --------- | ----------------------------------------------------------------------------------------------- | ------------------- |
| `value`   | le MOLfile V2000 du dessin, avec les coordonnées 2D                                             | `...M  END`         |
| `smiles`  | le SMILES canonique d'OpenChemLib, avec la stéréochimie                                         | `CCO`               |
| `idcode`  | l'idcode d'OpenChemLib, un identifiant canonique : deux dessins d'une même molécule ont le même | `eMHAIh@`           |
| `formula` | la formule brute, avec la charge écrite comme dans `wc-chemistry-input`                         | `C2H6O`, `C2H3O2^-` |

Un dessin vide laisse ces propriétés vides. `isFilled` vaut `false` pour un dessin vide et pour la molécule de départ donnée par l'exercice (même idcode), qu'elle soit restée intacte, rendue par la croix ou dessinée de nouveau : un grader peut tester `isFilled` pour refuser une réponse qui n'a pas commencé.

### Correction

Deux façons de comparer la molécule de l'élève à la molécule attendue :

- **sans bibliothèque** : comparer `idcode` à l'idcode de la molécule attendue. Pour l'obtenir, dessinez la molécule dans le playground du composant (ou écrivez son SMILES dans le champ) et copiez la propriété `idcode` de l'état. L'idcode distingue les isomères, les ions et les stéréoisomères ;
- **avec RDKit**, s'il est installé dans la sandbox : recalculer le SMILES canonique des deux côtés, `Chem.MolToSmiles(Chem.MolFromSmiles(smiles))`, ou lire le MOLfile avec `Chem.MolFromMolBlock(value)`. RDKit permet aussi une note partielle par similarité (empreintes de Morgan et coefficient de Tanimoto), comme le fait le plugin Moodle molsimilarity.

Comparer `formula` avant de conclure permet un retour utile : même formule brute mais pas le même idcode, c'est un isomère. L'exemple « Dessiner une molécule » en bas de page fait les deux en Python.

Comme toute réponse, ces formes sont calculées dans le navigateur : un élève qui modifie l'état à la main peut les rendre incohérentes entre elles, par exemple un `idcode` qui ne correspond pas au MOLfile de `value`. Un grader qui veut s'en prémunir lit `value` avec RDKit et compare le SMILES canonique qu'il en tire.

### Molécule de départ et correction

`value` peut donner une molécule de départ, en SMILES (`CC(=O)O`) ou en MOLfile : l'élève la complète ou la modifie. Avec `disabled: true`, l'éditeur affiche la molécule sans barre d'outils et le champ SMILES passe en lecture seule : c'est la forme à utiliser pour montrer la molécule attendue dans la solution ou dans un énoncé.

### Masquer la formule brute ou le SMILES

Sous le dessin, la formule brute et le SMILES suivent chaque modification. Quand ils donneraient la réponse, masquez-les : `showFormula: false` si l'exercice demande la formule brute, `showSmiles: false` s'il demande le SMILES. Le composant les transmet toujours au grader dans `formula` et `smiles`.

### Annuler et recommencer

La flèche de la barre d'outils revient en arrière d'une action à chaque clic, autant de fois que nécessaire, jusqu'à la molécule de départ. La croix rouge rend la molécule de départ donnée par `value` (un dessin vide si l'exercice n'en donne pas), et s'annule elle-même avec la flèche. Le composant garde cette molécule dans `start` : quand la page affiche de nouveau la réponse de l'élève, la croix rend toujours la molécule de l'exercice. L'historique, lui, dure jusqu'à la prochaine validation : le player affiche alors de nouveau le composant, comme après un rechargement de la page, et la flèche revient directement de la réponse validée à la molécule de départ. Au clavier, dans la zone de dessin : Ctrl+Z (Cmd+Z) annule, Ctrl+Y ou Ctrl+Maj+Z rétablit.

### Accessibilité

Le dessin ne s'utilise ni au clavier ni avec un lecteur d'écran. Le champ SMILES, affiché par défaut, en est l'alternative : il suit le dessin, et un SMILES saisi puis validé avec Entrée remplace le dessin. `showSmiles: false` le masque : réservez-le aux exercices qui portent sur l'écriture du SMILES lui-même, car l'élève perd alors cette alternative.

### Chargement

OpenChemLib (environ 340 ko compressés) n'est chargé que lorsqu'un éditeur de molécule s'affiche, par un import dynamique. Le reste de PLaTon ne le télécharge pas.

### Hauteur

`height` règle la hauteur de la zone de dessin (`480px` par défaut). La largeur suit celle de l'exercice. Sous `480px`, le bas de la barre d'outils (les derniers éléments) est masqué : réservez une hauteur plus petite à l'affichage en lecture seule, qui n'a pas de barre d'outils.

L'éditeur est affiché agrandi (outils, atomes et liaisons), un peu moins sur un écran étroit, pour rester lisible et facile à toucher.
