# Prévisualisation sur Vercel, offre gratuite

L'offre Hobby refuse toute tâche qui passe plus d'une fois par jour, et le déploiement entier échoue. `vercel.json` respecte cette limite. L'horaire normal est gardé dans `docs/vercel-pro.json` : le recopier dans `vercel.json` avant l'ouverture, avec l'offre Pro.

## Ce que l'horaire réduit change
- Demande à l'IA coupée, message de Stripe perdu : repris une fois par jour au lieu de toutes les cinq à dix minutes. Le cas normal ne passe pas par ces tâches.
- Rappels de défis, ouverture des tournois et finalistes : une fois par jour, le matin.
- `/statut` : mesuré une fois par jour.
- Vercel ne lance les tâches que sur le déploiement de production, et n'importe quand dans l'heure prévue.

## Réglages dans Vercel
Projet, Settings, Environment Variables. Ne jamais écrire une valeur dans Git ni dans une conversation. Sans les six premiers, l'application refuse de démarrer et nomme ce qui manque dans les journaux.

| Variable | Valeur |
|---|---|
| `APP_URL` | L'adresse fixe de la branche, en `https://` |
| `AUTH_SECRET`, `HMAC_SECRET` | Deux valeurs différentes : `openssl rand -base64 32` |
| `DATABASE_URL`, `DATABASE_URL_AUTH` | Neon, avec pool, rôles `architect_app` et `architect_auth` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend, pour les liens de connexion |
| `CRON_SECRET` | `openssl rand -base64 32`, exigé en production |

Stripe et l'IA sont facultatifs : sans clé, ces écrans disent que le service est fermé. Une clé Stripe d'essai est refusée si `VERCEL_ENV` vaut `production` : la branche de démonstration doit être une prévisualisation (Settings, Environments, Production : choisir `main`).

## Base Neon, une seule fois
`pnpm db:migrate` seul ne lit aucun fichier `.env` : il vise la base locale, à démarrer avant avec `pnpm db:local`. Pour Neon, mettre dans `.env` (hors Git) `DATABASE_URL_DIRECT` (adresse sans pool, rôle propriétaire de Neon), `DATABASE_URL` et `DATABASE_URL_AUTH` (adresses avec pool, rôles `architect_app` et `architect_auth`, avec deux mots de passe de 16 caractères au moins, à inventer). Contrôle, sans rien écrire ni afficher de secret : `pnpm exec tsx --env-file=.env scripts/verifier-adresses.ts`. Puis :
1. `pnpm exec tsx --env-file=.env scripts/db-migrate.ts --roles` crée les tables et donne ces mots de passe aux deux rôles.
2. `DEMO_AUTORISEE=1 pnpm exec tsx --env-file=.env scripts/db-seed.ts`, seulement pour une base de démonstration vide.

Les comptes de démonstration sont en `@exemple.ca` et entrent par un lien reçu par courriel : en ligne, personne ne reçoit ce lien. Pour présenter, créer un compte avec sa propre adresse. Jamais de données réelles d'élèves dans une prévisualisation.

Pas encore essayé : Neon, Resend et Vercel eux-mêmes.
