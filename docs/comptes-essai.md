# Se connecter avec les comptes d'essai

Architect n'a pas de mot de passe. Un adulte entre avec un **lien** qui sert une fois. Un élève entre avec son prénom et une **image secrète**.

Les comptes d'essai ont des adresses inventées, en `@exemple.ca` : aucun courriel ne peut leur arriver. La commande `pnpm comptes:essai` affiche donc leurs liens dans le terminal. Resend n'est pas nécessaire.

## 1. Obtenir les liens

### Sur votre ordinateur
Dans le dossier `architect-kit` :

```
pnpm db:local
pnpm db:migrate
pnpm dev
```

`pnpm dev` occupe ce terminal. Dans un **deuxième** terminal :

```
pnpm comptes:essai
```

Les liens ouvrent `http://localhost:3100`.

### Sur le site en ligne
Le fichier `.env` doit contenir `DATABASE_URL_DIRECT` (Neon, adresse sans `-pooler`) et `APP_URL` (l'adresse du site, avec `https://`). La base doit avoir ses tables : voir [previsualisation.md](previsualisation.md).

```
DEMO_AUTORISEE=1 pnpm exec tsx --env-file=.env scripts/comptes-essai.ts
```

### Ce que la commande affiche
Trois lignes par compte : le profil, l'adresse, puis le lien.

```
Enseignant  (Mélanie Gagnon, classe 4e A)
melanie.gagnon@exemple.ca
https://…/connexion/entrer#jeton=…
```

Si la démonstration (école, classes, élèves inventés) n'existe pas encore, la commande la crée.

### Options
| Ajouter à la fin | Effet |
|---|---|
| `neuf` | Crée aussi un enseignant et un parent sans rien, pour essayer les premiers pas |
| `double` | Oublie l'application d'authentification de l'admin, si vous avez perdu ses codes |

Exemple : `pnpm comptes:essai neuf`

## 2. Ouvrir un lien (enseignant, famille, école)

1. Ouvrez une **fenêtre privée**. Un navigateur garde un seul compte adulte à la fois.
2. Copiez le lien **en entier**, avec la partie après `#`, et collez-le.
3. La page demande de confirmer. Cliquez sur **Entrer**.
4. Vous êtes dans l'espace du compte.

Un lien marche **une fois**, pendant **15 minutes**. La session, elle, reste ouverte : jusqu'à 30 jours, ou 7 jours sans visite.

Un lien ouvre le compte à toute personne qui le possède. Ne le partagez pas.

| Profil | Compte | Vous arrivez sur |
|---|---|---|
| Enseignant | Mélanie Gagnon, `melanie.gagnon@exemple.ca` | `/enseignant` |
| Famille | Nadia Keïta, `nadia@exemple.ca`, mère de Naomi et d'Isaac | `/famille` |
| École | Karim Haddad, `karim.haddad@exemple.ca` | `/ecole` |
| Admin | Camille Tremblay, `camille.tremblay@exemple.ca` | `/admin/verification`, puis `/admin` |
| Élève | Naomi K., 4e A | `/eleve`, voir la partie 4 |

## 3. Entrer comme admin

L'admin voit les données de tout le monde. Il donne donc deux preuves : le lien, puis un code sur le téléphone.

### La première fois
1. Installez une application d'authentification : Google Authenticator, Microsoft Authenticator ou 1Password.
2. Ouvrez le lien **Admin** dans une fenêtre privée et cliquez sur **Entrer**.
3. Page « Protégez votre compte » : cliquez sur **Commencer**.
4. Dans l'application, ajoutez un compte et lisez le dessin affiché. Sans caméra, tapez la clé écrite dessous.
5. Notez les **dix codes de secours**. Ils ne reviendront pas.
6. Cochez « Mes codes sont en lieu sûr », puis cliquez sur **Entrer mon premier code**.
7. Tapez les six chiffres de l'application et cliquez sur **Ouvrir l'administration**.

### Les fois suivantes
1. Relancez la commande pour avoir un nouveau lien.
2. Ouvrez-le, cliquez sur **Entrer**, puis tapez les six chiffres du moment.

### Bon à savoir
- La session d'admin se ferme après 30 minutes sans activité, et toujours après 8 heures.
- Un geste grave (suspendre un compte, rembourser, changer un droit) redemande un code si le dernier a plus de 10 minutes.
- Téléphone perdu : utilisez un code de secours, ou relancez la commande avec `double`.
- Dès qu'un vrai compte existe dans la base, la commande ne donne plus de lien d'admin.

## 4. Entrer comme élève

Un élève n'a ni courriel ni lien. La première fois, il choisit une image secrète avec l'aide de son parent.

### La première fois
1. Entrez avec le lien **Famille**.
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

## 6. Si ça ne marche pas

| Ce que vous voyez | Pourquoi | Quoi faire |
|---|---|---|
| « Ce lien ne marche plus » | Il a déjà servi, ou il a plus de 15 minutes | Relancer la commande |
| Le mauvais compte est ouvert | Un autre compte est dans cette fenêtre | Ouvrir une nouvelle fenêtre privée |
| Une erreur sur `/connexion` ou `/classe` | La base ne répond pas, ou ses tables manquent | Lancer la vérification dans [previsualisation.md](previsualisation.md) |
| `ECONNREFUSED 127.0.0.1:54329` | La base de l'ordinateur est arrêtée | `pnpm db:local` |
| « Refusé : base en ligne » | Protection contre une erreur de base | Ajouter `DEMO_AUTORISEE=1` devant la commande |
| « Refusé : … APP_URL vise … » | La base et le site ne vont pas ensemble | Corriger `APP_URL` : le site en ligne avec Neon, `localhost` avec la base locale |
| « Tu n'as pas encore d'image secrète » | L'élève n'a jamais choisi son image | Suivre la partie 4, « La première fois » |
| Une page de pause avec une durée | Trop d'essais | Attendre la durée affichée |
