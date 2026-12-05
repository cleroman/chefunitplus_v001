# Contribution

1. Créer une branche `feat/...` ou `fix/...`.
2. Documenter le changement et les conséquences de sécurité.
3. Ajouter des tests de refus et de réussite ; aucune modification de rôle depuis le client seul.
4. `npm ci && npm run typecheck && npm test && npm run build`.
5. Migration versionnée ; ne jamais modifier une migration déjà appliquée à la production.
6. PR sans .env, clés, données de scouts, pièces, captures contenant des identités réelles.

Les pull requests doivent préciser le périmètre testé et les dépendances externes non vérifiées.
