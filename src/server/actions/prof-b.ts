"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { FORMATS, GENRES_PLAN, MATIERES } from "@/ecrans/prof-b/contrats";
import { AVIS } from "@/ecrans/prof-b/avis";
import { BORNES, INDICE_MAX, MODELES_STUDIO, TITRE_MAX } from "@/jeux/contenu/modeles";
import { fautes } from "@/jeux/contenu/studio";
import { route } from "@/routes";
import { definirAction, versPage, type QuiAdulte } from "@/server/acces/cadre";
import { deconnecter, fermerAutres } from "@/server/acces/appareils";
import { t, uuidV7, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { ecrireMessage, estMembre, marquerLus, prevenir, signalerFil, TEXTE_MAX } from "@/server/messages";
import { ecrireAClasse as ecrireMotClasse } from "@/server/messages/classe";
import { enseigne, mesClasses, suitEleve } from "@/server/prof-a/commun";
import { chercherJeux, monJeu, partager } from "@/server/prof-b/biblio";
import { confirmerChangement, demanderChangement, garderAvis, prevenirAncienne } from "@/server/prof-b/compte";
import { exporter } from "@/server/prof-b/exports";
import { jeuLisible, lireFicheJeu } from "@/server/prof-b/fiches";
import { parentsDe } from "@/server/prof-b/messagerie";
import { garderUneCase, retirerCase } from "@/server/prof-b/plan";
import { chercher } from "@/server/prof-b/recherche";
import { donner, leconLisible, maLecon, modifier } from "@/server/prof-b/ressource";
import { garder } from "@/server/prof-b/studio";

// Actions du lot « Enseignant : bibliothèque, planification, messages, compte ».

const acces = { genre: "adulte", espace: "enseignant" } as const;
const uuid = z.uuid();
const ouVide = z.union([uuid, z.literal("")]).nullish().transform((v) => v || null);
const caseCochee = z.enum(["oui", "on"]).optional().transform(Boolean);
/** Une ligne de texte simple : ni balise, ni caractère de contrôle. */
const ligne = (max: number, min = 1) => z.string().trim().min(min).max(max).regex(/^[^<>\p{Cc}]*$/u);
const surClasse = { champ: "classe", droit: enseigne };
const parRecherche = { action: "recherche", cles: ({ qui }: { qui: QuiAdulte }) => ({ session: qui.sessionId }) } as const;
const sensible = { action: "compte.sensible", cles: ({ qui }: { qui: QuiAdulte }) => ({ compte: qui.userId }) } as const;

// ---------------------------------------------------------------- Bibliothèque et recherche

export const chercherBiblio = definirAction({
  nom: "prof.chercherBiblio",
  acces,
  limite: parRecherche,
  entree: z.object({ mots: z.string().max(60), annee: z.enum(["", "1", "2", "3", "4", "5", "6"]), matiere: z.enum(["", ...MATIERES]), depuis: z.number().int().min(0).max(5000) }),
  operation: ({ tx, entree }) => chercherJeux(tx, entree),
});

/** Part à la relecture, jamais en ligne : la base refuse tout autre état à un enseignant. */
export const partagerJeu = definirAction({
  nom: "prof.partagerJeu",
  acces,
  ligne: { champ: "jeu", droit: monJeu },
  entree: z.object({ jeu: uuid, but: ligne(400, 5), droit: z.enum(["oui", "on"]), sansEleve: z.enum(["oui", "on"]), signature: z.enum(["nom", "anonyme"]) }),
  operation: async ({ tx, qui, entree }) => ((await partager(tx, qui, entree)) === "deja" ? { etat: "deja" as const } : versPage(`${route("PrfBiblio")}?partage=ok`)),
  journal: ({ entree }) => ({ action: "jeu.partage", cible: { genre: "jeu", id: entree.jeu } }),
});

/** Les mots cherchés passent dans le corps de la demande, jamais dans l'adresse : ce peut être un prénom. */
export const chercherPartout = definirAction({
  nom: "prof.chercherPartout",
  acces,
  limite: parRecherche,
  entree: z.object({ mots: z.string().trim().min(2).max(80) }),
  operation: async ({ tx, qui, entree }) => chercher(tx, qui, await mesClasses(tx, qui), entree.mots),
});

// ---------------------------------------------------------------- Papier et fichiers

export const exporterJeu = definirAction({
  nom: "prof.exporterJeu",
  acces,
  ligne: { champ: "jeu", droit: jeuLisible },
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  entree: z.object({ jeu: uuid, format: z.enum(FORMATS), corrige: caseCochee, gros: caseCochee, niveaux: caseCochee }),
  operation: async ({ tx, qui, entree: { jeu, format, ...options } }) => {
    const r = await exporter(tx, qui, { jeu, format, options });
    return r.etat === "pret" ? versPage(route("PrfExportOk", { id: r.id })) : r;
  },
});

/** Le contenu d'un jeu, pour l'imprimer tout de suite. */
export const lireFiche = definirAction({
  nom: "prof.lireFiche",
  acces,
  ligne: { champ: "jeu", droit: jeuLisible },
  entree: z.object({ jeu: uuid }),
  operation: ({ tx, entree }) => lireFicheJeu(tx, entree.jeu),
});

// ---------------------------------------------------------------- Planification

export const garderCase = definirAction({
  nom: "prof.garderCase",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid, case: ouVide, titre: ligne(120), genre: z.enum(GENRES_PLAN), jour: z.iso.date().refine((j) => Math.abs(Date.parse(j) - maintenant().getTime()) < 400 * 86_400_000) }),
  operation: ({ tx, entree }) => garderUneCase(tx, entree),
});
export const supprimerCase = definirAction({
  nom: "prof.supprimerCase",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid, case: uuid }),
  operation: async ({ tx, entree }) => {
    await retirerCase(tx, entree.classe, entree.case);
    return { etat: "supprime" as const };
  },
});

