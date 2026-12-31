"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { AVIS, ESTIMATIONS } from "@/ecrans/prof-a/contrats";
import { aToronto, jourIso, lireDate } from "@/i18n/dates-prof";
import { route } from "@/routes";
import { definirAction, versPage } from "@/server/acces/cadre";
import { bienvenir } from "@/server/courrier/bienvenue";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { garderBlocs } from "@/server/prof-a/accueil";
import { ajouterClasse, grouper, nouveauCode } from "@/server/prof-a/classes";
import { enseigne, mesClasses, monDefi, monTravail, suitEleve, type Qui } from "@/server/prof-a/commun";
import { repondre } from "@/server/prof-a/correction";
import { donner, donnerAdapte as adapter, modifier, relancerDefi as rappelerDefi, restaurer, supprimer } from "@/server/prof-a/defis";
import { ajouter, demander, ELEVES_MAX, feuilles, neuves, relancer, verifier } from "@/server/prof-a/eleves";
import { noter } from "@/server/prof-a/suivi";
import { compter, partieOuverte } from "@/server/prof-a/tableau";
import { FichierRefuse, lireFichier, lireListe, lireTableau, TAILLE_MAX } from "@/server/prof-a/liste";
import { creerTournoi } from "@/server/prof-a/tournoi";
import { estArrete } from "@/server/securite/drapeaux";

// Actions du groupe « Enseignant : classes, défis, suivi ». Chacune passe par `definirAction` : voir docs/acces.md.

const acces = { genre: "adulte", espace: "enseignant" } as const;
const surClasse = { champ: "classe", droit: enseigne };
const surEleve = { champ: "eleve", droit: suitEleve };
const surDefi = { champ: "defi", droit: (tx: Tx, id: string, qui: Qui) => monDefi(tx, id, qui) };

const uuid = z.uuid();
const ouVide = z.union([uuid, z.literal("")]).nullish().transform((v) => v || null);
const oui = z.enum(["oui", "non"]).transform((v) => v === "oui");
const notion = z.string().regex(/^[a-z0-9_-]{2,60}$/);
/** Une liste envoyée par un champ caché. */
const liste = <S extends z.ZodType>(forme: S, max: number) =>
  z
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
    .pipe(z.array(forme).max(max));

const laClasse = async (tx: Tx, id: string) => (await tx.select({ id: t.classes.id, nom: t.classes.name, annee: t.classes.grade, ecole: t.classes.schoolId }).from(t.classes).where(eq(t.classes.id, id)))[0]!;

// ---------------------------------------------------------------- Accueil et classes

export const organiserAccueil = definirAction({
  nom: "prof.organiserAccueil",
  acces,
  entree: z.object({ aVoir: oui, defis: oui, classes: oui, planification: oui, nouveautes: oui }),
  operation: async ({ tx, qui, entree }) => {
    await garderBlocs(tx, qui, entree);
    return versPage(route("PrfAccueil"));
  },
});

export const creerClasse = definirAction({
  nom: "prof.creerClasse",
  acces,
  entree: z.object({
    nom: z.string().trim().min(1).max(60).regex(/^[^<>\p{Cc}]+$/u),
    annee: z.enum(["1", "2", "3", "4", "5", "6", "mixte"]).transform((v) => (v === "mixte" ? null : Number(v))),
    francais: oui,
    mathematique: oui,
    sciences: oui,
    univers_social: oui,
    programme: z.enum(["QC", "ON", "NB", "autre"]),
  }),
  operation: async ({ tx, qui, entree, ensuite }) => {
    const { nom, annee, programme, ...matieres } = entree;
    const r = await ajouterClasse(tx, qui, { nom, annee, programme, matieres: Object.entries(matieres).flatMap(([m, actif]) => (actif ? [m] : [])) });
    if (r.etat === "limite") return r;
    ensuite(() => bienvenir(qui.userId, r.id));
    return versPage(route("PrfEleves", { id: r.id }));
  },
});

