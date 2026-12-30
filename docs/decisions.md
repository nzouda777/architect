# Décisions

## Tranché
- Les maquettes priment sur le document d'origine. Exemple : les tournois sont gratuits et ouverts à tous, alors que le document réservait la cagnotte aux comptes payants. Raison : risque juridique d'un prix payant pour des enfants.
- La fonction « bourse » existe mais reste bloquée sans avis juridique.
- Pas de discussion libre entre élèves. Pas de publicité. Pas de traceur.
- Interface en français, structure prête pour l'anglais.
- **Cases d'accord :** les maquettes les montrent déjà cochées ou activées. Dans l'application, elles sont vides au départ (paiement, accord parental, partage). Sur `/ref` seulement, garde l'état de la maquette.

## À décider par le propriétaire
| Sujet | Pourquoi | En attendant |
|---|---|---|
| **Hébergement des données** | Neon n'a pas de région au Canada au 29 décembre 2026, et la page Confiance dit « Nous prévoyons un hébergement au Canada ». Au Québec, envoyer des renseignements hors de la province demande une évaluation préalable | Développer sur Neon avec des données inventées. **Aucun vrai élève avant la décision** : garder Neon avec l'évaluation et corriger la page, ou prendre un Postgres hébergé au Canada, sans changer le code |
| Identité légale | Raison sociale, adresse, NEQ, numéros de TPS et TVQ | Garder les crochets et bloquer la production s'il en reste |
| Textes juridiques | Ce sont des projets à faire valider | Garder la mention « Projet de texte » |
| Prix et taxes | Hypothèses | Réglables dans Stripe, sans changer le code |
| Fournisseur d'IA | Coût, lieu de traitement, contrat | Variable d'environnement |
| Canva et Google Classroom | Approbation des éditeurs nécessaire | Drapeau éteint |
| Domaine et adresse d'envoi | SPF, DKIM et DMARC à poser | Domaine de test |

## Écrans à créer sans maquette
- Page « Entrer » après un lien ouvert ailleurs, avec les composants de `CptLien`.

## Journal des choix
Ajoute ici : date, choix, raison, comment revenir en arrière.

| Date | Choix | Raison | Retour en arrière |
|---|---|---|---|
| 2026-12-29 | TypeScript 6.0 et non 7.1 | `typescript-eslint` exige une version sous 6.1 | Monter quand l'outil suit |
| 2026-12-29 | ESLint 9 et non 10 | `eslint-plugin-react` ne prend pas encore la version 10 | Monter quand l'outil suit |
| 2026-12-29 | `embedded-postgres` en local | Ni Docker ni Postgres sur la machine | Changer `DATABASE_URL` |
| 2026-12-29 | `pnpm fidelite` lance le script officiel en trois parts | 539 photos une par une prennent trop de temps ; le seuil et les masques ne changent pas | `node scripts/fidelite.mjs` |
| 2026-12-30 | `src/ui` dans une couche CSS, écrans hors couche | Un écran ajuste un composant sans `!important` ni ordre de chargement | Retirer les `@layer` |
| 2026-12-30 | Liens internes sans préchargement | Beaucoup mènent à des pages privées, et le réseau des écoles est lent | `prefetch` dans `src/ui/Aller.tsx` |
| 2026-12-30 | Survol, focus, désactivé, erreur et chargement dessinés par nous | Les maquettes ne montrent que le survol des liens et des îles | `src/ui/*.module.css`, visibles sur `/ref/composants` |
| 2026-12-30 | Le menu de `Admin` est distinct de `CoqueEspace` | La maquette a deux menus d'administration, avec des mesures différentes | Un seul menu si le propriétaire l'accepte |
| 2026-12-30 | Dans `Admin`, le menu change de page au lieu de changer de vue | Chaque vue a sa route dans `ecrans.json` | Reprendre un état local |
| 2026-12-30 | Accueil : « Voir le suivi », « Voir une fiche » et « Voir l'espace parent » mènent à `/enseignants` et `/familles` | La maquette ouvre des pages privées, un visiteur tomberait sur la connexion | `src/ecrans/site/Accueil/Accueil.tsx` |
| 2026-12-30 | Accueil : le courriel tapé n'est pas transmis à l'inscription | Un courriel ne va jamais dans une adresse | Le passer par une action serveur |
| 2026-12-30 | Textes de `/ref/composants` écrits dans le code | Page interne, jamais publique | Les déplacer dans les messages |
| 2026-12-30 | Trois rôles de connexion : `architect_migration`, `architect_app`, `architect_auth` | Les secrets de connexion restent invisibles pour le code des écrans | Donner les droits d'`architect_auth` à `architect_app` dans une migration |
| 2026-12-30 | RLS forcée sur toutes les tables, pas seulement celles des personnes | Une table oubliée reste fermée | Une règle `USING (true)` par table |
| 2026-12-30 | L'école lit des fonctions qui rendent des comptes, jamais des lignes d'élèves | Aucun nom ne peut sortir par erreur | `app.ecole_*` dans les migrations |
| 2026-12-30 | Points, briques et meilleur résultat écrits par des déclencheurs | Un résultat hors ligne envoyé deux fois ne compte qu'une fois | Migration `0003_regles` |
| 2026-12-30 | Courriels de la démonstration en `@exemple.ca`, au lieu de `erables.ca` dans PrfCompte, EcoCompte et EcoInviter | Règle de `CLAUDE.md`. `erables.ca` reste seulement un domaine d'école | `src/server/db/demo/personnes.ts` |
| 2026-12-30 | Démonstration figée au 29 décembre 2026, 23 h, avec `DATE_DEMO` | Les maquettes disent « hier », « vendredi », « il y a 2 jours » | Retirer la variable |
| 2026-12-30 | Chiffres de toute la plateforme dans `metrics_daily` | Compter à chaque visite serait lent, et la démonstration n'invente pas 6 140 élèves | Requêtes directes |
| 2026-12-30 | Tables et colonnes ajoutées à `docs/donnees.md` : suivi d'école, code d'école, import, planification, réglages, mesures | Des boutons des maquettes n'avaient aucune écriture possible | Liste dans `docs/base.md` |
| 2026-12-30 | Contradictions entre maquettes tranchées dans `docs/base.md` | Un même élève a deux chiffres selon l'écran | Jeu de démonstration |