// ---------------------------------------------------------------- Studio

const MOT_MAX = Math.max(...Object.values(BORNES).map((b) => b.mot));
const LIGNES_MAX = Math.max(...Object.values(BORNES).map((b) => b.max));
export const garderJeu = definirAction({
  nom: "prof.garderJeu",
  acces,
  entree: z
    .object({
      modele: z.enum(MODELES_STUDIO),
      titre: ligne(TITRE_MAX),
      matiere: z.enum(MATIERES),
      classe: ouVide,
      jeu: ouVide,
      lignes: z
        .string()
        .max(20_000)
        .transform((v, ctx): unknown => {
          try {
            return JSON.parse(v) as unknown;
          } catch {
            ctx.addIssue({ code: "custom", message: "liste" });
            return z.NEVER;
          }
        })
        .pipe(z.array(z.object({ mot: ligne(MOT_MAX), indice: ligne(INDICE_MAX, 0) })).max(LIGNES_MAX)),
    })
    // Les mêmes règles qu'à l'écran, refaites ici : le navigateur n'est jamais cru.
    .superRefine((d, ctx) => {
      if (fautes(d.modele, d.lignes).length) ctx.addIssue({ code: "custom", path: ["lignes"], message: "fautes" });
    }),
  operation: async ({ tx, qui, entree }) => {
    const classe = entree.classe && (await enseigne(tx, entree.classe, qui)) ? entree.classe : null;
    const [c] = classe ? await tx.select({ annee: t.classes.grade }).from(t.classes).where(eq(t.classes.id, classe)) : [];
    const jeu = await garder(tx, qui, { ...entree, annee: c?.annee ?? null });
    return classe ? versPage(`${route("PrfDefi")}?jeu=${jeu}&classe=${classe}`) : { jeu, titre: entree.titre };
  },
});

// ---------------------------------------------------------------- Fiches de leçon

const texteFiche = z.string().trim().min(1).max(600).regex(/^[^<>\p{Cc}]+$/u);
export const modifierLecon = definirAction({
  nom: "prof.modifierLecon",
  acces,
  ligne: { champ: "lecon", droit: maLecon },
  entree: z.discriminatedUnion("quoi", [
    z.object({ lecon: uuid, quoi: z.literal("titre"), texte: texteFiche.max(160) }),
    z.object({ lecon: uuid, quoi: z.literal("phrase"), texte: texteFiche, page: z.number().int().min(0).max(50), rang: z.number().int().min(0).max(100) }),
  ]),
  operation: async ({ tx, qui, entree }) => {
    if (!(await modifier(tx, qui, entree.lecon, entree))) throw new Error("Phrase introuvable");
    return null;
  },
});
export const donnerLecon = definirAction({
  nom: "prof.donnerLecon",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid, lecon: uuid }),
  operation: async ({ tx, qui, entree }) => {
    if (!(await leconLisible(tx, entree.lecon))) throw new Error("Leçon introuvable");
    await donner(tx, qui, entree.lecon, entree.classe);
    const [c] = await tx.select({ nom: t.classes.name }).from(t.classes).where(eq(t.classes.id, entree.classe));
    return { classe: c?.nom ?? "" };
  },
});

// ---------------------------------------------------------------- Messages

const texteLong = (max: number, min = 1) => z.string().transform((v) => v.replace(/\r\n?/g, "\n").replace(/[^\P{C}\n]/gu, "").trim()).pipe(z.string().min(min).max(max));
const surFil = { champ: "fil", droit: (tx: Tx, id: string, qui: QuiAdulte) => estMembre(tx, id, "enseignant", qui.userId) };

