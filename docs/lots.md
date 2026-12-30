# Consigne commune des lots d'écrans

Lis avant de commencer : `CLAUDE.md`, `docs/composants.md`, `docs/acces.md`, `docs/base.md`, `docs/design.md`, `docs/fonctionnalites.md`, `docs/decisions.md`, `docs/avancement.md`, puis tes lignes de `docs/ecrans.md` et tes parcours de `docs/flows.md`.

## Ta copie
- Travaille dans ta copie isolée, jamais dans le dossier principal. Vérifie qu'elle contient le dernier commit de `main`, sinon fusionne `main` dans ta branche.
- `pnpm install`, puis `PORT_BASE_LOCALE=<ta base> pnpm db:local`, `db:migrate`, `db:seed`.
- `pnpm build`, puis `FIDELITE=1 BASE_LOCALE=1 APP_URL=http://localhost:<port> pnpm exec next start -p <port>`.
- `pnpm fidelite --app http://localhost:<port> --ecran A,B` ; `APP_URL=http://localhost:<port> pnpm e2e`.
- Photos des maquettes, lecture seule : `/Users/abs/Desktop/architect-kit/.captures/.fidelite/<Écran>-<largeur>.ref.png`.
- Ports interdits : 3000 (autre projet du propriétaire), 3100 et 54329 (dossier principal), ceux des autres lots. N'arrête que ce que tu as lancé.
- 8 Go de mémoire partagés : une tâche lourde à la fois. Pendant la mise au point, contrôle seulement l'écran modifié.

## Le travail
- `node scripts/convertir.mjs <Écran>` donne un brouillon à nettoyer.
- Le même composant sert à `/ref` (données de `src/fixtures/`) et à la vraie route (données de `src/server/`).
- Aucun bouton mort, aucune donnée de démonstration en dur dans une vraie route. Un bouton qui dépend d'une phase future (jeux, IA, exports, paiement) mène à la route prévue de `src/routes.ts`, et tu le listes dans ton rapport.
- États chargement, vide et erreur. Une suppression simple s'annule pendant 10 secondes.
- Chaque action a ses cas dans `tests/acces/<lot>.ts`. Parcours dans `tests/e2e/<lot>.spec.ts`. Clavier et 320 px vérifiés.

## Pièges déjà rencontrés
- Une liste (`select`) contrôlée dans `<form action={…}>` revient à sa première valeur après la réponse. Utilise `onSubmit` avec `startTransition`, comme `src/ecrans/site/EcoDevis/Formulaire.tsx`.
- Dans un parcours Playwright, attends le courriel avec `lienRecu(adresse, Date.now())` pris juste avant l'envoi, sans marge : sinon le test reprend un ancien lien.
- Un formulaire en `onSubmit` s'écrit `<Formulaire>`, jamais `<form>` : un envoi fait avant que la page soit prête n'est ni perdu ni mis dans l'adresse. `tests/unit/formulaires.test.ts` le vérifie.
- Le Mac se met en veille sur batterie et fausse les tests longs : préfixe les commandes longues par `caffeinate -i`. Des échecs par paires avec des durées impossibles viennent de là.
- Un test instable se diagnostique. Il ne se relance pas jusqu'au vert.

## Interdit
`reference/`, `scripts/fidelite.mjs`, le seuil, les masques, le schéma, `src/ui/`, `src/styles/`, la configuration, `src/server/securite`, `src/server/acces` et `src/server/db`. Pour un besoin partagé : termine le reste et décris la demande exacte dans ton rapport. Pas de service externe, pas d'autre agent, pas de push, pas de fusion dans `main`.

## Sortie
Fidélité à toutes les largeurs, types, lint, tests, e2e du lot et build au vert. Commits petits, en français. Arrête ton serveur et ta base.

Rends : branche et chemin de la copie ; par écran, fidélité (sortie réelle), boutons reliés, ce qui manque ; demandes partagées ; ce qui n'est pas fini, franchement.
