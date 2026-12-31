# Données

## Connexion
- Postgres standard avec Drizzle, sans fonction propre à Neon : le changement d'hébergeur doit rester possible.
- Adresse avec pool pour l'application, adresse directe pour les migrations.
- Fonctions Vercel dans la région la plus proche de la base.
- Rôle `architect_app` avec connexion, non propriétaire des tables, sans `BYPASSRLS`. Les migrations utilisent un autre rôle.
- Une branche Neon par prévisualisation. **Jamais de données réelles dans une prévisualisation.**

## Tables
**Identité** : `users`, `accounts`, `sessions`, `verifications`, `two_factor` (Better Auth) ; `memberships` (personne, école, rôle) ; `staff_roles` ; `invitations`.
**École** : `schools`, `school_domains`, `classes`, `class_teachers`, `class_codes`, `enrollments`.
**Élève** : `students` (prénom, initiale, année, pseudo, avatar), `student_credentials` (empreintes de l'image et de la carte), `student_sessions`, `student_settings`, `guardianships`.
**Accords** : `consent_versions`, `consents` (portée, oui ou non, moment, signataire). On ajoute, on ne modifie jamais.
**Contenu** : `courses`, `course_files`, `course_sentences`, `lessons`, `game_templates`, `game_template_versions`, `games`, `game_versions`, `game_items` (avec phrase source), `library_items`, `reviews`.
**Travail** : `assignments`, `assignment_targets`, `attempts`, `attempt_events`, `skill_progress`, `submissions`, `feedback`, `teams`, `team_phrases`.
**Jeu** : `brick_ledger` (mouvements, jamais un simple total), `house_items`, `badges`.
**Tournois** : `tournaments`, `leagues`, `tournament_entries`, `titles`, `appeals`.
**Échanges** : `threads`, `messages`, `notifications`, `announcements`, `support_tickets`.
**Paiement** : `billing_customers`, `subscriptions`, `licences`, `invoices`, `refunds`, `stripe_events`, `quotes`.
**IA** : `ai_jobs`, `ai_usage`, `usage_counters`.
**Sécurité** : `auth_events`, `audit_log`, `rate_limits`, `email_domain_rules`, `network_blocks`, `security_alerts`, `data_requests`.

## Règles
- Identifiants publics non devinables (UUID v7 ou équivalent). Jamais un numéro qui se suit.
- Contraintes dans la base : clés étrangères, unicité, `CHECK`, index sur chaque clé étrangère et chaque filtre courant.
- Compteurs et quotas : une seule requête atomique, jamais « lire puis écrire ».
- Résultat hors ligne : identifiant créé par l'appareil, unique en base.
- Migrations relues, compatibles avec la version précédente de l'application.

## Accès par ligne
RLS activée et forcée sur toutes les tables de personnes. Chaque opération passe par une transaction qui pose l'identité avec `SET LOCAL`. Sans identité, aucune ligne ne sort. Le contrôle dans `src/server/` reste obligatoire : ce sont deux barrières.

| Donnée | Élève | Enseignant | Parent | École | Équipe |
|---|---|---|---|---|---|
| Profil élève | Le sien | Ses classes | Ses enfants | Compte seulement | Avec motif |
| Parties de classe | Les siennes | Ses classes | Ses enfants | Par niveau | Avec motif |
| Parties à la maison | Les siennes | **Non** | Ses enfants | Non | Avec motif |
| Note privée | Non | Son auteur | Non | Non | Non |
| Messages | Non | Ses fils | Ses fils | Non | Sur signalement |
| Paiement | Non | Le sien | Le sien | Le sien | Finance |

## Conservation
- Élève : tant que le compte sert, puis effacé au plus tard 12 mois après la dernière utilisation.
- Tentatives de connexion : 90 jours. Compteurs : 24 heures. Fichiers de cours : effacés quand l'enseignant les retire.
- Paiements : durée légale, à confirmer. Suppression de compte : 30 jours au plus, y compris fichiers et services externes.

## Démonstration
`pnpm db:seed` crée le monde des maquettes : Mélanie Gagnon, la classe 4e A à 28 élèves, Naomi K., Nadia Keïta, l'École des Érables à 340 élèves. Les écrans réels doivent afficher les mêmes chiffres que les maquettes. Le script refuse de tourner en production. Pour créer ou retirer la démonstration en ligne : [comptes-essai.md](comptes-essai.md).
