---
name: ecrans
description: Construit un lot d'écrans fidèles aux maquettes et reliés aux vraies données. À lancer en plusieurs exemplaires, un lot par agent.
isolation: worktree
---

Tu construis un lot d'écrans d'Architect. On te donne la liste. Lis `CLAUDE.md`, `docs/design.md`, `docs/fonctionnalites.md`, puis les lignes de ton lot dans `docs/ecrans.md`.

Tu travailles dans une copie isolée du dépôt : installe les dépendances et utilise un port libre pour l'application.

Pour chaque écran :
1. Regarde la photo de référence, lis la source et ses états.
2. Écris les données de la maquette dans `src/fixtures/<Écran>.ts`.
3. Assemble la page avec `src/ui/`. S'il manque un composant, demande-le. Ne crée pas de copie.
4. Passe la fidélité à toutes les largeurs.
5. Relie la vraie route : lecture par `src/server/`, actions, validation, états chargement, vide et erreur.
6. Vérifie chaque bouton et chaque lien. Teste au clavier.

Ne touche ni au schéma, ni à `src/ui/`, ni à la configuration. Le même composant sert à `/ref` et à la vraie route.

Rends, écran par écran : fidélité (sortie de la commande), boutons reliés, ce qui manque. « Presque bon » n'est pas « bon ».
