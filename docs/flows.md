# Les flows

Chaque ligne est un test de bout en bout à écrire avec Playwright. Les noms sont ceux de `docs/ecrans.md`.

## Découvrir Architect

1. **Un enseignant découvre et essaie** (But : un premier jeu en 5 minutes)
   - Accueil → SitEnseignants → SitJeux → Inscription → PrfVide
   - Si il préfère lire d’abord : Fonctionnalites → Tarifs → Inscription
2. **Une famille découvre** (But : un compte parent, puis l’enfant)
   - Accueil → SitFamilles → CptParent → CptAccord → CptAccordOk → FamAccueil
3. **Une école demande un prix** (But : une soumission en deux minutes)
   - Accueil → SitEcoles → EcoDevis → EcoDevisOk → EcoFacture
4. **Quelqu’un cherche de l’aide** (But : répondre sans attendre)
   - SitAide → SitArticle → Contact
   - Si la page n’existe pas : Sit404 → SitAide
   - Si le service est en pause : SitPanne → SitStatut

## Entrer et donner son accord

5. **Enseignant, parent ou école : lien par courriel** (Aucun mot de passe)
   - CptConnexion → CptLien → MelLien → PrfAccueil
   - Si le lien est trop vieux : CptExpire → CptLien
   - Si il y a trop d’essais : CptBloque → CptConnexion
   - Si l’adresse est temporaire : CptMail → CptLien
   - Si la session est fermée : EtatSession → CptConnexion
6. **Élève : code et image secrète** (Sans courriel ni mot de passe)
   - CptEleve → CptImage → ElvBienvenue → Monde
   - Si plusieurs enfants partagent l’appareil : CptProfils → CptImage → Monde
7. **Accord du parent avant 14 ans** (Demandé par l’enseignant, donné point par point)
   - PrfEleves → MelAccord → CptAccord → CptAccordOk → PrfCartes
   - Si le parent refuse : CptRefus → PrfExport
8. **Invitation par l’école** (Le compte est inclus dans la licence)
   - EcoInviter → MelInvite → CptInvitation → PrfVide
9. **Équipe Architect** (Double vérification obligatoire)
   - CptConnexion → CptDouble → Admin
   - Si la personne n’a pas le droit : EtatRefus → PrfAccueil
10. **Surveiller ses appareils**
   - PrfCompte → CptAppareils
11. **Fermer un compte** (Avec confirmation écrite)
   - FamDonnees → EtatSuppr → EtatSupprOk

## S’abonner avec Stripe

12. **Une famille s’abonne** (Du prix à l’accès, en une minute)
   - Tarifs → AboOffre → AboPaiement → PayAttente → PayOk → MelRecu → FamAccueil
   - Si un champ de carte est faux : PayErreur → AboPaiement
   - Si la banque veut vérifier (3-D Secure) : Pay3DS → PayAttente → PayOk
   - Si la banque refuse : PayRefus → AboPaiement
13. **Un enseignant passe à Pro** (Proposé quand la limite gratuite est atteinte)
   - PrfLimite → ProPaiement → ProOk → PrfAbonnement
14. **Une école paie sa licence** (Par facture, avec carte ou virement)
   - EcoLicence → MelFacture → EcoFacture → EcoCarte → EcoPaye

## Vivre avec son abonnement

15. **Changer d’offre** (Le temps non utilisé est déduit)
   - AboGestion → AboChanger → AboChange
16. **Changer de carte** (Sans aucun débit)
   - AboGestion → AboCarte → AboGestion
17. **Un renouvellement est refusé** (L’accès continue pendant les nouveaux essais)
   - MelEchec → AboEchec → AboRegle
   - Si rien ne change après 14 jours : le compte devient gratuit : FamAccueil
18. **Renouvellement annuel** (Un rappel part 30 jours avant)
   - MelRenouv → AboGestion
19. **Arrêter** (En ligne, sans appeler)
   - AboGestion → AboAnnuler → AboArrete → MelArret
   - Si c’est un enseignant Pro : PrfAbonnement → PrfArret → PrfArrete
20. **Être remboursé** (La demande est traitée par l’équipe)
   - AboRembourse → AboRembOk → AdmPaiement → AdmRembourse → MelRemb

## Jouer et apprendre

21. **Jouer librement** (Chaque partie fait grandir la maison)
   - Monde → Arcade → JeuIntro → JeuBingo → JeuFin → ElvMaison
