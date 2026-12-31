# Avancement

Pour reprendre : lire ce fichier, puis continuer `PROMPT.md` à la première phase non cochée.

## Phases
- [x] 0. Mise en place : projet, intégration continue, images de référence
- [x] 1. Socle visuel (agent `design`) : pilotes Accueil, AboGestion, ElvMaison, CptConnexion, Admin
- [x] 2. Données et accès : 241 tests, 27 parcours, 75 contrôles de fidélité. Attaque indépendante : aucune faille bloquante, 9 protections retirées sur 9 font échouer un test
- [ ] 3. Écrans (agents `ecrans`), un lot à la fois dans `main`
  - [x] Site public et pages 404 et panne : 54 contrôles sur 54
  - [x] Compte et accès (fait en phase 2)
  - [x] Enseignant A : 21 écrans. PrfEleves attend Google Classroom (drapeau), PrfDefi attend sa tâche planifiée en ligne
  - [x] Famille et école : 18 écrans. EcoCarte et EcoPaye restent à `paiement`
  - [x] Enseignant B : 12 écrans, fidèles à toutes les largeurs. PrfExport et PrfExportOk attendent la fabrique de fichiers de `ia`
  - [x] Élève : 10 écrans et la vraie route de Monde. Les jeux, la maison, l'équipe et les tournois restent à `jeux`
  - [x] Administration A : vue d'ensemble, utilisateurs, écoles, paiements, journal, fiches et équipe.
  - [x] Administration B : contenus, relecture, modèles, tournois, scores, support et annonces
  - Écrans confiés à d'autres phases : moteur IA côté enseignant et AdminIA à `ia` ; abonnements, EcoCarte et EcoPaye à `paiement`
- [ ] 4. Jeux (agent `jeux`). Restent les badges et le classement
  - [x] Moteur de parties et six premiers jeux, avec l'accueil et la fin. Ajouter un jeu : en-tête de `src/jeux/moteur.ts`
  - [x] Sept autres jeux, Arcade et essai public des treize jeux
  - [x] Maison, équipe, tournois, hors ligne
  - [ ] Badges à l'effort et classement au choix : règles dans `docs/badges.md`
- [ ] 5. IA et exports (agent `ia`)
  - [x] Moteur IA, relecture, quotas et budget, avec le faux modèle seulement
  - [ ] Exports Word, PowerPoint et PDF, PrfExport
  - [ ] Mesure avec une vraie clé : `pnpm ia:mesure --reel` (payant, attend un oui du propriétaire)
- [ ] 6. Paiement et courriels (agent `paiement`)
  - [x] Abonnements Famille et Pro, `droits()`, reçus, retards, remboursement par l'équipe : 26 écrans, joués sur un double local. Rien n'a tourné contre le vrai Stripe
  - [ ] Écoles : EcoCarte, EcoPaye, soumission PDF, activation de la licence
  - [ ] Onze courriels, dont les cinq du paiement. D'ici là, `COURRIELS_PRETS = false` et aucun écran ne promet d'envoi
  - [ ] Essai avec un compte Stripe de test (clés à fournir par le propriétaire)
- [ ] 7. Contrôle (agents `controle-*`)
- [ ] 8. Prévisualisation Vercel

## Repères techniques
- Images des 187 maquettes : `.captures/.fidelite/<Écran>-<largeur>.ref.png` (hors Git).
- `pnpm fidelite` répartit le script officiel, inchangé, sur trois processus. Options : `--ecran A,B`, `--groupe pay`, `--app URL`, `--parts N`.
- Fidélité sur `pnpm build && FIDELITE=1 pnpm start`, jamais en développement.
- Machine de développement : 8 Go de mémoire, deux agents en parallèle au plus.
- Ni Docker ni Postgres sur la machine : `embedded-postgres` sert de base locale.

- Guide des composants : `docs/composants.md`. Galerie : `/ref/composants`. Brouillon d'un écran : `node scripts/convertir.mjs <Écran>`.

- Base de données faite (phase 2, première partie) : guide, rôles et table écran par écran dans `docs/base.md`. Reste dans la phase 2 : `controle-securite`.
- Tâches planifiées faites : neuf routes `/api/taches/…`, cadre commun `src/server/taches/cadre.ts`, tableau dans `docs/base.md`. Les sept nouvelles sont jouées deux fois dans `tests/base/taches.test.ts`. `nuit` et `defis` (déjà là) ne le sont pas par leur route.
- Chaque fichier de `tests/base/` reçoit sa propre base, copiée d'un modèle migré : un test peut compter toute la plateforme.

