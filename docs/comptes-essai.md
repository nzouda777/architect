# Comptes, démonstration et connexion

Le guide complet : créer un compte, remplir la base, se connecter, essayer, puis tout retirer avant l'ouverture.

**Pour aller vite, en ligne :** `pnpm db:migrate:neon`, puis `pnpm admin:creer`, puis `pnpm demo:creer`. L'admin entre sur `/magicboard`, les autres sur `/connexion`.

**Pour aller vite, sur votre ordinateur :** `pnpm db:local`, `pnpm db:migrate`, `pnpm admin:creer --dev`, `pnpm demo:creer --dev`, puis `pnpm dev`.

Un adulte entre avec son **courriel**, son **mot de passe**, puis un **code à 6 chiffres**. Un élève entre avec son prénom et une **image secrète**.

Le code part par courriel. **Tant que Resend n'a pas ses clés, il s'affiche dans la console du serveur**, sur une ligne qui commence par `[CONNEXION]` :
- sur votre ordinateur : le terminal où tourne `pnpm dev` ;
- en ligne : Vercel, votre projet, onglet **Logs**. Cherchez `CONNEXION`.

Jamais dans la console du navigateur : n'importe quel visiteur pourrait la lire.

## 1. Les commandes

**Sans option, elles écrivent dans Neon. Avec `--dev`, dans la base de votre ordinateur.** Jamais l'une à la place de l'autre : si `.env` ne vise pas Neon, la commande refuse.

| Effet | Neon, en ligne | Votre ordinateur |
|---|---|---|
| Démarrer la base | toujours prête | `pnpm db:local` |
| Mettre les tables à jour | `pnpm db:migrate:neon` | `pnpm db:migrate` |
| Créer un compte admin | `pnpm admin:creer` | `pnpm admin:creer --dev` |
| Seed : école, élèves et comptes inventés | `pnpm demo:creer` | `pnpm demo:creer --dev` |
| Retirer le seed | `pnpm demo:retirer` | `pnpm demo:retirer --dev` |
| Voir quelle base est utilisée et ce qu'elle contient | `pnpm db:ou` | `pnpm db:ou --dev` |
| Ouvrir le site | l'adresse de Vercel | `pnpm dev`, puis `http://localhost:3100` |

