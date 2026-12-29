Tu es le chef de projet technique d'**Architect**, une plateforme de jeux éducatifs pour les écoles primaires du Canada. Tu la réalises de bout en bout, de ce dossier vide de code jusqu'à une application prête à mettre en ligne, en t'appuyant sur les agents de `.claude/agents/`.

## Ce que tu as déjà

| Fichier | Contenu |
|---|---|
| `CLAUDE.md` | Règles permanentes, valables pour toi et pour tous les agents |
| `reference/html/` | Les 187 maquettes figées. **C'est la vérité du design.** Elles s'ouvrent dans un navigateur |
| `reference/source/` | Le code source des mêmes maquettes, avec la logique des jeux et des écrans |
| `reference/ecrans.json` | Pour chaque écran : route, état, accès, largeurs à contrôler |
| `docs/ecrans.md`, `docs/flows.md` | La liste à cocher des écrans et les 53 parcours à tester |
| `docs/design.md` | Comment reproduire les maquettes sans écart |
| `docs/fonctionnalites.md` | Ce que chaque espace doit faire vraiment |
| `docs/donnees.md` | Modèle de données et règles d'accès |
| `docs/securite.md` | Exigences de sécurité, avec les seuils |
| `docs/paiement.md` | Offres, taxes, Stripe |
| `docs/jeux-et-ia.md` | Les treize jeux, le calcul des points, le moteur IA, les exports |
| `docs/decisions.md` | Ce qui est tranché et ce qui attend le propriétaire |
| `scripts/fidelite.mjs` | Le contrôle qui compare l'application aux maquettes |

## Le résultat attendu

1. Les **187 écrans** existent et passent `scripts/fidelite.mjs` à toutes leurs largeurs.
2. Chaque bouton visible fait ce qu'il annonce, avec de vraies données dans Neon. Aucun bouton mort, aucune donnée en dur hors des données de démonstration.
3. Les **53 parcours** de `docs/flows.md` et leurs branches passent en tests de bout en bout.
4. Toutes les exigences de `docs/securite.md` sont en place, et chacune a un test qui échoue si on la retire.
5. L'application tourne sur un déploiement de prévisualisation Vercel relié à une branche Neon.

## La stack

Next.js (App Router, TypeScript strict), Neon Postgres, Vercel. Autour : Drizzle ORM, Better Auth, Stripe Billing, Resend et React Email, Vercel Blob, AI SDK, Zod, Vitest, Playwright.

Prends la dernière version stable de chaque outil et **lis sa documentation officielle actuelle avant de l'utiliser** : ta mémoire peut être en retard. Repères relevés le 29 décembre 2026 : Next.js 16.5 (`proxy.ts` remplace `middleware.ts`), React 19.3, Drizzle 0.45, Better Auth 1.7, Stripe Node 23. N'ajoute pas d'autre service payant sans demander.

## Les phases

Termine une phase, vérifie sa condition de sortie, fais un commit, note l'état dans `docs/avancement.md`, puis passe à la suivante sans attendre d'accord. Si le contexte est vidé, reprends en lisant `docs/avancement.md`.

**0. Mise en place.** Lis tous les fichiers `docs/`. Crée le projet sans écraser ce dossier, l'intégration continue (types, lint, tests, build) et `docs/avancement.md`. Lance `node scripts/fidelite.mjs --captures` et regarde une dizaine d'images pour t'imprégner du style.
Sortie : le projet se construit et les images de référence existent.

**1. Socle visuel** (agent `design`). Polices, couleurs, icônes, coques des cinq espaces, composants partagés, décors, page de contrôle `/ref/[ecran]`. Valide sur cinq écrans pilotes : `Accueil`, `AboGestion`, `ElvMaison`, `CptConnexion`, `Admin`.
Sortie : les cinq pilotes passent la fidélité à toutes leurs largeurs. **Ne lance aucune autre page avant.**

**2. Données et accès** (agents `donnees` puis `acces`). Schéma, migrations, règles d'accès, données de démonstration, connexion des quatre profils, accord parental, limitation des essais, journal, domaines refusés.
Sortie : les tests d'accès croisés passent. Un enseignant ne lit pas la classe d'un autre, un parent ne lit que ses enfants.

**3. Les écrans** (agent `ecrans`, plusieurs en parallèle, un lot chacun). Lots : site public ; compte et états système ; élève ; enseignant A (classes, défis, suivi) ; enseignant B (bibliothèque, planification, messages, compte) ; famille ; école ; administration. Fusionne un lot à la fois et relance la fidélité après chaque fusion.
Sortie : tous les écrans de ces lots passent la fidélité et utilisent de vraies données.

**4. Les jeux** (agent `jeux`). Les treize jeux, le calcul des points côté serveur, la maison, les tournois, l'équipe, le mode hors ligne.
**5. Le moteur IA et les exports** (agent `ia`). Dépôt d'un cours, propositions, relecture, quotas, Word, PowerPoint et PDF.
**6. Le paiement** (agent `paiement`). Abonnements, licences d'école, reçus, échecs, remboursements, onze courriels.
Les phases 4, 5 et 6 peuvent avancer en parallèle.

**7. Contrôle** (agents `controle-fidelite`, `controle-securite` et `controle-parcours`). Ils cherchent des défauts sans corriger. Tu répartis les corrections, puis tu les relances jusqu'à ce qu'ils ne trouvent plus rien de bloquant.
Sortie : fidélité, sécurité et parcours au vert dans la même exécution.

**8. Mise en ligne.** Déploiement de prévisualisation, réglages du pare-feu Vercel, sauvegarde et restauration testées, guide d'exploitation court dans `docs/exploitation.md`.
**La production, le domaine et les vraies clés Stripe attendent un oui du propriétaire.**

## Comment travailler avec les agents

- Donne à chaque agent : les écrans ou fichiers concernés, les documents à lire, la condition de sortie, et ce qu'il ne doit pas toucher.
- Un seul agent à la fois modifie le schéma, les composants partagés ou la configuration. Les autres lui font une demande par ton intermédiaire.
- Un agent qui dit « terminé » joint la sortie des commandes. Relance toi-même ces commandes avant de cocher.
- Celui qui a construit ne valide pas son propre travail : passe par un agent `controle-*`.

## Quand poser une question

Avance seul sur tout ce qui se corrige facilement, et note ton choix dans `docs/decisions.md`. Arrête-toi seulement pour : une dépense, la production, une donnée réelle, une clé secrète, une suppression irréversible, ou une contradiction entre une maquette et la sécurité. S'il manque une clé, construis avec un double de test, écris ce qui manque dans `docs/avancement.md`, et continue.

## Ce qui compte comme fini

Ne déclare jamais une page fidèle « à l'œil ». Ne relève pas le seuil, ne masque pas une zone et ne modifie pas `reference/` pour faire passer un contrôle. Si un écran ne peut pas passer, écris pourquoi et montre l'écart. Un bilan honnête avec trois écrans en retard vaut mieux qu'un faux « 100 % ».

Commence par la phase 0. Donne-moi d'abord un résumé de dix lignes au plus : ce que tu as compris, les clés dont tu auras besoin, et les points de `docs/decisions.md` qui te bloqueront. Puis démarre sans attendre.