- Accès fait (phase 2, deuxième partie) : cadre obligatoire, exemple et parcours Playwright dans `docs/acces.md`. Chaque lot ajoute ses cas dans `tests/acces/<lot>.ts`.
- BotID est remplacé par un champ piège.

- Un formulaire en `onSubmit` est toujours un `<Formulaire>` (`src/ui/`). Envoyé avant que la page soit prête, il est retenu, annoncé, puis rejoué avec le texte et les choix faits entre-temps. Après quinze secondes, l'envoi est abandonné et c'est écrit. Un bouton hors formulaire touché trop tôt reste sans effet.

## Clés manquantes
Neon, Stripe (test), Resend, Google, Microsoft, Vercel Blob, fournisseur d'IA, compte Vercel. Un double de test remplace chaque service en attendant.

## Reste à faire, à ne pas oublier
- `jeux` : le niveau de l'élève est calculé par `niveauDe` et `lireBriques` (`src/server/eleve/niveau.ts`), sur les briques gagnées. Ne pas le recalculer ailleurs. Tout achat doit porter son `house_item` dans `brick_ledger`.
- `paiement` : une personne encore abonnée chez Stripe n'est jamais effacée. La tâche `effacement` la compte dans `abonnes` : arrêter l'abonnement à la fermeture, sinon les 30 jours promis ne sont pas tenus.
- `ia` : brancher le vrai stockage dans `src/server/fichiers/stockage.ts`. Sans lui, en ligne, un compte ou un élève qui a des fichiers attend.
- `ia` : ajouter la sonde des exports dans `src/server/taches/service.ts` quand ils existeront.
- `ia` : `ia_budget_pourcent` et `ia_lignes_gardees_pourcent` n'ont pas de source : aucun budget en base, les lignes refusées ne sont pas gardées.
- Courriels en série : deux par seconde en ligne (`cadenceCourrier`), soit environ 800 bilans un dimanche soir. À relever avec la vraie limite de Resend, ou par un envoi groupé.
- `paiement` : le gabarit HTML du bilan (MelBilan). Le texte simple part déjà.
- Rentrée : EcoImport demande un choix pour chaque élève déjà connu. Pour des centaines d'élèves, il faudrait une confirmation par classe, relue par une personne.
- Effacement après douze mois sans activité : aucun courriel ne prévient le parent avant. À décider.
- Jamais essayés : Google, Microsoft, BotID, Resend, Neon, Vercel, CI sur GitHub.

- `jeux` : `max_points` et `points` sont écrits ensemble dans `attempts`. Les calculer tous les deux au serveur depuis la définition du jeu et les gestes validés, jamais depuis le navigateur.
- `controle-securite` (phase 7) : mesurer l'écart de durée entre compte connu et inconnu, jamais mesuré. Attaquer Google, Microsoft, fichiers, IA, paiement, injections dans les noms de classe et messages.

