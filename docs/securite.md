# Sécurité

But : protéger des enfants, des écoles et des paiements contre des attaques courantes et automatisées. Chaque ligne ci-dessous a un test. Suis aussi l'OWASP ASVS niveau 2.

## 1. Limiter les essais
Trois couches : pare-feu Vercel sur les routes sensibles, limite dans l'application, limite propre à Better Auth avec stockage en base.

La limite de l'application est une fonction unique `limiter(action, clés)`. Elle s'appuie sur la table `rate_limits` avec une requête atomique. **Jamais en mémoire** : chaque instance aurait son propre compteur. Garde une interface qui permet de passer à Redis si le trafic l'exige.

| Action | Limite de départ | Compté par |
|---|---|---|
| Demander un lien | 3 en 15 min, 10 par jour | Courriel |
| Demander un lien | 20 en 15 min | Réseau |
| Ouvrir un lien | 5 en 15 min | Jeton et réseau |
| Code de classe | 10 en 5 min | Appareil |
| Code de classe | 200 en 5 min | Réseau, seuil haut voulu |
| Image secrète | 3, puis carte ou enseignant | Élève |
| Double vérification | 5, puis blocage 15 min | Compte |
| Inscription | 5 par heure | Réseau et appareil |
| Contact, soumission | 5 par heure | Réseau et courriel |
| Paiement | 5 en 15 min | Compte |
| Génération IA | 10 par heure, plus le quota | Compte |
| Dépôt de fichier, export | 30 par heure | Compte |
| Fin de partie | 60 en 10 min | Élève |
| Recherche | 60 par minute | Session |

**Une école entière partage souvent une seule adresse réseau.** Vingt-huit élèves qui entrent en même temps ne doivent jamais être bloqués. Compte d'abord par élève et par appareil. Un test simule trois classes sur le même réseau.

Réponse : code 429 avec `Retry-After`, écran `CptBloque`, durée réelle. Attente croissante après chaque blocage. Ne prends l'adresse que dans l'en-tête garanti par Vercel, jamais dans un en-tête fourni par le visiteur. Regroupe l'IPv6 par /64. Un blocage par courriel ralentit l'envoi de liens, il ne ferme pas le compte : sinon un attaquant pourrait enfermer quelqu'un dehors.

## 2. Journal des connexions
Table `auth_events`, écrite pour chaque essai, réussi ou non : moment, espace, compte si connu, empreinte HMAC du courriel, courriel masqué, empreinte HMAC et préfixe du réseau, pays et région, navigateur résumé, résultat, raison, identifiant de requête.
- Raisons : `lien_demande`, `reussi`, `jeton_expire`, `jeton_utilise`, `code_faux`, `image_fausse`, `2fa_faux`, `trop_dessais`, `domaine_refuse`, `robot`, `compte_suspendu`, `reseau_bloque`.
- Jamais de jeton, de code, d'image secrète ni de courriel complet.
- L'application peut ajouter, pas modifier ni effacer. Seule la tâche planifiée efface après 90 jours.
- Affichage dans `AdmSecurite`. L'utilisateur voit les siennes dans `CptAppareils`. Un nouvel appareil déclenche un courriel.