export const ecrireAuParent = definirAction({
  nom: "prof.ecrireAuParent",
  acces,
  ligne: { champ: "eleve", droit: suitEleve },
  limite: { action: "ecriture", cles: ({ qui }) => ({ session: `message:${qui.sessionId}` }) },
  entree: z.object({ eleve: uuid, classe: uuid, parent: uuid, texte: texteLong(TEXTE_MAX) }),
  operation: async ({ tx, qui, entree: e, ensuite }) => {
    const r = await ecrireMessage(tx, { classe: e.classe, enseignant: qui.userId, parent: e.parent, eleve: e.eleve }, "enseignant", qui.userId, e.texte);
    if (r.etat === "impossible") return r;
    if (r.prevenir) ensuite(() => prevenir(e.parent, "enseignant", uuidV7()));
    return { etat: "envoye" as const };
  },
});

/** Un mot à tous les parents d'une classe. Chacun le lit dans sa propre conversation. */
export const ecrireAClasse = definirAction({
  nom: "prof.ecrireAClasse",
  acces,
  ligne: surClasse,
  limite: sensible,
  entree: z.object({ classe: uuid, texte: texteLong(TEXTE_MAX) }),
  operation: async ({ tx, qui, entree, ensuite }) => {
    const parents = await parentsDe(tx, qui, entree.classe);
    if (!parents.length) return { etat: "impossible" as const };
    const { prevenir: avertir } = await ecrireMotClasse(tx, entree.classe, qui.userId, entree.texte);
    if (avertir)
      ensuite(async () => {
        for (const p of parents) await prevenir(p, "enseignant", uuidV7());
      });
    return { etat: "envoye" as const };
  },
  journal: ({ entree }, r) => (r.etat === "envoye" ? { action: "classe.mot_aux_parents", cible: { genre: "classe", id: entree.classe } } : null),
});

export const lireFilParent = definirAction({
  nom: "prof.lireFilParent",
  acces,
  ligne: surFil,
  entree: z.object({ fil: uuid }),
  operation: async ({ tx, qui, entree }) => {
    await marquerLus(tx, entree.fil, qui.userId);
    return { etat: "lu" as const };
  },
});

export const signalerParent = definirAction({
  nom: "prof.signalerParent",
  acces,
  ligne: surFil,
  limite: sensible,
  entree: z.object({ fil: uuid, raison: texteLong(1000, 3) }),
  operation: async ({ tx, qui, entree }) => ({ etat: await signalerFil(tx, entree.fil, qui.userId, entree.raison) }),
  journal: ({ entree }, r) => (r.etat === "signale" ? { action: "fil_signale", cible: { genre: "fil", id: entree.fil } } : null),
});

// ---------------------------------------------------------------- Compte

export const modifierProfil = definirAction({
  nom: "prof.modifierProfil",
  acces,
  limite: sensible,
  entree: z.object({ nom: ligne(60, 2), courriel: z.string().trim().min(3).max(254), langue: z.enum(["fr-CA", "en-CA"]) }),
  operation: async ({ tx, qui, entree, ensuite }) => {
    const courriel = entree.courriel.toLowerCase();
    const demande = courriel === qui.courriel ? null : await demanderChangement(qui, courriel);
    if (demande?.etat === "refus") return demande;
    await tx.update(t.users).set({ displayName: entree.nom, locale: entree.langue, updatedAt: new Date() }).where(eq(t.users.id, qui.userId));
    if (!demande) return { etat: "enregistre" as const, langue: entree.langue };
    ensuite(demande.finir);
    return { etat: "confirmer" as const, adresse: demande.adresse };
  },
  // L'adresse n'est pas dans le journal : seulement le fait.
  journal: (_, r) => (r.etat === "confirmer" ? { action: "compte.courriel_demande" } : null),
});

export const confirmerCourriel = definirAction({
  nom: "prof.confirmerCourriel",
  acces,
  limite: sensible,
  entree: z.object({ jeton: z.string().max(200) }),
  operation: async ({ tx, qui, entree, ensuite }) => {
    const r = await confirmerChangement(tx, qui, entree.jeton);
    if (r.etat === "fait") ensuite(prevenirAncienne(qui.courriel));
    return r;
  },
  journal: (_, r) => (r.etat === "fait" ? { action: "compte.courriel_change" } : null),
});

export const modifierAvis = definirAction({
  nom: "prof.modifierAvis",
  acces,
  entree: z.object({ avis: z.enum(AVIS), actif: z.boolean() }),
  operation: async ({ tx, qui, entree }) => {
    await garderAvis(tx, qui, entree.avis, entree.actif);
    return null;
  },
});

export const quitterPartout = definirAction({
  nom: "prof.quitterPartout",
  acces,
  limite: sensible,
  entree: z.object({}),
  operation: async ({ tx, qui, visite }) => {
    await fermerAutres(tx, qui);
    await deconnecter(visite);
    return versPage(route("Accueil"));
  },
  journal: () => ({ action: "partout_deconnecte" }),
});