- `ia` : la leçon préparée avant l'inscription est montrée sur PrfVide et PrfAccueil. L'envoyer au moteur, puis `oublierPreparation()` seulement après l'enregistrement.
- `vercel.json` suit l'offre gratuite de Vercel, une fois par jour au plus. **Avant l'ouverture** : passer à l'offre Pro et remettre `docs/vercel-pro.json`. Guide : `docs/previsualisation.md`.
- Lecteur .xlsx maison : l'essayer avec un vrai fichier sorti d'Excel.
- Clavier : seuls PrfDefi, PrfDirect et l'inscription ont un vrai essai.
- `paiement` : soumission d'école en PDF jointe au courriel, exemple de facture public (lien caché dans EcoDevisOk).
- Sept aperçus redessinés dans `src/ecrans/site/apercus/index.tsx`, à remplacer par les vrais écrans. FamBilan, FamTemps et EcoRapport le sont déjà.
- FamBilan et les moyennes de l'école lisent `weekly_reports` et `skill_progress` : sans le moteur de jeux, un vrai parent voit « Le premier bilan se prépare ».
- `eleve` : appeler `peutJouer` (`src/server/temps-de-jeu.ts`) avant chaque partie, et construire ElvPause, ouvert aussi au parent depuis « Voir l'écran ».
- FamBilan et les moyennes de l'école lisent `weekly_reports` et `skill_progress` : sans les tâches de nuit et le moteur de jeux, un vrai parent voit « Le premier bilan se prépare ».
- `ia` : brancher Word, PowerPoint et PDF dans `FABRIQUES` (`src/server/exports/fabrique.ts`), compléter `/enseignant/cours`, qui montre PrfLimite au quota atteint et sinon « page introuvable », et relier « Proposer une semaine » de PrfPlan.
- `donnees` : `exports` ne vise qu'un jeu. Il manque un défi, un élève et une leçon pour exporter résultats, bilan et fiche en fichier. `messages` n'a pas de pièce jointe.
- `paiement` : la facture d'école existe déjà en base (`demanderFacture`), sans Stripe. EcoCarte, coordonnées de virement et activation de la licence restent à relier. `[RAISON SOCIALE]` et numéros de taxes à fournir par le propriétaire.
- Juriste : l'évaluation de la vie privée et le contrat de service téléchargés dans EcoDonnees sont des projets, et le disent.
- SitPanne jamais déclenchée par une vraie erreur de page : à prouver par un test.
- Propriétaire : le document « Cookies » cite Google Fonts et un mot de passe, ce qui est faux. Taux de taxes à confirmer.

- `paiement` : partir de la facture créée par `demanderFacture` ; EcoCarte, virement, activation de la licence.
- Import d'école : pas de blocage au-delà des places de la licence ; un élève qui change de classe est recréé.

- `jeux` : chaque page sous `/eleve` passe par `PageEleve`, qui applique les réglages ; `useReglages()` donne `temps`, `sons`, `calme` et `voix`. Un texte à lire porte `data-lire`. Un devoir arrive par `?defi=`, un jeu précis par `?jeu=` (`src/ecrans/eleve/jeux.ts`). Appeler `peutJouer`, et envoyer vers `/eleve/pause` sans devoir.
- `jeux` : `Monde` dit « S'ouvre au niveau 6 » pour l'observatoire, sans rien derrière.
- `donnees` : un élève ne peut écrire ni `play_time` (minutes de leçon), ni `student_badges` (« 10 leçons lues »).
- Premier texte d'un devoir écrit : aucun écran des maquettes ne permet de l'écrire. ElvDefi montre la consigne et renvoie en classe.

- Écran sans maquette à construire : où l'élève écrit le premier texte d'un devoir (ElvDefi montre la consigne et renvoie en classe). Reprendre la zone d'écriture d'ElvRendu.
- `donnees` : l'élève ne peut écrire ni `play_time` (minutes de leçon) ni `student_badges`. À régler avec `jeux`.
- `jeux` : `PageEleve`, `useReglages()`, `?defi=` et `?jeu=`, `peutJouer` avant chaque partie.

- `design` : une bande d'annonce dans `CoqueEspace`, avec une lecture par public. Sans elle, une annonce programmée ne s'affiche nulle part, et AdmAnnonces le dit.
- `jeux` : appliquer les réglages de `game_template_versions` (aujourd'hui, seul « mots » en a). Prévenir l'élève et le parent d'un score refusé, et ouvrir une contestation (`appeals`, aucun écran ne l'écrit).
- `donnees` : réserver un modèle à un niveau (colonne manquante) ; droit de l'équipe d'écrire une notification.
- Aucun écran n'enregistre un avis juridique : une bourse est toujours refusée.
- « Écrire » dans AdmFiche ouvre le support sans viser la personne. Un document déjà fabriqué reste téléchargeable après la désactivation de son modèle.

- `jeux` : aucun écran ne montre les parties `a_verifier` jouées en classe ou à la maison ; seuls les tournois en ont un.
- `jeux` : le réglage `temps` n'a pas d'effet, faute de chronomètre. La démo `Monde` garde ses propres règles, en double du moteur.
- Jeux non essayés avec un vrai lecteur d'écran ni sur une vieille tablette.