**Alertes** (table `security_alerts` et courriel à l'équipe) : 10 comptes essayés depuis un réseau en 5 min ; 20 échecs sur un compte en 1 h ; toute connexion à l'administration depuis un nouveau pays ; plus de 50 domaines temporaires en 1 h ; pic d'erreurs 403. Blocage d'un réseau : 24 h au plus, à la main ou automatique, jamais sur le réseau d'une école connue.

`audit_log` est séparé : accès au dossier d'un élève, droits, remboursements, réglages, exports, suppressions. Qui, quoi, motif, avant et après.

## 3. Adresses temporaires
Fonction unique `verifierCourriel()`, côté serveur, utilisée **partout** où un courriel entre : inscription enseignant et parent, invitation, changement de courriel, second parent, contact, soumission, connexion Google et Microsoft.
1. Nettoie : minuscules, espaces, domaine en punycode, un seul `@`, 254 caractères au plus.
2. Accepte d'office les domaines autorisés (`email_domain_rules`, écoles sous licence).
3. Refuse le domaine **et ses domaines parents** : `a.b.mailinator.com` est refusé.
4. Refuse un domaine sans serveur de courriel (MX, sinon A). Une panne DNS n'est pas un refus : laisse passer et note-le.
5. Calcule une forme unique pour repérer les doublons (`+étiquette`, points chez Gmail). Envoie toujours à l'adresse tapée.

Source : la liste publique `disposable-email-domains`, par le paquet `disposable-email-domains-js`, figée dans le projet puis mise à jour chaque nuit. Si la nouvelle liste est vide ou change de plus de 20 %, garde l'ancienne et préviens l'équipe. L'administration ajoute, retire et teste un domaine dans `AdmDomaines`. Écran de refus : `CptMail`, avec un recours vers le contact. Ne bloque ni Gmail, ni Outlook, ni les relais d'Apple : ce sont de vraies adresses.

## 4. Connexion
- Lien : 256 bits aléatoires, empreinte seule en base, 15 minutes, un seul usage, réponse identique que le compte existe ou non, durée comparable.
- **Les antivirus des écoles ouvrent les liens avant les gens.** Un simple `GET` ne doit pas consommer le lien. S'il est ouvert dans le navigateur d'origine, la page le valide par `POST`. Sinon elle affiche un bouton « Entrer », avec les composants de `CptLien`.
- Google et Microsoft : `state`, PKCE, courriel vérifié exigé, pas de fusion automatique de comptes.
- Session en base, cookie `__Host-` (ou `__Secure-` si Better Auth l’impose), `HttpOnly`, `Secure`, `SameSite=Lax`. Rotation à la connexion et au changement de droits. Adulte 30 jours avec 7 jours d'inactivité, élève 12 heures, équipe 8 heures avec 30 minutes d'inactivité.
- Équipe Architect : double vérification obligatoire, codes de secours, confirmation récente avant un remboursement, un droit ou une suppression.
- Redirection après connexion : chemins internes connus seulement.

**Élève.** Six images ne sont pas un vrai secret : une chance sur six au hasard. Donc :
- la carte porte un jeton aléatoire long, seule une empreinte est en base, et l'enseignant peut la réimprimer, ce qui annule l'ancienne ;
- trois erreurs bloquent l'entrée par image jusqu'à la carte ou l'accord de l'enseignant, avec un avis dans son espace ;
- les codes réels ont un mot et quatre chiffres (`ORIGNAL-4827`), sont renouvelables et expirent en fin d'année ; `FORET-28` reste le code de démonstration ;
- une session élève ne montre jamais de courriel, de message, de paiement ni de nom complet ;
- la liste des prénoms n'apparaît qu'après un code valide.

## 5. Contrôle des droits
- Refus par défaut. Chaque lecture filtre par la personne connectée, même avec le bon identifiant.
- Un objet interdit répond comme un objet absent.
- Test automatique : pour chaque route et chaque action, appel sans session, avec le mauvais rôle, puis avec le bon rôle et l'objet d'un autre. Une nouvelle route sans ce test fait échouer l'intégration continue.
- Renvoie seulement les champs affichés, par objets dédiés. Jamais une ligne de base entière.

## 6. Navigateur
- CSP avec nonce, sans script en ligne, `strict-dynamic`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`. Autorise Stripe seulement sur les pages de paiement. Le nonce impose un rendu dynamique : pour le site public, évalue SRI, encore expérimental, et note ton choix. Aucun `unsafe-inline` pour les scripts. Pour les largeurs calculées, limite l'exception à `style-src-attr`.
- HSTS, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` minimale (caméra seulement pour lire la carte).
- Actions serveur : origine vérifiée, taille limitée. Routes par cookie : jeton CSRF ou contrôle strict de l'origine.
- Texte d'un utilisateur affiché comme du texte. Pas de `dangerouslySetInnerHTML`, sauf données structurées sérialisées sans risque.

## 7. Fichiers
- PDF, DOCX, PPTX, JPG, PNG, 20 Mo au plus. Type vérifié par le contenu, pas par le nom.
- Stockage privé, nom aléatoire, lien signé court, téléchargement forcé.
- Archives : nombre de fichiers et taille décompressée limités. Pas d'entités XML externes. Macros refusées. Métadonnées des photos effacées.
- Exports Excel et CSV : neutralise les cellules qui commencent par `=`, `+`, `-` ou `@`.
- Aucune adresse fournie par un utilisateur n'est chargée par le serveur.

## 8. Robots et abus
Vercel BotID ou équivalent invisible sur l'inscription, le lien, le contact et le paiement. Pas de casse-tête d'images pour un enfant. Champ piège sur les formulaires publics.

## 9. Secrets et dépendances
- Variables validées au démarrage. Aucun secret en `NEXT_PUBLIC_`. Clés différentes par environnement, procédure de rotation écrite.
- Versions verrouillées, audit et détection de secrets en intégration continue, mises à jour automatiques proposées.
- Erreurs : message simple et numéro pour l'utilisateur, détail filtré côté serveur.

## 10. Quand ça va mal
Sauvegarde, restauration réellement essayée, arrêt rapide par drapeaux (inscription, IA, paiement, tournois), déconnexion de tous, et procédure d'incident de confidentialité avec registre.

## Limites à dire au propriétaire
Aucune application n'est « impossible à pirater ». Avant d'ouvrir à de vraies écoles : test d'intrusion externe, évaluation des facteurs relatifs à la vie privée et relecture par un juriste.
