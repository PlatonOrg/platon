Le composant MoleculeEditor permet à l'élève de dessiner une molécule : atomes, liaisons simples, doubles ou triples, cycles, charges et stéréochimie. Le dessin se fait à la souris ou au doigt, dans l'éditeur d'[OpenChemLib](https://github.com/cheminfo/openchemlib-js). Sous le dessin, le composant affiche la formule brute et le SMILES de la molécule.

### Réponse transmise au grader

À chaque modification du dessin, le composant écrit la molécule dans son état sous plusieurs formes :

| Propriété | Contenu                                                                                         | Exemple (éthanol)   |
| --------- | ----------------------------------------------------------------------------------------------- | ------------------- |
| `value`   | le MOLfile V2000 du dessin, avec les coordonnées 2D                                             | `...M  END`         |
| `smiles`  | le SMILES canonique d'OpenChemLib, avec la stéréochimie                                         | `CCO`               |
| `idcode`  | l'idcode d'OpenChemLib, un identifiant canonique : deux dessins d'une même molécule ont le même | `eMHAIh@`           |
| `formula` | la formule brute, avec la charge écrite comme dans `wc-chemistry-input`                         | `C2H6O`, `C2H3O2^-` |

Un dessin vide laisse ces propriétés vides et `isFilled` à `false`.

### Correction

Deux façons de comparer la molécule de l'élève à la molécule attendue :

- **sans bibliothèque** : comparer `idcode` à l'idcode de la molécule attendue. Pour l'obtenir, dessinez la molécule dans le playground du composant (ou écrivez son SMILES dans le champ) et copiez la propriété `idcode` de l'état. L'idcode distingue les isomères, les ions et les stéréoisomères ;
- **avec RDKit**, s'il est installé dans la sandbox : recalculer le SMILES canonique des deux côtés, `Chem.MolToSmiles(Chem.MolFromSmiles(smiles))`, ou lire le MOLfile avec `Chem.MolFromMolBlock(value)`. RDKit permet aussi une note partielle par similarité (empreintes de Morgan et coefficient de Tanimoto), comme le fait le plugin Moodle molsimilarity.

Comparer `formula` avant de conclure permet un retour utile : même formule brute mais pas le même idcode, c'est un isomère. L'exemple « Dessiner une molécule » en bas de page fait les deux en Python.

Les formes canoniques sont calculées dans le navigateur, comme toute réponse : un élève qui modifierait l'état à la main n'obtiendrait que ce qu'il aurait obtenu en dessinant.

### Molécule de départ et correction

`value` peut donner une molécule de départ, en SMILES (`CC(=O)O`) ou en MOLfile : l'élève la complète ou la modifie. Avec `disabled: true`, l'éditeur affiche la molécule sans barre d'outils et le champ SMILES passe en lecture seule : c'est la forme à utiliser pour montrer la molécule attendue dans la solution ou dans un énoncé.

### Accessibilité

Le dessin ne s'utilise ni au clavier ni avec un lecteur d'écran. Le champ SMILES, affiché par défaut, en est l'alternative : il suit le dessin, et un SMILES saisi puis validé avec Entrée remplace le dessin. `textInput: false` le masque, par exemple quand l'exercice porte sur l'écriture du SMILES lui-même.

### Chargement

OpenChemLib (environ 340 ko compressés) n'est chargé que lorsqu'un éditeur de molécule s'affiche, par un import dynamique. Le reste de PLaTon ne le télécharge pas.

### Choix de la bibliothèque

| Bibliothèque              | Licence               | Points décisifs                                                                                                                |
| ------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **OpenChemLib JS**        | BSD-3                 | maintenue, un seul module ES de 340 ko compressés, éditeur sans framework, lecture seule, SMILES, MOLfile et idcode canoniques |
| Ketcher                   | Apache-2.0            | très complet, mais React, MUI et le moteur Indigo en WebAssembly : plusieurs mégaoctets                                        |
| JSME                      | BSD                   | plus publié depuis avril 2024, paquet GWT chargé par une balise `<script>`                                                     |
| Kekule.js                 | MIT                   | très lourd, peu actif                                                                                                          |
| ChemDoodle Web Components | GPL v3 ou commerciale | utilisée par le plugin Moodle molsimilarity, mais la GPL imposerait sa licence à PLaTon, distribué sous CeCILL-B               |

MolView (molview.org) n'est pas une bibliothèque : son code n'est plus libre, et son intégration en iframe n'affiche qu'une vue 3D sans rendre la molécule dessinée.

### Hauteur

`height` règle la hauteur de la zone de dessin (`400px` par défaut). La largeur suit celle de l'exercice.
