Ce composant offre une zone de dessin munie d'un repère. L'apprenant y trace des objets géométriques : points, segments, droites, demi-droites, vecteurs, cercles, polygones et lignes brisées. Il remplace le type `draw` de WIMS (canvasdraw).

### Le repère

- `xmin`, `xmax`, `ymin`, `ymax` délimitent le repère. Avec `height: 0`, la hauteur est calculée pour garder la même échelle sur les deux axes.
- `grid` donne le pas du quadrillage et des graduations, et `axes` affiche les axes.
- `snap` aimante les points : avec `snap: 1`, l'apprenant ne place que des points à coordonnées entières. Avec `snap: 0`, les points sont libres.
- `background` affiche une image étirée sur le repère : une figure à compléter, une carte, un graphique à prolonger…
- `fixedObjects` affiche une figure de départ que l'apprenant ne peut pas modifier.

### Les outils

`tools` liste les outils proposés : `point`, `segment`, `line` (droite), `ray` (demi-droite), `arrow` (vecteur), `circle` (centre puis un point du cercle), `polygon` et `polyline` (ligne brisée). Les boutons d'outil n'apparaissent que s'il y a plusieurs outils. La barre propose toujours **Annuler**, **Gomme** (toucher un objet pour le supprimer) et **Tout effacer**.

- Un point se place d'un clic ou d'un toucher.
- Un segment, une droite, une demi-droite, un vecteur ou un cercle demandent deux points.
- Pour un polygone, on place les sommets, puis on reclique sur le premier sommet ou on appuie sur **Terminer**.
- Pour une ligne brisée, on reclique sur le dernier sommet ou on appuie sur **Terminer**.

`maxObjects` limite le nombre d'objets tracés.

### Clavier

La zone de dessin peut recevoir le focus (touche Tab) :

- les flèches déplacent un curseur d'un pas (`snap`, sinon `grid`) ; avec Maj, de cinq pas ;
- Entrée ou Espace placent un point au curseur ;
- Échap annule le tracé en cours ;
- Suppr ou Retour arrière annule le dernier point ou le dernier objet.

Chaque action est annoncée aux lecteurs d'écran.

### Lire l'état dans le grader

`objects` contient la liste des objets tracés, au format `{type, points}`, avec les coordonnées dans le repère. Un cercle a aussi un `radius`. Exemple :

```json
[
  { "type": "point", "points": [[1, 3]] },
  {
    "type": "line",
    "points": [
      [0, -1],
      [1, 1]
    ]
  },
  {
    "type": "circle",
    "points": [
      [0, 0],
      [3, 4]
    ],
    "radius": 5
  }
]
```

Pour une droite, les deux points ne sont que deux points de passage choisis par l'apprenant. Le grader doit donc vérifier la **droite**, pas les points. Par exemple, pour tester qu'elle est bien `y = 2x - 1` :

```python
(x1, y1), (x2, y2) = droite["points"]
ok = abs(y1 - (2 * x1 - 1)) < 0.1 and abs(y2 - (2 * x2 - 1)) < 0.1
```

Comme pour tout composant, l'état est envoyé par le navigateur : le grader recalcule la réponse attendue et ignore les champs qu'il n'attend pas.

### Applications pédagogiques

- Placer des points de coordonnées données, ou les sommets d'une figure.
- Tracer la droite d'équation donnée, une tangente, une médiatrice.
- Construire le symétrique d'une figure (`fixedObjects`), compléter une figure sur une image de fond.
- Tracer un cercle de centre et de rayon donnés, un vecteur, un polygone.
