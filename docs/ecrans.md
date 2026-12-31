# Les 187 écrans

Généré depuis `reference/ecrans.json`, qui fait foi. Pour chaque écran : référence figée dans `reference/html/<Écran>.html`, source avec sa logique dans `reference/source/<Écran>.dc.html`.

`#etat` veut dire : même route, autre état de la page.

## Site public (14)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | Accueil | Accueil : page de conversion | `/` | public |
| [x] | Fonctionnalites | Fonctionnalités | `/fonctionnalites` | public |
| [x] | Tarifs | Tarifs et estimateur | `/tarifs` | public |
| [ ] | Inscription | Inscription en trois étapes | `/inscription` | public |
| [x] | APropos | À propos | `/a-propos` | public |
| [x] | Contact | Contact | `/contact` | public |
| [x] | Legal | Confiance, politiques et mentions légales | `/confiance/[document]` | public |
| [x] | SitEnseignants | Pour les enseignants | `/enseignants` | public |
| [x] | SitFamilles | Pour les familles | `/familles` | public |
| [x] | SitEcoles | Pour les écoles | `/ecoles` | public |
| [x] | SitJeux | Catalogue des jeux | `/jeux` | public |
| [x] | SitAide | Centre d’aide | `/aide` | public |
| [x] | SitArticle | Article d’aide | `/aide/[article]` | public |
| [x] | SitStatut | État du service | `/statut` | public |

## Compte et accès (15)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | CptConnexion | Connexion : qui êtes-vous ? | `/connexion` | public |
| [x] | CptLien | Lien de connexion envoyé | `/connexion/lien-envoye` | public |
| [x] | CptExpire | Lien expiré | `/connexion/lien-expire` | public |
| [x] | CptDouble | Administration : double vérification | `/admin/verification` | admin |
| [x] | CptEleve | Élève : entrer avec un code | `/classe` | public |
| [x] | CptImage | Élève : image secrète | `/classe/image` | public |
| [x] | CptProfils | Qui joue ? Plusieurs enfants sur un appareil | `/profils` | public |
| [x] | CptParent | Parent : créer un compte et ajouter son enfant | `/inscription/parent` | public |
| [x] | CptAccord | Accord parental | `/accord/[jeton]` | public |
| [x] | CptAccordOk | Accord enregistré | `/accord/[jeton]/merci` | public |
| [x] | CptRefus | Accord refusé | `/accord/[jeton]/refus` | public |
| [x] | CptInvitation | Enseignant : invitation de son école | `/invitation/[jeton]` | public |
| [x] | CptBloque | Trop d’essais de connexion | `/connexion/pause` | public |
| [x] | CptMail | Adresse temporaire refusée | `/inscription#adresse-temporaire` | public |
| [x] | CptAppareils | Enseignant : appareils et connexions | `/[espace]/compte/appareils` | connecte |

## Paiement (20)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | AboOffre | Choisir une offre | `/famille/abonnement/offre` | famille |
| [x] | AboPaiement | Paiement | `/famille/abonnement/paiement` | famille |
| [x] | ProPaiement | Paiement Pro | `/enseignant/abonnement/paiement` | enseignant |
| [x] | PayErreur | Champs à corriger | `/famille/abonnement/paiement#champs-invalides` | famille |
| [x] | PayAttente | Paiement en cours | `/famille/abonnement/paiement#en-cours` | famille |
| [x] | Pay3DS | Vérification de la banque | `/famille/abonnement/paiement#verification-banque` | famille |
| [x] | PayRefus | Carte refusée | `/famille/abonnement/paiement#refus` | famille |
| [x] | PayOk | Paiement réussi | `/famille/abonnement/merci` | famille |
| [x] | ProOk | Paiement Pro réussi | `/enseignant/abonnement/merci` | enseignant |
| [x] | AboRecu | Reçu de paiement | `/recus/[numero]` | famille |
| [x] | AboGestion | Mon abonnement | `/famille/abonnement` | famille |
| [x] | AboCarte | Changer de carte | `/famille/abonnement/carte` | famille |
| [x] | AboChanger | Changer d'offre | `/famille/abonnement/changer` | famille |
| [x] | AboChange | Changement confirmé | `/famille/abonnement/changer/merci` | famille |
| [x] | AboAnnuler | Arrêter l'abonnement | `/famille/abonnement/arreter` | famille |
| [x] | AboArrete | Abonnement arrêté | `/famille/abonnement/arreter/confirme` | famille |
| [x] | AboEchec | Paiement échoué | `/famille/abonnement/regler` | famille |
| [x] | AboRegle | Paiement régularisé | `/famille/abonnement/regler/merci` | famille |
| [x] | AboRembourse | Demander un remboursement | `/famille/abonnement/remboursement` | famille |
| [x] | AboRembOk | Demande de remboursement reçue | `/famille/abonnement/remboursement/envoye` | famille |

