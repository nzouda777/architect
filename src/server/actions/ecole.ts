"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { melInvite } from "@/ecrans/mel/contenus";
import { ELEVES_MAX } from "@/ecrans/site/licence";
import { route } from "@/routes";
import { definirAction, versPage, type QuiAdulte } from "@/server/acces/cadre";
import { adressePage } from "@/server/acces/courriels";
import { signature } from "@/server/courrier/habits";
import { poster } from "@/server/courrier/poster";
import { avecAdulte, avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { relancerParents } from "@/server/ecole/accords";
import { annuler, confirmer, corriger } from "@/server/ecole/importer";
import { NOUVEAU, SANS_CLASSE } from "@/server/ecole/import";
import { classesDe, ecoleCourante, estImportIci, estInvitationIci, estMembreIci, type Ecole } from "@/server/ecole/lectures";
import { demanderFacture } from "@/server/ecole/licences";
import { annoncerSansBloquer } from "@/server/paiement/courriels";
import { fermerSessionsEcole, relireEcole } from "@/server/paiement/ecoles";
import { nettoyerCourriel, verifierCourriel } from "@/server/securite/courriel";
import { empreinteJeton, nouveauJeton } from "@/server/securite/empreintes";

// Actions de l'espace école. La direction ne touche que son école : la ligne est vérifiée ici, puis par la base.

const direction = { genre: "adulte", espace: "ecole" } as const;
const compte = ({ qui }: { qui: QuiAdulte }) => ({ compte: qui.userId });
const sensible = { action: "compte.sensible", cles: compte } as const;
const JOURS = 14;
const dansJours = (n: number) => new Date(Date.now() + n * 86_400_000);

type Role = "enseignant" | "direction";
const inviter = (ecole: Ecole, par: string, courriel: string, role: Role, jeton: string, id: string) =>
  poster("invitationEcole", courriel, melInvite({ par, nom: null, ecole: ecole.name, role, jours: JOURS, signature: signature(), adresse: adressePage("/invitation/ouvrir", jeton) }), `invitation-${id}-${empreinteJeton(jeton).slice(0, 8)}`);

// ---------------------------------------------------------------- Équipe

const COURRIELS_MAX = 50;
export const inviterEquipe = definirAction({
  nom: "ecole.inviterEquipe",
  acces: direction,
  entree: z.object({ courriels: z.string().max(10_000).transform((s) => [...new Set(s.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))]).pipe(z.array(z.string()).min(1).max(COURRIELS_MAX)), role: z.enum(["enseignant", "direction"]) }),
  limite: sensible,
  operation: async ({ tx, entree, qui, ensuite }) => {
    const ecole = await ecoleCourante(tx, qui);
    const refuses: { courriel: string; raison: "invalide" | "deja" }[] = [];
    const envois: { id: string; courriel: string; jeton: string }[] = [];
    const [m, u, i] = [t.memberships, t.users, t.invitations];
    for (const brut of entree.courriels) {
      const v = await verifierCourriel(brut);
      if (!v.accepte) {
        refuses.push({ courriel: brut.slice(0, 80), raison: "invalide" });
        continue;
      }
      const [deja] = await tx.select({ id: m.id }).from(m).innerJoin(u, eq(u.id, m.userId)).where(and(eq(m.schoolId, ecole.id), eq(m.role, entree.role), eq(m.status, "actif"), eq(u.email, v.courriel)));
      if (deja) {
        refuses.push({ courriel: v.courriel, raison: "deja" });
        continue;
      }
      // Réinviter remplace l'ancien lien.
      await tx.update(i).set({ status: "annulee", invitedBy: qui.userId }).where(and(eq(i.schoolId, ecole.id), eq(i.email, v.courriel), eq(i.status, "envoyee")));
      const [id, jeton] = [uuidV7(), nouveauJeton()];
      await tx.insert(i).values({ id, kind: entree.role, email: v.courriel, schoolId: ecole.id, invitedBy: qui.userId, tokenHash: empreinteJeton(jeton), expiresAt: dansJours(JOURS), lastSentAt: new Date() });
      envois.push({ id, courriel: v.courriel, jeton });
    }
    ensuite(async () => void (await Promise.all(envois.map((x) => inviter(ecole, qui.nom, x.courriel, entree.role, x.jeton, x.id)))));
    return { etat: "invites" as const, envoyees: envois.length, refuses };
  },
  journal: ({ entree }, r) => (r.envoyees ? { action: "equipe_invitee", apres: { role: entree.role, nombre: r.envoyees } } : null),
});

