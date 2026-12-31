# Composants et façon de construire un écran

Tout s'importe de `@/ui`. Les propriétés exactes sont typées et commentées dans `src/ui/`. Pour voir chaque composant dans ses états : `/ref/composants`, et chaque coque grandeur nature : `/ref/composants/enseignant`, `famille`, `ecole`, `administration`, `eleve` (serveur lancé avec `FIDELITE=1`).

## Ajouter un écran
1. Fais un brouillon : `node scripts/convertir.mjs PrfDefis`. Il écrit dans `.brouillons/PrfDefis/` (hors Git) le composant, le CSS et les textes, avec les composants de `src/ui` déjà reconnus.
2. Reprends-le dans `src/ecrans/<lot>/<Écran>/<Écran>.tsx` : nomme les classes, sépare données et textes, écris l'état. Efface la logique recopiée à la fin.
   - Ce qui vient de la base arrive en propriétés. Les textes d'interface vont dans les messages.
   - `"use client"` seulement si l'écran ou le morceau a un état.
3. Mets les données de la maquette dans `src/fixtures/<Écran>.ts`. Elles ne servent qu'à `/ref`.
4. Ajoute une entrée dans `src/ref/lots/<lot>.tsx`, avec des `import()` dans la fonction.
5. Contrôle la fidélité (plus bas), puis fais la vraie page dans `src/app/`, avec **le même composant** et les données de `src/server/`.

Pièges connus du brouillon :
- Certains morceaux de la source ne sont pas dans la version figée (« Ouvrir le lien (maquette) », « Que répond la banque ? »). `reference/html/` décide.
- Paiement : le cadre de la carte est masqué, voir `data-fidelite-ignore` dans `docs/design.md`.
- Les règles globales de la source (`.ac p`, `.t td`) vont dans `@layer base`.

Modèles : `AboGestion` (serveur, sans état), `ElvMaison` (état simple), `CptConnexion` (vraie page à champs vides), `Accueil` (sections serveur et morceaux interactifs), `Admin` (une vue par écran).

Lots : `site`, `cpt`, `sys`, `eleve`, `prof-a`, `prof-b`, `fam`, `ecole`, `admin`, `pay`, `mel`, `jeux`. Un fichier de registre et un fichier de messages par lot : ne touche que les tiens.

## Textes
- `src/messages/fr-CA/<lot>.json`, une clé par écran : `useTranslations("pay.AboGestion")`.
- Un composant `"use client"` ne reçoit que `commun`. Entoure l'écran de `<Textes lots={["pay"]}>` dans la page **et** dans le registre.
- Garde l'apostrophe de la source (`'` ou `’`). Une apostrophe droite collée à une accolade se double : `d''{nom}`.
- Un lien dans une phrase : `t.rich("cle", { lien: (mots) => <Aller href={…}>{mots}</Aller> })`.

## Liens
`route("AboGestion")`, `route("PrfFiche", { id })`. La table est dans `src/routes.ts` et suit `reference/ecrans.json`. Jamais de prénom ni de courriel en paramètre.

## Styles
- Un module CSS par écran. Recopie les valeurs. `style` seulement pour une valeur calculée.
- Polices : `var(--titre)` (Gabarito), `var(--texte)` (Figtree et repli système), `var(--texte-bouton)` (Figtree).
- `src/ui` est dans une couche CSS (`@layer ui`). Une classe d'écran passée en `className` l'emporte toujours, sans `!important`.
- Une règle qui vise une balise (`.page p`) va dans `@layer base` : `@layer base, ui;` en tête du fichier. Sinon elle écrase les composants.
- Dans un SVG, un `id` de dégradé vient de `useId()` : le même dessin peut être deux fois dans la page.

## Liste
| Composant | À savoir |
|---|---|
| `Bouton`, `BoutonLien` | `variante` p, s, y, d, r, g ; `grand` (58 px) ; `bloc` (toute la largeur) ; `enCours` |
| `useNavigation` | `pousser(adresse)` remplace `router.push` et montre la barre d’attente. Les liens (`Aller`, `Lien`, `BoutonLien`) la montrent seuls ; un `<button>` nu porte `aria-busy` pendant son envoi |
| `Lien`, `Aller` | `Lien` : action de 44 px. `Aller` : lien interne sans style, sans préchargement |
| `Titre`, `Texte`, `TitreDetail` | `niveau` donne la balise, `aspect` le style |
| `Carte` | `fond`, `marge`, `ecart` |
| `Rang`, `Pile`, `Grille`, `Colonnes`, `Ligne` | Mises en page qui reviennent dans les maquettes |
| `Etiquette`, `Note` | `ton` ; `annonce` si la note apparaît après une action |
| `Champ`, `Liste`, `ZoneTexte` | `etiquette`, `erreur`. Donne toujours `name` et `autoComplete` |
| `Interrupteur`, `Case` | `actif`, `onChange`, `nom` pour un formulaire. Une case d'accord est vide au départ |
| `ChoixSegmente`, `ChoixCartes` | `options`, `valeur`, `onChange`. `ton` clair, nuit ou vitrine |
| `Tableau` | `entetes`, `legende`, `min` ; les enfants sont des `<tr>` |
| `Statistique`, `Barre`, `Etapes`, `Attente` | `Barre` sans `etiquette` est décorative ; `epaisse` : 16 px au lieu de 12 |
| `Avatar`, `Portrait`, `RondIcone`, `Briko` | `PERSONNAGES` pour les couleurs des portraits |
| `Icone`, `Logo`, `MaisonLogo` | Nouveau tracé : l'ajouter à `TRACES` |
| `CoqueEspace`, `EntetePage` | `espace`, `actif`, `utilisateur`, plus `classe` ou `enfant`. `className` et `classeContenu` pour les six écrans aux mesures différentes |
| `CoqueEleve` | `eleve`, `actif`, `ciel`, `sommet`, `sansEntete` |
| `CarteCentree`, `Scene`, `CielMontagnes` | Connexion, accord, états du compte |
| `EntetePublic`, `PiedPublic`, `Apercu` | `Apercu` montre un écran en réduction et tient dans la page à 320 px |

Un écran demande une variante : cherche-la d'abord dans `reference/source/`. Si elle existe sur un seul écran, garde-la dans son CSS. Un changement dans `src/ui` se contrôle sur **tous** les écrans déjà validés.

## Contrôler
```sh
pnpm build
FIDELITE=1 pnpm start -p 3100
pnpm fidelite --app http://localhost:3100 --ecran PrfDefis,PrfDefi
APP_URL=http://localhost:3100 pnpm e2e
```
Rapport : `.fidelite/index.html`. Refais `pnpm build` après chaque changement, et relance le serveur.