## Élève et jeux (33)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | Monde | L'archipel des jeux, jouable | `/eleve` | eleve |
| [x] | JeuMots | La forêt des mots | `/eleve/jeux/foret-des-mots` | eleve |
| [x] | JeuPhare | Le phare du savoir | `/eleve/jeux/phare-du-savoir` | eleve |
| [x] | JeuCalcul | La tour de calcul | `/eleve/jeux/tour-de-calcul` | eleve |
| [x] | JeuTri | Le marché du tri | `/eleve/jeux/marche-du-tri` | eleve |
| [x] | JeuPaires | La ferme des paires | `/eleve/jeux/ferme-des-paires` | eleve |
| [x] | JeuPhrase | Le pont des phrases | `/eleve/jeux/pont-des-phrases` | eleve |
| [x] | Arcade | L'archipel du savoir, jouable | `/eleve/archipel-du-savoir` | eleve |
| [x] | JeuIntro | Avant de jouer : règle et mode | `/eleve/jeux/[jeu]#regle` | eleve |
| [x] | JeuLettres | L'atelier des lettres | `/eleve/jeux/atelier-des-lettres` | eleve |
| [x] | JeuBingo | La fête du bingo | `/eleve/jeux/fete-du-bingo` | eleve |
| [x] | JeuCartes | La serre des souvenirs | `/eleve/jeux/serre-des-souvenirs` | eleve |
| [x] | JeuTrous | Le grand livre de la mer | `/eleve/jeux/grand-livre-de-la-mer` | eleve |
| [x] | JeuFrise | La gare du temps | `/eleve/jeux/gare-du-temps` | eleve |
| [x] | JeuGeo | La baie des cartes | `/eleve/jeux/baie-des-cartes` | eleve |
| [x] | JeuEnquete | Le musée des énigmes | `/eleve/jeux/musee-des-enigmes` | eleve |
| [x] | JeuFin | Fin de partie | `/eleve/jeux/[jeu]#fin` | eleve |
| [x] | ElvBienvenue | Élève : créer son avatar | `/eleve/bienvenue` | eleve |
| [ ] | ElvMaison | Élève : ma maison à construire | `/eleve/maison` | eleve |
| [x] | ElvClasses | Élève : mes classes | `/eleve/classes` | eleve |
| [x] | ElvDefi | Élève : avant un défi | `/eleve/defis/[id]` | eleve |
| [x] | ElvLecon | Élève : lire une leçon | `/eleve/lecons/[id]` | eleve |
| [x] | ElvRendu | Élève : travail corrigé | `/eleve/travaux/[id]` | eleve |
| [ ] | ElvEquipe | Élève : jouer en équipe | `/eleve/equipes/[id]` | eleve |
| [x] | ElvProfil | Élève : mes progrès et mes badges | `/eleve/profil` | eleve |
| [ ] | ElvTournoi | Élève : tournoi et classement | `/eleve/tournoi` | eleve |
| [ ] | ElvFinale | Élève : finale en direct | `/eleve/tournoi/finale` | eleve |
| [ ] | ElvTitre | Élève : titre remporté | `/eleve/tournoi/titre` | eleve |
| [x] | ElvRecherche | Élève : recherche | `/eleve/recherche` | eleve |
| [x] | ElvMessages | Élève : mes nouvelles | `/eleve/nouvelles` | eleve |
| [x] | ElvReglages | Élève : réglages et accessibilité | `/eleve/reglages` | eleve |
| [x] | ElvPause | Élève : temps de jeu terminé | `/eleve/pause` | eleve |
| [ ] | ElvHors | Élève : sans connexion | `/eleve/hors-ligne` | eleve |

