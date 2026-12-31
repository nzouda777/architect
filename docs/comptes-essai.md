# Se connecter et essayer Architect

Un adulte entre avec son **courriel**, son **mot de passe**, puis un **code à 6 chiffres**. Un élève entre avec son prénom et une **image secrète**.

Le code part par courriel. **Tant que Resend n'a pas ses clés, il s'affiche dans la console du serveur**, sur une ligne qui commence par `[CONNEXION]` :
- sur votre ordinateur : le terminal où tourne `pnpm dev` ;
- en ligne : Vercel, votre projet, onglet **Logs**. Cherchez `CONNEXION`.

Jamais dans la console du navigateur : n'importe quel visiteur pourrait la lire.

## 1. Les commandes

Elles lisent le fichier `.env` toutes seules et disent sur quelle base elles travaillent. En ligne, rien ne se fait sans votre confirmation.

| Commande | Effet |
|---|---|
| `pnpm db:migrate:neon` | Met les tables de Neon à jour. **À lancer avant de mettre une nouvelle version en ligne** |
| `pnpm admin:creer` | Crée votre vrai compte admin : courriel, nom, mot de passe |
| `pnpm demo:creer` | Ajoute l'école, les élèves et les comptes inventés, avec un mot de passe chacun |
| `pnpm demo:retirer` | Enlève tout ce qui est inventé, avant l'ouverture au public |
| `pnpm comptes:essai` | Comme `demo:creer`, sur la base de votre ordinateur |

Pour Neon, `.env` doit contenir `DATABASE_URL_DIRECT` (adresse sans `-pooler`) et `APP_URL` (l'adresse du site, avec `https://`). Sans `DATABASE_URL_DIRECT` dans `.env`, ces commandes visent la base de votre ordinateur.

Sur votre ordinateur, démarrez d'abord : `pnpm db:local`, `pnpm db:migrate`, `pnpm dev`. Puis, dans un deuxième terminal, `pnpm comptes:essai`.

## 2. Les mots de passe d'essai

`demo:creer` et `comptes:essai` les écrivent dans un fichier du dossier du projet, que Git ignore :
- `COMPTES-ESSAI-EN-LIGNE.md` pour le site en ligne ;
- `COMPTES-ESSAI.md` pour votre ordinateur.

Chaque lancement tire de nouveaux mots de passe et réécrit le fichier. Ajoutez `neuf` à la fin pour créer un enseignant et un parent vides de plus.

| Profil | Compte | Arrivée |
|---|---|---|
| Enseignant | Mélanie Gagnon, `melanie.gagnon@exemple.ca` | `/enseignant` |
| Famille | Nadia Keïta, `nadia@exemple.ca`, mère de Naomi et d'Isaac | `/famille` |
| École | Karim Haddad, `karim.haddad@exemple.ca` | `/ecole` |
| Admin | Camille Tremblay, `camille.tremblay@exemple.ca` | `/admin` |
| Élève | Naomi K., 4e A | `/eleve`, voir la partie 4 |

## 3. Se connecter

### Enseignant, famille, école
1. Ouvrez une **fenêtre privée**, puis `/connexion`. Un navigateur garde un seul compte adulte à la fois.
2. Choisissez le profil, tapez le courriel et le mot de passe, puis **Me connecter**.
3. Tapez le code à 6 chiffres, puis **Entrer**. Il marche une fois, pendant 10 minutes, dans cette fenêtre seulement.

### Admin
La même page : `/connexion`. Il n'y a pas de bouton Admin : gardez **Enseignant**, tapez le courriel et le mot de passe de l'admin, puis le code. Vous arrivez sur `/admin`. Aucune application sur le téléphone n'est demandée.

- La session se ferme après 30 minutes sans activité, et toujours après 8 heures.
- Un geste grave (suspendre un compte, rembourser, offrir un abonnement) redemande le mot de passe si votre dernière preuve a plus de 10 minutes.

### Sans mot de passe, ou oublié
**Recevoir mon lien de connexion** marche aussi. Une fois entré, choisissez un mot de passe dans `/connexion/mot-de-passe`. Sans Resend, le lien s'affiche dans la console du serveur : pour tous sur votre ordinateur, mais seulement pour les comptes en `@exemple.ca` en ligne, car un lien suffit pour entrer.

Mot de passe admin oublié : relancez `pnpm admin:creer` avec le même courriel, puis écrivez AJOUTER.

## 4. Entrer comme élève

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

## 5. Les parcours à essayer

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

## 6. Passer en production

1. Dans Neon, créez une branche : c'est votre copie de secours.
2. `pnpm admin:creer` : votre vrai compte.
3. `pnpm demo:retirer` : la commande compte et montre d'abord, puis demande d'écrire RETIRER.

Ce qui part : les comptes en `@exemple.ca`, leurs classes, élèves, parties, paiements inventés, et les statistiques de l'administration. Ce qui reste : vos vrais comptes, les jeux, les notions, les textes d'accord et les réglages. Si une vraie personne est liée à la démonstration, par exemple un vrai enseignant dans l'école inventée, la commande refuse et ne touche à rien. Les écoles inscrites par un compte d'essai partent aussi : lisez leurs noms avant de confirmer.

Il faut encore les clés de Resend, pour que les codes et les accords des parents partent vraiment.

## 7. Si ça ne marche pas

| Ce que vous voyez | Pourquoi | Quoi faire |
|---|---|---|
| « Ce courriel ou ce mot de passe ne correspond pas » | Les mots de passe changent à chaque lancement de la commande | Relire le fichier `COMPTES-ESSAI` |
| Aucune ligne `[CONNEXION]` | Resend est branché, ou le mot de passe est faux | Lire le courriel, ou recommencer |
| « Code 42P01 » ou « Code 42703 » | La base est en retard | `pnpm db:migrate:neon` |
| Le mauvais compte est ouvert | Un autre compte est dans cette fenêtre | Ouvrir une nouvelle fenêtre privée |
| Une erreur sur `/connexion` ou `/classe` | La base ne répond pas, ou ses tables manquent | Lancer la vérification dans [previsualisation.md](previsualisation.md) |
| `ECONNREFUSED 127.0.0.1:54329` | La base de l'ordinateur est arrêtée | `pnpm db:local` |
| « Refusé : … APP_URL vise … » | La base et le site ne vont pas ensemble | Corriger `APP_URL` : le site en ligne avec Neon, `localhost` avec la base locale |
| « Tu n'as pas encore d'image secrète » | L'élève n'a jamais choisi son image | Suivre la partie 4, « La première fois » |
| Une page de pause avec une durée | Trop d'essais | Attendre la durée affichée |
