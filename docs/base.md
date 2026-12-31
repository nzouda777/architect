# Base de données

Guide pour les agents qui lisent ou écrivent des données. Règles d'origine : `docs/donnees.md`. Seul l'agent `donnees` change `src/server/db/`.

## Commandes

| Commande | Effet |
|---|---|
| `pnpm db:local` | Démarre la base locale dans `.pgdata` (port 54329). `arret` l'arrête, `neuf` l'efface et la recrée |
| `pnpm db:migrate` | Applique les migrations manquantes, puis ajoute les données du socle qui manquent. En production aussi |
| `pnpm db:seed` | Crée le monde des maquettes. Relançable. Refuse la production |
| `pnpm db:migrate:neon`, `admin:creer`, `demo:creer`, `demo:retirer` | Les mêmes gestes sur la base de `.env` : voir [comptes-essai.md](comptes-essai.md) |
| `pnpm test` | Démarre une base jetable et joue les tests d'accès. `pnpm test --project unit` va sans base |
| `pnpm db:explain` | 10 000 élèves inventés, puis mesure des listes. Environ une minute |
| `pnpm db:generate` | Écrit une migration après un changement du schéma. À relire à la main |

## Le socle : ce qu'il faut pour marcher sans démonstration

`src/server/db/socle/`, appliqué par `pnpm db:migrate` dans une transaction. Il ajoute ce qui manque et ne change jamais une ligne présente : un réglage de l'équipe reste. Pour changer une ligne déjà livrée, écris une migration.

| Table | Contenu livré |
|---|---|
| `game_templates`, `game_template_versions` | 13 modèles, chacun avec une version 1 en service |
| `skills` | 7 notions |
| `consent_versions` | Version 1, textes de CptAccord |
| `house_catalog`, `badges`, `team_phrases` | 5 décors, 6 badges, 4 phrases d'équipe |
| `platform_settings` | Réglages de l'IA, règles de courriel, arrêts d'urgence (tous éteints) |
| `games`, `game_versions`, `game_items` | 13 jeux d'Architect, un par modèle, sans propriétaire ni validateur |