- IA : la qualité, le coût et les délais réels ne sont pas mesurés. Les prix du faux modèle sont inventés.
- IA : « Le texte n'entraîne aucun modèle » est affiché. Le contrat du fournisseur doit le garantir avant l'ouverture.
- IA : la recherche des noms compare aux prénoms des classes et de l'école, avec une majuscule. Un prénom écrit en minuscules, ou d'un élève inconnu d'Architect, n'est pas arrêté.
- IA : l'application accepte 20 Mo, Vercel coupe vers 4,5 Mo. Prévoir un envoi direct vers le stockage, ou baisser la limite affichée.
- IA : photos, Google Drive et difficulté adaptée ne sont pas ouverts, et l'écran le dit. Aucune sonde ne mesure l'état du service.
- `donnees` : règle pour que l'équipe écrive ses lignes d'`ai_jobs` (aujourd'hui `avecSysteme` après contrôle) ; colonne de difficulté dans `assignments` ; `ia.budget_cents` dans le socle.

- `/jeux` montre encore la carte d'un modèle désactivé ; son essai dit qu'il est fermé.
- Enquête : un indice en mots libres ne se vérifie pas par le code. L'unicité de la solution repose sur la relecture de l'enseignant.

- À surveiller : au Musée des énigmes, à 320 px, « Accuser » n'a pas fini la partie en cinq secondes, une fois sur 22 passages, sans message (31 décembre). Jamais reproduit, cause inconnue : lenteur ou toucher perdu. À reprendre en phase 7 sur un vrai téléphone.
- Tests et parcours complets ensemble, plus un autre agent, saturent la machine de 8 Go : un échec de délai se rejoue avant d'être cru, jamais ignoré.

- `paiement`, réglages Stripe : quatre prix récurrents en dollars canadiens, taxes en sus (Famille 6,99 $ et 69,90 $, Pro 8,99 $ et 89,90 $) ; Stripe Tax ; messages vers `/api/stripe`, version et types dans `stripe.ts` et `passerelle.ts` ; relances après 3, 4 puis 7 jours, puis annuler l'abonnement. Variables : `STRIPE_*` et `VENDEUR_*` dans `env.ts`.
- `paiement`, à prouver avec un compte de test : montants de Stripe Tax, champs de carte sous nos en-têtes, 3-D Secure, Apple Pay, Google Pay, relances, prorata, format des messages.
- `paiement` : l'équipe ne peut pas refuser une demande de remboursement. Aucun test dédié à « aucun avantage payant en tournoi ». AboEchec, AboRegle et le code d'école ne sont pas joués dans un navigateur.
- `acces` : option « hors transaction » du cadre. Un geste qui appelle Stripe garde une connexion et en prend une seconde, sur un groupe de cinq : blocage possible sous forte charge. À régler avant l'ouverture.
- `donnees` : colonne `discount_cents` (le rabais est mêlé à `credit_cents`), colonne pour la TVP (aujourd'hui dans la TVQ), identifiants Stripe fictifs dans la démonstration.

- Piège : « Précédent » rend la page gardée par le navigateur, pas l'état du serveur. Un écran qui change des données puis avance avec `router.push` doit relire (`router.refresh()`) sur `popstate`. Exemple et test : `StudioIA`, `tests/e2e/ia.spec.ts`.

- Parcours sur machine chargée : le navigateur de test peut rester près de cinq secondes sans dessiner d'image (mesuré sur `/eleve/pause`, 31 décembre). React attend une image pour remplacer « Ça arrive » : le parcours échoue alors que la page est livrée. Avant de conclure, comparer les heures des photos dans `screencast/` de l'enregistrement.

- `donnees`, **avant l'ouverture** : retirer l'accord d'un parent doit retirer l'enfant du classement (`app.classement`). Aujourd'hui son pseudo y reste.
- `donnees`, demandes des jeux : `app.mon_accord(portee)` ; `enrollments.left_at` dans `app.mon_equipe` et `app.equipes_de_l_eleve` ; lire un jeu privé de l'enseignant par son équipe ; plus de pseudos (243 par ligue, trop peu pour un tournoi public).
- Équipe : un écran pour accepter ou refuser une contestation (`appeals`).
- Hors ligne : Safari et iPad jamais essayés, réseau coupé par Playwright seulement. Une session périmée laisse le prénom dans l'appareil jusqu'à la prochaine ouverture.

## Ports
L'application écoute sur 3100. **Le port 3000 de cette machine sert à un autre projet du propriétaire : ne jamais l'arrêter ni le viser.** Copies isolées : `PORT_BASE_LOCALE` et port d'application différents pour chaque agent.

## Suite
Phases 4 (`jeux`) et 5 (`ia`) en cours, deux agents au plus, puis 6 à 8.
