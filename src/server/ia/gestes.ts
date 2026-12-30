import "server-only";
import { createTranslator } from "next-intl";
import { z } from "zod";
import { COURS_MAX, TITRE_COURS_MAX, TYPES } from "@/ecrans/ia/contrats";
import { messages } from "@/messages";
import type { Tx } from "@/server/db";
import { MATIERES } from "@/server/db/schema/outils";
import type { Acteur } from "./acteur";
import { LIBERTES, type Regles } from "./budget";
import { autreLigne, corriger, deposer, devalider, effacerCours, enAttente, envoyerEnRelecture, garderNotions, lireCoursVue, preparer, reanalyser, valider } from "./cours";
import { PROGRAMMES_IA } from "./consignes";
import { mener } from "./taches";

// Les gestes du moteur, communs à l'enseignant et à l'équipe. `src/server/actions/ia.ts` leur donne une session, un droit et une limite.

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "ia" });
const uuid = z.uuid();
const ligne = (max: number) => z.string().trim().max(max).regex(/^[^<>\p{Cc}]*$/u);
export const ENTREES = {
  deposer: z.object({ titre: ligne(TITRE_COURS_MAX).default(""), matiere: z.enum(MATIERES).nullable().default(null), annee: z.number().int().min(1).max(6).nullable().default(null), texte: z.string().min(1).max(COURS_MAX) }),
  cours: z.object({ cours: uuid }),
  tache: z.object({ tache: uuid }),
  notions: z.object({ cours: uuid, notions: z.array(z.string().max(40)).max(8) }),
  preparer: z.object({ cours: uuid, type: z.enum(TYPES), minutes: z.union([z.literal(10), z.literal(20)]).default(10) }),
  corriger: z.object({
    tache: uuid,
    lignes: z.array(z.object({ id: z.string().max(60), a: ligne(400), b: ligne(400), choix: z.array(ligne(160)).max(4).optional(), explication: ligne(600).optional(), garde: z.boolean(), validee: z.boolean() })).max(24),
  }),
  reglages: z.object({
    liberte: z.enum(LIBERTES),
    programme: z.enum(PROGRAMMES_IA),
    quotaGratuit: z.number().int().min(0).max(1000),
    quotaPro: z.number().int().min(0).max(10_000),
    alerte: z.number().int().min(1).max(100),
    budgetCents: z.number().int().min(0).max(100_000_000),
    photos: z.boolean(),
  }) satisfies z.ZodType<Regles>,
};
type E<K extends keyof typeof ENTREES> = z.output<(typeof ENTREES)[K]>;
export interface Scene {
  tx: Tx;
  a: Acteur;
  ensuite: (f: () => Promise<void>) => void;
}
/** La tâche part après la réponse. Si le serveur s'arrête avant, la tâche planifiée la reprend. */
const lancer = (s: Scene, tache: string) => s.ensuite(async () => void (await mener(tache)));

export const geste = {
  deposer: async (s: Scene, e: E<"deposer">) => {
    const r = await deposer(s.tx, s.a, e, (jour) => texte("coursDu", { jour }));
    if (r.etat === "depose") lancer(s, r.tache);
    return r;
  },
  reanalyser: async (s: Scene, e: E<"cours">) => {
    const r = await reanalyser(s.tx, s.a, e.cours);
    if (r.etat === "lance") lancer(s, r.tache);
    return r;
  },
  preparer: async (s: Scene, e: E<"preparer">) => {
    const r = await preparer(s.tx, s.a, e);
    if (r.etat === "lance") lancer(s, r.tache);
    return r;
  },
  /** L'écran qui attend demande des nouvelles, et relance une tâche oubliée. */
  suivre: async (s: Scene, e: E<"cours">) => {
    for (const t of await enAttente(s.tx, s.a, e.cours)) lancer(s, t);
    const vue = await lireCoursVue(s.tx, s.a, e.cours);
    return { enCours: vue?.etat === "analyse" || (vue?.types.some((t) => t.etat === "en_cours") ?? false) };
  },
  effacer: (s: Scene, e: E<"cours">) => effacerCours(s.tx, s.a, e.cours),
  notions: (s: Scene, e: E<"notions">) => garderNotions(s.tx, s.a, e.cours, e.notions),
  corriger: (s: Scene, e: E<"corriger">) => corriger(s.tx, s.a, e.tache, e.lignes),
  autre: (s: Scene, e: E<"tache">) => autreLigne(s.tx, s.a, e.tache),
  valider: (s: Scene, e: E<"tache">) => valider(s.tx, s.a, e.tache, (type, cours) => texte("titreDuJeu", { jeu: texte(`MoteurIA.types.${type}.nom`), cours })),
  devalider: (s: Scene, e: E<"tache">) => devalider(s.tx, s.a, e.tache),
  envoyer: (s: Scene, e: E<"cours">) => envoyerEnRelecture(s.tx, s.a, e.cours, { auteur: texte("equipe"), sujet: (m, annee) => (annee ? texte("sujet", { matiere: texte(`matieres.${m}` as "matieres.sciences"), annee }) : texte(`matieres.${m}` as "matieres.sciences")) }),
};
