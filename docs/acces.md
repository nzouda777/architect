# Accès, sessions et protections

Guide pour les agents qui écrivent une page, une action ou une route. Règles d'origine : `docs/securite.md`. Seul l'agent `acces` change `src/server/securite/`, `src/server/acces/`, `src/proxy.ts` et `src/entetes.ts`.

## La règle
Une action, une route ou une page privée passe **toujours** par le cadre de `@/server/acces/cadre`. L'ordre est fixe : session, droit sur la ligne, validation, limite, opération, journal. `tests/base/recensement.test.ts` lit `src/` et échoue si une porte n'utilise pas le cadre, ou n'a pas ses cas d'attaque.

| Fonction | Fichier | Exemple |
|---|---|---|
| `definirAction` | `src/server/actions/<lot>.ts`, avec `"use server"` | `src/server/actions/cpt.ts` |
| `definirRoute` | `src/app/**/route.ts` | `src/app/admin/journal/connexions/export/route.ts` |
| `definirPage` | `src/app/**/page.tsx` | `src/app/[espace]/compte/appareils/page.tsx` |

`acces` dit qui entre :

| Valeur | Qui |
|---|---|
| `{ genre: "public", raison }` | Tout le monde. La raison est obligatoire, la limite aussi |
| `{ genre: "eleve" }` | L'élève de la session |
| `{ genre: "adulte", espace }` | Un adulte dans cet espace : `enseignant`, `famille`, `ecole`, ou `choisi` (lu dans le champ `espace`, puis contrôlé) |
| `{ genre: "connecte" }` | Tout adulte connecté, pour son propre compte seulement |
| `{ genre: "equipe", roles, recente? }` | Ces rôles, après la double vérification. `recente: true` redemande le code après dix minutes : remboursement, droit, suppression |

## Exemple complet
Une enseignante écrit une note sur un élève.

```ts
// src/server/actions/prof-a.ts
"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { definirAction } from "@/server/acces/cadre";
import { t } from "@/server/db";

export const ecrireNote = definirAction({
  nom: "prof.ecrireNote", // unique, c'est aussi la clé des tests
  acces: { genre: "adulte", espace: "enseignant" },
  // Lu sous l'identité de la personne : un élève d'une autre classe n'existe pas pour elle.
  ligne: { champ: "eleve", droit: async (tx, id) => (await tx.select({ id: t.students.id }).from(t.students).where(eq(t.students.id, id))).length > 0 },
  entree: z.object({ eleve: z.uuid(), texte: z.string().trim().max(2000) }),
  // Sans `limite` : 120 écritures par minute et par session.
  operation: async ({ tx, qui, entree }) => {
    const set = { body: entree.texte, updatedAt: new Date() };
    await tx.insert(t.teacherNotes).values({ authorId: qui.userId, studentId: entree.eleve, ...set }).onConflictDoUpdate({ target: [t.teacherNotes.authorId, t.teacherNotes.studentId], set });
    return { enregistre: true };
  },
  // Jamais le texte de la note : seulement qui, quoi, sur qui.
  journal: ({ entree }) => ({ action: "note_modifiee", cible: { genre: "eleve", id: entree.eleve } }),
});
```

```ts
// tests/acces/prof-a.ts : un fichier par lot, pour éviter les conflits de fusion
import type { CasDuLot } from "./types";

export const cas: CasDuLot = {
  "prof.ecrireNote": {
    valide: (m) => ({ eleve: m.ana, texte: "Lit mieux à voix haute." }), // doit passer
    autre: (m) => ({ eleve: m.ben, texte: "Lit mieux à voix haute." }), // élève d'une autre classe
  },
};
```

Le test joue seul « sans session », « mauvais rôle », « objet d'un autre », « demande venue d'un autre site » et la demande permise. Sans identifiant dans la demande, remplace `autre` par `sansObjet: "raison"`. `m` vient de `tests/base/monde.ts`.

```tsx
// La page
export default definirPage({ nom: "prof.PrfEleve", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit } }, async ({ qui, params, lire }) => {
  const eleve = await lire((tx) => lireFiche(tx, params.id!)); // un objet dédié, jamais une ligne entière
  return <Textes lots={["prof-a"]}><PrfEleve {...eleve} /></Textes>;
});
```

