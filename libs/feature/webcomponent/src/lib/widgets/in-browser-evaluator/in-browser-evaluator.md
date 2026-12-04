Le composant InBrowserEvaluator permet à l'étudiant de vérifier sa réponse dans son navigateur, sans appel au serveur ni à la sandbox. Il réduit le nombre d'évaluations envoyées au serveur pendant un entraînement.

### Une vérification indicative

Tout ce qui s'exécute dans le navigateur peut être lu et modifié par l'étudiant :

- **aucune note n'est enregistrée** : seul le bouton « Valider » passe par le `grader` du serveur ;
- **le code de correction et `data` sont visibles** dans le navigateur : la réponse attendue n'est pas secrète ;
- ce composant ne doit donc **pas être utilisé dans un examen**.

### Écrire le code de correction

Le code est en JavaScript et s'exécute dans un Web Worker, sans accès à la page ni au réseau. Il dispose de :

- `answer` : l'état du premier composant du formulaire ;
- `answers` : l'état de tous les composants du formulaire, dans l'ordre ;
- `data` : la propriété `data` du composant.

Il affecte `grade` (de 0 à 100) et, si besoin, `feedback`, comme dans un `grader` de la sandbox `node`.

### Partager la correction avec le serveur

Pour éviter d'écrire la correction deux fois, placez-la dans une variable et utilisez-la des deux côtés :

```
check ==
grade = answer.selection === data.expected ? 100 : 0
==

builder == #!lang=js
checker.grader = check
checker.data = { expected }
==

grader == #!lang=js
new Function("answer", "answers", "data", check)(reponse, [reponse], { expected })
==
```

N'utilisez pas `eval` dans le `grader` : il ne verrait pas les variables locales dans la sandbox `node`.

### Limites

Seuls les correcteurs en JavaScript, sans fichier ni processus externe, sont possibles. Une vérification est interrompue après `timeout` millisecondes.
