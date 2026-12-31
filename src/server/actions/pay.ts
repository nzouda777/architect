"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { lireCodePostal, vaEnsemble } from "@/ecrans/pay/adresse";
import { OFFRES, RYTHMES, type Offre } from "@/ecrans/pay/prix";
import { PROVINCES_CODES } from "@/ecrans/site/licence";
import { route } from "@/routes";
import { definirAction, versPage } from "@/server/acces/cadre";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import { annoncerSansBloquer } from "@/server/paiement/courriels";
import { arreter, paiementOuvert, passerAnnuel, preparerAbonnement, reprendre, suivreSession } from "@/server/paiement/abonnement";
import { preparerCarte, sessionDe } from "@/server/paiement/carte";
import { relieDe } from "@/server/paiement/client";
import { passerelle } from "@/server/paiement/passerelle";
import { arreterPourEcole, resteARendre } from "@/server/paiement/remboursements";
import { modeLocal } from "@/server/securite/env";

// Les gestes d'une personne sur son propre abonnement. Aucun montant n'est lu dans la demande, sauf celui que la personne a vu :
// il ne fixe rien, il arrête seulement un paiement qui ne serait plus le même. Aucun numéro de carte ne passe ici.

const connecte = { genre: "connecte" } as const;
const offre = z.enum(OFFRES);
const session = z.string().max(120).regex(/^cs_[A-Za-z0-9_]+$/);
const sensible = { action: "compte.sensible", cles: ({ qui }: { qui: Adulte }) => ({ compte: qui.userId }) } as const;
const paiement = { action: "paiement", cles: ({ qui }: { qui: Adulte }) => ({ compte: qui.userId }) } as const;
/** L'offre Famille se vend dans l'espace famille, l'offre Pro dans l'espace enseignant. */
const permise = (qui: Adulte, o: Offre) => qui.espaces.includes(o === "pro" ? "enseignant" : "famille");
const refusee = { etat: "espace" as const };

export const preparer = definirAction({
  nom: "pay.preparer",
  acces: connecte,
  horsTransaction: true,
  entree: z
    .object({
      offre,
      rythme: z.enum(RYTHMES),
      courriel: z.string().trim().toLowerCase().pipe(z.email("courriel").max(254, "courriel")),
      province: z.enum(PROVINCES_CODES as [(typeof PROVINCES_CODES)[number], ...typeof PROVINCES_CODES]),
      codePostal: z.string().max(12, "codePostal").transform((v, c) => lireCodePostal(v) ?? (c.addIssue({ code: "custom", message: "codePostal" }), z.NEVER)),
      code: z.string().max(40).default(""),
    })
    .refine((d) => vaEnsemble(d.codePostal, d.province), { path: ["codePostal"], message: "province" }),
  limite: sensible,
  operation: async ({ qui, entree }) => (permise(qui, entree.offre) ? preparerAbonnement(qui.userId, entree) : refusee),
});

/** L'écran d'attente. Répond avec ce que la base ou Stripe sait, jamais avec ce que dit le navigateur. */
export const suivre = definirAction({
  nom: "pay.suivre",
  acces: connecte,
  horsTransaction: true,
  entree: z.object({ session, offre }),
  operation: ({ qui, entree, ensuite }) => {
    // Le reçu part même si le message de Stripe se perd. Sans rien de neuf, ce n'est qu'une lecture.
    ensuite(() => annoncerSansBloquer({ personne: qui.userId }));
    return suivreSession(qui.userId, entree.session, entree.offre);
  },
});

/** Une session pour enregistrer une carte, ou pour régler un paiement en retard. Rien n'est débité ici. */
export const ouvrirCarte = definirAction({
  nom: "pay.ouvrirCarte",
  acces: connecte,
  horsTransaction: true,
  entree: z.object({ offre, but: z.enum(["carte", "regler"]) }),
  limite: sensible,
  operation: async ({ qui, entree }) => {
    if (!permise(qui, entree.offre)) return refusee;
    if (!(await paiementOuvert())) return { etat: "ferme" as const };
    const r = await relieDe(qui.userId, entree.offre);
    if (!r || (entree.but === "regler" && r.abonnement.status !== "echec")) return { etat: "absent" as const };
    const chemin = entree.offre === "pro" ? route("PrfCarte") : route(entree.but === "regler" ? "AboEchec" : "AboCarte");
    const s = await preparerCarte(qui.userId, entree.but, chemin);
    return s ? { etat: "prete" as const, ...s } : { etat: "absent" as const };
  },
});