export const relancerInvitation = definirAction({
  nom: "ecole.relancerInvitation",
  acces: direction,
  ligne: { champ: "invitation", droit: estInvitationIci },
  entree: z.object({ invitation: z.uuid() }),
  limite: sensible,
  operation: async ({ tx, entree, qui, ensuite }) => {
    const i = t.invitations;
    const jeton = nouveauJeton();
    // Une relance par jour au plus.
    const [r] = await tx
      .update(i)
      .set({ tokenHash: empreinteJeton(jeton), expiresAt: dansJours(JOURS), lastSentAt: new Date(), invitedBy: qui.userId })
      .where(and(eq(i.id, entree.invitation), eq(i.status, "envoyee"), sql`coalesce(${i.lastSentAt}, ${i.createdAt}) < now() - interval '1 day'`))
      .returning({ id: i.id, courriel: i.email, role: i.kind });
    if (!r) return { etat: "deja" as const };
    const ecole = await ecoleCourante(tx, qui);
    ensuite(async () => void (await inviter(ecole, qui.nom, r.courriel, r.role === "direction" ? "direction" : "enseignant", jeton, r.id)));
    return { etat: "relance" as const };
  },
});

const ligneMembre = { champ: "membre", droit: estMembreIci };
export const changerMembre = definirAction({
  nom: "ecole.changerMembre",
  acces: direction,
  ligne: ligneMembre,
  entree: z.object({ membre: z.uuid(), role: z.enum(["enseignant", "direction"]), classes: z.array(z.uuid()).max(100) }),
  limite: sensible,
  operation: async ({ tx, entree, qui }) => {
    const ecole = await ecoleCourante(tx, qui);
    const m = t.memberships;
    const [x] = await tx.select({ userId: m.userId, role: m.role }).from(m).where(eq(m.id, entree.membre));
    if (!x) return { etat: "absent" as const };
    if (x.role !== entree.role) {
      // La même personne a déjà l'autre rôle : un seul des deux suffit.
      const [double] = await tx.select({ id: m.id }).from(m).where(and(eq(m.userId, x.userId), eq(m.schoolId, ecole.id), eq(m.role, entree.role), ne(m.id, entree.membre)));
      if (double) {
        await tx.update(m).set({ status: "actif", updatedAt: new Date() }).where(eq(m.id, double.id));
        await tx.update(m).set({ status: "retire", updatedAt: new Date() }).where(eq(m.id, entree.membre));
      } else await tx.update(m).set({ role: entree.role, updatedAt: new Date() }).where(eq(m.id, entree.membre));
    }
    await poserClasses(tx, ecole.id, x.userId, entree.classes);
    return versPage(route("EcoEnseignants"));
  },
  journal: ({ entree }) => ({ action: "membre_change", cible: { genre: "membre", id: entree.membre }, apres: { role: entree.role } }),
});
/** Donne exactement ces classes, parmi celles de l'école. */
async function poserClasses(tx: Tx, ecole: string, userId: string, voulues: readonly string[]) {
  const ici = (await classesDe(tx, ecole)).map((c) => c.id);
  const garde = ici.filter((id) => voulues.includes(id));
  const retire = ici.filter((id) => !voulues.includes(id));
  if (retire.length) await tx.delete(t.classTeachers).where(and(eq(t.classTeachers.userId, userId), inArray(t.classTeachers.classId, retire)));
  if (garde.length) await tx.insert(t.classTeachers).values(garde.map((classId) => ({ classId, userId }))).onConflictDoNothing();
}

export const retirerMembre = definirAction({
  nom: "ecole.retirerMembre",
  acces: direction,
  ligne: ligneMembre,
  entree: z.object({ membre: z.uuid() }),
  limite: sensible,
  operation: async ({ tx, entree, qui }) => {
    const ecole = await ecoleCourante(tx, qui);
    const m = t.memberships;
    const [x] = await tx.update(m).set({ status: "retire", updatedAt: new Date() }).where(and(eq(m.id, entree.membre), ne(m.status, "retire"))).returning({ userId: m.userId });
    if (!x) return { etat: "absent" as const };
    // Ses groupes de soutien aussi : une personne partie ne garde aucun élève de l'école.
    const ici = (await tx.select({ id: t.classes.id }).from(t.classes).where(eq(t.classes.schoolId, ecole.id))).map((c) => c.id);
    const classes = ici.length ? await tx.delete(t.classTeachers).where(and(eq(t.classTeachers.userId, x.userId), inArray(t.classTeachers.classId, ici))).returning({ id: t.classTeachers.classId }) : [];
    return { etat: "retire" as const, classes: classes.map((c) => c.id) };
  },
  journal: ({ entree }) => ({ action: "membre_retire", cible: { genre: "membre", id: entree.membre } }),
});
/** « Annuler », pendant dix secondes : le rôle et les classes reviennent. */
export const remettreMembre = definirAction({
  nom: "ecole.remettreMembre",
  acces: direction,
  ligne: ligneMembre,
  entree: z.object({ membre: z.uuid(), classes: z.array(z.uuid()).max(100) }),
  limite: sensible,
  operation: async ({ tx, entree, qui }) => {
    const ecole = await ecoleCourante(tx, qui);
    const m = t.memberships;
    const [x] = await tx.update(m).set({ status: "actif", updatedAt: new Date() }).where(and(eq(m.id, entree.membre), eq(m.status, "retire"), sql`${m.updatedAt} > now() - interval '1 minute'`)).returning({ userId: m.userId });
    if (!x) return { etat: "absent" as const };
    const siennes = entree.classes.length ? await tx.select({ id: t.classes.id }).from(t.classes).where(and(eq(t.classes.schoolId, ecole.id), inArray(t.classes.id, entree.classes))) : [];
    if (siennes.length) await tx.insert(t.classTeachers).values(siennes.map((c) => ({ classId: c.id, userId: x.userId }))).onConflictDoNothing();
    return { etat: "remis" as const };
  },
  journal: ({ entree }) => ({ action: "membre_remis", cible: { genre: "membre", id: entree.membre } }),
});