/** Le nouveau code ferme l'ancien : les cartes gardent leur propre jeton, seul le code écrit change. */
export const creerCode = definirAction({
  nom: "prof.creerCode",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid }),
  operation: async ({ tx, entree }) => {
    await nouveauCode(tx, entree.classe);
    return versPage(route("Classe", { id: entree.classe }));
  },
  journal: ({ entree }) => ({ action: "classe.code", cible: { genre: "classe", id: entree.classe } }),
});

export const creerGroupe = definirAction({
  nom: "prof.creerGroupe",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid, notion }),
  operation: async ({ tx, entree }) => (await grouper(tx, entree.classe, entree.notion)) ?? { groupe: "", eleves: 0 },
});

// ---------------------------------------------------------------- Élèves

const eleveSaisi = z.object({ prenom: z.string().trim().min(1).max(40), initiale: z.string().trim().max(4), annee: z.number().int().min(1).max(6).nullable() });

/** Lit la liste ou le fichier et montre chaque ligne. Rien n'est écrit, le fichier n'est jamais gardé. */
export const lireEleves = definirAction({
  nom: "prof.lireEleves",
  acces,
  ligne: surClasse,
  entree: z.object({
    classe: uuid,
    methode: z.enum(["liste", "fichier"]),
    texte: z.string().max(6000).optional(),
    fichier: z.instanceof(File).optional(),
    annee: z.union([z.enum(["1", "2", "3", "4", "5", "6"]).transform(Number), z.literal("").transform(() => null)]).nullish().transform((v) => v ?? null),
  }).superRefine((e, ctx) => {
    if (e.methode === "liste" && !e.texte?.trim()) ctx.addIssue({ code: "custom", path: ["texte"], message: "vide" });
  }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, entree }) => {
    const classe = await laClasse(tx, entree.classe);
    try {
      let lus;
      if (entree.methode === "liste") lus = lireListe(entree.texte ?? "");
      else {
        const f = entree.fichier;
        if (!f?.size) throw new FichierRefuse("vide");
        // La taille d'abord : un gros fichier n'est pas copié en mémoire une seconde fois.
        if (f.size > TAILLE_MAX) throw new FichierRefuse("taille");
        lus = lireTableau(lireFichier(Buffer.from(await f.arrayBuffer())));
      }
      return { etat: "lue" as const, lignes: await verifier(tx, classe.id, lus, classe.annee ?? entree.annee) };
    } catch (e) {
      if (e instanceof FichierRefuse) return { etat: "refus" as const, raison: e.raison };
      throw e;
    }
  },
});

export const ajouterEleves = definirAction({
  nom: "prof.ajouterEleves",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid, eleves: liste(eleveSaisi, ELEVES_MAX) }),
  operation: async ({ tx, qui, entree }) => {
    const n = await ajouter(tx, qui, await laClasse(tx, entree.classe), entree.eleves);
    return versPage(n ? route("PrfCartes", { id: entree.classe }) : route("PrfEleves", { id: entree.classe }));
  },
  journal: ({ entree }) => ({ action: "eleve.ajouter", cible: { genre: "classe", id: entree.classe }, apres: { nombre: entree.eleves.length } }),
});

export const demanderAccord = definirAction({
  nom: "prof.demanderAccord",
  acces,
  ligne: surEleve,
  entree: z.object({ classe: uuid, eleve: uuid, courriel: z.string().trim().min(3).max(320) }),
  limite: { interne: "accord.demande" },
  operation: async ({ tx, qui, entree, ensuite }) => ((await enseigne(tx, entree.classe, qui)) ? demander(tx, qui, entree.classe, entree.eleve, entree.courriel, ensuite) : { etat: "deja" as const }),
  journal: ({ entree }, r) => (r.etat === "envoyee" ? { action: "accord.demander", cible: { genre: "eleve", id: entree.eleve } } : null),
});

export const relancerParents = definirAction({
  nom: "prof.relancerParents",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid }),
  limite: { interne: "accord.demande" },
  operation: ({ tx, qui, entree, ensuite }) => relancer(tx, qui, entree.classe, ensuite),
  journal: ({ entree }, r) => ({ action: "accord.relancer", cible: { genre: "classe", id: entree.classe }, apres: { envoyes: r.envoyes } }),
});