/** Double local seulement : joue la réponse de la banque. En ligne, cette porte ne fait rien. */
export const confirmerEssai = definirAction({
  nom: "pay.confirmerEssai",
  acces: connecte,
  horsTransaction: true,
  entree: z.object({ secret: z.string().max(200).regex(/^cs_essai_[a-z0-9]+_secret_[a-z0-9]+$/), carte: z.enum(["accepte", "verifie", "refuse", "echoue_ensuite"]), approuve: z.enum(["oui", "non"]) }),
  operation: async ({ qui, entree }) => {
    if (!modeLocal() || (await passerelle())?.genre !== "essai") return { etat: "ferme" as const };
    if (!(await sessionDe(qui.userId, entree.secret.split("_secret_")[0]!))) return { etat: "expiree" as const };
    const { confirmerEssai: confirmer } = await import("@/server/paiement/essai");
    return { etat: confirmer(entree.secret, entree.carte, entree.approuve === "oui") };
  },
});

export const annuel = definirAction({
  nom: "pay.annuel",
  acces: connecte,
  horsTransaction: true,
  entree: z.object({ offre, vu: z.coerce.number().int().min(0).max(1_000_000) }),
  limite: paiement,
  operation: async ({ qui, entree, ensuite }) => {
    if (!permise(qui, entree.offre)) return refusee;
    ensuite(() => annoncerSansBloquer({ personne: qui.userId }));
    const r = await passerAnnuel(qui.userId, entree.offre, entree.vu);
    return r.etat === "fait" || r.etat === "deja" ? versPage(entree.offre === "pro" ? route("ProOk") : route("AboChange")) : r;
  },
});

export const arreterAbonnement = definirAction({
  nom: "pay.arreterAbonnement",
  acces: connecte,
  horsTransaction: true,
  entree: z.object({ offre, raison: z.preprocess((v) => v || null, z.enum(["prix", "peu_utilise", "manque", "autre"]).nullable()) }),
  operation: async ({ qui, entree, ensuite }) => {
    if (!permise(qui, entree.offre)) return refusee;
    ensuite(() => annoncerSansBloquer({ personne: qui.userId }));
    const r = await arreter(qui.userId, entree.offre, entree.raison);
    return r.etat === "fait" ? versPage(route(entree.offre === "pro" ? "PrfArrete" : "AboArrete")) : { etat: "absent" as const };
  },
});

export const reprendreAbonnement = definirAction({
  nom: "pay.reprendreAbonnement",
  acces: connecte,
  horsTransaction: true,
  entree: z.object({ offre }),
  operation: async ({ qui, entree }) => {
    if (!permise(qui, entree.offre)) return refusee;
    const r = await reprendre(qui.userId, entree.offre);
    return r.etat === "fait" ? versPage(route(entree.offre === "pro" ? "PrfAbonnement" : "AboGestion")) : { etat: "absent" as const };
  },
});

const maFacture = async (tx: Tx, id: string, qui: Adulte) => (await tx.select({ id: t.invoices.id }).from(t.invoices).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId)).where(and(eq(t.invoices.id, id), eq(t.billingCustomers.userId, qui.userId)))).length > 0;

/** La personne demande ; l'équipe décide. Le montant est celui de la facture. */
export const demanderRemboursement = definirAction({
  nom: "pay.demanderRemboursement",
  acces: connecte,
  ligne: { champ: "facture", droit: maFacture },
  entree: z.object({ facture: z.uuid(), raison: z.enum(["change_avis", "double_paiement", "panne", "autre"]), detail: z.string().trim().max(500).default("") }),
  limite: sensible,
  operation: async ({ tx, qui, entree }) => {
    // Un verrou par facture : deux clics laissent une seule demande.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`remboursement-${entree.facture}`}))`);
    const [deja] = await tx.select({ id: t.refunds.id }).from(t.refunds).where(and(eq(t.refunds.invoiceId, entree.facture), eq(t.refunds.status, "demande")));
    if (!deja) {
      const cents = await resteARendre(tx, entree.facture);
      if (cents <= 0) return { etat: "rendu" as const };
      await tx.insert(t.refunds).values({ invoiceId: entree.facture, amountCents: cents, reason: entree.raison, details: entree.detail || null, requestedBy: qui.userId });
    }
    return versPage(route("AboRembOk"));
  },
});

/** Un enseignant entre dans son école avec son code. Son offre Pro s'arrête ensuite, et le temps non utilisé est rendu ; la tâche reprend si Stripe ne répond pas. */
export const rejoindreEcole = definirAction({
  nom: "pay.rejoindreEcole",
  acces: { genre: "adulte", espace: "enseignant" },
  entree: z.object({ code: z.string().trim().toUpperCase().min(4, "code").max(20, "code") }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree, ensuite }) => {
    const r = await tx.execute<{ id: string | null }>(sql`select app.rejoindre_ecole(${entree.code}) as id`);
    if (!r.rows[0]?.id) return { etat: "inconnu" as const };
    ensuite(async () => {
      await arreterPourEcole(qui.userId);
      await annoncerSansBloquer({ personne: qui.userId });
    });
    return { etat: "entre" as const };
  },
});
