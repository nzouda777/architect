# Ce que chaque espace doit faire

Les écrans entre parenthèses sont ceux de `docs/ecrans.md`. Tout bouton visible fonctionne.

## Règles communes
- Quatre profils : élève, enseignant, parent, école (direction). Plus l'équipe Architect.
- Une personne adulte peut avoir plusieurs rôles. Elle choisit l'espace, sans se reconnecter.
- Chaque liste a ses états chargement, vide et erreur (EtatCharge, EtatVide, EtatErreur). Toute suppression simple s'annule pendant 10 secondes (EtatEnreg).
- La recherche ignore les accents et comprend les synonymes : « moins » trouve « soustraction ». Elle ne renvoie que ce que la personne a le droit de voir.

## Site public
- Accueil avec essai du jeu, fonctionnalités, tarifs avec estimateur, trois pages par public, catalogue filtrable (SitJeux).
- Inscription en trois étapes. Le contenu préparé avant la création du compte n'est pas perdu.
- Contact et demande de soumission créent un dossier dans le support.
- Aide consultable et état du service réel (SitStatut).
- Aucun traceur publicitaire, donc aucune bannière. Référencement : titres, descriptions, plan du site, données structurées exactes.

## Compte
- Adulte : courriel et mot de passe, puis code par courriel. Aussi : lien par courriel, Google ou Microsoft.
- Élève : code de classe ou carte à scanner, prénom, image secrète. Pas de courriel.
- Profils sur un appareil familial (CptProfils). Quitter un profil élève pour l'espace parent demande la connexion du parent.
- Accord du parent point par point, avec trace : qui, quand, texte exact accepté, version (CptAccord). Retrait à tout moment. Un refus efface les données saisies.
- Appareils connectés et dernières connexions (CptAppareils).

## Élève
- Deux archipels, treize jeux, règle avant de jouer, audio de la consigne, fin de partie avec ce qu'il faut retenir.
- Maison : les briques gagnées achètent des décors. Rien ne se paie avec de l'argent (ElvMaison).
- Classes : défis, leçons, travaux rendus et réponses de l'enseignant.
- Équipe : phrases prêtes seulement. Aucun texte libre entre élèves (ElvEquipe).
- Tournoi : ligue par année, pseudo choisi dans une liste, semaine, mois et année. Seules les cinq meilleures parties de la semaine comptent. Le bas du classement n'est pas montré.
- Finale : dix élèves, même grille, même départ (ElvFinale).
- Réglages : lecture à voix haute, lettres plus lisibles, contraste, moins de mouvements, taille, temps en plus. Ils suivent l'élève sur tous ses appareils.
- Temps terminé (ElvPause) : les devoirs donnés par l'école ne sont jamais bloqués.
- Hors ligne (ElvHors) : jeux téléchargés, résultats envoyés plus tard sans doublon. Pas de tournoi ni d'équipe hors ligne.

## Enseignant
- Classe : création, ajout d'élèves par liste, Excel ou Google Classroom, suivi des accords, cartes à imprimer avec code.
- L'enseignant voit **seulement** l'activité faite dans sa classe, jamais les jeux faits à la maison.
- Défis : jeu, groupe, dates, essais, leçon avant, rappel. En cours, programmés, terminés.
- Résultats : questions ratées, élèves à aider, exercice adapté en un geste. Correction d'un texte avec avis de l'IA jamais envoyé sans relecture.
- Mode tableau sans appareil (PrfDirect), matériel à imprimer.
- Cours vers jeu avec l'IA, et création à la main sans IA.
- Bibliothèque : partage après relecture par l'équipe. Signature ou anonymat.
- Planification de la semaine, messages avec les parents seulement, accueil personnalisable.
- Exports modifiables : Word, PowerPoint, PDF, puis Google Docs et Canva.
- Offre gratuite : une classe, 5 jeux IA et 5 exports par mois. À la limite, PrfLimite explique et propose des voies gratuites.

## Famille
- Bilan : un progrès, une difficulté, une activité à faire ensemble. Envoyé le dimanche soir.
- Temps de jeu par jour d'école et fin de semaine, heures permises, dix minutes en plus.
- Messages avec l'enseignant de l'enfant.
- Accords, copie des données, correction, suppression.
- Jusqu'à trois enfants avec l'offre Famille. Un second parent peut être invité.

## École
- Enseignants, invitations, classes, import avec vérification avant d'écrire (EcoImport).
- Rapport par niveau : aucun nom d'élève ni d'enseignant, et regroupement sous 10 élèves.
- Licence, soumission, facture, paiement. Registre des accords.

## Administration
- Utilisateurs, écoles, modèles de jeux avec versions, contenus à relire, moteur IA, tournois, abonnements, support, annonces, équipe, journal.
- Tentatives de connexion et domaines refusés (AdmSecurite, AdmDomaines).
- Ouvrir le dossier d'un élève exige un motif, écrit au journal.
- Rôles : administration, relecture, support, finance. Chacun voit seulement ce dont il a besoin.
- Une annonce commerciale ne peut pas viser les élèves.
- Une bourse de tournoi reste bloquée tant que l'avis juridique n'est pas déposé.

## Courriels
Onze modèles (groupe `mel`), en React Email, fidèles aux maquettes à 640 px, avec version texte. Aucun détail sensible sur un enfant dans l'objet.

## Tâches planifiées
Bilans du dimanche, rappels de défis, relance des accords, liste des domaines temporaires, rappel de renouvellement annuel 30 jours avant, clôture des ligues, effacement des données expirées, nettoyage des liens et compteurs. Chaque tâche peut être relancée sans créer de doublon.
