# Paiement

## Offres (dollars canadiens, avant taxes, à valider)
| Offre | Prix | Inclus |
|---|---|---|
| Enseignant | 0 $ | 1 classe, 5 jeux IA et 5 exports par mois |
| Pro | 8,99 $ par mois ou 89,90 $ par an | Classes et exports illimités, 60 jeux IA par mois, bilan pour les parents |
| Famille | 6,99 $ par mois ou 69,90 $ par an | Tous les jeux à la maison, bilan chaque semaine, 3 enfants |
| École | 5 $ par élève et par an | Tous les enseignants, 60 jeux IA chacun, vue de direction |

Le compteur gratuit repart le 1er du mois. Celui de Pro repart à la date de facturation. Les droits viennent d'une seule fonction `droits(compte)`, lue par le serveur.

## Intégration
Stripe recommande aujourd'hui l'API Checkout Sessions avec `ui_mode: "elements"` et le Payment Element (`CheckoutElementsProvider`, `checkout.confirm`). C'est le choix par défaut. Lis la page « Build a subscriptions integration with Elements ». Si un cas des maquettes ne passe pas ainsi, utilise l'abonnement en `default_incomplete` et note pourquoi.
- La mise en page reste celle d'`AboPaiement`. Le cadre de Stripe prend la place de `ChampsStripe`, avec l'API `appearance` pour les couleurs, la police et les coins.
- Aucun champ de carte dans notre code. Aucun numéro ne passe par notre serveur.
- Apple Pay et Google Pay apparaissent seulement sur un appareil compatible.
- Le bandeau « Maquette » des sources n'existe pas dans l'application.
- Montant, offre, code promo et taxes viennent du serveur, jamais du navigateur.

## Taxes
Stripe Tax selon l'adresse. Exemples à tester : Famille au Québec 6,99 + 0,35 + 0,70 = 8,04 $ ; Pro au Québec 8,99 + 0,45 + 0,90 = 10,34 $ ; École 340 élèves 1 700,00 + 85,00 + 169,58 = 1 954,58 $. Ontario 13 %, Nouveau-Brunswick 15 %, Alberta 5 %. Un comptable confirme le statut taxable et l'inscription.

## La vérité vient du serveur
L'accès s'ouvre avec un message signé de Stripe, jamais parce que le navigateur affiche « réussi ». L'écran `PayAttente` attend cette confirmation.
- Signature vérifiée sur le corps brut. Identifiant enregistré dans `stripe_events` : un message reçu deux fois n'agit qu'une fois.
- Les messages arrivent dans le désordre : relis l'état actuel chez Stripe avant d'écrire.
- Réponse rapide, travail rejouable, contrôle quotidien des écarts.
- À traiter : session terminée, `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, abonnement créé, modifié, supprimé, remboursement, litige.
- Clé d'idempotence sur chaque création. Deux clics ne font jamais deux paiements.

## Cas à couvrir
Champ faux, banque qui vérifie (3-D Secure), refus, onglet fermé pendant le paiement, double clic, code promo invalide, changement mensuel vers annuel au prorata, nouvelle carte sans débit, arrêt en fin de période, reprise avant la fin, échec de renouvellement avec accès maintenu 14 jours, passage au gratuit sans perte de progrès, remboursement total ou partiel, facture d'école à 30 jours par carte ou virement, enseignant Pro qui rejoint une école sous licence.

Le remboursement passe par l'équipe finance, avec confirmation récente et journal. Premier paiement : sur demande pendant 14 jours. Rappel 30 jours avant un renouvellement annuel.

## Enfants
Aucun prix, aucune offre et aucun lien vers le paiement dans l'espace élève. Un abonnement ne donne aucun avantage dans un tournoi.

Tests avec les cartes d'essai et les horloges de test de Stripe. Les vraies clés attendent le propriétaire.
