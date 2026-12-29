# Reproduire les maquettes sans écart

## Ce que « 100 % fidèle » veut dire ici
Le même navigateur photographie la maquette et l'application, puis compare. Un écran passe si, à chaque largeur :
- au plus 0,1 % des pixels diffèrent ;
- la hauteur est la même à un pixel près ;
- le texte est identique, rien en moins et rien en trop ;
- rien ne déborde sur le côté.

Trois largeurs par écran : 1280 ou 1440, 768 et 390. Les courriels : 640.

## La méthode, écran par écran
1. Ouvre `reference/html/<Écran>.html` et sa photo. Regarde avant de coder.
2. Lis `reference/source/<Écran>.dc.html` pour les états, les textes cachés et la logique.
3. **Recopie les valeurs CSS telles quelles.** Les maquettes sont en styles en ligne : `padding: 13px 0` reste `13px 0`, jamais `12px` parce que « c'est plus propre ».
4. Remplace par un composant partagé seulement s'il donne exactement le même rendu.
5. Lance `node scripts/fidelite.mjs --ecran <Écran>`, ouvre `.fidelite/index.html`, corrige.

## Lire une source `.dc.html`
- Le balisage est dans `<x-dc>`, les styles globaux dans `<helmet>`.
- `{{nom}}` est une valeur renvoyée par `renderVals()`.
- `<sc-for list="{{l}}" as="x">` est une boucle, `<sc-if value="{{v}}">` une condition.
- `<dc-import name="X" attr="…">` insère le composant X avec ses propriétés.
- La classe `Component` tient l'état. `setState` et le rendu se traduisent presque ligne à ligne en React.
- `href="X.dc.html"` mène à l'écran X : prends sa route dans `reference/ecrans.json`.
- Les valeurs d'exemple deviennent des données, les textes d'interface deviennent des messages.

## CSS
- Modules CSS et variables. Pas de Tailwind : traduire les valeurs en classes arrondies crée des écarts.
- Styles en ligne réservés aux valeurs calculées, comme la largeur d'une barre de progrès.
- Les mises en page sont fluides (`flex-wrap`, `clamp`, `auto-fit`). Recopie-les, n'invente pas de points de rupture. Le principal existant est 700 px.

## Polices
Fichiers dans `reference/fonts/` (licence OFL, à garder), chargés avec `next/font/local`. **Gabarito** pour les titres et les nombres, **Figtree** pour le reste. Utilise ces fichiers et non Google Fonts : la chasse des lettres doit être la même que dans la référence.

## Couleurs principales
| Variable | Valeur | Usage |
|---|---|---|
| `--encre` | #141B3D | Texte |
| `--gris` | #4A5275 | Texte secondaire |
| `--bleu` | #2340C8 | Actions, liens |
| `--bleu-nuit` | #16298A | Espace enseignant, survol |
| `--nuit` | #0D1B55 | En-têtes, ciel |
| `--jaune` | #FFC21A | Action principale, menu actif |
| `--brique` | #C8401A | Maisons, accents |
| `--brique-claire` | #F0764B | Logo |
| `--vert` | #1B6B3C | Réussite |
| `--lac` | #0F6E7C | Jeux, famille |
| `--fond` | #F4F6FD | Fond des espaces |
| `--fond-bleu` | #EDF0FF | Blocs doux |
| `--trait` | #E4E8F7 | Séparateurs |

Menus : enseignant #16298A, famille #0F5561, école #3A2466, administration #101A45. Relève toutes les autres couleurs dans les sources, sans les rapprocher.

## Composants à créer d'abord
Logo, icône (24 px, trait 2,2), bouton (p, s, y, d, r, g), lien, carte (rayon 22 px), étiquette, note, champ, liste, zone de texte, interrupteur, case, choix segmenté, choix en cartes, tableau, statistique, barre, étapes, avatar, portrait, rond d'icône, coque d'espace, coque élève, carte centrée sur décor, en-tête et pied publics, ciel et montagnes, Briko.

## La page de contrôle `/ref/[ecran]`
Elle affiche **les vrais composants de l'application** avec les données de la maquette (`src/fixtures/<Écran>.ts`), sans connexion ni base.
- Active seulement si `FIDELITE=1`. Elle renvoie 404 en production, avec un test qui le prouve.
- Contrôle sur `pnpm build && pnpm start`, jamais en mode développement.
- La date de démonstration est figée au 29 décembre 2026.
- Seule zone masquée : les champs de carte. Stripe les affiche dans son propre cadre. Sur `/ref`, mets un bloc `data-fidelite-ignore` de même taille.
- Interdit : une copie de la maquette servie sur `/ref` pendant que la vraie page est différente. `controle-fidelite` vérifie que la route réelle utilise le même composant.

## Mouvement et accessibilité
- Recopie les animations des sources et coupe-les avec `prefers-reduced-motion`.
- WCAG 2.2 AA : clavier partout, focus visible, cibles de 44 px, étiquettes, annonces pour les erreurs et les résultats de jeu, zoom à 200 %.
- Les jeux de glisser-déposer se jouent aussi en touchant puis en plaçant.
- Si une maquette contredit l'accessibilité, garde l'aspect et corrige le balisage.
