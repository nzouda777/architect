# Décisions

## Tranché
- Les maquettes priment sur le document d'origine. Exemple : les tournois sont gratuits et ouverts à tous, alors que le document réservait la cagnotte aux comptes payants. Raison : risque juridique d'un prix payant pour des enfants.
- La fonction « bourse » existe mais reste bloquée sans avis juridique.
- Pas de discussion libre entre élèves. Pas de publicité. Pas de traceur.
- Interface en français, structure prête pour l'anglais.
- **Cases d'accord :** les maquettes les montrent déjà cochées ou activées. Dans l'application, elles sont vides au départ (paiement, accord parental, partage). Sur `/ref` seulement, garde l'état de la maquette.

## À décider par le propriétaire
| Sujet | Pourquoi | En attendant |
|---|---|---|
| **Hébergement des données** | Neon n'a pas de région au Canada au 29 décembre 2026, et la page Confiance dit « Nous prévoyons un hébergement au Canada ». Au Québec, envoyer des renseignements hors de la province demande une évaluation préalable | Développer sur Neon avec des données inventées. **Aucun vrai élève avant la décision** : garder Neon avec l'évaluation et corriger la page, ou prendre un Postgres hébergé au Canada, sans changer le code |
| Identité légale | Raison sociale, adresse, NEQ, numéros de TPS et TVQ | Garder les crochets et bloquer la production s'il en reste |
| Textes juridiques | Ce sont des projets à faire valider | Garder la mention « Projet de texte » |
| Prix et taxes | Hypothèses | Réglables dans Stripe, sans changer le code |
| Fournisseur d'IA | Coût, lieu de traitement, contrat | Variable d'environnement |
| Canva et Google Classroom | Approbation des éditeurs nécessaire | Drapeau éteint |
| Limite de 20 liens par réseau en 15 min | Une école de plus de 20 enseignants derrière une seule adresse peut être freinée un matin de rentrée | Seuil de `docs/securite.md` gardé. Proposition : seuil plus haut sur le réseau connu d'une école sous licence |
| Domaine et adresse d'envoi | SPF, DKIM et DMARC à poser | Domaine de test |

## Écrans à créer sans maquette
- Page « Entrer » après un lien ouvert ailleurs, avec les composants de `CptLien` : `src/ecrans/cpt/Entrer`.
- « Vous », première étape de CptParent : `src/ecrans/cpt/Vous`.
- Code de secours et mise en place de la double vérification : `src/ecrans/cpt/CptDouble/CptSecours` et `CptActiver`.
- Choisir un espace, pour une personne qui en a plusieurs ou aucun : `src/ecrans/cpt/ChoixEspace`.
- Demande d'accord ou invitation qui n'est plus ouverte : `src/ecrans/cpt/DemandeFermee`.
- Lecture de la carte par la caméra : `src/ecrans/cpt/CptEleve/LireCarte`.
- Essai public d'un jeu, `/jeux/[jeu]` : `src/ecrans/site/EssaiJeu`. Sept jeux sur treize y disent que leur essai n'est pas encore ouvert.

## Journal des choix
Ajoute ici : date, choix, raison, comment revenir en arrière.