22. **Faire un défi de la classe** (La leçon reste à portée de main)
   - ElvMessages → ElvClasses → ElvDefi → JeuTri → JeuFin → ElvProfil
   - Si l’élève veut relire la leçon : ElvLecon → ElvDefi
23. **Participer à un tournoi** (Sous un pseudo, avec l’accord d’un parent)
   - ElvTournoi → JeuMots → ElvFinale → ElvTitre → ElvMaison
24. **Jouer en équipe** (Avec des phrases prêtes, sans discussion libre)
   - ElvClasses → ElvEquipe → JeuEnquete
25. **Recevoir une correction**
   - ElvMessages → ElvRendu
26. **Moments particuliers** (Temps fini, sans connexion, réglages)
   - ElvPause → ElvHors → ElvReglages → ElvRecherche

## Préparer et donner

27. **Ouvrir sa première classe** (But : des élèves qui jouent le jour même)
   - PrfVide → PrfNouvelle → PrfEleves → PrfCartes → PrfDefi → PrfDefiOk
28. **Transformer un cours en jeux** (L’IA propose, l’enseignant décide)
   - PrfAccueil → CoursIAAjout → CoursIA → IARelecture → PrfDefi
   - Si la limite gratuite est atteinte : PrfLimite → ProPaiement
   - Si il préfère créer à la main : Studio → PrfDefi
29. **Jouer au tableau, sans appareil**
   - PrfMateriel → PrfDirect → PrfDirectOk → PrfResultats
30. **Exporter une fiche** (Word, PowerPoint, PDF, Google Docs ou Canva)
   - PrfBiblio → PrfExport → PrfExportOk

## Suivre, corriger et partager

31. **Aider un élève** (Du résultat au bon exercice)
   - PrfDefis → PrfResultats → PrfFiche → PrfDefi
32. **Prévenir un parent**
   - Suivi → PrfFiche → PrfMessages → FamMessages
33. **Corriger un travail écrit**
   - PrfAccueil → PrfCorrection → ElvRendu
34. **Partager avec ses collègues** (Relu avant d’être visible)
   - PrfPartage → AdmRelecture → PrfBiblio
35. **Organiser un tournoi de classe**
   - PrfTournoi → PrfDefis
36. **Planifier la semaine**
   - PrfPlan → PrfDefi → PrfDefiOk

## Accompagner son enfant

37. **Lire le bilan** (Une activité à faire ensemble chaque semaine)
   - MelBilan → FamBilan → FamMessages
38. **Limiter le temps de jeu**
   - FamAccueil → FamTemps → ElvPause
39. **Ajouter un enfant**
   - FamEnfant → CptAccord → CptAccordOk → CptProfils
40. **Garder la main sur les données**
   - FamDonnees → FamCopie
   - Si le parent veut tout effacer : EtatSuppr → EtatSupprOk

## Piloter une école

41. **Installer l’équipe**
   - EcoAccueil → EcoInviter → MelInvite → CptInvitation
42. **Importer les classes**
   - EcoClasses → EcoImport → EcoClasses
43. **Suivre les notions** (Par niveau, sans nommer personne)
   - EcoAccueil → EcoRapport
44. **Renouveler la licence**
   - EcoLicence → EcoFacture → EcoCarte → EcoPaye
45. **Répondre au comité de vie privée**
   - EcoDonnees → Legal

## Administrer Architect

46. **Relire un contenu partagé**
   - AdminContenus → AdmRelecture → PrfBiblio
47. **Nourrir et régler le moteur IA**
   - AdminIAAjout → AdminIA → AdminIATypes → AdminIAReglages
48. **Organiser un tournoi** (Une bourse reste bloquée sans avis juridique)
   - AdminTournois → AdmTournoi → ElvFinale → ElvTitre
49. **Aider un client**
   - AdmSupport → AdmFiche → AdmPaiement → AdmRembourse
50. **Suivre une école**
   - AdminEcoles → AdmEcole → EcoFacture
51. **Gérer les comptes et les droits**
   - AdminUsers → AdmFiche → AdmEquipe → AdminJournal
52. **Repousser une attaque** (Chaque tentative est notée et masquée)
   - AdminJournal → AdmSecurite → AdmDomaines
   - Si une personne est bloquée par erreur : CptBloque → SitAide → AdmSupport
53. **Prévenir tout le monde**
   - AdmAnnonces → SitPanne → SitStatut
