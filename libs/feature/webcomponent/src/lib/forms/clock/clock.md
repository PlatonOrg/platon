Ce composant affiche une horloge à aiguilles. L'apprenant la règle en déplaçant les aiguilles, ou on l'utilise simplement pour afficher une heure.

### Régler l'horloge

En mode `set` (par défaut), l'apprenant peut :

- **faire glisser une aiguille** à la souris ou au doigt ;
- **cliquer ou toucher le cadran** : près du centre, l'aiguille des heures vient à cet endroit, et plus loin du centre, celle des minutes ;
- **utiliser le clavier** sur une aiguille (touche Tab pour la sélectionner) :
  - les flèches avancent ou reculent d'un pas (minutes) ou d'une heure ;
  - Page précédente / Page suivante avancent ou reculent de 15 minutes, ou de 3 heures ;
  - Début remet l'aiguille sur 12.

L'aiguille des minutes avance par pas de `step` minutes (1, 5, 15...).

Avec `linked: true` (par défaut), les aiguilles se comportent comme sur une vraie horloge :

- l'aiguille des heures avance avec les minutes ;
- quand l'aiguille des minutes franchit le 12, l'heure change.

### Lire l'état

L'heure réglée est dans `hours` (de 0 à 11) et `minutes` (de 0 à 59). Une horloge à aiguilles ne distingue pas 3 h de 15 h : le grader compare donc les heures **modulo 12**.

```python
# grader (sandbox python)
ok = horloge["hours"] == heure % 12 and horloge["minutes"] == minute
```

Pour afficher une heure à lire sans qu'elle soit modifiable, utilisez `mode: 'read'` : l'apprenant répond alors avec un autre composant, par exemple `wc-input-box`.

### Applications pédagogiques

- Placer les aiguilles pour une heure écrite en chiffres ou en lettres (« neuf heures moins le quart »).
- Lire l'heure sur une horloge affichée.
- Calculer une durée ou l'heure d'arrivée, puis la montrer sur l'horloge.
