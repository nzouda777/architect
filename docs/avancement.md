# Avancement

Pour reprendre : lire ce fichier, puis continuer `PROMPT.md` à la première phase non cochée.

## Phases
- [x] 0. Mise en place : projet, intégration continue, images de référence
- [x] 1. Socle visuel (agent `design`) : pilotes Accueil, AboGestion, ElvMaison, CptConnexion, Admin
- [ ] 2. Données et accès (agents `donnees`, puis `acces`, puis `controle-securite`)
- [ ] 3. Écrans (agents `ecrans`, huit lots)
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