Côté écran : `useEnvoi(action)` et `useMessage()` de `src/ecrans/cpt/useEnvoi.ts`, ou `FormAction` pour un seul bouton. Un refus s'explique toujours.

## À savoir
- Tout se passe dans **une transaction** sous l'identité de la personne. Un courriel, un appel à Stripe ou à l'IA part dans `ensuite(...)`, après l'écriture.
- `versPage(chemin)` envoie ailleurs. Donne un chemin écrit dans le code, ou passe par `cheminInterne()`.
- `ecrans: true` ouvre l'écran du refus (EtatSession, CptBloque, EtatRefus) au lieu de revenir au composant.
- Un objet interdit répond comme un objet absent : 404.
- Un message de Stripe : `definirRoute({ signature })`, avec la vérification du SDK. Une tâche de nuit : `tache: true`, et l'ajouter à `vercel.json`.
- Un dépôt de fichier : une route avec `tailleMax`. Une action s'arrête à 1 Mo.
- Tout courriel qui entre passe par `verifierCourriel()`. Un formulaire public a le champ `Piege`.
- Un arrêt rapide se lit avec `estArrete("ia")`. L'écran dit que le service est en pause.
- Un nouveau champ de carte bancaire : ajoute sa page à `PAGES_STRIPE` dans `src/entetes.ts`. `Aller` la charge alors en entier.
- Aucune balise `<style>` ni aucun script en ligne. L'attribut `style` sert aux largeurs calculées.

## Liens des courriels
Un jeton va après `#` : il n'arrive jamais au serveur ni dans un journal. Utilise `adressePage(chemin, jeton)`.

| Courriel | Adresse |
|---|---|
| MelLien | `/connexion/entrer#jeton=…` |
| MelAccord | `/accord/ouvrir#jeton=…` |
| MelInvite | `/invitation/ouvrir#jeton=…` |

La base garde `empreinteJeton(jeton)`. La page d'ouverture met le jeton dans un témoin `HttpOnly`, puis va à `/accord/demande` ou `/invitation/demande`.

## Parcours Playwright
```ts
import { session } from "./aide/sessions";
test.use({ storageState: session("enseignant") }); // famille, ecole, eleve, admin
```
`tests/e2e/sessions.setup.ts` ouvre les cinq sessions par les vrais écrans et le double de courriel. Un test qui ferme une session ou un compte ouvre la sienne avec `entrerParCourriel`.

```
pnpm db:local && pnpm db:migrate && pnpm db:seed && pnpm build
FIDELITE=1 BASE_LOCALE=1 APP_URL=http://localhost:3100 pnpm start
APP_URL=http://localhost:3100 pnpm e2e
```
`BASE_LOCALE=1` ouvre les doubles (courriels dans `.courriels/`). Le serveur refuse de démarrer si cette variable existe en ligne.

## Changer un secret
1. Écris la nouvelle valeur dans Vercel, une valeur différente par environnement, puis redéploie.
2. Effets à prévoir :
   - `AUTH_SECRET` : tous les adultes se reconnectent. Les applications d'authentification de l'équipe sont à remettre en place, car leur secret est chiffré avec cette clé.
   - `HMAC_SECRET` : **toutes les images des élèves cessent de marcher**, et chacun en choisit une autre avec sa carte. Les réseaux d'école connus et les compteurs sont oubliés. À faire hors des heures de classe, en prévenant les écoles.
   - `CRON_SECRET`, `RESEND_API_KEY`, clés Google et Microsoft : aucun effet visible.
3. Révoque l'ancienne valeur chez le fournisseur.
4. Note la date et la raison dans le registre.


## Confirmation récente et clé d'une ligne

- `recente: true` et `ecrans: true` : après son code, la personne revient à la page de départ. Le chemin vient de `x-chemin`, écrit par `proxy.ts`, et passe par `cheminInterne`. Le geste n'est jamais rejoué : elle le refait.
- `ligne: { champ, cle: "slug", droit }` : pour un objet dont la clé est un mot court (`game_templates.slug`). Sans `cle`, un UUID est exigé.

