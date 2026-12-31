# Prévisualisation sur Vercel, offre gratuite

L'offre Hobby refuse toute tâche qui passe plus d'une fois par jour, et le déploiement entier échoue. `vercel.json` respecte cette limite. L'horaire normal est gardé dans `docs/vercel-pro.json` : le recopier dans `vercel.json` avant l'ouverture, avec l'offre Pro.

## Ce que l'horaire réduit change
- Demande à l'IA coupée, message de Stripe perdu : repris une fois par jour au lieu de toutes les cinq à dix minutes. Le cas normal ne passe pas par ces tâches.
- Rappels de défis, ouverture des tournois et finalistes : une fois par jour, le matin.
- `/statut` : mesuré une fois par jour.
- Vercel ne lance les tâches que sur le déploiement de production, et n'importe quand dans l'heure prévue.

## Réglages dans Vercel
Projet, Settings, Environment Variables. Ne jamais écrire une valeur dans Git ni dans une conversation. Une clé absente ou fausse ferme seulement sa fonction. Le reste du site marche.

- Les noms des réglages en cause s'affichent en haut de `/admin`, pour le rôle administration, et dans les journaux de Vercel à la ligne « Configuration incomplète ».
- Sans secret ou sans base, personne ne peut entrer, donc `/admin` non plus : lire alors les journaux. Sans courriel, la page de connexion reste ouverte et dit qu'aucun lien n'est parti ; les comptes d'essai entrent quand même (plus bas). Un secret absent n'est jamais remplacé par une valeur de rechange.
- L'application refuse encore de démarrer dans trois cas dangereux : une vraie clé Stripe hors production, `BASE_LOCALE=1` en ligne, un secret dans une variable `NEXT_PUBLIC_`. Aussi quand `APP_URL` manque et que Vercel ne donne aucune adresse.

| Variable | Valeur |
|---|---|
| `APP_URL` | L'adresse fixe de la branche, en `https://` |
| `AUTH_SECRET`, `HMAC_SECRET` | Deux valeurs différentes : `openssl rand -base64 32` |
| `DATABASE_URL`, `DATABASE_URL_AUTH` | Neon, avec pool, rôles `architect_app` et `architect_auth` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend, pour les liens de connexion |
| `CRON_SECRET` | `openssl rand -base64 32`, sans lui, les tâches automatiques sont arrêtées |

Stripe et l'IA sont facultatifs. Une clé Stripe d'essai est ignorée, et signalée, si `VERCEL_ENV` vaut `production` : la branche de démonstration doit être une prévisualisation (Settings, Environments, Production : choisir `main`).

## Base Neon, une seule fois
`pnpm db:migrate` seul ne lit aucun fichier `.env` : il vise la base locale, à démarrer avant avec `pnpm db:local`. Pour Neon, mettre dans `.env` (hors Git) `DATABASE_URL_DIRECT` (adresse sans pool, rôle propriétaire de Neon), `DATABASE_URL` et `DATABASE_URL_AUTH` (adresses avec pool, rôles `architect_app` et `architect_auth`, avec deux mots de passe de 16 caractères au moins, à inventer). Contrôle, sans rien écrire ni afficher de secret : `pnpm exec tsx --env-file=.env scripts/verifier-adresses.ts`. Puis :
1. `pnpm exec tsx --env-file=.env scripts/db-migrate.ts --roles` crée les tables et donne ces mots de passe aux deux rôles.
2. `DEMO_AUTORISEE=1 pnpm exec tsx --env-file=.env scripts/db-seed.ts`, seulement pour une base de démonstration vide.

## Comptes pour essayer les parcours
Les adresses de démonstration sont inventées : aucun courriel n'arrive. Cette commande affiche un lien de connexion pour une famille, un enseignant, une école et l'administration, même sans Resend. Elle crée la démonstration si elle manque.

- Sur l'ordinateur, avec `pnpm db:local` et `pnpm dev` : `pnpm comptes:essai`
- En ligne : `DEMO_AUTORISEE=1 pnpm exec tsx --env-file=.env scripts/comptes-essai.ts`, avec dans `.env` `DATABASE_URL_DIRECT` et `APP_URL`, l'adresse du site
- Ajouter `neuf` pour un enseignant et un parent sans rien, `double` pour refaire la double vérification de l'administration

Un lien marche une fois, pendant quinze minutes. Une fenêtre privée par compte. **Un lien ouvre le compte à qui le possède : ne pas le partager.** Dès qu'un vrai compte existe dans la base, le script ne donne plus de lien d'administration. Jamais de données réelles d'élèves dans une prévisualisation.

## Si la connexion ou les jeux d'un élève affichent une erreur
Dans les journaux de Vercel, chercher « Base inutilisable » : la ligne dit si le mot de passe est refusé ou si les tables manquent. Puis lancer `scripts/verifier-adresses.ts` et la migration avec `--roles`.

Pas encore essayé : Neon, Resend et Vercel eux-mêmes.