export const imprimerDemandes = definirAction({
  nom: "prof.imprimerDemandes",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree }) => ({ feuilles: await feuilles(tx, qui, entree.classe) }),
  journal: ({ entree }, r) => ({ action: "accord.imprimer", cible: { genre: "classe", id: entree.classe }, apres: { nombre: r.feuilles.length } }),
});

/** Les codes ne sortent qu'ici, une fois. `remplacer` : l'écran a prévenu que les anciennes cartes ne marcheront plus. */
export const imprimerCartes = definirAction({
  nom: "prof.imprimerCartes",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid, eleve: uuid.optional(), remplacer: oui }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, entree }) => ({ cartes: await neuves(tx, entree.classe, entree.eleve) }),
  journal: ({ entree }, r) => ({ action: "carte.imprimer", cible: { genre: entree.eleve ? "eleve" : "classe", id: entree.eleve ?? entree.classe }, apres: { nombre: r.cartes.length } }),
});

export const noterEleve = definirAction({
  nom: "prof.noterEleve",
  acces,
  ligne: surEleve,
  entree: z.object({ eleve: uuid, note: z.string().trim().max(2000) }),
  operation: async ({ tx, qui, entree }) => {
    await noter(tx, qui, entree.eleve, entree.note);
    return { etat: "gardee" as const };
  },
});

// ---------------------------------------------------------------- Défis

/** Un geste depuis Classe ou Suivi : un vrai défi, tout de suite, sur la notion qui bloque. */
export const donnerAdapte = definirAction({
  nom: "prof.donnerAdapte",
  acces,
  ligne: surClasse,
  entree: z.object({ classe: uuid, notion, eleve: uuid.optional() }),
  operation: async ({ tx, qui, entree }) => adapter(tx, qui, await laClasse(tx, entree.classe), entree.notion, entree.eleve ?? null, maintenant()),
});

const dateOuVide = (erreur: string, h: number) =>
  z.string().max(60, erreur).transform((v, ctx) => {
    if (!v.trim()) return null;
    const d = lireDate(v, maintenant(), { h });
    if (d) return d;
    ctx.addIssue({ code: "custom", message: erreur });
    return z.NEVER;
  });
const dateTapee = (erreur: string, h: number) =>
  dateOuVide(erreur, h).transform((d, ctx) => {
    if (d) return d;
    ctx.addIssue({ code: "custom", message: erreur });
    return z.NEVER;
  });

/** Donne un défi, ou enregistre celui qu'on modifie. */
export const donnerDefi = definirAction({
  nom: "prof.donnerDefi",
  acces,
  ligne: surClasse,
  entree: z
    .object({
      classe: uuid,
      defi: uuid.optional(),
      jeu: z.uuid("erreurJeu"),
      pour: z.enum(["classe", "groupe", "eleves"]),
      groupe: ouVide,
      eleves: liste(uuid, 200),
      ouvre: dateTapee("erreurOuvre", 8),
      rendre: dateOuVide("erreurRendre", 16),
      troisEssais: oui,
      lecon: ouVide,
      rappel: oui,
    })
    .superRefine((e, ctx) => {
      const quand = maintenant();
      if (!e.defi && e.ouvre < aToronto(jourIso(quand), 0)) ctx.addIssue({ code: "custom", path: ["ouvre"], message: "erreurPasse" });
      if (e.rendre && e.rendre <= quand) ctx.addIssue({ code: "custom", path: ["rendre"], message: "erreurPasse" });
      else if (e.rendre && e.rendre <= e.ouvre) ctx.addIssue({ code: "custom", path: ["rendre"], message: "erreurOrdre" });
    }),
  operation: async ({ tx, qui, entree }) => {
    const { defi, ...v } = entree;
    if (defi && !(await monDefi(tx, defi, qui))) return { etat: "faux" as const, champs: { jeu: "erreurJeu" } as Record<string, string> };
    const r = defi ? await modifier(tx, qui, defi, v, maintenant()) : await donner(tx, qui, v, maintenant());
    return r.etat === "faux" ? r : versPage(route("PrfDefiOk", { id: r.id }));
  },
});

