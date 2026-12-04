Ce composant affiche un puzzle en grille : l'apprenant le reconstitue en **échangeant les morceaux deux à deux**. Les morceaux sont soit les parties d'une image découpée, soit des étiquettes de texte (puzzle de textes).

### Puzzle de textes ou d'image

- **Textes** : donnez dans `pieces` le texte de chaque morceau, **dans l'ordre correct**, ligne par ligne (de gauche à droite, puis de haut en bas). Le texte est affiché tel quel : le HTML n'est pas interprété.
- **Image** : donnez dans `imageUrl` l'adresse d'une image (par exemple un fichier de l'exercice servi avec `@copyurl`). L'image est découpée en `rows` × `cols` morceaux et `pieces` est ignoré. La largeur est `width` (360 px par défaut) ; la hauteur est déduite du rapport d'aspect de l'image une fois chargée, sauf si `height` est donnée.

```
puzzle = :wc-puzzle
puzzle.rows = 3
puzzle.cols = 4
puzzle.imageUrl = @copyurl carte.png
```

### Disposition des morceaux

Les positions et les morceaux sont numérotés à partir de 0, ligne par ligne. `order[position]` est le numéro du morceau placé à cette position :

- `order` vide : les morceaux sont à leur place (le puzzle n'est pas mélangé) ;
- un `order` invalide (doublons, valeurs hors bornes, mauvaise longueur) est réparé en une disposition valide ;
- le puzzle est résolu quand `order` vaut `[0, 1, 2, ...]`. Le cadre devient alors de la couleur principale du thème.

**Mélangez les morceaux dans le builder**, avec la graine de l'exercice, pour que la disposition soit la même à chaque chargement :

```python
# builder (sandbox python)
import random
random.seed(seed)
n = puzzle["rows"] * puzzle["cols"]
order = list(range(n))
while order == list(range(n)):  # jamais déjà résolu
    random.shuffle(order)
puzzle["order"] = order
```

### Échanger des morceaux

- **Glisser-déposer** un morceau sur un autre, à la souris ou au doigt : les deux morceaux sont échangés.
- **Toucher ou cliquer deux morceaux** l'un après l'autre : le premier est sélectionné (cadre orange), le second est échangé avec lui. Toucher à nouveau le morceau sélectionné annule la sélection.
- **Au clavier** (touche Tab pour entrer dans la grille) :
  - les flèches déplacent le focus d'une case à l'autre ;
  - Début / Fin vont au début ou à la fin de la ligne, Ctrl + Début / Ctrl + Fin à la première ou à la dernière case ;
  - Espace ou Entrée sélectionne la case, puis l'échange avec la case choisie ensuite ;
  - Échap annule la sélection.

Les lecteurs d'écran annoncent chaque case (« Position 4 : morceau 7 », ou le texte du morceau) et chaque échange. `showNumbers: true` affiche le numéro de chaque morceau dans un coin, comme aide.

### Lire l'état

```python
# builder : la taille est fixée par l'exercice, pas lue dans l'état renvoyé par le navigateur
n_morceaux = 3 * 4

# grader (sandbox python)
order = puzzle.get("order")
ok = isinstance(order, list) and order == list(range(n_morceaux))
bien_places = sum(1 for i, p in enumerate(order[:n_morceaux]) if p == i) if isinstance(order, list) else 0
grade = 100 if ok else 0
```

`bien_places` permet de donner un retour (« 3 étapes sur 6 sont à leur place ») ou une note partielle.

### Applications pédagogiques

- Remettre dans l'ordre les étapes d'une démonstration ou d'un algorithme.
- Reconstituer un tableau (de variations, de signes, de valeurs) dont les cases ont été mélangées.
- Reconstituer une figure, une carte ou un graphique découpé, pour travailler l'observation et le repérage.
