Ce composant vous permet de créer des interactions de type glisser-déposer dans vos exercices. C'est un outil particulièrement puissant pour concevoir des activités où les apprenants doivent associer, classer ou positionner des éléments.

### Fonctionnement

Le composant fonctionne avec deux types d'éléments:

- **Éléments déplaçables** (`draggable=true`): Ces éléments peuvent être saisis et déplacés.
- **Zones de dépôt** (`draggable=false`): Ces zones peuvent recevoir des éléments déplaçables.

Lorsqu'un élément déplaçable est déposé dans une zone de dépôt, le contenu (`content`) de l'élément déplaçable est automatiquement copié dans la zone de dépôt. Un même élément déplaçable peut être utilisé plusieurs fois dans différentes zones : c'est ce qui permet, par exemple, d'attribuer une catégorie à chaque ligne d'un tableau.

Le contenu d'une zone remplie peut aussi être glissé vers une autre zone :

- vers une zone vide, il y est **déplacé** et la zone de départ se vide ;
- vers une zone remplie, les contenus des deux zones sont **échangés**.

### Regroupement et restrictions

Pour limiter quels éléments peuvent être déposés dans quelles zones, utilisez la propriété `group`. Les éléments ne peuvent être déposés que dans les zones ayant le même identifiant de groupe.

### Créer un exercice avec plusieurs zones

Un composant `wc-drag-drop` représente **un seul** élément : une étiquette ou une zone. Un exercice en utilise donc
toujours plusieurs, déclarés un par un ou générés par le `builder` avec la fonction `component` :

```ple
etiquette1 = :wc-drag-drop
etiquette1.draggable = true
etiquette1.content = "Chat"

etiquette2 = :wc-drag-drop
etiquette2.draggable = true
etiquette2.content = "Aigle"

mammifere = :wc-drag-drop
oiseau = :wc-drag-drop

form ==
{{ etiquette1 }} {{ etiquette2 }}

Mammifère : {{ mammifere }}

Oiseau : {{ oiseau }}
==

grader == #!lang=js
grade = (mammifere.content === "Chat" && oiseau.content === "Aigle") ? 100 : 0
==
```

Le grader lit la propriété `content` de chaque **zone de dépôt**. L'exemple interactif en bas de page génère les
étiquettes et les zones à partir d'une liste.

### Une seule réponse par zone

Une zone contient **un seul** contenu à la fois : déposer une étiquette dans une zone déjà remplie remplace son
contenu. Pour accepter plusieurs réponses dans une même catégorie, prévoyez plusieurs zones.

### Réinitialisation des zones

Pour vider une zone de dépôt, deux méthodes sont possibles:

- Glissez son contenu vers l'élément déplaçable d'origine
- Cliquez sur le bouton de suppression qui apparaît dans la zone

### Zones multiples (classement)

Avec `multiple: true`, une zone de dépôt reçoit **plusieurs** éléments. Chaque contenu déposé est ajouté à la liste `items` (sans doublon), et `content` n'est pas utilisé.

- Chaque élément déposé s'affiche comme une étiquette. On peut le glisser vers une autre zone, ou le ramener sur un élément déplaçable pour le retirer.
- Le bouton × d'une étiquette la retire de la zone.
- `maxItems` limite le nombre d'éléments (0 pour ne pas limiter).

Le grader lit `items`. Sur écran tactile, les étiquettes ne se déplacent pas d'une zone à l'autre : on les retire avec ×, puis on glisse à nouveau l'élément d'origine.

```python
# grader (sandbox python) : comparer des ensembles, l'ordre de dépôt ne compte pas
ok = set(x for x in (mammiferes.get('items') or []) if isinstance(x, str)) == {'Le chat', 'Le cochon'}
```

### Applications pédagogiques

Ce composant est idéal pour créer des exercices comme:

- Associations de termes avec leurs définitions
- Classification d'éléments dans diverses catégories
- Placement d'étiquettes sur un schéma ou une image
- Reconstitution de séquences ou d'ordres logiques
