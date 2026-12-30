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
  - [ ] Élève, administration
  - Écrans confiés à d'autres phases : moteur IA côté enseignant et AdminIA à `ia` ; abonnements, EcoCarte et EcoPaye à `paiement`
- [ ] 4. Jeux (agent `jeux`)
- [ ] 5. IA et exports (agent `ia`)
- [ ] 6. Paiement et courriels (agent `paiement`)
- [ ] 7. Contrôle (agents `controle-*`)
- [ ] 8. Prévisualisation Vercel

## Repères techniques
- Images des 187 maquettes : `.captures/.fidelite/<Écran>-<largeur>.ref.png` (hors Git).
- `pnpm fidelite` répartit le script officiel, inchangé, sur trois processus. Options : `--ecran A,B`, `--groupe pay`, `--app URL`, `--parts N`.
- Fidélité sur `pnpm build && FIDELITE=1 pnpm start`, jamais en développement.
- Machine de développement : 8 Go de mémoire, deux agents en parallèle au plus.
- Ni Docker ni Postgres sur la machine : `embedded-postgres` sert de base locale.

- Guide des composants : `docs/composants.md`. Galerie : `/ref/composants`. Brouillon d'un écran : `node scripts/convertir.mjs <Écran>`.
- Pas encore de vraie route : AboGestion, ElvMaison, Admin et Monde. Après une connexion, `/enseignant`, `/famille`, `/ecole`, `/eleve` et `/admin` répondent donc « page introuvable » jusqu'à la phase 3.

- Base de données faite (phase 2, première partie) : guide, rôles et table écran par écran dans `docs/base.md`. Reste dans la phase 2 : `controle-securite`.
- Tâches de nuit à écrire : `metrics_daily`, `student_insights`, `weekly_reports`, purge et effacement (les fonctions `app.purger_journaux`, `app.effacer_eleve` et `app.effacer_compte` existent).

- Accès fait (phase 2, deuxième partie) : cadre obligatoire, exemple et parcours Playwright dans `docs/acces.md`. Chaque lot ajoute ses cas dans `tests/acces/<lot>.ts`.
- À brancher par `paiement` : fermer un compte (`app.fermer_mon_compte`) n'arrête pas encore l'abonnement, alors qu'EtatSuppr le promet. BotID est remplacé par un champ piège.

## Clés manquantes
Neon, Stripe (test), Resend, Google, Microsoft, Vercel Blob, fournisseur d'IA, compte Vercel. Un double de test remplace chaque service en attendant.

## Reste à faire, à ne pas oublier
- `paiement` : la fermeture d'un compte doit arrêter l'abonnement (EtatSuppr le promet, rien ne le fait encore).
- `jeux` : le niveau de l'élève ne doit pas baisser après un achat de décor.
- Tâches de nuit à écrire : `metrics_daily`, `student_insights`, `weekly_reports`, purge et effacement.
- AdmEquipe : bouton de remise à zéro de la double vérification.
- Jamais essayés : Google, Microsoft, BotID, Resend, Neon, Vercel, CI sur GitHub.

- `jeux` : `max_points` et `points` sont écrits ensemble dans `attempts`. Les calculer tous les deux au serveur depuis la définition du jeu et les gestes validés, jamais depuis le navigateur.
- `controle-securite` (phase 7) : mesurer l'écart de durée entre compte connu et inconnu, jamais mesuré. Attaquer Google, Microsoft, fichiers, IA, paiement, injections dans les noms de classe et messages.

- `ia` : la leçon préparée avant l'inscription est montrée sur PrfVide et PrfAccueil. L'envoyer au moteur, puis `oublierPreparation()` seulement après l'enregistrement.
- `vercel.json` : `/api/taches/defis` toutes les heures. Une offre Vercel gratuite limite les tâches à une par jour : à vérifier avant la phase 8.
- Lecteur .xlsx maison : l'essayer avec un vrai fichier sorti d'Excel.
- Clavier : seuls PrfDefi, PrfDirect et l'inscription ont un vrai essai.
- `jeux` : essai public direct dans un jeu, sans menu privé, et 7 essais sur 13 manquants dans `/jeux`.
- Tâche planifiée : écrire `service_checks` toutes les 15 minutes, sinon `/statut` dit « Non mesuré ».
- `paiement` : soumission d'école en PDF jointe au courriel, exemple de facture public (lien caché dans EcoDevisOk).
- Sept aperçus redessinés dans `src/ecrans/site/apercus/index.tsx`, à remplacer par les vrais écrans. FamBilan, FamTemps et EcoRapport le sont déjà.
- FamBilan et les moyennes de l'école lisent `weekly_reports` et `skill_progress` : sans les tâches de nuit et le moteur de jeux, un vrai parent voit « Le premier bilan se prépare ».
- `ia` : brancher Word, PowerPoint et PDF dans `FABRIQUES` (`src/server/exports/fabrique.ts`), compléter `/enseignant/cours`, qui montre PrfLimite au quota atteint et sinon « page introuvable », et relier « Proposer une semaine » de PrfPlan.
- `donnees` : `exports` ne vise qu'un jeu. Il manque un défi, un élève et une leçon pour exporter résultats, bilan et fiche en fichier. `messages` n'a pas de pièce jointe.
- Un clic avant que la page soit prête n'enregistre rien et ne le dit pas (reproduit sur PrfFiche). Rien ne va dans l'adresse.
- `paiement` : la facture d'école existe déjà en base (`demanderFacture`), sans Stripe. EcoCarte, coordonnées de virement et activation de la licence restent à relier. `[RAISON SOCIALE]` et numéros de taxes à fournir par le propriétaire.
- Juriste : l'évaluation de la vie privée et le contrat de service téléchargés dans EcoDonnees sont des projets, et le disent.
- SitPanne jamais déclenchée par une vraie erreur de page : à prouver par un test.
- Propriétaire : le document « Cookies » cite Google Fonts et un mot de passe, ce qui est faux. Taux de taxes à confirmer.

- `acces` : parcours vérifié pour changer de courriel (FamCompte renvoie à Contact pour l'instant).
- `paiement` : partir de la facture créée par `demanderFacture` ; EcoCarte, virement, activation de la licence.
- Import d'école : pas de blocage au-delà des places de la licence ; un élève qui change de classe est recréé.

- `jeux` : chaque page sous `/eleve` passe par `PageEleve`, qui applique les réglages ; `useReglages()` donne `temps`, `sons`, `calme` et `voix`. Un texte à lire porte `data-lire`. Un devoir arrive par `?defi=`, un jeu précis par `?jeu=` (`src/ecrans/eleve/jeux.ts`). Appeler `peutJouer`, et envoyer vers `/eleve/pause` sans devoir.
- `jeux` : `Monde` dit « S'ouvre au niveau 6 » pour l'observatoire, sans rien derrière.
- `donnees` : un élève ne peut écrire ni `play_time` (minutes de leçon), ni `student_badges` (« 10 leçons lues »).
- Premier texte d'un devoir écrit : aucun écran des maquettes ne permet de l'écrire. ElvDefi montre la consigne et renvoie en classe.

## Ports
L'application écoute sur 3100. **Le port 3000 de cette machine sert à un autre projet du propriétaire : ne jamais l'arrêter ni le viser.** Copies isolées : `PORT_BASE_LOCALE` et port d'application différents pour chaque agent.

## Suite
Administration, puis phases 4 à 8.
