# Architect : règles permanentes

Jeux éducatifs pour les écoles primaires du Canada. Next.js, Neon, Vercel. Des enfants de moins de 14 ans l'utilisent : en cas de doute, protège l'enfant.

## Design
- `reference/html/` fait foi. Même texte, mêmes couleurs, mêmes tailles, mêmes espacements. N'améliore pas, reproduis.
- Aucune bibliothèque de composants visuels (shadcn, MUI, Chakra). Le détail est dans `docs/design.md`.
- Une page est finie quand `node scripts/fidelite.mjs --ecran <Écran>` affiche OK à toutes ses largeurs.
- Interdit : changer `reference/`, le seuil ou les masques pour faire passer un contrôle.
- Un écran absent des maquettes se construit avec les composants existants et s'ajoute à `docs/decisions.md`.

## Texte
- Français du Canada. L'élève est tutoyé, l'adulte vouvoyé. Phrases courtes. Aucun emoji.
- Aucun faux avis, aucun faux chiffre public, aucune pression sur un enfant.
- Textes dans des fichiers de messages (next-intl), prêts pour l'anglais.

## Code
- TypeScript strict, sans `any`. Validation Zod à chaque entrée du serveur.
- Lecture et écriture des données seulement dans `src/server/`, marqué `server-only`. Une page ne parle jamais à la base directement.
- Chaque action serveur et chaque route : 1. session, 2. droit sur cette ligne précise, 3. validation, 4. limite d'essais, 5. opération, 6. journal si sensible.
- `proxy.ts` redirige et pose les en-têtes. Il ne remplace jamais le contrôle dans `src/server/`.
- Argent en cents entiers. Dates en UTC, affichées en `America/Toronto`.
- Points, prix, quotas et droits sont calculés par le serveur. Le navigateur n'est jamais cru.

## Données personnelles
- Jamais de nom d'élève, de courriel, de jeton, de texte de cours ou de clé dans les journaux techniques, les adresses, les erreurs ou les requêtes à l'IA.
- Élève : prénom, initiale, année scolaire. Rien d'autre.
- Données de démonstration inventées, courriels en `@exemple.ca`.

## Commandes
`pnpm dev`, `pnpm build`, `pnpm test`, `pnpm e2e`, `pnpm fidelite`, `pnpm db:migrate`, `pnpm db:seed`. Crée-les en phase 0 sous ces noms.

Avant chaque commit : types, lint, tests, et fidélité des écrans touchés. Commits petits, en français. Jamais de `push --force`, jamais de secret dans Git.
