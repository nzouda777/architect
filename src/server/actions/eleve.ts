"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { CASQUES, STYLES } from "@/ecrans/eleve/avatar";
import { TEXTE_MAX } from "@/ecrans/eleve/limites";
import { estPseudo } from "@/ecrans/eleve/pseudos";
import { TAILLES } from "@/ecrans/eleve/reglages";
import { route } from "@/routes";
import { definirAction, versPage, type Qui as QuiDe } from "@/server/acces/cadre";
import { CHEMINS } from "@/server/acces/chemins";
import { nettoyerCode } from "@/server/acces/eleves";
import { navigateur } from "@/server/acces/visite";
import { t, uuidV7, type Tx } from "@/server/db";
import { ameliorer, entrerDansUneClasse, ouNouvelle } from "@/server/eleve/ecritures";
import { chercherMot, maLecon, monTravail } from "@/server/eleve/lectures";
import { limiter } from "@/server/securite/limiter";

// Actions de l'espace élève. Un élève n'écrit que sur lui-même, et rien de ce qu'il écrit ne va à un autre élève.

const soi = { genre: "eleve" } as const;
type Moi = QuiDe<typeof soi>;
const texte = z.string().transform((v) => v.replace(/\r\n?/g, "\n").replace(/[^\P{C}\n]/gu, "").trim()).pipe(z.string().min(1).max(TEXTE_MAX));

export const choisirPersonnage = definirAction({
  nom: "eleve.choisirPersonnage",
  acces: soi,
  entree: z.object({ style: z.coerce.number().int().min(1).max(STYLES.length), casque: z.enum(CASQUES), pseudo: z.string().max(40) }),
  operation: async ({ tx, qui, entree: e }) => {
    const s = t.students;
    const [moi] = await tx.select({ pseudo: s.pseudo }).from(s).where(eq(s.id, qui.eleveId));
    // Un nom hors de la liste ne peut être que celui qu'il a déjà.
    if (!estPseudo(e.pseudo) && e.pseudo !== moi?.pseudo) return { etat: "hors_liste" as const };
    await tx.update(s).set({ avatar: { style: e.style, casque: e.casque }, pseudo: e.pseudo, updatedAt: new Date() }).where(eq(s.id, qui.eleveId));
    return versPage(CHEMINS.eleve);
  },
});

export const regler = definirAction({
  nom: "eleve.regler",
  acces: soi,
  entree: z.object({ voix: z.boolean(), lettres: z.boolean(), contraste: z.boolean(), calme: z.boolean(), temps: z.boolean(), sons: z.boolean(), taille: z.enum(TAILLES) }),
  operation: async ({ tx, qui, entree: e }) => {
    const updatedAt = new Date();
    const v = { readAloud: e.voix, easyLetters: e.lettres, highContrast: e.contraste, lessMotion: e.calme, extraTime: e.temps, sounds: e.sons, textSize: e.taille, updatedAt };
    await tx.insert(t.studentSettings).values({ studentId: qui.eleveId, ...v }).onConflictDoUpdate({ target: t.studentSettings.studentId, set: v });
    return { etat: "enregistre" as const, version: updatedAt.getTime() };
  },
});

export const rejoindreClasse = definirAction({
  nom: "eleve.rejoindreClasse",
  acces: soi,
  entree: z.object({ code: z.string().max(40) }),
  limite: { interne: "classe.code" },
  operation: async ({ tx, qui, entree, visite }) => {
    const l = await limiter("classe.code", { appareil: navigateur(visite), reseau: visite.reseau.cle });
    if (!l.autorise) return { etat: "attends" as const, minutes: Math.max(1, Math.ceil(l.attendreSecondes / 60)) };
    const code = nettoyerCode(entree.code);
    return { etat: code && (await entrerDansUneClasse(tx, qui.eleveId, code)) ? ("entre" as const) : ("inconnu" as const) };
  },
});

export const finirLecon = definirAction({
  nom: "eleve.finirLecon",
  acces: soi,
  ligne: { champ: "lecon", droit: (tx: Tx, id: string) => maLecon(tx, id) },
  entree: z.object({ lecon: z.uuid() }),
  operation: async ({ tx, qui, entree }) => {
    await tx.insert(t.lessonReads).values({ id: uuidV7(), lessonId: entree.lecon, studentId: qui.eleveId }).onConflictDoNothing();
    return { etat: "lue" as const };
  },
});

export const ameliorerTexte = definirAction({
  nom: "eleve.ameliorerTexte",
  acces: soi,
  ligne: { champ: "travail", droit: (tx: Tx, id: string, qui: Moi) => monTravail(tx, id, qui) },
  entree: z.object({ travail: z.uuid(), texte }),
  operation: async ({ tx, qui, entree }) => {
    const r = await ameliorer(tx, qui, entree.travail, entree.texte);
    return r.etat === "envoye" ? versPage(route("ElvRendu", { id: r.id })) : r;
  },
});

export const chercher = definirAction({
  nom: "eleve.chercher",
  acces: soi,
  entree: z.object({ mot: z.string().max(60) }),
  limite: { action: "recherche", cles: ({ qui }) => ({ session: qui.eleveId }) },
  operation: ({ tx, qui, entree }) => chercherMot(tx, qui, entree.mot),
});

export const ouvrirNouvelle = definirAction({
  nom: "eleve.ouvrirNouvelle",
  acces: soi,
  ligne: {
    champ: "nouvelle",
    droit: async (tx: Tx, id: string, qui: Moi) => (await tx.select({ id: t.notifications.id }).from(t.notifications).where(and(eq(t.notifications.id, id), eq(t.notifications.studentId, qui.eleveId)))).length > 0,
  },
  entree: z.object({ nouvelle: z.uuid() }),
  operation: async ({ tx, qui, entree }) => versPage(await ouNouvelle(tx, qui, entree.nouvelle)),
});