// ---------------------------------------------------------------- Import

const ligneImport = { champ: "import", droit: estImportIci };
const court = (n: number) => z.string().trim().max(n).optional();
export const corrigerLigne = definirAction({
  nom: "ecole.corrigerLigne",
  acces: direction,
  ligne: ligneImport,
  entree: z.object({ import: z.uuid(), ligne: z.coerce.number().int().positive(), prenom: court(40), initiale: court(60), classe: court(60), enseignant: court(120), connu: z.union([z.uuid(), z.literal(NOUVEAU), z.literal(SANS_CLASSE)]).optional() }),
  operation: async ({ tx, entree, qui }) => ({ etat: await corriger(tx, qui, entree) }),
});
export const confirmerImport = definirAction({
  nom: "ecole.confirmerImport",
  acces: direction,
  ligne: ligneImport,
  entree: z.object({ import: z.uuid() }),
  limite: sensible,
  operation: ({ tx, entree, qui }) => confirmer(tx, qui, entree.import),
  journal: ({ entree }, r) => (r.etat === "importe" ? { action: "import_confirme", cible: { genre: "import", id: entree.import }, apres: { ajoutes: r.ajoutes, deplaces: r.deplaces, classes: r.classes } } : null),
});
export const annulerImport = definirAction({
  nom: "ecole.annulerImport",
  acces: direction,
  ligne: ligneImport,
  entree: z.object({ import: z.uuid() }),
  operation: async ({ tx, entree }) => {
    await annuler(tx, entree.import);
    return versPage(route("EcoClasses"));
  },
});

// ---------------------------------------------------------------- Licence, accords, compte

export const recevoirFacture = definirAction({
  nom: "ecole.recevoirFacture",
  acces: direction,
  // Une page de paiement ouverte ailleurs se ferme chez Stripe : aucune connexion ne l'attend.
  horsTransaction: true,
  entree: z.object({ eleves: z.coerce.number().int().min(1).max(ELEVES_MAX), moyen: z.enum(["facture", "carte"]).default("facture") }),
  limite: sensible,
  operation: async ({ entree, qui, ensuite }) => {
    const ecole = await avecAdulte(qui, (tx) => ecoleCourante(tx, qui));
    // Un paiement par carte dont le message tarde compte déjà.
    await relireEcole(ecole.id);
    const r = await demanderFacture(ecole, qui.courriel, entree.eleves);
    if (r.etat !== "prete") return r;
    await fermerSessionsEcole(ecole.id, r.id);
    ensuite(() => annoncerSansBloquer({ facture: r.id }));
    return versPage(entree.moyen === "carte" ? route("EcoCarte") : route("EcoFacture", { numero: r.numero }));
  },
  journal: ({ entree }, r) => ("etat" in r ? null : { action: "facture_demandee", apres: { eleves: entree.eleves } }),
});

export const relancerAccords = definirAction({
  nom: "ecole.relancerAccords",
  acces: direction,
  entree: z.object({}),
  limite: sensible,
  operation: async ({ tx, qui, ensuite }) => {
    const r = await relancerParents((await ecoleCourante(tx, qui)).id);
    ensuite(async () => void (await r.envoyer()));
    return { etat: "relances" as const, nombre: r.nombre };
  },
  journal: (_, r) => (r.nombre ? { action: "accords_relances", apres: { nombre: r.nombre } } : null),
});

export const modifierEcole = definirAction({
  nom: "ecole.modifierEcole",
  acces: direction,
  entree: z.object({
    nom: z.string().trim().min(2).max(160).regex(/^[^<>\p{Cc}]+$/u),
    adresse: z.string().trim().max(300).regex(/^[^<>\p{Cc}]*$/u),
    courriel: z.string().trim().max(254).refine((c) => c === "" || nettoyerCourriel(c) !== null),
    annee: z.enum(["aout_juin", "septembre_juin"]),
  }),
  limite: sensible,
  operation: async ({ tx, entree: e, qui }) => {
    const ecole = await ecoleCourante(tx, qui);
    const billingEmail = nettoyerCourriel(e.courriel)?.courriel ?? null;
    await tx.update(t.schools).set({ name: e.nom, billingAddress: e.adresse || null, billingEmail, schoolYear: e.annee, updatedAt: new Date() }).where(eq(t.schools.id, ecole.id));
    if (billingEmail) await avecSysteme("courriel de facturation d'une école", (s) => s.update(t.billingCustomers).set({ billingEmail, updatedAt: new Date() }).where(eq(t.billingCustomers.schoolId, ecole.id)));
    return { etat: "enregistre" as const };
  },
  journal: () => ({ action: "ecole_modifiee" }),
});
