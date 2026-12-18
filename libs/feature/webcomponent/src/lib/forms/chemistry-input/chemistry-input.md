Le composant ChemistryInput permet à l'élève de saisir une formule ou une équation chimique en texte brut, au clavier. Pendant la frappe, il affiche un aperçu avec les indices et les charges, et indique si l'écriture est bien formée.

### Une aide, pas une correction

Le message sous le champ porte seulement sur l'**écriture** : symboles d'éléments connus, parenthèses fermées, flèche présente. Une formule bien écrite peut être fausse : c'est le `grader` qui note. Le message ne bloque jamais l'envoi.

### Notation

| Écriture        | Exemples                                          |
| --------------- | ------------------------------------------------- |
| Indices         | `H2O`, `Ca(OH)2`, `Fe2(SO4)3`                     |
| Charge avec `^` | `SO4^2-`, `H3O^+`, `Fe^3+`                        |
| Charge nue      | `Na+`, `Cl-`, `SO4--`, `PO4---`                   |
| État physique   | `H2_g`, `H2O_l`, `Cu_s`, `Fe^3+_aq`               |
| Électron        | `e-` ou `e^-`                                     |
| Équation        | `CH4 + 2O2 -> CO2 + 2H2O`, `Fe^3+ + e- <-> Fe^2+` |

Les points à connaître :

- une charge nue compte les signes répétés : `SO4--` porte deux charges négatives. Un chiffre de charge s'écrit avec `^` : `Fe^2+`. Écrit `Fe2+`, il se lit « deux atomes de fer, une charge positive » ;
- dans une équation, le `+` qui sépare deux espèces est entouré d'espaces ; celui d'une charge est collé à la formule ;
- les coefficients peuvent être fractionnaires : `H2 + 1/2 O2 -> H2O` ;
- un état physique s'écrit toujours avec `_` (`H2_g`) : `H2g` est refusé, car il se confondrait avec des symboles comme `Mg`.

### Mode

- `formula` (par défaut) : une seule espèce.
- `equation` : une équation complète, avec `->` (ou `=`) ou `<->` pour un équilibre.

Les boutons d'aide insèrent la notation à la position du curseur. `helpers: false` les masque.

### Correction

Le correcteur reçoit le texte saisi dans `value`, sans transformation. Pour comparer une formule, acceptez les écritures équivalentes d'une même charge (`SO4^2-`, `SO4^-2` et `SO4--`). Pour une équation, découpez chaque membre sur le `+` entouré d'espaces, puis comptez les atomes de chaque côté : l'exemple « Équilibrer une équation » en bas de page le fait en Python.

### Personnalisation du style

Deux propriétés permettent de personnaliser l'apparence du composant :

- `css` : applique le style CSS à la zone de saisie du composant.
- `previewCss` : applique des styles CSS à la zone d'aperçu de la formule ou de l'équation.
