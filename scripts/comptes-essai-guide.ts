// Le texte de COMPTES-ESSAI.md : mots de passe, entrée de chaque profil et parcours à essayer. Les parcours suivent docs/flows.md.
import type { CompteEssai } from "./comptes-essai";

interface Infos {
  site: string;
  comptes: readonly CompteEssai[];
  local: boolean;
}

export function redigerGuide({ site, comptes, local }: Infos): string {
  const commande = local ? "pnpm comptes:essai" : "pnpm demo:creer";
  const lignes = comptes.map((c) => `| ${c.profil} | \`${c.courriel}\` | \`${c.motDePasse}\` | ${c.detail} |`).join("\n");
  const console = local ? "le terminal où tourne `pnpm dev`" : "les journaux de Vercel (projet, onglet **Logs**)";
  return `# Comptes d'essai

Site : ${site}

**Ce fichier contient des mots de passe. Git l'ignore : ne l'envoyez à personne et ne le copiez pas ailleurs.**

## Courriels et mots de passe

Une seule page pour tous les adultes : **${site}/connexion**

1. Choisissez le profil, tapez le courriel et le mot de passe, puis **Me connecter**.
2. Tapez le **code à 6 chiffres**, puis **Entrer**. Tant que Resend n'a pas ses clés, le code est dans ${console}. Cherchez \`[CONNEXION]\`.

| Profil | Courriel | Mot de passe | Qui est-ce |
|---|---|---|---|
${lignes}

- Un compte à la fois par navigateur : ouvrez une fenêtre privée pour chaque profil.
- Pour changer tous ces mots de passe et réécrire ce fichier : \`${commande}\`
- Ajoutez \`neuf\` à la fin de la commande pour créer un enseignant et un parent vides de plus.
- Cinq erreurs de suite sur un courriel : il faut attendre.
- Pas de mot de passe sous la main ? « Recevoir mon lien de connexion » marche aussi : le lien s'affiche au même endroit que le code.
- Les comptes sont inventés. N'entrez jamais le nom d'un vrai élève.

## Admin

### Se connecter
1. Ouvrez une fenêtre privée, puis ${site}/connexion.
2. Choisissez **Enseignant** (il n'y a pas de bouton Admin), puis tapez le courriel et le mot de passe de la ligne **Admin**.
3. Tapez le code à 6 chiffres.
4. Vous arrivez sur \`/admin\`. Aucune application sur le téléphone n'est demandée.

La session se ferme après 30 minutes sans activité, ou après 8 heures. Un geste grave (suspendre, rembourser, offrir un abonnement) redemande le mot de passe si votre dernière preuve a plus de 10 minutes.

**Votre vrai compte admin** se crée dans le terminal : \`pnpm admin:creer\`.

### À essayer
| Parcours | Où aller |
|---|---|
| Voir les chiffres et les clés qui manquent | \`/admin\` |
| Chercher une personne et ouvrir sa fiche | \`/admin/utilisateurs\` |
| **Offrir un abonnement**, puis le retirer | \`/admin/utilisateurs\`, puis la fiche |
| Suspendre un compte, puis le rouvrir | \`/admin/utilisateurs\`, puis la fiche |
| Voir une école et sa licence | \`/admin/ecoles\` |
| Relire un contenu partagé par un enseignant | \`/admin/contenus\` |
| Ouvrir ou fermer un jeu | \`/admin/jeux\` |
| Organiser un tournoi | \`/admin/tournois\`, puis \`/admin/tournois/nouveau\` |
| Régler le moteur IA | \`/admin/moteur-ia\` |
| Répondre à une demande d'aide | \`/admin/support\` |
| Écrire une annonce | \`/admin/annonces\` |
| Voir les paiements | \`/admin/paiements\` |
| Gérer l'équipe et ses droits | \`/admin/equipe\` |
| Voir les connexions et les gestes de l'équipe | \`/admin/journal\` et \`/admin/journal/connexions\` |

## Enseignant

**Se connecter :** \`/connexion\`, avec la ligne **Enseignant**. Arrivée : \`/enseignant\`.

| Parcours | Où aller |
|---|---|
| Voir l'accueil et la classe | \`/enseignant\` |
| Donner un défi à la classe | \`/enseignant/defis/nouveau\` |
| Voir les résultats, puis la fiche d'un élève | \`/enseignant/defis\` |
| Transformer un cours en jeux | \`/enseignant/cours\` |
| Chercher un jeu et l'exporter (Word, PowerPoint, PDF) | \`/enseignant/bibliotheque\` |
| Planifier la semaine | \`/enseignant/planification\` |
| Jouer au tableau, sans appareil d'élève | \`/enseignant/materiel\` |
| Écrire à un parent | \`/enseignant/messages\` |
| Organiser un tournoi de classe | \`/enseignant/tournois/nouveau\` |
| Voir l'abonnement | \`/enseignant/abonnement\` |

**Premiers pas :** avec la ligne **Enseignant neuf**, l'accueil est vide. Créez une classe dans \`/enseignant/classes/nouvelle\`, ajoutez des élèves inventés, imprimez leurs cartes, puis donnez un premier défi.

## Famille

**Se connecter :** \`/connexion\`, avec la ligne **Famille**. Arrivée : \`/famille\`.

| Parcours | Où aller |
|---|---|
| Voir ses deux enfants | \`/famille\` |
| Lire le bilan de Naomi, limiter son temps, revoir les accords | \`/famille\`, puis l'enfant |
| Écrire à l'enseignant | \`/famille/messages\` |
| Ajouter un enfant | \`/famille/enfants/nouveau\` |
| Voir l'abonnement | \`/famille/abonnement\` |

**Premiers pas :** avec la ligne **Famille neuve**, le compte n'a aucun enfant. Le site mène à l'ajout du premier.

## École

**Se connecter :** \`/connexion\`, avec la ligne **École**. Arrivée : \`/ecole\`.

| Parcours | Où aller |
|---|---|
| Voir l'école | \`/ecole\` |
| Voir et inviter des enseignants | \`/ecole/enseignants\` |
| Voir et importer les classes | \`/ecole/classes\` |
| Suivre les notions, sans nom d'élève | \`/ecole/rapport\` |
| Voir la licence | \`/ecole/licence\` |
| Répondre au comité de vie privée | \`/ecole/renseignements\` |

## Élève

Un élève n'a ni courriel ni mot de passe. **La première fois :**
1. Entrez avec le compte **Famille**, puis ouvrez \`/profils\` dans la même fenêtre.
2. Cliquez sur **Ouvrir cet appareil à mes enfants**.
3. Touchez **Naomi**, puis une image, par exemple **Sapin**.

**Ensuite, comme en classe :** \`/classe\`, code \`FORET-28\`, **Naomi**, puis la même image.

| Parcours | Où aller |
|---|---|
| Jouer librement et gagner des points | \`/eleve\` |
| Voir sa maison grandir | \`/eleve/maison\` |
| Faire un défi donné par l'enseignant | \`/eleve/classes\` |
| Voir le tournoi | \`/eleve/tournoi\` |
| Lire ses nouvelles | \`/eleve/nouvelles\` |
| Voir son profil et ses réglages | \`/eleve/profil\` et \`/eleve/reglages\` |

Le temps de jeu de Naomi est limité par sa famille : 30 minutes les jours d'école, 60 la fin de semaine, de 7 h à 19 h 30. Si le jeu est en pause, changez la limite avec le compte Famille.

## Essais avec deux profils

1. **Un défi, du début à la fin.** L'enseignant donne un défi à la 4e A. L'élève le fait. L'enseignant lit le résultat. La famille voit le bilan.
2. **Un message.** L'enseignant écrit à Nadia. La famille répond.
3. **Le temps de jeu.** La famille baisse la limite. L'élève voit la pause.
4. **Un contenu partagé.** L'enseignant propose un jeu dans \`/enseignant/bibliotheque/partager\`. L'admin le relit dans \`/admin/contenus\`.
5. **Un compte suspendu.** L'admin suspend un compte neuf. Sa session se ferme et il ne peut plus entrer.

## Ce qui reste fermé sans clé

La liste exacte est en haut de \`/admin\`.

| Clé qui manque | Ce qui est fermé |
|---|---|
| Resend | La création d'un compte et tous les courriels. Les codes de connexion s'affichent dans la console du serveur |
| Stripe | Les paiements. L'admin peut quand même offrir un abonnement |

## Avant l'ouverture au public

1. Dans Neon, créez une branche : c'est votre copie de secours.
2. Créez votre vrai compte : \`pnpm admin:creer\`
3. Enlevez la démonstration et tous ces comptes : \`pnpm demo:retirer\`

`;
}
