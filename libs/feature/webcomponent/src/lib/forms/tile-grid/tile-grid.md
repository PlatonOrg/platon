Ce composant affiche une grille de cases que l'apprenant colorie. Il reprend le type de réponse `clicktile` de WIMS : colorier une fraction d'une figure, reproduire un motif, repérer des cases.

### Colorier les cases

Chaque case a une couleur, donnée par son indice dans `colors` (0 = case vide, la première couleur de la palette). L'apprenant peut :

- **cliquer ou toucher une case** : elle passe à la couleur suivante de la palette (après la dernière, elle redevient vide) ;
- **faire un clic droit ou Maj+clic** : la case revient à la couleur précédente ;
- **glisser en maintenant le bouton** (ou le doigt) : toutes les cases survolées prennent la couleur de la première case modifiée. Commencer sur une case coloriée permet donc d'effacer plusieurs cases d'un geste.

Avec la palette par défaut (`['transparent', couleur principale]`), un clic colorie la case et un second l'efface. Pour proposer plusieurs couleurs :

```
grille.colors = ["transparent", "#1976d2", "#e53935", "#fdd835"]
```

### Clavier

La grille est une seule étape de la touche Tab (un seul élément focalisable à la fois) :

- les **flèches** déplacent la case active ;
- **Début** / **Fin** vont au début ou à la fin de la ligne, **Ctrl+Début** / **Ctrl+Fin** à la première ou à la dernière case ;
- **Page précédente** / **Page suivante** vont en haut ou en bas de la colonne ;
- **Espace** ou **Entrée** passe la case active à la couleur suivante, **Maj+Espace** à la précédente.

Chaque case est annoncée par les lecteurs d'écran, par exemple « Ligne 2, colonne 3, coloriée » ou « Ligne 1, colonne 4, vide ».

### Contraintes

- `fixed` : liste de cases `[ligne, colonne]` (numérotées à partir de 0) que l'apprenant ne peut pas modifier. Elles sont hachurées. Pratique pour donner le début d'un motif.
- `maxSelected` : nombre maximal de cases non vides. Au-delà, le clic est refusé et un message s'affiche. On peut toujours effacer une case ou changer sa couleur.
- `labels` : texte affiché dans chaque case (`labels[ligne][colonne]`), en texte brut. Par exemple des nombres pour un exercice « coloriez les multiples de 3 ».
- `disabled: true` : la grille est affichée sans pouvoir être modifiée.

Si `values` est vide ou n'a pas la bonne taille, la grille est complétée avec des cases vides.

### Lire l'état

La réponse est dans `values` : un tableau de lignes, `values[ligne][colonne]` étant l'indice de couleur de la case. Le grader ne doit pas se fier à `rows`, `cols` ou `fixed` renvoyés par le navigateur : il reprend les valeurs calculées dans le builder.

```python
# grader (sandbox python) : lignes, colonnes et attendu viennent du builder
valeurs = grille.get("values") or []

def couleur(r, c):
    if r < len(valeurs) and isinstance(valeurs[r], list) and c < len(valeurs[r]):
        return valeurs[r][c] or 0
    return 0

# nombre de cases de couleur 1
n = sum(1 for r in range(lignes) for c in range(colonnes) if couleur(r, c) == 1)

# comparaison à un motif (liste de listes de même taille)
ok = all(couleur(r, c) == motif[r][c] for r in range(lignes) for c in range(colonnes))

# ensemble des cases coloriées, quelle que soit la couleur
cases = {(r, c) for r in range(lignes) for c in range(colonnes) if couleur(r, c) != 0}
```

### Applications pédagogiques

- Colorier une fraction d'un rectangle (3/8, 2/5...), ou plusieurs fractions de couleurs différentes pour les additionner.
- Reproduire ou compléter un motif, une frise, une figure symétrique par rapport à un axe.
- Repérer des cases par leurs coordonnées (bataille navale, repérage sur quadrillage).
- Colorier les nombres d'un tableau qui vérifient une règle (multiples, nombres premiers, parité).
- Représenter un pourcentage sur une grille de 10 × 10.
