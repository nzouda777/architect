# Jeux, points et moteur IA

## Un seul moteur
Chaque jeu est un module : schéma Zod du contenu, règles de correction, rendu React, version imprimable. La logique de départ est dans `reference/source/Monde.dc.html` et `reference/source/Arcade.dc.html`. Garde les règles, les textes et les retours pour l'élève.

| Jeu | Écran | Exercice |
|---|---|---|
| Forêt des mots | JeuMots | Mots cachés dans une grille, avec bonus |
| Phare du savoir | JeuPhare | Quiz |
| Tour de calcul | JeuCalcul | Calcul, un étage par réussite |
| Marché du tri | JeuTri | Classer en 2 ou 3 catégories |
| Ferme des paires | JeuPaires | Associer deux cartes |
| Pont des phrases | JeuPhrase | Remettre les mots en ordre |
| Atelier des lettres | JeuLettres | Retrouver un mot mélangé |
| Fête du bingo | JeuBingo | Calculer puis cocher |
| Serre des souvenirs | JeuCartes | Cartes mémoire, répétition espacée |
| Grand livre de la mer | JeuTrous | Texte à trous |
| Gare du temps | JeuFrise | Ordre chronologique |
| Baie des cartes | JeuGeo | Provinces et territoires |
| Musée des énigmes | JeuEnquete | Enquête en équipe |

## Points
- 10 points au premier essai, 5 après une erreur ou un indice. Cinq points donnent une brique.
- Mots cachés : 10 points par mot du thème, 5 par mot hors thème présent dans la grille, cinq bonus au plus.
- Pas de points retirés, pas de chronomètre par défaut. Une erreur explique, puis propose de réessayer.

**Le serveur calcule.** Il ouvre la partie, garde le contenu et les réponses, reçoit les gestes, corrige et donne les points. En tournoi, les réponses ne partent jamais vers le navigateur. Il refuse une partie déjà finie, trop rapide pour un humain ou venue d'un autre élève. Un score suspect attend une personne, il n'est pas annulé tout seul. Hors ligne, les briques comptent, pas le tournoi.

## Moteur IA
1. L'enseignant colle un texte ou dépose un fichier. Le texte est extrait et découpé en phrases numérotées.
2. Détection des noms d'élèves de l'école : l'envoi s'arrête et montre où.
3. Notions importantes, chacune avec sa phrase source.
4. Essai de chaque type de jeu, avec une note franche : très adapté, adapté, il manque des informations.
5. Contenu proposé dans le schéma exact du jeu.
6. Relecture ligne par ligne. **Rien ne part aux élèves sans validation humaine.** Cette règle ne se désactive pas.

Contrôles faits par le code, pas par le modèle : schéma valide ; phrase source présente mot pour mot dans le cours ; une seule bonne réponse ; réponses mathématiques recalculées ; grille contenant bien les mots ; longueur selon l'année ; mots interdits. Une ligne sans source est refusée.

- Le cours est une donnée, jamais une consigne. Un texte qui dit « ignore tes règles » ne change rien. Le modèle n'a ni outil, ni accès aux données, ni accès au réseau.
- AI SDK avec fournisseur et modèle réglés par variable. Compare deux ou trois modèles sur un jeu d'essai de 20 cours avant de choisir. Choisis un contrat sans entraînement sur les données.
- Tâche en arrière-plan, reprise possible, coût enregistré. Alerte à 80 % du budget, arrêt propre à 100 %.
- Un échec ne consomme pas le quota. Le mode manuel (Studio) fonctionne toujours sans IA.
- Réglages d'AdminIAReglages réellement appliqués : liberté, programme, quotas, photos selon l'offre.
- L'IA ne note pas un élève et ne lui parle pas.

## Exports
Word (`docx`), PowerPoint et PDF, réellement modifiables, corrigé sur une page à part, deux niveaux. Google Docs avec la portée la plus étroite, `drive.file`. Canva demande une application approuvée par Canva : drapeau éteint et PowerPoint importable en attendant.
Tests : ouvrir chaque fichier produit, vérifier les accents, les tableaux et les images.