export const supprimerDefi = definirAction({
  nom: "prof.supprimerDefi",
  acces,
  ligne: surDefi,
  entree: z.object({ defi: uuid }),
  operation: async ({ tx, entree }) => {
    await supprimer(tx, entree.defi);
    return versPage(`${route("PrfDefis")}?supprime=${entree.defi}`);
  },
  journal: ({ entree }) => ({ action: "defi.supprimer", cible: { genre: "defi", id: entree.defi } }),
});

export const restaurerDefi = definirAction({
  nom: "prof.restaurerDefi",
  acces,
  ligne: { champ: "defi", droit: (tx, id, qui) => monDefi(tx, id, qui, true) },
  entree: z.object({ defi: uuid }),
  operation: async ({ tx, entree }) => ({ remis: await restaurer(tx, entree.defi) }),
});

export const relancerDefi = definirAction({
  nom: "prof.relancerDefi",
  acces,
  ligne: surDefi,
  entree: z.object({ defi: uuid }),
  operation: ({ tx, entree }) => rappelerDefi(tx, entree.defi, maintenant()),
});

export const compterAuTableau = definirAction({
  nom: "prof.compterAuTableau",
  acces,
  ligne: { champ: "partie", droit: partieOuverte },
  entree: z.object({ partie: uuid, question: z.number().int().min(0).max(200), estimation: z.union([z.enum(ESTIMATIONS), z.literal("").transform(() => null)]), terminer: z.boolean() }),
  operation: ({ tx, qui, entree: { partie, ...c } }) => compter(tx, qui, partie, c),
});

const unAvis = z.union([z.enum(AVIS), z.literal("").transform(() => null)]);
/** Le mot vient de l'enseignant. L'avis de l'IA n'est pas un champ : il ne peut pas partir. */
export const corrigerTravail = definirAction({
  nom: "prof.corrigerTravail",
  acces,
  ligne: { champ: "travail", droit: monTravail },
  entree: z.object({ travail: uuid, idees: unAvis, phrases: unAvis, mot: z.string().trim().min(1).max(1000), geste: z.enum(["envoyer", "nouvelle_version"]) }).superRefine((e, ctx) => {
    if (e.geste === "nouvelle_version") return;
    for (const c of ["idees", "phrases"] as const) if (!e[c]) ctx.addIssue({ code: "custom", path: [c], message: "avis" });
  }),
  operation: async ({ tx, qui, entree }) => {
    const r = await repondre(tx, qui, entree.travail, { idees: entree.idees, phrases: entree.phrases, mot: entree.mot, reprendre: entree.geste === "nouvelle_version" });
    // Sans travail suivant, celui-ci se relit avec sa réponse et « Tous les travaux sont lus ».
    return versPage(route("PrfCorrection", { id: r.suivant ?? entree.travail }));
  },
});

export const lancerTournoi = definirAction({
  nom: "prof.lancerTournoi",
  acces,
  ligne: surClasse,
  entree: z
    .object({ classe: uuid, jeu: uuid, debut: dateTapee("erreurDebut", 8), fin: dateTapee("erreurFin", 16), affichage: z.enum(["trois_premiers", "equipes", "aucun"]) })
    .superRefine((e, ctx) => {
      const quand = maintenant();
      if (e.debut < aToronto(jourIso(quand), 0)) ctx.addIssue({ code: "custom", path: ["debut"], message: "erreurPasse" });
      if (e.fin <= quand) ctx.addIssue({ code: "custom", path: ["fin"], message: "erreurPasse" });
      else if (e.fin <= e.debut || e.fin.getTime() - e.debut.getTime() > 31 * 86_400_000) ctx.addIssue({ code: "custom", path: ["fin"], message: "erreurFin" });
    }),
  operation: async ({ tx, qui, entree }) => {
    if (await estArrete("tournois")) return { etat: "arrete" as const };
    const classe = (await mesClasses(tx, qui)).find((c) => c.id === entree.classe);
    if (!classe) return { etat: "personne" as const };
    const r = await creerTournoi(tx, qui, classe, entree, maintenant());
    return r.etat === "cree" ? versPage(route("PrfDefis")) : r;
  },
  journal: ({ entree }) => ({ action: "tournoi.classe", cible: { genre: "classe", id: entree.classe } }),
});