Restent vides, et c'est voulu : `tournaments` et `leagues` (l'équipe les crée), `email_domain_rules` (la liste livrée avec le paquet sert déjà), `service_checks`, `service_incidents` et `metrics_daily` (mesures), `staff_roles` (aucune personne n'est livrée).

**Textes d'accord.** `socle/accords.ts` est la seule source. Une version publiée ne change jamais : ajoute une version au bout de la liste. `pnpm db:migrate` s'arrête si un texte publié a bougé, et `tests/base/socle.test.ts` garde une empreinte de chacun. `{classe}` devient « la classe 4e A » ou « sa classe » avec `texteAccord()`, à l'écran, dans la copie par courriel et dans le registre.

Une base locale créée avant le socle a d'autres textes en version 1 : `pnpm db:local neuf`.

En local, aucun fichier `.env` n'est nécessaire : les adresses viennent de `.pgdata/acces.json`, créé avec des mots de passe au hasard.
`DATE_DEMO=2026-12-29T23:00:00-05:00` fige l'heure des écrans. Lis l'heure avec `maintenant()` de `@/server/horloge`, jamais pour la sécurité.

## Rôles

| Rôle | Adresse | Peut |
|---|---|---|
| `architect_migration` | `DATABASE_URL_DIRECT` | Migrations et démonstration. Jamais dans l'application |
| `architect_app` | `DATABASE_URL` | Tout le reste, sous RLS |
| `architect_auth` | `DATABASE_URL_AUTH` | Tables de Better Auth et fonctions `connexion.*`, rien d'autre |
| `architect_interne` | aucune connexion | Possède les fonctions de contrôle |

Les migrations créent les rôles sans mot de passe. En ligne, la personne qui déploie les pose elle-même, puis remplit les variables.

## Lire et écrire

Toute opération passe par une identité. Importe depuis `@/server/db`.

```ts
import { avecAdulte, t } from "@/server/db";
import { eq } from "drizzle-orm";

const classes = await avecAdulte({ userId, espace: "enseignant" }, (tx) =>
  tx.select().from(t.classes).where(eq(t.classes.id, classeId)),
);
if (classes.length === 0) notFound(); // absent ou interdit : même réponse
```

| Fonction | Pour |
|---|---|
| `avecEleve(eleveId, …)` | L'élève connecté |
| `avecAdulte({ userId, espace }, …)` | Enseignant, famille ou école. L'espace limite les droits |
| `avecEquipe({ userId }, …)` | Équipe Architect. Aucun élève visible |
| `avecDossier({ userId, eleveId, motif }, …)` | Équipe, un seul élève, accès écrit au journal |
| `avecSysteme(tache, …)` | Tâche planifiée, message de Stripe, formulaire public. Jamais pour afficher une page |
| `sansIdentite(…)` | Visiteur : tables de référence seulement |

À respecter :
1. **Filtre toujours toi-même** par classe, élève ou propriétaire. La RLS est la seconde barrière. Sans filtre, Postgres parcourt toute la table.
2. Pas d'appel réseau (IA, Stripe, courriel) dans une transaction. Elle s'arrête après 15 secondes.
3. Si la personne ne peut pas relire la ligne qu'elle ajoute, crée l'identifiant avec `uuidV7()` et n'utilise pas `returning`.
4. Ne montre jamais l'erreur de Postgres et ne l'écris pas dans un journal : elle contient les valeurs.
5. Quotas : `consommerQuota` rend `null` à la limite. Rends la place avec `rendreQuota` si l'IA échoue. Essais : `compterEssai`, avec une clé hachée.
6. Points : crée la partie, puis passe-la à `terminee` avec les points calculés par le serveur. La base ajoute les briques, le meilleur résultat et le défi fini.
7. Accords, journaux et mouvements de briques : on ajoute, on ne modifie jamais.

Codes utiles : `42501` droit refusé, `23505` déjà fait, `23514` règle non respectée.

## Pour l'agent `acces`

Better Auth utilise `baseAuth()` de `@/server/db/connexion`, avec :
- `drizzleAdapter` et la correspondance `user: users, session: sessions, account: accounts, verification: verifications, twoFactor: twoFactor, rateLimit: authRateLimits` ;
- `advanced.database.generateId: "uuid"`, pour laisser la base créer les identifiants ;
- `rateLimit.storage: "database"` ;
- lien magique : `storeToken: "hashed"`, `expiresIn: 900`. Son adresse de vérification est un GET qui consomme le jeton : il faut une page « Entrer » avec un bouton ;
- pas de mot de passe : `accounts.password` doit rester vide, la base le refuse. L'effacement d'un compte passe par `app.effacer_compte()`.

Avant que l'identité existe, seules ces fonctions répondent, par `architect_auth` :

| Fonction | Rend |
|---|---|
| `connexion.eleves_par_code(code)` | Prénoms des élèves avec accord, si le code est valide |
| `connexion.eleve_par_carte(empreinte)` | L'élève de la carte |
| `connexion.entrer_par_image(eleve, code, carte, image, session, expire)` | `ouvert`, `faux`, `bloque` ou `refuse`. Trois erreurs ferment l'image et préviennent l'enseignant |
| `connexion.entrer_par_carte`, `entrer_par_parent` | Ouvre une session |
| `connexion.session_eleve(empreinte)`, `fermer_session_eleve` | L'élève de la session, 12 heures au plus |
| `connexion.accord_par_jeton`, `repondre_accord` | La demande d'accord et sa réponse, une seule fois |
| `connexion.invitation_par_jeton` | L'invitation à montrer avant la connexion |

Jetons, images et cartes arrivent **déjà hachés** par le serveur. La base ne reçoit jamais la valeur en clair. Appelle `compterEssai` avant chaque fonction : elles ne limitent pas les essais, sauf l'image.

Ajouté par la migration `0004_acces_connexion` :
- tables `known_devices` (appareils déjà vus) et `family_devices` (appareil ouvert aux enfants par un parent), lues par `architect_auth` seulement ; colonnes `sessions.last_active_at`, `sessions.mfa_at` et `users.spaces` ;
- `connexion.session_adulte` : état de la session, rôles et espaces en une requête ;
- `connexion.ouvrir_famille`, `profils_famille`, `fermer_famille`, `etat_carte`, `choisir_image` : appareil familial, carte et première image ;
- `connexion.courriel_accord`, `signataire_accord`, `refuser_accord`, `rouvrir_accord`, `app.demander_accord` : demande d'accord ;
- `app.compter_essai` avec un plafond, `oublier_essais`, `app.fermer_mon_compte`, `app.purger_acces`, `connexion.fermer_tout`.

Une fois connecté, par `architect_app` : `app.accepter_invitation`, `app.rattacher_enfant`, `app.rejoindre_classe`, `app.rejoindre_ecole`.

Ajouté par `0005_partage_import`, `0006_taches` et `0007_exports_objets` :
- `app.ecole_rapport` et `app.ecole_synthese` ne comptent que les élèves dont le parent accepte le partage. Le seuil de 10 vient après ;
- `app.titres_joues` : le titre d'un jeu joué, rien d'autre ; `app.ouvrir_code_classe` et `app.changer_de_classe` : import d'école, direction seulement ;
- `app.eleves_a_effacer`, `app.effacer_eleve`, `app.effacer_compte` : tâches seulement. Le compte part, les factures restent sans nom, un jeu déjà joué est retiré sans auteur ni phrase du cours ;
- `exports` vise un jeu, un défi, un élève ou une leçon. On n'exporte que ce qu'on peut lire. Un bilan disparaît pour l'enseignant si le partage est retiré.

Ajouté par `0008_suspension` : `app.changer_suspension(compte, suspendre)`, administration seulement. `architect_app` n'écrit plus `users.status` ni `users.erase_by` : avant, le support pouvait changer l'état d'un administrateur.

Ajouté par `0009_badges_classement` :

| Appel, par l'élève connecté | Rend |
|---|---|
| `app.mes_badges()` | Six lignes `badge, gagne_le, nouveau, fait, sur`. Donne ce qui est gagné. « nouveau » n'est vrai qu'une fois |
| `app.ouvrir_lecon(leçon)` | À l'affichage. La base note l'heure |
| `app.finir_lecon(leçon)` | Au bouton de fin. Note la leçon lue et rend les minutes ajoutées, trente au plus. Vide : leçon fermée |
| `app.classement_classe(classe)` | `rang, pseudo, briques, moi`. Zéro ligne, sans dire pourquoi, si une condition manque |

- `student_badges` : `architect_app` lit, n'écrit plus. Le seul chemin est `app.mes_badges()`.
- `attempts.clue_shared` : écrit par la base à la fin d'une partie d'équipe. L'élève ne peut ni l'écrire, ni lever un doute (`a_verifier`) sur sa partie.
- Classement de classe : `student_settings.class_ranking`, fermé au départ, que l'élève seul peut changer. `classes.ranking_closed`, pour l'enseignant. Il faut aussi l'accord « tournois ».
- `app.classement` et `app.finale_presence` ignorent un accord retiré, `app.mon_equipe` et `app.equipes_de_l_eleve` un élève parti, tout de suite.
- Un jeu privé reçu d'une équipe se voit (titre, modèle), sans `game_versions` ni `game_items`. Le serveur lit le contenu avec `avecSysteme`, après avoir contrôlé l'équipe.

Ajouté par `0010_contestations_reglages` : `app.trancher_contestation(contestation, accepter, motif)`, administration seulement, rend `fait`, `deja`, `motif` ou `refuse`. Elle écrit déjà le journal : l'action qui l'appelle n'a pas de `journal`. L'équipe peut écrire une nouvelle à un adulte, jamais à un élève. Colonnes `game_templates.only_grade` et `assignments.difficulty`, pas encore lues.

Ajouté par `0011_rabais_tvp` : `invoices.discount_cents`, la part de `credit_cents` qui est un rabais (vide : partage inconnu), et `invoices.pst_cents`, la part de `qst_cents` qui est une TVP, tenue par la base. Ces deux parts sont **déjà** dans le total : ne les ajoute pas.

## Tâches planifiées

Une route par tâche, un module dans `src/server/taches/`. `routeTache` vérifie `CRON_SECRET`. `jouer(tâche, période, faire)` empêche deux passages en même temps et laisse reprendre après un échec (`job_runs`). Heures en UTC.

Horaire de l'offre Pro (`docs/vercel-pro.json`). `vercel.json` suit pour l'instant l'offre gratuite, une fois par jour au plus : `docs/previsualisation.md`.

| Tâche | Quand | Ce qu'elle fait |
|---|---|---|
| `defis` | chaque heure | Rappels et ouverture des défis |
| `ligues` | chaque heure | Ouvre, nomme dix finalistes le matin de la finale, ferme. Un titre attend la validation d'une personne |
| `service` | 15 minutes | Mesure `jeux` et `connexion`. N'écrit rien pour un service sans sonde |
| `nuit` | 8 h | Sessions, journaux, adresses temporaires |
| `effacement` | 8 h 15 | Comptes et élèves à effacer, douze mois sans activité, exports périmés. Les fichiers partent avant les lignes |
| `mesures` | 8 h 30 | Chiffres de la veille. Pas de donnée, pas de ligne |
| `analyses` | 8 h 45 | « Ce qui bloque », sur 28 jours de classe, sans IA, et la courbe de la semaine |
| `accords` | 14 h à 20 h | Relance après sept jours de silence, deux au plus |
| `bilans` | dimanche soir | Écrit les bilans dès 18 h à Toronto, puis vide la file de courriels |

Un courriel de tâche passe par `mettreEnFile` et `viderFile` (`src/server/courrier/file.ts`). `pnpm db:explain` chronomètre aussi les tâches sur 10 000 élèves.

## Changer le schéma

1. Modifie `src/server/db/schema/`, puis `pnpm db:generate`.
2. Ajoute à la migration : `ENABLE` et `FORCE ROW LEVEL SECURITY`, les droits, les règles. Sans droit, personne ne lit la table.
3. Écris le test d'accès croisé avant la requête. `tests/base/catalogue.test.ts` échoue si la RLS ou un index de clé étrangère manque.
4. N'utilise pas `.desc()` dans un index : Drizzle écrit `DESC NULLS LAST`, que `ORDER BY … DESC` n'utilise pas.
5. Une migration publiée ne change plus. Ajoute la suivante, compatible avec la version en ligne.

## Données sans source, ou contradictoires

Valeurs affichées que la base ne peut pas donner :

| Écran | Donnée | Proposition |
|---|---|---|
| Ressource | « 25 minutes » et texte exact des exercices de la fiche | Contenu de démonstration dans les messages. Le texte modifié va dans `exports.options` |
| PrfAbonnement | Le code d'école se saisit, mais aucun écran ne l'affiche à la direction | `schools.join_code` existe. L'envoyer avec la licence, ou l'ajouter à EcoCompte |
| AboPaiement, ProPaiement | Code promo | Codes promotionnels de Stripe, rien dans la base |
| ElvProfil | « Niveau 4, encore 60 briques » | Réglé : 100 briques par niveau, sur les briques gagnées. Un achat ne compte pas (`src/server/eleve/niveau.ts`) |
| Admin et listes | Chiffres de la plateforme (6 140 élèves, 9 490 $) | `metrics_daily`, écrit chaque nuit par `mesures`. Sans source : `ia_budget_pourcent`, `ia_lignes_gardees_pourcent` |
| Suivi, FamBilan | Phrases « Ce qui bloque », bilan de la semaine | `student_insights` écrit par `analyses`, `weekly_reports` par `bilans` |

Contradictions entre maquettes. La démonstration suit la première colonne citée :

| Sujet | Maquettes | Choix |
|---|---|---|
| Temps de Naomi | PrfFiche 2 h 10, Suivi 40 min, FamAccueil 1 h 50 | 40 min de jeu et 90 min de leçon en classe (2 h 10), 110 min de jeu en tout (1 h 50). Les trois tombent juste |
| Défi en retard de Naomi | PrfFiche « 1 en retard », FamAccueil « 1 à rendre vendredi » | À rendre vendredi : PrfFiche affichera 0 en retard |
| Accords de 4e A | PrfAccueil « 3 parents n'ont pas répondu », EcoDonnees compte des refus | 2 attentes et 1 refus. Le 3 compte les accords manquants |
| Jacob | Résultats visibles, mais accord manquant | Ancien accord valable, renouvellement en attente |
| Badges de Naomi | ElvProfil 4 badges sur 6, PrfFiche et FamBilan 6 défis finis | 4 badges en base. Avec six défis finis, le premier appel de `app.mes_badges()` lui donne « cinq-defis » : l'écran en montrera 5 |
| Tournois de Naomi | ElvTournoi 4e, FamDonnees case éteinte | Accord donné |
| Places de l'offre Famille | FamEnfant « 1 sur 3 », CptProfils deux enfants | Deux enfants : l'écran affichera 2 sur 3 |
| Quota d'IA | PrfAbonnement 23 sur 60, CoursIA et PrfLimite sur 5 | Mélanie 23 sur 60 (Pro). David Lavoie 3 sur 5, Julie Benoit 5 sur 5 |
| Sophie Roy | Deux écoles, deux statuts | Deux personnes |
| Courriel du reçu | ProPaiement et ProOk montrent celui de Nadia | Celui de la personne connectée |
| Classement | ElvTournoi affiche Étoile7 avant Castor12, avec les rangs 2 et 1 (podium) | 290 points pour Castor12, premier |
| Titre | ElvTitre « pour janvier », gagné après la finale | Titre daté du 31 janvier 2027 |

## Écrans et tables

108 tables. Les colonnes sont dans `src/server/db/schema/`, un fichier par domaine.

### Site public

| Écran | Source ou écriture |
|---|---|
| Accueil | aucune donnée. Essai du jeu dans le navigateur |
| Fonctionnalites | aucune donnée |
| Tarifs | aucune donnée. Prix dans Stripe |
| Inscription | Better Auth, `users`, `memberships`, `classes`. Contenu préparé avant : dans le navigateur, puis `courses` |
| APropos | aucune donnée |
| Contact | Écrit `support_tickets` (source `contact`) |
| Legal | aucune donnée. Texte exact des accords : `consent_versions` |
| SitEnseignants | aucune donnée |
| SitFamilles | aucune donnée |
| SitEcoles | aucune donnée |
| SitJeux | `game_templates` |
| SitAide | aucune donnée (articles dans les messages) |
| SitArticle | Écrit `help_votes` |
| SitStatut | `service_checks`, `service_incidents` |

### Compte

| Écran | Source ou écriture |
|---|---|
| CptConnexion | Better Auth, `auth_events`, `rate_limits`, `email_domain_rules` |
| CptLien | `verifications` |
| CptExpire | `auth_events` |
| CptDouble | `two_factor` |
| CptEleve | `connexion.eleves_par_code()`, `connexion.eleve_par_carte()` |
| CptImage | `connexion.entrer_par_image()` |
| CptProfils | `students`, `guardianships`, `connexion.entrer_par_parent()` |
| CptParent | Better Auth, `sessions` |
| CptAccord | `connexion.accord_par_jeton()`, `connexion.repondre_accord()`, `consent_versions` |
| CptAccordOk | `consents`, puis `app.rattacher_enfant()` |
| CptRefus | `consents`, `consent_requests` |
| CptInvitation | `connexion.invitation_par_jeton()`, `app.accepter_invitation()` |
| CptBloque | `rate_limits`, `student_credentials` |
| CptMail | `verifications`, `email_log` |
| CptAppareils | `sessions`, `auth_events` |

### Paiement

| Écran | Source ou écriture |
|---|---|
| AboOffre | `subscriptions`, `billing_customers` |
| AboPaiement | `subscriptions`, `billing_customers`, `invoices` |
| ProPaiement | `subscriptions`, `billing_customers`, `invoices` |
| PayErreur | aucune donnée |
| PayAttente | `invoices`, `stripe_events` |
| Pay3DS | aucune donnée (écran de la banque) |
| PayRefus | `invoices` |
| PayOk | `invoices`, `subscriptions` |
| ProOk | `invoices`, `subscriptions` |
| AboRecu | `invoices` |
| AboGestion | `subscriptions`, `billing_customers`, `invoices` |
| AboCarte | `billing_customers` |
| AboChanger | `subscriptions` |
| AboChange | `subscriptions`, `invoices` |
| AboAnnuler | `subscriptions` (`cancel_reason`), `students` |
| AboArrete | `subscriptions` |
| AboEchec | `subscriptions` (`grace_until`, `next_retry_at`), `invoices` |
| AboRegle | `subscriptions`, `invoices` |
| AboRembourse | `invoices`, écrit `refunds` |
| AboRembOk | `refunds` |

### Élève

| Écran | Source ou écriture |
|---|---|
| Monde | `game_templates`, `students`, `brick_ledger`, `notifications`, `play_time`, `play_limits` |
| JeuMots | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuPhare | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuCalcul | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuTri | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuPaires | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuPhrase | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| Arcade | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events`, `brick_ledger` |
| JeuIntro | `games`, `game_templates` |
| JeuLettres | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuBingo | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuCartes | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuTrous | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuFrise | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuGeo | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuEnquete | `games`, `game_versions`, `game_items`, `attempts`, `attempt_events` |
| JeuFin | `attempts`, `brick_ledger` |
| ElvBienvenue | `students`, `student_settings` |
| ElvMaison | `house_catalog`, `house_items`, `brick_ledger`, `titles`, `app.acheter_decor()` |
| ElvClasses | `app.classes_de_l_eleve()`, `assignments`, `assignment_targets`, `lessons`, `submissions`, `feedback`, `app.rejoindre_classe()` |
| ElvDefi | `assignments`, `games`, `lessons` (`summary`) |
| ElvLecon | `lessons`, `app.ouvrir_lecon()`, `app.finir_lecon()` |
| ElvRendu | `submissions`, `feedback` |
| ElvEquipe | `teams`, `app.mon_equipe()`, `team_phrases`, `team_messages` |
| ElvProfil | `students`, `skill_progress`, `badges`, `app.mes_badges()`, `app.classement_classe()`, `brick_ledger` |
| ElvTournoi | `tournaments`, `leagues`, `app.classement()`, `app.inscrire_tournoi()` |
| ElvFinale | `tournaments`, `tournament_entries`, `app.finale_presence()` |
| ElvTitre | `titles` |
| ElvRecherche | `games` (`search_text`), `lessons` |
| ElvMessages | `notifications` |
| ElvReglages | `student_settings` |
| ElvPause | `play_time`, `play_limits` |
| ElvHors | `games`, `lessons`, écrit `attempts` (identifiant créé par l'appareil) |

### Enseignant

| Écran | Source ou écriture |
|---|---|
| Classe | `classes`, `class_codes`, `enrollments`, `lessons`, `lesson_reads`, `assignments`, `assignment_targets`, `skill_progress` |
| Suivi | `skill_progress`, `skill_history`, `student_insights`, `play_time`, `attempts`, `class_groups`, `class_group_members` |
| Ressource | `lessons` (`materials`), `games`, `exports` |
| StudioIA | `courses`, `course_files`, `course_sentences`, `ai_jobs` (`options`) |
| IAJeux | `ai_jobs`, `courses` |
| IARelecture | `games`, `game_items`, `ai_jobs` |
| Studio | `games`, `game_versions`, `game_items` |
| CoursIA | `courses`, `ai_jobs`, `usage_counters` |
| CoursIAAjout | `courses`, `course_files`, `ai_jobs` |
| PrfAccueil | `assignments`, `assignment_targets`, `submissions`, `ai_jobs`, `consent_requests`, `classes`, `skill_progress` |
| PrfOrganiser | `user_settings` |
| PrfVide | `classes` |
| PrfNouvelle | Écrit `classes`, `class_teachers`, `class_codes` |
| PrfEleves | `students`, `enrollments`, `consents`, `consent_requests`, `imports` |
| PrfCartes | `students`, `class_codes`, `student_credentials` |
| PrfFiche | `students`, `play_time`, `assignment_targets`, `skill_progress`, `skill_history`, `teacher_notes` |
| PrfDefis | `assignments`, `assignment_targets` |
| PrfDefi | Écrit `assignments`, `assignment_targets` ; lit `games`, `class_groups` |
| PrfDefiOk | `assignments` |
| PrfDirect | `board_sessions`, `game_items` |
| PrfDirectOk | `board_sessions` (`estimates`), `game_items` |
| PrfResultats | `assignment_targets`, `attempts`, `attempt_events`, `game_items` (`teacher_tip`) |
| PrfCorrection | `submissions`, `feedback`, `ai_jobs` |
| PrfBiblio | `library_items`, `games` |
| PrfPartage | Écrit `library_items` |
| PrfExport | `games`, écrit `exports`, `app.consommer_quota()` |
| PrfExportOk | `exports` |
| PrfPlan | `plan_items`, `ai_jobs` |
| PrfMateriel | `exports`, `students`, `class_codes` |
| PrfMessages | `threads`, `messages`, `app.adultes_proches()` |
| PrfTournoi | `tournaments` (avec `class_id`), `consents` |
| PrfRecherche | `games`, `courses`, `students`, `skill_progress` |
| PrfCompte | `users`, `user_settings`, `subscriptions`, `integrations`, `sessions` |
| PrfAbonnement | `subscriptions`, `usage_counters`, `invoices`, `app.rejoindre_ecole()` |
| PrfCarte | `billing_customers` |
| PrfArret | `subscriptions` |
| PrfArrete | `subscriptions` |
| PrfLimite | `usage_counters`, `platform_settings` |

### Famille

| Écran | Source ou écriture |
|---|---|
| FamAccueil | `students`, `play_time`, `play_limits`, `assignment_targets`, `skill_progress`, `weekly_reports`, `threads` |
| FamBilan | `weekly_reports`, `play_time`, `attempts` |
| FamTemps | `play_limits` |
| FamMessages | `threads`, `messages`, `app.adultes_proches()` |
| FamDonnees | `consents`, écrit `data_requests` |
| FamCopie | `data_requests` |
| FamEnfant | Écrit `students`, `guardianships` ; `subscriptions` |
| FamCompte | `users`, `user_settings`, écrit `invitations` |

### École

| Écran | Source ou écriture |
|---|---|
| EcoAccueil | `app.ecole_synthese()`, `app.ecole_rapport()`, `licences` |
| EcoEnseignants | `memberships`, `users`, `class_teachers`, `invitations` |
| EcoInviter | Écrit `invitations` |
| EcoClasses | `app.ecole_classes()` |
| EcoImport | `imports`, `import_rows` |
| EcoRapport | `app.ecole_rapport()` |
| EcoLicence | `licences`, `invoices` |
| EcoCarte | `licences`, `invoices` |
| EcoPaye | `invoices`, `licences` |
| EcoDonnees | `app.ecole_synthese()` ; relance par une tâche du serveur |
| EcoCompte | `schools` |
| EcoDevis | Écrit `quotes` |
| EcoDevisOk | `quotes` |
| EcoFacture | `invoices`, `schools` |

### Administration

| Écran | Source ou écriture |
|---|---|
| Admin | `metrics_daily`, `library_items`, `tournament_entries`, `licences`, `service_checks` |
| AdminContenus | `library_items`, `reports` |
| AdminIA | `metrics_daily`, `courses`, `ai_jobs` |
| AdminIAAjout | `courses`, `course_files`, `ai_jobs` |
| AdminIATypes | `game_templates`, `metrics_daily` |
| AdminIAReglages | `platform_settings` |
| AdmFiche | `users`, `guardianships`, `subscriptions`, `audit_log` |
| AdmEcole | `schools`, `licences`, `quotes`, `invoices`, `school_followups`, `app.ecole_synthese()` |
| AdmRelecture | `library_items`, `game_items`, écrit `reviews` |
| AdmTournoi | Écrit `tournaments`, `leagues` |
| AdmPaiement | `invoices`, `stripe_events`, écrit `refunds` |
| AdmRembourse | `refunds`, `invoices` |
| AdmModele | `game_template_versions` |
| AdmSupport | `support_tickets`, `support_messages` |
| AdmAnnonces | `announcements` |
| AdmEquipe | `staff_roles`, `users`, `invitations` |
| AdmSecurite | `auth_events`, `security_alerts`, `network_blocks`, `trusted_networks` |
| AdmDomaines | `email_domain_rules`, `school_domains`, `auth_events`, `platform_settings` |
| AdminUsers | `metrics_daily`, `users`, `memberships` |
| AdminEcoles | `metrics_daily`, `schools`, `licences` |
| AdminJeux | `game_templates`, `metrics_daily` |
| AdminTournois | `metrics_daily`, `tournaments`, `tournament_entries`, `appeals`, `app.trancher_contestation()` |
| AdminPaiements | `metrics_daily`, `invoices`, `subscriptions` |
| AdminJournal | `audit_log` |

### Courriels

| Écran | Source ou écriture |
|---|---|
| MelLien | `verifications` |
| MelAccord | `consent_requests`, `students`, `classes` |
| MelBienvenue | `users` |
| MelRecu | `invoices` |
| MelEchec | `subscriptions`, `invoices` |
| MelRenouv | `subscriptions` |
| MelArret | `subscriptions` |
| MelBilan | `weekly_reports`, `play_time` |
| MelInvite | `invitations`, `schools` |
| MelFacture | `invoices` |
| MelRemb | `refunds` |

### États

| Écran | Source ou écriture |
|---|---|
| Sit404 | aucune donnée |
| SitPanne | aucune donnée |
| EtatCharge | aucune donnée |
| EtatVide | aucune donnée |
| EtatErreur | aucune donnée |
| EtatEnreg | aucune donnée |
| EtatSuppr | Écrit `students` ou `users` (`erase_by`), `data_requests` |
| EtatSupprOk | `data_requests` |
| EtatSession | `sessions` |
| EtatRefus | aucune donnée |