## Suspendre un compte

`suspendreCompte` (`src/server/actions/suspension.ts`) : administration, motif, code récent. Les sessions et l'appareil familial se ferment dans la même transaction. Pour un membre de l'équipe, la réponse est `equipe` : son rôle se retire d'abord. La base refuse toute autre voie (`docs/base.md`).

## Compte d'administration

Aucun écran ne crée un premier administrateur. Le propriétaire lance `pnpm admin:creer` depuis son ordinateur, après `pnpm db:migrate:neon` :
1. La commande lit `DATABASE_URL_DIRECT` dans `.env`, dit « EN LIGNE » ou « cet ordinateur », puis demande le courriel, le nom, le mot de passe (invisible) et « OUI ».
2. S'il y a déjà un administrateur, celui de la démonstration par exemple, elle demande d'écrire AJOUTER.
3. Entrer sur `/magicboard` : courriel, mot de passe, code.

Elle ne montre aucun secret et écrit `premier_administrateur` au journal, sans courriel. Un compte existant perd ses sessions, son application et son ancien mot de passe. Aucune route ne fait cela. Les autres membres s'invitent dans AdmEquipe.

## Mot de passe et code

- `src/server/acces/motdepasse.ts`. Mot de passe juste, puis code à 6 chiffres envoyé par courriel, 10 minutes, une fois, dans le même navigateur (témoin `__Host-code`). Même réponse pour un compte inconnu, fermé, sans mot de passe, ou un mauvais mot.
- Équipe : mot de passe et code valent deux preuves. Un lien seul ne suffit jamais, ni pour changer le mot de passe, ni pour ajouter une application. L'application reste acceptée si elle est déjà posée.
- Sans Resend, `src/server/courrier/console.ts` écrit dans la console du serveur : le code pour tous, avec l'adresse masquée ; le lien, en ligne, pour `@exemple.ca` seulement. Dès que Resend a ses clés, plus rien ne s'y écrit.

## Mode entretien

- L'administration le pose et le retire avec l'action `reglerEntretien` (`src/server/actions/entretien.ts`), qui demande un code récent et s'écrit au journal. En secours : `pnpm securite entretien oui` ou `non`. Les serveurs suivent en cinq secondes.
- Pendant l'entretien, `cadre.ts` répond à la place de chaque page (SitPanne, ou ElvPanne pour l'élève), de chaque action (`{ etat: "entretien" }`) et de chaque route (503 et `Retry-After`).
- Restent ouvertes : les portes de l'équipe, les tâches et les messages signés, et celles qui disent pourquoi avec `entretien: "…"` : connexion, déconnexion, `/statut`. Un membre de l'équipe entré avec sa double vérification va partout.
- Un lien de connexion ordinaire n'est pas consommé : il marche après, s'il n'a pas expiré. Aucun compte ne se crée.
- Les pages vitrine (accueil, tarifs, aide…) ne passent pas par le cadre et restent lisibles. Leurs formulaires répondent « pause ». Une page de pause a le code 200 : Next.js ne permet pas de le changer.

## En cas d'incident
1. **Arrêter.** `pnpm securite arreter inscription` (ou `ia`, `paiement`, `tournois`). `pnpm securite deconnecter-tous` ferme toutes les sessions.
2. **Garder les preuves.** Exporte les tentatives dans AdmSecurite : elles s'effacent après 90 jours. Ne supprime rien.
3. **Fermer la porte.** Change le secret touché, bloque le réseau (24 h au plus), corrige.
4. **Évaluer.** Qui est touché, quels renseignements, quel risque de préjudice sérieux ? La personne responsable de la vie privée décide, avec un juriste.
5. **Prévenir.** Risque sérieux : l'autorité de protection (au Québec, la Commission d'accès à l'information), puis les écoles et les parents, avec des mots simples.
6. **Noter dans le registre** chaque incident, même sans risque : date, cause, renseignements, personnes touchées, mesures, avis envoyés.
7. **Relancer** : `pnpm securite relancer inscription`. Écris un test qui rejoue l'attaque.

Ces étapes sont un point de départ : fais-les relire par un juriste avant d'ouvrir à de vraies écoles.
