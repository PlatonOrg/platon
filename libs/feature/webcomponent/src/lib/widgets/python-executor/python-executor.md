Le composant PythonExecutor permet à l'étudiant de tester son code Python dans son navigateur avant de valider sa réponse.

### Fonctionnement

Le code s'exécute sur le poste de l'étudiant avec Pyodide (Python 3.10 compilé pour le navigateur). Il ne passe pas par la sandbox et n'envoie rien au serveur. Le test n'a aucun effet sur la note : l'évaluation reste celle du `grader`.

Python est téléchargé au premier clic (plusieurs Mo), ce qui peut prendre quelques secondes.

### Lier le composant à un éditeur

Placez le composant dans le `form`, avec un `wc-code-editor`. Il exécute le premier éditeur du formulaire. S'il y en a plusieurs, indiquez lequel avec `editorCid`.

### Limites

- Seule la bibliothèque standard de Python est disponible.
- `input()` lit les lignes du champ « Entrées » : si elles manquent, le programme s'arrête sur une erreur `EOFError`.
- Le réseau et les fichiers de l'exercice ne sont pas accessibles.
- Une exécution est interrompue après `timeout` millisecondes.
- Comme le code tourne chez l'étudiant, ce composant ne doit pas servir à vérifier une réponse.