## Enseignant (38)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | Classe | Ma classe | `/enseignant/classes/[id]` | enseignant |
| [x] | Suivi | Suivi des élèves | `/enseignant/suivi` | enseignant |
| [x] | Ressource | Fiche modifiable | `/enseignant/ressources/[id]` | enseignant |
| [x] | StudioIA | Cours vers jeu, étape 1 : la leçon | `/enseignant/cours/nouveau#lecon` | enseignant |
| [x] | IAJeux | Étape 3 : les jeux proposés | `/enseignant/cours/nouveau#jeux` | enseignant |
| [x] | IARelecture | Étape 4 : la relecture | `/enseignant/cours/nouveau#relecture` | enseignant |
| [x] | Studio | Créer un jeu sans IA | `/enseignant/studio` | enseignant |
| [x] | CoursIA | Mes cours et l’IA : propositions | `/enseignant/cours` | enseignant |
| [x] | CoursIAAjout | Mes cours et l’IA : déposer un cours | `/enseignant/cours/ajouter` | enseignant |
| [x] | PrfAccueil | Enseignant : accueil | `/enseignant` | enseignant |
| [x] | PrfOrganiser | Enseignant : organiser son accueil | `/enseignant/organiser` | enseignant |
| [x] | PrfVide | Enseignant : première visite | `/enseignant#premiere-visite` | enseignant |
| [x] | PrfNouvelle | Enseignant : créer une classe | `/enseignant/classes/nouvelle` | enseignant |
| [ ] | PrfEleves | Enseignant : ajouter des élèves et suivre les accords | `/enseignant/classes/[id]/eleves` | enseignant |
| [x] | PrfCartes | Enseignant : cartes d’accès à imprimer | `/enseignant/classes/[id]/cartes` | enseignant |
| [x] | PrfFiche | Enseignant : fiche d’un élève | `/enseignant/eleves/[id]` | enseignant |
| [x] | PrfDefis | Enseignant : tous les défis | `/enseignant/defis` | enseignant |
| [ ] | PrfDefi | Enseignant : donner un défi | `/enseignant/defis/nouveau` | enseignant |
| [x] | PrfDefiOk | Enseignant : défi donné | `/enseignant/defis/[id]/donne` | enseignant |
| [x] | PrfDirect | Enseignant : jouer au tableau, sans appareil | `/enseignant/tableau/[id]` | enseignant |
| [x] | PrfDirectOk | Enseignant : réponse au tableau | `/enseignant/tableau/[id]#reponse` | enseignant |
| [x] | PrfResultats | Enseignant : résultats d’un défi | `/enseignant/defis/[id]` | enseignant |
| [x] | PrfCorrection | Enseignant : corriger un travail écrit | `/enseignant/travaux/[id]` | enseignant |
| [x] | PrfBiblio | Enseignant : bibliothèque partagée | `/enseignant/bibliotheque` | enseignant |
| [x] | PrfPartage | Enseignant : partager un jeu | `/enseignant/bibliotheque/partager` | enseignant |
| [ ] | PrfExport | Enseignant : exporter une fiche | `/enseignant/exporter/[id]` | enseignant |
| [ ] | PrfExportOk | Enseignant : fichier prêt | `/enseignant/exporter/[id]/pret` | enseignant |
| [x] | PrfPlan | Enseignant : planification | `/enseignant/planification` | enseignant |
| [x] | PrfMateriel | Enseignant : matériel à imprimer | `/enseignant/materiel` | enseignant |
| [x] | PrfMessages | Enseignant : messages aux parents | `/enseignant/messages` | enseignant |
| [x] | PrfTournoi | Enseignant : tournoi de classe | `/enseignant/tournois/nouveau` | enseignant |
| [x] | PrfRecherche | Enseignant : recherche | `/enseignant/recherche` | enseignant |
| [x] | PrfCompte | Enseignant : mon compte | `/enseignant/compte` | enseignant |
| [x] | PrfAbonnement | Enseignant : abonnement Pro | `/enseignant/abonnement` | enseignant |
| [x] | PrfCarte | Enseignant : changer de carte | `/enseignant/abonnement/carte` | enseignant |
| [x] | PrfArret | Enseignant : arrêter l’offre Pro | `/enseignant/abonnement/arreter` | enseignant |
| [x] | PrfArrete | Enseignant : offre Pro arrêtée | `/enseignant/abonnement/arreter/confirme` | enseignant |
| [x] | PrfLimite | Enseignant : limite de l’offre gratuite | `/enseignant/cours#limite` | enseignant |