| Date | Choix | Raison | Retour en arrière |
|---|---|---|---|
| 2026-12-29 | TypeScript 6.0 et non 7.1 | `typescript-eslint` exige une version sous 6.1 | Monter quand l'outil suit |
| 2026-12-29 | ESLint 9 et non 10 | `eslint-plugin-react` ne prend pas encore la version 10 | Monter quand l'outil suit |
| 2026-12-29 | `embedded-postgres` en local | Ni Docker ni Postgres sur la machine | Changer `DATABASE_URL` |
| 2026-12-29 | `pnpm fidelite` lance le script officiel en trois parts | 539 photos une par une prennent trop de temps ; le seuil et les masques ne changent pas | `node scripts/fidelite.mjs` |
| 2026-12-30 | `src/ui` dans une couche CSS, écrans hors couche | Un écran ajuste un composant sans `!important` ni ordre de chargement | Retirer les `@layer` |
| 2026-12-30 | Liens internes sans préchargement | Beaucoup mènent à des pages privées, et le réseau des écoles est lent | `prefetch` dans `src/ui/Aller.tsx` |
| 2026-12-30 | Survol, focus, désactivé, erreur et chargement dessinés par nous | Les maquettes ne montrent que le survol des liens et des îles | `src/ui/*.module.css`, visibles sur `/ref/composants` |
| 2026-12-30 | Le menu de `Admin` est distinct de `CoqueEspace` | La maquette a deux menus d'administration, avec des mesures différentes | Un seul menu si le propriétaire l'accepte |
| 2026-12-30 | Dans `Admin`, le menu change de page au lieu de changer de vue | Chaque vue a sa route dans `ecrans.json` | Reprendre un état local |
| 2026-12-30 | Accueil : « Voir le suivi », « Voir une fiche » et « Voir l'espace parent » mènent à `/enseignants` et `/familles` | La maquette ouvre des pages privées, un visiteur tomberait sur la connexion | `src/ecrans/site/Accueil/Accueil.tsx` |
| 2026-12-30 | Textes de `/ref/composants` écrits dans le code | Page interne, jamais publique | Les déplacer dans les messages |
| 2026-12-30 | Trois rôles de connexion : `architect_migration`, `architect_app`, `architect_auth` | Les secrets de connexion restent invisibles pour le code des écrans | Donner les droits d'`architect_auth` à `architect_app` dans une migration |
| 2026-12-30 | RLS forcée sur toutes les tables, pas seulement celles des personnes | Une table oubliée reste fermée | Une règle `USING (true)` par table |
| 2026-12-30 | L'école lit des fonctions qui rendent des comptes, jamais des lignes d'élèves | Aucun nom ne peut sortir par erreur | `app.ecole_*` dans les migrations |
| 2026-12-30 | Points, briques et meilleur résultat écrits par des déclencheurs | Un résultat hors ligne envoyé deux fois ne compte qu'une fois | Migration `0003_regles` |
| 2026-12-30 | Courriels de la démonstration en `@exemple.ca`, au lieu de `erables.ca` dans PrfCompte, EcoCompte et EcoInviter | Règle de `CLAUDE.md`. `erables.ca` reste seulement un domaine d'école | `src/server/db/demo/personnes.ts` |
| 2026-12-30 | Démonstration figée au 29 décembre 2026, 23 h, avec `DATE_DEMO` | Les maquettes disent « hier », « vendredi », « il y a 2 jours » | Retirer la variable |
| 2026-12-30 | Chiffres de toute la plateforme dans `metrics_daily` | Compter à chaque visite serait lent, et la démonstration n'invente pas 6 140 élèves | Requêtes directes |
| 2026-12-30 | Tables et colonnes ajoutées à `docs/donnees.md` : suivi d'école, code d'école, import, planification, réglages, mesures | Des boutons des maquettes n'avaient aucune écriture possible | Liste dans `docs/base.md` |
| 2026-12-30 | Contradictions entre maquettes tranchées dans `docs/base.md` | Un même élève a deux chiffres selon l'écran | Jeu de démonstration |
| 2026-12-30 | Jeton des courriels après `#`, puis dans un témoin `HttpOnly` | Il n'est dans aucun journal, et un antivirus qui ouvre le lien ne le consomme pas | `src/server/acces/courriels.ts` |
| 2026-12-30 | Accord et invitation à `/accord/demande` et `/invitation/demande` | Le jeton ne va jamais dans une adresse | Lire `[jeton]` dans la page |
| 2026-12-30 | Nonce et rendu dynamique partout, même sur le site public. Pas de SRI | SRI est encore expérimental dans Next.js, et deux politiques seraient plus faciles à casser. Coût : le site public n'est pas mis en cache | `connection()` dans `src/app/layout.tsx` |
| 2026-12-30 | L'empreinte du style de `scripts/fidelite.mjs` est permise sur `/ref` seulement | Le script officiel ajoute une balise de style. `/ref` n'existe pas en production | `STYLE_FIDELITE` dans `src/entetes.ts` |
| 2026-12-30 | Limite de demandes de lien séparée pour un appareil déjà connu | Un inconnu qui épuise les essais d'un courriel n'enferme pas la personne dehors | `LIMITES` dans `src/server/securite/limiter.ts` |
| 2026-12-30 | Un compte neuf invité entre directement ; un compte existant reçoit un lien | Le jeton de l'invitation prouve l'adresse, mais ne doit pas ouvrir un compte déjà en service | `entrerParPreuve` |
| 2026-12-30 | L'année de naissance de CptParent est demandée mais jamais gardée | `CLAUDE.md` : prénom, initiale, année scolaire, rien d'autre | Retirer le champ si le propriétaire l'accepte |
| 2026-12-30 | Google et Microsoft cachés sans leurs clés | Un bouton qui échoue n'aide personne. `/ref` les montre toujours | Poser les clés |
| 2026-12-30 | « Débloquer » rend ses essais à un adulte, jamais l'image d'un élève | L'image revient par la carte ou l'enseignant | `debloquer` dans `src/server/securite/equipe.ts` |
| 2026-12-30 | Le courriel de l'accueil et celui de la soumission suivent dans un témoin `HttpOnly` court | Un courriel ne va jamais dans une adresse | `src/server/site/saisie.ts` |
| 2026-12-30 | Inscription : le lien part à la première étape, puis la personne prépare son jeu | Elle n'attend pas son courriel sans rien faire | `site.demanderInscription` |
| 2026-12-30 | Niveau, province et leçon de l'inscription restent dans le navigateur, 24 heures | Le serveur ne garde pas le texte d'une personne qu'il ne connaît pas encore. À dire dans « Cookies et mémoire du navigateur » | `src/ecrans/site/preparation.ts`, à lire puis à oublier par l'espace enseignant |
| 2026-12-30 | Liens publics vers des écrans privés : ils mènent à l'inscription, aux tarifs, à la soumission ou à un texte public | Un visiteur tomberait sur la connexion | Constantes `OUTILS`, `BLOCS` et `QUESTIONS` des pages du site |
| 2026-12-30 | Dix écrans d'autres lots montrés en réduction sont redessinés, inertes, avec des données inventées | Ces écrans n'existaient pas encore | Une ligne par écran dans `src/ecrans/site/apercus/index.tsx` |
| 2026-12-30 | État du service : « En service » seulement si mesuré à l'instant, ou relevé depuis moins de 20 minutes. Sinon « Non mesuré » | Aucun faux état | `src/server/site/statut.ts` |
| 2026-12-30 | Soumission : courriel en texte, sans PDF, et l'écran ne promet pas de PDF | L'envoi de pièces jointes n'existe pas | Propriété `pdf` de EcoDevis et EcoDevisOk |
| 2026-12-30 | Soumission : bouton « Voir un exemple de facture » caché | Aucune facture publique n'existe | Propriété `facture` de EcoDevisOk |
| 2026-12-30 | Le courriel de soumission ne reprend ni le nom ni l'école tapés | Un inconnu s'en servirait pour écrire à quelqu'un d'autre | `courriels.soumission` |
| 2026-12-30 | Taxes de la soumission par province, chacune arrondie à part | Estimation. À confirmer par un comptable | `TAUX` dans `src/ecrans/site/licence.ts` |
| 2026-12-30 | Enseignant avec plusieurs classes : des boutons de choix au-dessus de Classe, Suivi, Défi et Tournoi | La maquette montre une seule classe | `ChoixClasse` dans `src/ecrans/prof-a/commun.tsx` |
| 2026-12-30 | Ajout d'élèves : un tableau de vérification avant toute écriture. Un nom complet devient une initiale | Rien n'est écrit sans relecture, un nom de famille n'est jamais gardé | `lireEleves`, `ajouterEleves` |
| 2026-12-30 | Fichiers .xlsx et .csv lus par notre code, sans dépendance. 700 Ko, 500 lignes, macros refusées. Le fichier n'est jamais gardé | Les bibliothèques connues sont lourdes ou peu suivies, et on ne lit que du texte | `src/server/fichiers/tableur.ts`, seul lecteur ; `src/server/prof-a/liste.ts` pour les élèves d'une classe |
| 2026-12-30 | Google Classroom : le choix reste visible et dit qu'il n'est pas encore ouvert | Drapeau éteint, aucun faux bouton | PrfEleves |
| 2026-12-30 | Demande d'accord sur papier : une feuille par élève, avec son lien, créée à l'impression | Certains parents n'ont pas de courriel | `imprimerDemandes` |
| 2026-12-30 | Cartes : le code naît à l'impression, et l'écran prévient avant d'annuler les anciennes | Seule l'empreinte est en base : un code ne peut pas être remontré | `imprimerCartes` |
| 2026-12-30 | « Trois essais » éteint : essais illimités | La maquette n'a que l'interrupteur | `assignments.max_attempts` nul |
| 2026-12-30 | Défi ouvert : le jeu et les élèves ne changent plus. Supprimer s'annule pendant 10 secondes | Des élèves ont peut-être déjà joué | PrfDefi, `Annulable` |
| 2026-12-30 | Dates tapées en français dans un champ de texte | C'est le champ de la maquette. Une date illisible est refusée avec un exemple | `lireDate` dans `src/i18n/dates-prof.ts` |
| 2026-12-30 | Jeu au tableau : bilan à la fin, reprise pendant 14 jours, jamais un nom d'élève | Une classe s'arrête à la cloche | PrfDirect, `src/server/prof-a/tableau.ts` |
| 2026-12-30 | Sans l'accord de partage, l'élève reste dans la liste, ses résultats non, et l'écran dit pourquoi | Le parent décide | Classe, Suivi, PrfFiche |
| 2026-12-30 | Tournoi de classe : pseudo jamais tiré du prénom, badge seulement, deux participants avec accord au moins | Protéger l'enfant | `src/server/prof-a/tournoi.ts` |
| 2026-12-30 | La leçon écrite avant l'inscription est montrée à l'enseignant, et effacée du navigateur sur sa demande ou après 24 heures | L'effacer dès la lecture la perdrait au premier rechargement | `src/ecrans/prof-a/Lecon.tsx`, à envoyer au moteur en phase 5 |
| 2026-12-30 | Sous 390 px : en-tête public resserré, aperçus réduits, menu de `Monde` et portraits de `CptEleve` sur trois colonnes | Les maquettes s'arrêtent à 390 px et certains éléments sortaient de l'écran à 320 | Règles `max-width: 389px` |
| 2026-12-30 | Temps de jeu : la durée de fin de semaine vaut pour samedi et dimanche ensemble. « 10 minutes de plus » repousse aussi l'heure de fin, 60 minutes au plus par jour | La maquette dit « Fin de semaine », pas « par jour ». Sans repousser l'heure, le bouton ne ferait rien le soir | `peutJouer` dans `src/server/temps-de-jeu.ts` |
| 2026-12-30 | Un devoir donné par l'école n'est jamais bloqué, même la nuit | L'écran le promet | `peutJouer`, option `devoir` |
| 2026-12-30 | Copie des données : fichier .xlsx fabriqué au téléchargement, après connexion, pendant 7 jours. Rien n'est gardé | Aucun lien public, aucun fichier à protéger | `src/server/fam/donnees.ts` |
| 2026-12-30 | Supprimer un enfant : compte fermé tout de suite, données effacées dans les 30 jours par la tâche de nuit | C'est le délai écrit sur l'écran | `effacerEcheances` |
| 2026-12-30 | Corriger un enfant : le même écran que FamEnfant, avec `?enfant=` | Aucune maquette | `FamEnfant`, `FamCompte` |
| 2026-12-30 | Changer un membre de l'école : EcoInviter avec `?membre=`. Retirer s'annule pendant dix secondes | Aucune maquette derrière « Changer » | `changerMembre`, `retirerMembre` |
| 2026-12-30 | Import d'école : un nom complet devient une initiale, un code permanent n'est jamais gardé, les lignes attendent 7 jours puis disparaissent. 3 Mo et 5 000 lignes au plus | Rien n'est écrit sans confirmation | `src/server/ecole/import.ts`, `importer.ts` |
| 2026-12-30 | Import relancé : un élève est reconnu à sa classe, son prénom et son initiale | L'école n'a pas le droit de lire les élèves, le serveur compare pour elle et ne rend qu'un nombre | `confirmer` |
| 2026-12-30 | Une classe « 4e A » absente est créée par l'import. « 4A » est à corriger | L'année doit être sûre | `anneeDeClasse` |
| 2026-12-30 | Rapport d'école : jamais le nombre d'élèves d'une moyenne. Sous dix élèves, pas de temps moyen non plus | Avec ce nombre, deux moyennes suffiraient à retrouver un petit groupe | `lireRapport`, `lireSynthese` |
| 2026-12-30 | Relancer les parents : un nombre seulement, une fois tous les trois jours par parent. Relancer une invitation : une fois par jour | Ne pas harceler, ne nommer personne | `src/server/ecole/accords.ts` |
| 2026-12-30 | Recevoir la facture crée une facture de 30 jours, au prix du serveur. Redemander rend la même, changer le nombre la remplace | Deux clics ne font pas deux factures | `demanderFacture` |
| 2026-12-30 | Facture : « Par virement : demandez les coordonnées », au lieu des coordonnées fournies par Stripe | Stripe n'est pas relié. /ref garde le texte de la maquette | Propriété `maquette` de EcoFacture |
| 2026-12-30 | Contrat de service : « Projet, à faire valider par un juriste », au lieu d'une date de version | Aucun contrat n'est signé par un juriste | Propriété `maquette` de EcoDonnees |
| 2026-12-30 | Aperçus publics FamBilan, FamTemps et EcoRapport : les vrais écrans, inertes, avec les données des maquettes | Un seul dessin à tenir | `src/ecrans/site/apercus/` |
| 2026-12-30 | Partage refusé ou sans réponse : l'élève ne compte dans aucune moyenne d'école. Le seuil de 10 se calcule après | L'accord dit « avec son enseignante », l'école n'a pas plus de droits | `0005_partage_import.sql` |
| 2026-12-30 | Import : un élève déjà connu n'est jamais rapproché tout seul. La direction choisit « déplacer » ou « nouvel élève » | Prénom, initiale et année peuvent être ceux de deux enfants | `src/server/ecole/import.ts` |
| 2026-12-30 | Niveau : 100 briques gagnées. Les achats ne comptent pas | Un achat ne doit pas punir | `src/server/eleve/niveau.ts` |
| 2026-12-30 | Bilan : au moins cinq questions sur une notion, acquise à 75 %. Le courriel ne donne ni prénom ni résultat | Aucun chiffre sans preuve, rien de personnel dans un courriel | `src/server/taches/bilans.ts` |
| 2026-12-30 | Accords : deux rappels automatiques au plus, à une semaine d'écart, rien après trois semaines | Ne pas répondre reste un droit | `src/server/ecole/accords.ts` |
| 2026-12-30 | Ligue : aucun titre avant qu'une personne ait vu tous les finalistes. Un accord retiré sort l'élève | Ne pas annoncer un enfant par erreur | `src/server/taches/ligues.ts` |
| 2026-12-30 | Compte effacé : jeux déjà joués retirés et anonymes, factures gardées sans nom, classe sans enseignant fermée | Les parties des élèves et la comptabilité en dépendent | `app.effacer_compte` |
| 2026-12-30 | Personne encore abonnée : l'effacement attend | On n'efface pas quelqu'un qui paie encore | `src/server/taches/effacement.ts` |
| 2026-12-30 | Changer de courriel : un seul parcours pour l'enseignant, le parent et la direction, à `/<espace>/compte/courriel`, ouvert par un lien envoyé à la nouvelle adresse. L'ancienne est prévenue. EcoCompte a une carte de plus, « Votre connexion », sur la vraie route | Absent des maquettes. Le courriel sert à se connecter ; celui d'EcoCompte est celui des factures | `src/ecrans/cpt/Courriel/`, `src/server/acces/changer-courriel.ts` |
| 2026-12-30 | Studio : un champ « Matière » sur la vraie route | La bibliothèque et le suivi en ont besoin. `/ref` garde la maquette | `src/ecrans/prof-b/Studio/` |
| 2026-12-30 | PrfLimite s'affiche à `/enseignant/cours` quand l'offre gratuite a atteint son quota de jeux avec l'IA | `ecrans.json` donne cette route, partagée avec l'IA | `src/app/enseignant/cours/page.tsx`, à compléter par `ia` |
| 2026-12-30 | Exports : PDF, Word et PowerPoint disent « pas encore offert » et proposent l'impression. Aucun quota n'est pris | Aucune fabrique n'existe encore. Google Docs et Canva sont éteints | Registre `FABRIQUES` dans `src/server/exports/fabrique.ts` |
| 2026-12-30 | Fichier d'export refait à chaque téléchargement, pendant 7 jours. Rien n'est stocké. Offre gratuite : 5 exports par mois | Aucun fichier à protéger. Le quota se prend en une seule opération | `src/server/prof-b/exports.ts`, `src/server/prof-b/offre.ts` |
| 2026-12-30 | Bibliothèque : l'anonymat s'applique au serveur, le vrai nom ne part jamais au navigateur | Le navigateur n'est jamais cru | `src/server/prof-b/biblio.ts` |
| 2026-12-30 | Recherche : le mot cherché n'est jamais dans l'adresse | Un enseignant cherche aussi des prénoms d'élèves | `chercherPartout` |
| 2026-12-30 | Messages : écrire à tous les parents d'une classe, un message séparé par famille. Un courriel par parent et par jour | Aucune famille ne voit les autres, personne n'est harcelé | `src/server/messages/classe.ts` |
| 2026-12-30 | « Joindre une fiche » explique qu'un message ne porte pas de fichier et propose d'imprimer le bilan | La table des messages n'a pas de pièce jointe | PrfMessages |
| 2026-12-30 | Planification : les défis donnés y paraissent et mènent à leurs résultats | Une seule vérité, pas de double saisie | `src/server/prof-b/plan.ts` |
| 2026-12-30 | Aperçus publics Studio et Ressource : les vrais écrans, inertes | Un seul dessin à tenir | `src/ecrans/site/apercus/ProfB.tsx` |
| 2026-12-30 | Données du socle séparées de la démonstration, appliquées par `pnpm db:migrate` | Une base de production était sans modèle, sans notion et sans texte d'accord | `src/server/db/socle/` |
| 2026-12-30 | Texte d'accord « partage » avec le nom de la classe | La maquette dit « Uniquement pour la classe 4e A ». Le parent lit, signe et reçoit le même texte | `src/server/acces/textes-accord.ts` |
| 2026-12-30 | Schémas élargis : 12 mots dans une grille, 3 ou 4 choix au quiz. Le Studio produit toujours 8 mots et 3 choix au plus | AdmRelecture montre 12 mots, PrfDirect 4 choix | `src/jeux/contenu/schemas.ts` |
| 2026-12-30 | Google Drive n'est pas relié dans la démonstration. `/ref/PrfCompte` garde l'image de la maquette | Le service n'est pas offert | `src/server/db/demo/personnes.ts` |
| 2026-12-30 | Temps de jeu fini : ElvPause remplace les îles à `/eleve`. S'il reste un devoir ouvert, l'écran y mène au lieu de renvoyer au parent | Un devoir n'est jamais bloqué | `lirePause` dans `src/server/eleve/accueil.ts` |
| 2026-12-30 | « Voir l'écran » de FamTemps ouvre `/famille/enfants/[id]/temps/ecran`, avec des liens vers l'espace du parent | Un parent n'a pas de session d'élève | `ecranPause`, `lirePauseParent` |
| 2026-12-30 | Sur `/eleve`, les îles et la mission mènent aux routes des jeux. Rien ne se joue dans la page. `/ref` et le site public gardent l'essai jouable | L'essai ne compte pas de points : ses briques disparaîtraient au rechargement | Propriété `reel` de Monde |
| 2026-12-30 | Réglages d'accessibilité lus avec la page et appliqués autour de chaque écran, jeux compris. « Plus lisible » veut dire plus d'espace, sans autre police. « Taille » agrandit toute la page | C'est ce que dit la maquette. Aucun clignotement, tous les appareils | `PageEleve`, `Espace`, `useReglages` |
| 2026-12-30 | Lecture à voix haute : seulement une voix installée sur l'appareil | Certains navigateurs envoient le texte à un service en ligne | `src/ecrans/eleve/voix.ts` |
| 2026-12-30 | Nom de jeu : six propositions tirées d'une liste de 240 environ, refusées si elles n'en viennent pas | Trois noms pour toute une classe se répéteraient. Jamais de texte libre | `src/ecrans/eleve/pseudos.ts` |
| 2026-12-30 | « Améliorer mon texte » ouvre le texte sur place et envoie une nouvelle version, une par réponse de l'enseignant, 20 au plus | Aucune maquette derrière ce bouton | ElvRendu, `ameliorer` |
| 2026-12-30 | Recherche d'un élève : jeux d'Architect et bibliothèque relue, de son année ou d'une année voisine, et leçons qu'il peut ouvrir. Le mot n'est jamais dans l'adresse | Il cherche peut-être un prénom | `chercherMot` |
| 2026-12-30 | Une adresse inconnue sous `/eleve` a son propre écran | La page absente du site mène aux offres | `src/app/eleve/[...ailleurs]/page.tsx`, ElvPanne |
| 2026-12-30 | Listes de l'administration : le bouton d'action mène à la fiche, où le geste se fait | Un geste sensible demande un motif, parfois un code. Un clic dans une liste ne suffit pas | Ajouter un formulaire dans la ligne |
| 2026-12-30 | Vue d'ensemble : « tout fonctionne » seulement si chaque service a un relevé de moins de vingt minutes | La maquette le dit toujours. Ce serait parfois faux | `bonjourBon` dans `admin.json` |
| 2026-12-30 | La relecture ne reçoit pas le revenu mensuel. La case est retirée, pas masquée | Chacun voit seulement ce dont il a besoin | `src/server/admin/accueil.ts` |
| 2026-12-30 | La recherche de l'équipe passe par une action, jamais par l'adresse | On y tape des noms et des courriels | `chercher` |
| 2026-12-30 | Écran ajouté, sans maquette : AdmScores, `/admin/tournois/[id]`. Un refus se lève pendant le tournoi ; après la fin, la décision est définitive | Un score suspect attend une personne, et un titre peut déjà être donné | `src/ecrans/admin/AdmScores` |
| 2026-12-30 | Relecture : une ligne fausse ou un point non coché empêche de publier. Commentaire obligatoire pour une correction ou un refus. Personne ne relit son propre partage | L'auteur sait toujours pourquoi. Le journal garde « Relecture », jamais le commentaire | `src/server/admin/contenus.ts` |
| 2026-12-30 | AdmTournoi a une liste « Jeu », AdmAnnonces a la case « annonce commerciale » et la liste avec « Retirer », en plus des maquettes | La base exige un jeu, et une vente ne peut pas viser les élèves | Les deux écrans |
| 2026-12-30 | Désactiver un modèle n'efface rien. Un défi déjà donné montre une pause à l'élève. Une partie au tableau commencée peut finir | Réactiver doit suffire | `src/server/modeles.ts` |
| 2026-12-30 | Le support répond à l'adresse actuelle du compte, sinon à celle laissée sur le site | La personne a pu changer d'adresse | `src/server/admin/support.ts` |
| 2026-12-30 | Quiz et calcul : après une erreur, l'explication s'affiche, puis l'élève réessaie (5 points) ou continue (0). La maquette passait à la suite | Une erreur doit servir à apprendre. L'explication peut contenir la réponse | `src/jeux/quiz` |
| 2026-12-30 | Paires : 10 points par paire. Une erreur ne compte que si la carte sœur avait déjà été vue | Avant, c'est du hasard, pas une erreur | `src/jeux/paires` |
| 2026-12-30 | Mots à indices : le mot reste caché. « Montrer le mot » le fait valoir 5 points | L'élève bloqué peut toujours avancer | `src/jeux/mots` |
| 2026-12-30 | Devoir : pas de « Recommencer », une partie abandonnée compte pour un essai. Une partie commencée peut finir après la limite de temps ou la fermeture | Le nombre d'essais reste juste, et l'élève ne perd pas son travail | `src/server/jeux/parties.ts` |
| 2026-12-30 | Partie presque parfaite et trop rapide : `a_verifier`, briques gardées. Temps de jeu : pauses coupées à deux minutes, parties abandonnées comptées | On n'accuse pas un enfant sans qu'une personne ait regardé | `src/server/jeux/parties.ts` |
| 2026-12-30 | « En équipe » et « Au tableau » annoncent qu'ils ne sont pas prêts, et « Commencer » est désactivé | Aucun bouton sans effet | JeuIntro |
| 2026-12-30 | `game_items.answer` se lit par `reponseLue`, un geste par `gesteEnTexte` | Drizzle faisait un nombre de « 10 » : le Studio vidait la case. Un numéro de carte ne dit rien à l'enseignant | `src/server/reponses.ts` |
| 2026-12-31 | Un jeu de l'IA compte pour un dans le quota, pris à la demande et rendu si elle échoue. L'analyse est gratuite, dix demandes par heure | Un échec ne coûte rien à l'enseignant | `src/server/ia/taches.ts` |
| 2026-12-31 | Trop peu de lignes sûres : l'échec est annoncé. Rien n'est inventé pour finir le compte | Un trou vaut mieux qu'une erreur devant un élève | `src/server/ia/controles.ts` |
| 2026-12-31 | Le fichier déposé n'est pas gardé. Son texte est montré avant l'envoi. Les photos sont fermées | Un nom d'élève écrit sur une photo partirait sans être vu | `src/server/ia/extraction.ts` |
| 2026-12-31 | Corriger un jeu validé le remet à relire. S'il est déjà donné ou partagé, sa version en place reste jusqu'à la nouvelle validation | Aucun changement sans relecture | `src/server/ia/cours.ts` |
| 2026-12-31 | Frise : des années, pas des étapes. Enquête : toujours « À vérifier » | Le code ne peut pas prouver qu'une seule solution est possible | `src/server/ia/controles.ts` |
| 2026-12-31 | Sans clé, sans modèle ou sans prix (`AI_PRIX_ENTREE`, `AI_PRIX_SORTIE`), l'IA est fermée. Budget par défaut : 50 $ par mois | Une dépense qu'on ne sait pas compter ne part pas | `src/server/ia/reglages.ts` |
| 2026-12-31 | Le schéma du moteur de parties est la dernière porte d'un jeu de l'IA. Phrase : 14 mots, comme la maquette. Étal : 24 caractères | Un jeu validé doit toujours s'ouvrir chez l'élève | `src/server/ia/schemas.ts` |
| 2026-12-31 | Moteur : un geste peut corriger plusieurs questions (`autres`), et un jeu peut se souvenir des parties d'avant (`memoire`). Schéma de base inchangé | La frise corrige cinq wagons d'un coup, et une ligne vaut dix points au plus | `src/jeux/moteur.ts` |
| 2026-12-31 | Cartes mémoire : délais réels à la maison (aujourd'hui, deux jours, une semaine). Un devoir ou un essai montre tout et ne promet rien. « Oublié » ne coûte aucun point | L'enfant doit pouvoir répondre franchement | `src/jeux/cartes` |
| 2026-12-31 | Enquête jouée seul. Les coéquipiers de la maquette restent dans `/ref`, et la mission d'équipe de l'Arcade devient « Mission du musée ». À revoir avec les équipes | Aucun faux coéquipier | `src/jeux/enquete` |
| 2026-12-31 | Carte : « Voir l'est de plus près » si le jeu demande NB, NS ou PE. Grandes grilles : « Agrandir la grille » donne des cases de 44 px | Trop petit pour un doigt d'enfant | `src/jeux/carte`, `src/jeux/mots` |
| 2026-12-31 | Essai public des treize jeux, corrigé dans la page : rien n'est écrit, et les réponses de l'exemple sont visibles dans le navigateur | Contenu public, sans points ni briques | `src/server/jeux/essai.ts` |
| 2026-12-31 | Paiement : aucun message de Stripe n'est cru sur son contenu, il fait relire tout le client | Doublon, retard ou désordre donnent le même résultat | `src/server/paiement/synchroniser.ts` |
| 2026-12-31 | Annuel vers mensuel : arrêter, puis reprendre à la fin de l'année payée. Arrêter pendant un retard : fin immédiate, plus rien n'est demandé | Aucun débit surprise | `src/server/paiement/abonnement.ts` |
| 2026-12-31 | Rendre toute la période en cours arrête l'accès, sauf pour un double paiement. Après un remboursement partiel, un second clic est refusé | L'écran doit montrer le vrai reste avant de rendre encore | `src/server/paiement/remboursements.ts` |
| 2026-12-31 | École rejointe : l'offre Pro s'arrête et le temps non utilisé est rendu, taxes comprises | Ne jamais payer deux fois | `src/server/paiement/remboursements.ts` |
| 2026-12-31 | Lien « demander un remboursement » ajouté dans PrfAbonnement, absent de la maquette | L'offre Pro y a droit aussi | `src/ecrans/pay` |
| 2026-12-31 | Champs de carte : ceux de Stripe, dans son cadre, avec une police de repli | Aucun numéro de carte ne passe par notre code | `src/ecrans/pay` |
| 2026-12-31 | Clé Stripe réelle interdite hors production, clé d'essai interdite en production, et aucun démarrage en production sans les renseignements du vendeur | Pas de faux paiement, pas de reçu incomplet | `src/server/securite/env.ts` |
| 2026-12-31 | **Badges et classement (décision du propriétaire).** Les badges récompensent l'effort, chacun à son rythme. Un classement existe à côté, pour l'élève qui choisit de se comparer | Évoluer à son rythme, se comparer si on le souhaite | `docs/badges.md` |
| 2026-12-31 | Équipes de l'enquête formées par l'enseignant, de deux à quatre ; jouer seul reste le choix par défaut | Aucun élève n'est laissé de côté | `src/server/prof-a/equipes.ts` |
| 2026-12-31 | Tournoi public : la base seule juge l'accord du parent. Sans accord, l'élève voit la même chose que s'il n'y avait aucun tournoi | Ne pas mettre un enfant à l'écart | `src/server/eleve/tournois.ts` |
| 2026-12-31 | Un pseudo déjà pris reçoit un numéro, pour ce tournoi seulement. La finale reste ouverte jusqu'à la fin de la journée, sans chronomètre | Aucune pression | `src/server/eleve/tournois.ts` |
| 2026-12-31 | Un score refusé se conteste par le parent, dans les sept jours, et ouvre aussi une demande à l'assistance | La base exige un adulte, et aucun écran de l'équipe ne montre encore `appeals` | `src/server/fam/tournois.ts` |
| 2026-12-31 | Hors ligne : un billet signé par jeu et par jour, valable sept jours. Le serveur rejoue tout. Jamais de tournoi ni d'équipe | Les réponses sont alors dans l'appareil | `src/server/jeux/hors-ligne.ts` |
| 2026-12-31 | Quatre pages sans maquette : PrfEquipes, FamTournois, `/hors-ligne`, et « Les tournois » quand il n'y en a pas | Former une équipe, suivre et contester, jouer sans réseau | `src/ecrans` |
| 2026-12-31 | Exports Word, PowerPoint et PDF écrits sans bibliothèque. Aucun fichier n'est gardé : il se refabrique à chaque téléchargement, pour son propriétaire connecté seulement, pendant sept jours | Aucun lien à voler | `src/server/exports` |
| 2026-12-31 | Refaire le même export est gratuit tant que le jeu n'a pas changé. Un export raté ne compte pas | Le quota compte des fichiers, pas des clics | `src/server/prof-b/exports.ts` |
| 2026-12-31 | Un titre qui contient le prénom d'un élève donne un fichier nommé « fiche » | Le nom d'un fichier circule | `src/server/prof-b/exports.ts` |
| 2026-12-31 | PowerPoint : une seule taille et un seul niveau, et l'écran ne propose pas le reste. Google Docs et Canva restent fermés | Aucune option sans effet | `src/ecrans/prof-b` |
| 2026-12-31 | Demande du propriétaire : une clé qui manque n'arrête plus le site. Sa fonction se ferme, et le nom de la variable s'affiche dans l'administration, pour le rôle administration seulement | Présenter le site avant d'avoir toutes les clés. Un secret absent ferme la connexion : il n'est jamais inventé | `src/server/securite/env.ts` |
| 2026-12-31 | Sans service de courriel, la page de connexion reste ouverte. Après l'envoi, elle dit qu'aucun lien n'est parti | Demande du propriétaire ; ne jamais annoncer un courriel qui ne part pas | `src/server/acces/liens.ts` |
| 2026-12-31 | `pnpm comptes:essai` prépare des comptes inventés en `@exemple.ca`. Leurs mots de passe vont dans un fichier que Git ignore. Aucune porte dans le site | Essayer les parcours sans courriel. Il faut l'adresse directe de la base, que seul le propriétaire possède | `scripts/comptes-essai.ts` |
| 2026-12-31 | Demande du propriétaire : chaque clé qui manque ne ferme que sa fonction. Sans Resend, la création de compte ; sans Stripe, les abonnements. Les jeux d'essai s'ouvrent même si la base est en panne | Leur contenu est public et vit dans le code. Un jeu fermé par l'équipe peut donc se rouvrir le temps d'une panne | `src/app/jeux/[jeu]/page.tsx`, `src/server/db/diagnostic.ts` |
| 2026-12-31 | Écran sans maquette : `/profils`, ouvert par un parent connecté, propose « Ouvrir cet appareil à mes enfants » | L'action existait, mais aucun bouton n'y menait : sans carte, un enfant ne pouvait pas choisir sa première image. Composants existants | `src/ecrans/cpt/CptProfils/OuvrirProfils.tsx` |
| 2026-12-31 | Demande du propriétaire : les adultes entrent avec courriel et mot de passe, puis un code par courriel. Le lien reste possible. Remplace « aucun mot de passe » des maquettes : CptConnexion a un champ de plus, et CptCode, CptConfirmer et MotDePasse n'ont pas de maquette | Connexion plus simple. `/ref` garde la maquette d'origine pour la fidélité | `src/server/acces/motdepasse.ts` |
| 2026-12-31 | Pour l'équipe, mot de passe et code par courriel remplacent l'application sur le téléphone | Demande du propriétaire. Moins fort qu'une application : une boîte de courriel volée et un mot de passe connu suffisent. À revoir avant l'ouverture | `src/app/admin/verification/page.tsx` |
| 2027-01-01 | Demande du propriétaire : `admin:creer`, `demo:creer` et `demo:retirer` visent Neon ; `--dev` vise l'ordinateur. `pnpm dev` reste sur la base de l'ordinateur, `pnpm dev:neon` prend celle de Neon | Une adresse oubliée envoyait les comptes dans la mauvaise base sans le dire | `scripts/terminal.ts` |
| 2027-01-01 | Demande du propriétaire : l'équipe a sa porte, `/magicboard`, sans maquette. Aucun lien n'y mène et elle n'est pas dans `robots.txt`, qui la montrerait. Un autre compte y reçoit la réponse d'un mot de passe faux | L'adresse n'est pas une protection : le mot de passe, le code et `cadre.ts` le sont | `src/app/magicboard/page.tsx` |
| 2026-12-31 | Exception à « aucun jeton dans les journaux » : sans Resend, les codes s'écrivent dans la console du serveur, et les liens des comptes `@exemple.ca` | Demande du propriétaire. Un code ne sert à rien sans le mot de passe et le navigateur. S'arrête dès que Resend a ses clés | `src/server/courrier/console.ts` |
| 2026-12-31 | Demande du propriétaire : un abonnement offert se donne et se retire dans AdmFiche, sans Stripe, sans reçu ni courriel. Carte sans maquette. Pour prolonger : retirer, puis offrir de nouveau. Le retrait est immédiat | L'équipe ne peut ni s'en offrir ni en offrir à un collègue : la base le refuse | `src/server/paiement/offerts.ts` |
| 2026-12-31 | `pnpm admin:creer`, `pnpm demo:creer` et `pnpm demo:retirer`. Le retrait suspend le gel du journal, dans sa transaction, pour les seules lignes inventées, et refuse si une vraie personne est liée à la démonstration | Demande du propriétaire : passer en production sur la même base | `scripts/demo-retirer.ts` |
| 2026-12-31 | Demande du propriétaire : montrer l'attente après un appui. Barre en haut de la page, roue dans le bouton cliqué, lien pâli. Absent des maquettes, invisible au repos | Un seul endroit, `src/ui` : tous les liens passent par `Aller`. `useNavigation()` remplace `router.push`. Un `<button>` nu porte `aria-busy` | `src/ui/Attente.tsx` |