- **Ce sont deux bases séparées.** Un compte créé dans Neon n'existe pas dans celle de l'ordinateur, et l'inverse.
- `pnpm dev` utilise toujours la base de l'ordinateur. `pnpm dev:neon` ouvre le site sur votre ordinateur avec les données de Neon : ce que vous changez là change en ligne.
- Pour Neon, `.env` doit contenir `DATABASE_URL_DIRECT` (adresse sans `-pooler`) et `APP_URL` (l'adresse du site, avec `https://`).
- Mettez les tables à jour **avant** de mettre une nouvelle version en ligne.
- `pnpm comptes:essai` est l'autre nom de `pnpm demo:creer --dev`. `pnpm db:seed` sème l'ordinateur sans mots de passe, pour les tests.

## 2. Créer un compte

| Compte | Comment le créer | Sans Resend, en ligne |
|---|---|---|
| Admin | `pnpm admin:creer`, dans le terminal | Marche |
| Autre membre de l'équipe | L'admin l'invite dans `/admin/equipe` | Le courriel ne part pas |
| Enseignant | `/inscription`, ou une invitation de son école | Création fermée |
| Parent | `/inscription/parent` | Création fermée |
| École | Aucun écran pour l'instant, voir plus bas | Démonstration seulement |
| Direction d'une école | Une autre direction l'invite dans `/ecole/enseignants` | Le courriel ne part pas |
| Élève | Par son enseignant ou son parent, jamais seul | Marche, mais la demande d'accord par courriel ne part pas |
| Comptes d'essai | `pnpm demo:creer` | Marche |

### Admin
Lancez `pnpm admin:creer`. La commande dit d'abord sur quelle base elle travaille, puis demande :
1. votre courriel ;
2. votre prénom et votre nom ;
3. un mot de passe d'au moins 10 caractères, deux fois. Il ne s'affiche pas ;
4. OUI pour confirmer ;
5. AJOUTER, seulement s'il existe déjà un admin, celui de la démonstration par exemple.

Si ce courriel a déjà un compte, il devient admin : ses sessions se ferment et son ancien mot de passe est remplacé. C'est aussi la façon de **changer un mot de passe admin oublié**.

### Enseignant et parent
La personne tape son nom et son courriel, ouvre le lien reçu, puis suit les premiers pas. Le mot de passe est facultatif : elle le choisit ensuite dans `/connexion/mot-de-passe`. Aucun bouton n'y mène encore après l'inscription, il faut taper l'adresse.

Tant que Resend n'a pas ses clés, la création est fermée en ligne. Pour essayer les premiers pas, utilisez les comptes vides de la démonstration : `pnpm demo:creer neuf`. Sur votre ordinateur, l'inscription marche : le courriel devient un fichier dans le dossier `.courriels`. Ouvrez le plus récent et copiez le lien.

### École
**Aucun écran ni aucune commande ne crée une école aujourd'hui.** La seule qui existe après le seed vient de la démonstration. Il faudra ajouter cette création avant d'accueillir une vraie école. Une fois l'école dans la base, l'admin peut lui offrir une licence dans `/admin/ecoles`.

### Élève
- **Par l'enseignant :** `/enseignant/classes/nouvelle` crée la classe, puis il ajoute les prénoms et imprime les cartes.
- **Par le parent :** `/famille/enfants/nouveau`.

On écrit seulement le prénom, l'initiale et l'année scolaire. Un parent doit donner son accord. Pour les essais, n'utilisez que des prénoms inventés.

### Donner un abonnement
Dans `/admin/utilisateurs`, ouvrez la fiche de la personne, puis offrez Pro (enseignant) ou Famille (parent). Stripe n'est pas nécessaire. Un membre de l'équipe ne peut pas en recevoir.

## 3. La démonstration (seed)

`pnpm demo:creer` ajoute ce qui manque et ne double rien : vous pouvez la relancer. En ligne, elle demande d'écrire OUI. Elle refuse de semer une base qui a déjà de vrais enseignants ou parents. Votre compte admin ne la gêne pas.

### Les mots de passe

La commande les écrit dans un fichier du dossier du projet, que Git ignore :
- `COMPTES-ESSAI-EN-LIGNE.md` pour le site en ligne ;
- `COMPTES-ESSAI.md` pour votre ordinateur.

Chaque lancement tire de nouveaux mots de passe et réécrit le fichier : les anciens ne marchent plus. Ajoutez `neuf` à la fin pour créer un enseignant et un parent vides de plus. Ne partagez pas ce fichier.

### Les comptes

| Profil | Compte | Arrivée |
|---|---|---|
| Enseignant | Mélanie Gagnon, `melanie.gagnon@exemple.ca` | `/enseignant` |
| Famille | Nadia Keïta, `nadia@exemple.ca`, mère de Naomi et d'Isaac | `/famille` |
| École | Karim Haddad, `karim.haddad@exemple.ca` | `/ecole` |
| Admin | Camille Tremblay, `camille.tremblay@exemple.ca` | `/admin` |
| Élève | Naomi K., 4e A | `/eleve`, voir la partie 5 |
| Enseignant neuf, Famille neuve | `essai.…@exemple.ca`, dans le fichier | Comptes vides, pour les premiers pas |

## 4. Se connecter

### Enseignant, famille, école
1. Ouvrez une **fenêtre privée**, puis `/connexion`. Un navigateur garde un seul compte adulte à la fois.
2. Choisissez le profil, tapez le courriel et le mot de passe, puis **Me connecter**.
3. Tapez le code à 6 chiffres, puis **Entrer**. Il marche une fois, pendant 10 minutes, dans cette fenêtre seulement.

### Admin
L'admin a sa propre page : **`/magicboard`**. Aucun lien du site n'y mène : gardez-la en favori.
1. Tapez le courriel et le mot de passe de l'admin, puis **Me connecter**.
2. Tapez le code à 6 chiffres. Vous arrivez sur `/admin`.

Un compte enseignant, parent ou école est refusé sur cette page, même avec le bon mot de passe. `/connexion` marche aussi pour l'admin, en secours. Aucune application sur le téléphone n'est demandée.

- La session se ferme après 30 minutes sans activité, et toujours après 8 heures.
- Un geste grave (suspendre un compte, rembourser, offrir un abonnement) redemande le mot de passe si votre dernière preuve a plus de 10 minutes.

### Sans mot de passe, ou oublié
**Recevoir mon lien de connexion** marche aussi. Une fois entré, choisissez un mot de passe dans `/connexion/mot-de-passe`. Sans Resend, le lien s'affiche dans la console du serveur : pour tous sur votre ordinateur, mais seulement pour les comptes en `@exemple.ca` en ligne, car un lien suffit pour entrer.

Mot de passe admin oublié : relancez `pnpm admin:creer` avec le même courriel, puis écrivez AJOUTER.

Mot de passe d'essai perdu : relancez `pnpm demo:creer`.

## 5. Entrer comme élève

Un élève n'a ni courriel ni mot de passe. La première fois, il choisit une image secrète avec l'aide de son parent.

### La première fois
1. Entrez avec le compte **Famille**.
2. Dans la même fenêtre, ouvrez `/profils`.
3. Cliquez sur **Ouvrir cet appareil à mes enfants**.
4. Touchez **Naomi**, puis une image, par exemple **Sapin**. Retenez-la.

### Ensuite, comme en classe
1. Dans une nouvelle fenêtre privée, ouvrez `/classe`.
2. Tapez le code `FORET-28` et touchez **Continuer**.
3. Touchez **Naomi**, puis la même image.

Trois mauvaises images ferment l'accès par image. Pour le rouvrir, refaites « La première fois ».

Naomi a une limite de temps : 30 minutes les jours d'école, 60 la fin de semaine, entre 7 h et 19 h 30. Si le jeu est en pause, changez la limite avec le compte Famille.

## 6. Les parcours à essayer

### Admin
| Parcours | Adresse |
|---|---|
| Voir les chiffres et les clés qui manquent | `/admin` |
| Chercher une personne, ouvrir sa fiche, suspendre un compte | `/admin/utilisateurs` |
| Voir une école et sa licence | `/admin/ecoles` |
| Relire un contenu partagé | `/admin/contenus` |
| Ouvrir ou fermer un jeu | `/admin/jeux` |
| Organiser un tournoi | `/admin/tournois` |
| Régler le moteur IA | `/admin/moteur-ia` |
| Répondre à une demande d'aide | `/admin/support` |
| Écrire une annonce | `/admin/annonces` |
| Voir les paiements | `/admin/paiements` |
| Gérer l'équipe et ses droits | `/admin/equipe` |
| Voir le journal et les connexions | `/admin/journal` |

### Enseignant
| Parcours | Adresse |
|---|---|
| Donner un défi à la classe | `/enseignant/defis/nouveau` |
| Lire les résultats, puis la fiche d'un élève | `/enseignant/defis` |
| Transformer un cours en jeux | `/enseignant/cours` |
| Trouver un jeu et l'exporter | `/enseignant/bibliotheque` |
| Planifier la semaine | `/enseignant/planification` |
| Jouer au tableau, sans appareil | `/enseignant/materiel` |
| Écrire à un parent | `/enseignant/messages` |
| Ouvrir une première classe, avec le compte `neuf` | `/enseignant/classes/nouvelle` |

### Famille
| Parcours | Adresse |
|---|---|
| Lire le bilan, limiter le temps, revoir les accords | `/famille`, puis l'enfant |
| Écrire à l'enseignant | `/famille/messages` |
| Ajouter un enfant inventé | `/famille/enfants/nouveau` |
| Voir l'abonnement | `/famille/abonnement` |

### École
| Parcours | Adresse |
|---|---|
| Voir et inviter des enseignants | `/ecole/enseignants` |
| Voir et importer les classes | `/ecole/classes` |
| Suivre les notions, sans nom d'élève | `/ecole/rapport` |
| Voir la licence | `/ecole/licence` |

### Élève
| Parcours | Adresse |
|---|---|
| Jouer librement | `/eleve` |
| Faire un défi de la classe | `/eleve/classes` |
| Voir sa maison grandir | `/eleve/maison` |
| Voir le tournoi | `/eleve/tournoi` |
| Voir son profil | `/eleve/profil` |

### Avec deux profils, dans deux fenêtres privées
1. **Un défi complet.** L'enseignant donne un défi à la 4e A, Naomi le fait, l'enseignant lit le résultat.
2. **Un message.** L'enseignant écrit à Nadia, Nadia répond.
3. **Le temps de jeu.** Nadia baisse la limite, Naomi voit la pause.
4. **Un partage.** L'enseignant partage un jeu depuis `/enseignant/bibliotheque/partager`, l'admin le relit dans `/admin/contenus`.

Sans Resend, aucun courriel ne part : créer un compte, inviter un enseignant ou demander un accord par courriel ne va pas jusqu'au bout. Sans Stripe, les abonnements ne s'achètent pas. La liste exacte des clés qui manquent est en haut de `/admin`.

## 7. Passer en production : retirer la démonstration

1. Dans Neon, créez une branche : c'est votre copie de secours.
2. `pnpm admin:creer` : votre vrai compte.
3. `pnpm demo:retirer` : la commande compte et montre d'abord, puis demande d'écrire RETIRER.

Ce qui part : les comptes en `@exemple.ca`, leurs classes, élèves, parties, paiements inventés, et les statistiques de l'administration. Ce qui reste : vos vrais comptes, les jeux, les notions, les textes d'accord et les réglages. Si une vraie personne est liée à la démonstration, par exemple un vrai enseignant dans l'école inventée, la commande refuse et ne touche à rien. Une école ajoutée à la main, dont tous les membres sont des comptes d'essai, part aussi : lisez les noms affichés avant de confirmer. Si elle a une licence, la commande demande d'abord d'écrire INVENTEES.

Pour remettre la démonstration : `pnpm demo:creer`, tant que la base n'a pas de vrais enseignants ou parents.

Il faut encore les clés de Resend, pour que les codes et les accords des parents partent vraiment.

## 8. Si ça ne marche pas

| Ce que vous voyez | Pourquoi | Quoi faire |
|---|---|---|
| « Ce courriel ou ce mot de passe ne correspond pas » | Le compte est dans l'autre base, ou les mots de passe d'essai ont changé | Vérifier la base avec `pnpm db:ou`, ou relire le fichier `COMPTES-ESSAI` |
| Aucune ligne `[CONNEXION]` | Resend est branché, ou le mot de passe est faux | Lire le courriel, ou recommencer |
| « Code 42P01 » ou « Code 42703 » | La base est en retard | `pnpm db:migrate:neon` |
| « Cette action n'est pas possible avec ce compte » à la connexion | Le site est ouvert à une autre adresse que `APP_URL` | En local, lancer le site avec `pnpm dev` ou `pnpm dev:neon`. En ligne, mettre l'adresse exacte du site dans `APP_URL` sur Vercel |
| Neon semble vide | Vous regardez une autre branche ou une autre base que celle de `.env` | `pnpm db:ou`, puis choisir dans Neon la branche et la base affichées |
| Le mauvais compte est ouvert | Un autre compte est dans cette fenêtre | Ouvrir une nouvelle fenêtre privée |
| Une erreur sur `/connexion` ou `/classe` | La base ne répond pas, ou ses tables manquent | Lancer la vérification dans [previsualisation.md](previsualisation.md) |
| `ECONNREFUSED 127.0.0.1:54329` | La base de l'ordinateur est arrêtée | `pnpm db:local` |
| « Refusé : … APP_URL vise … » | La base et le site ne vont pas ensemble | Corriger `APP_URL` : le site en ligne avec Neon, `localhost` avec la base locale |
| « Tu n'as pas encore d'image secrète » | L'élève n'a jamais choisi son image | Suivre la partie 5, « La première fois » |
| « Refusé : cette base contient de vrais comptes » | Le seed ne se mélange pas à de vraies personnes | Utiliser une autre base, par exemple une branche Neon |
| « Refusé : il y a déjà un administrateur » | Vous n'avez pas écrit AJOUTER | Relancer, puis écrire AJOUTER |
| Une page de pause avec une durée | Trop d'essais | Attendre la durée affichée |