## Famille (8)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | FamAccueil | Famille : accueil | `/famille` | famille |
| [x] | FamBilan | Famille : bilan de l’enfant | `/famille/enfants/[id]/bilan` | famille |
| [x] | FamTemps | Famille : temps de jeu | `/famille/enfants/[id]/temps` | famille |
| [x] | FamMessages | Famille : messages avec l’enseignante | `/famille/messages` | famille |
| [x] | FamDonnees | Famille : accord et données | `/famille/enfants/[id]/donnees` | famille |
| [x] | FamCopie | Famille : copie des données demandée | `/famille/enfants/[id]/donnees/copie` | famille |
| [x] | FamEnfant | Famille : ajouter ou modifier un enfant | `/famille/enfants/nouveau` | famille |
| [x] | FamCompte | Famille : mon compte | `/famille/compte` | famille |

## École (14)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | EcoAccueil | École : vue d’ensemble | `/ecole` | ecole |
| [x] | EcoEnseignants | École : enseignants | `/ecole/enseignants` | ecole |
| [x] | EcoInviter | École : inviter des enseignants | `/ecole/enseignants/inviter` | ecole |
| [x] | EcoClasses | École : classes et import | `/ecole/classes` | ecole |
| [x] | EcoImport | École : vérifier un import | `/ecole/classes/import/[id]` | ecole |
| [x] | EcoRapport | École : rapport par niveau | `/ecole/rapport` | ecole |
| [x] | EcoLicence | École : licence et factures | `/ecole/licence` | ecole |
| [ ] | EcoCarte | École : payer la licence par carte | `/ecole/licence/paiement` | ecole |
| [ ] | EcoPaye | École : licence renouvelée | `/ecole/licence/merci` | ecole |
| [x] | EcoDonnees | École : renseignements personnels | `/ecole/renseignements` | ecole |
| [x] | EcoCompte | École : mon compte | `/ecole/compte` | ecole |
| [x] | EcoDevis | École : demander une soumission | `/ecoles/soumission` | public |
| [ ] | EcoDevisOk | École : soumission envoyée | `/ecoles/soumission/envoyee` | public |
| [x] | EcoFacture | École : facture | `/factures/[numero]` | ecole |

## Administration (24)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | Admin | Vue d'ensemble, neuf sections | `/admin` | admin |
| [x] | AdminContenus | Contenus à valider | `/admin/contenus` | admin |
| [x] | AdminIA | Moteur IA : propositions par type de jeu | `/admin/moteur-ia` | admin |
| [x] | AdminIAAjout | Moteur IA : déposer un cours | `/admin/moteur-ia/ajouter` | admin |
| [x] | AdminIATypes | Moteur IA : les douze types de jeux | `/admin/moteur-ia/types` | admin |
| [x] | AdminIAReglages | Moteur IA : réglages du modèle | `/admin/moteur-ia/reglages` | admin |
| [x] | AdmFiche | Admin : fiche d’un utilisateur | `/admin/utilisateurs/[id]` | admin |
| [x] | AdmEcole | Admin : fiche d’une école | `/admin/ecoles/[id]` | admin |
| [x] | AdmRelecture | Admin : relire un contenu | `/admin/contenus/[id]` | admin |
| [x] | AdmTournoi | Admin : créer un tournoi | `/admin/tournois/nouveau` | admin |
| [x] | AdmPaiement | Admin : détail d’un paiement | `/admin/paiements/[id]` | admin |
| [x] | AdmRembourse | Admin : remboursement confirmé | `/admin/paiements/[id]/rembourse` | admin |
| [x] | AdmModele | Admin : régler un modèle de jeu | `/admin/jeux/[id]` | admin |
| [x] | AdmSupport | Admin : support | `/admin/support` | admin |
| [x] | AdmAnnonces | Admin : annonces et bandeaux | `/admin/annonces` | admin |
| [x] | AdmEquipe | Admin : équipe et droits | `/admin/equipe` | admin |
| [x] | AdmSecurite | Admin : tentatives de connexion | `/admin/journal/connexions` | admin |
| [x] | AdmDomaines | Admin : domaines de courriel refusés | `/admin/journal/domaines` | admin |
| [x] | AdminUsers | Admin : utilisateurs | `/admin/utilisateurs` | admin |
| [x] | AdminEcoles | Admin : écoles | `/admin/ecoles` | admin |
| [x] | AdminJeux | Admin : jeux et modèles | `/admin/jeux` | admin |
| [x] | AdminTournois | Admin : tournois | `/admin/tournois` | admin |
| [x] | AdminPaiements | Admin : abonnements et paiements | `/admin/paiements` | admin |
| [x] | AdminJournal | Admin : sécurité et journal | `/admin/journal` | admin |

## Courriels (11)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [ ] | MelLien | Courriel : lien de connexion | modèle de courriel | courriel |
| [ ] | MelAccord | Courriel : demande d’accord au parent | modèle de courriel | courriel |
| [ ] | MelBienvenue | Courriel : bienvenue | modèle de courriel | courriel |
| [ ] | MelRecu | Courriel : reçu de paiement | modèle de courriel | courriel |
| [ ] | MelEchec | Courriel : paiement refusé | modèle de courriel | courriel |
| [ ] | MelRenouv | Courriel : rappel de renouvellement annuel | modèle de courriel | courriel |
| [ ] | MelArret | Courriel : abonnement arrêté | modèle de courriel | courriel |
| [ ] | MelBilan | Courriel : bilan de la semaine | modèle de courriel | courriel |
| [ ] | MelInvite | Courriel : invitation d’un enseignant | modèle de courriel | courriel |
| [ ] | MelFacture | Courriel : facture de l’école | modèle de courriel | courriel |
| [ ] | MelRemb | Courriel : remboursement | modèle de courriel | courriel |

## États du système (10)

| Fait | Écran | Titre | Route | Accès |
|---|---|---|---|---|
| [x] | Sit404 | Page introuvable (404) | `/not-found` | systeme |
| [ ] | SitPanne | Service en pause (erreur 500 ou entretien) | `/error` | systeme |
| [x] | EtatCharge | État : chargement | `/enseignant/defis#chargement` | systeme |
| [x] | EtatVide | État : aucune donnée | `/enseignant/defis#vide` | systeme |
| [x] | EtatErreur | État : erreur de chargement | `/enseignant/defis#erreur` | systeme |
| [x] | EtatEnreg | État : enregistré et annuler | `/enseignant/defis#annuler` | systeme |
| [x] | EtatSuppr | État : confirmer une suppression | `/compte/supprimer` | systeme |
| [x] | EtatSupprOk | État : compte supprimé | `/compte/supprimer/confirme` | systeme |
| [x] | EtatSession | État : session expirée | `/connexion/session-fermee` | systeme |
| [x] | EtatRefus | État : accès refusé | `/acces-refuse` | systeme |
