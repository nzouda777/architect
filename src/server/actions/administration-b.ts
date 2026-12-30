"use server";

import { z } from "zod";
import { MESSAGE_MAX, PUBLICS } from "@/ecrans/admin/AdmAnnonces/publics";
import { LETTRES, NOMBRES } from "@/ecrans/admin/AdmModele/reglages";
import { AVIS, COMMENTAIRE_MAX, DECISIONS } from "@/ecrans/admin/AdmRelecture/avis";
import { ANNEES_TOURNOI, NOM_MAX } from "@/ecrans/admin/AdmTournoi/annees";
import { ROLES_PAR_GESTE } from "@/ecrans/admin/roles";
import { lireDate } from "@/i18n/dates-prof";
import { route } from "@/routes";
import { definirAction, versPage } from "@/server/acces/cadre";
import { adressePage, ecrire } from "@/server/acces/courriels";
import { programmerAnnonce, retirerAnnonce } from "@/server/admin/annonces";
import { existe } from "@/server/admin/commun";
import { decider } from "@/server/admin/contenus";
import { basculerModele, reglerVersion, revenirA } from "@/server/admin/modeles";
import { changerDemande, noterEchec, repondre } from "@/server/admin/support";
import { estInscription, HEURE_FINALE, programmerTournoi, trancherScore } from "@/server/admin/tournois";
import { maintenant } from "@/server/horloge";

// Gestes de l'équipe : contenus, modèles de jeu, tournois publics, support, annonces. Les comptes et les écoles sont dans `administration.ts`.

const motif = z.string().trim().min(3, "motif").max(300, "motif");
const sensible = { action: "compte.sensible", cles: ({ qui }: { qui: { userId: string } }) => ({ compte: qui.userId }) } as const;
/** Une date tapée. `heures` : l'heure quand la personne n'écrit que le jour. */
const date = (h: number, min = 0) =>
  z
    .string()
    .max(60)
    .transform((v, ctx) => lireDate(v, maintenant(), { h, min }) ?? (ctx.addIssue({ code: "custom", message: "date" }), z.NEVER));

// ---------------------------------------------------------------- AdmRelecture

const NOMS_DECISION = { publie: "jeu_approuve", correction: "jeu_a_corriger", refuse: "jeu_refuse" } as const;
const GABARITS = { publie: "contenuPublie", correction: "contenuCorrection", refuse: "contenuRefuse" } as const;
export const relireContenu = definirAction({
  nom: "admin.relireContenu",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.relireContenu },
  ligne: { champ: "contenu", droit: existe.contenu },
  entree: z
    .object({
      contenu: z.uuid(),
      decision: z.enum(DECISIONS),
      controles: z.object({ faits: z.boolean(), niveau: z.boolean(), droits: z.boolean(), eleves: z.boolean() }),
      avis: z.record(z.string().regex(/^[1-9]\d{0,2}$/), z.enum(AVIS)),
      commentaire: z.string().trim().max(COMMENTAIRE_MAX, "commentaire"),
      vu: z.iso.datetime().transform((v) => new Date(v)),
    })
    // Un auteur à qui l'on dit non sait toujours pourquoi.
    .refine((d) => d.decision === "publie" || d.commentaire.length >= 3, { path: ["commentaire"], message: "commentaire" }),
  operation: async ({ tx, qui, entree, ensuite }) => {
    const r = await decider(tx, qui, entree);
    if (r.etat !== "fait") return r;
    const { auteur, decision } = r;
    if (auteur) {
      const adresse = adressePage(decision === "publie" ? route("PrfBiblio") : `${route("PrfPartage")}?jeu=${r.jeu}`);
      ensuite(async () => void (await ecrire(GABARITS[decision], auteur.courriel, { titre: r.titre, commentaire: r.texte ?? "", adresse }, `relecture-${r.avis}`)));
    }
    return { etat: "fait" as const, decision, avant: r.avant };
  },
  // Le commentaire peut citer le jeu : il reste avec la relecture, pas au journal.
  journal: ({ entree }, r) => (r.etat === "fait" ? { action: NOMS_DECISION[r.decision], motif: "Relecture", cible: { genre: "contenu", id: entree.contenu }, avant: { etat: r.avant }, apres: { etat: r.decision } } : null),
});

// ---------------------------------------------------------------- AdmModele

const slug = z.string().max(64);
const modele = { champ: "modele", cle: "slug", droit: existe.modele } as const;
const regler = { genre: "equipe", roles: ROLES_PAR_GESTE.reglerModele } as const;

export const reglerModele = definirAction({
  nom: "admin.reglerModele",
  acces: regler,
  ligne: modele,
  entree: z.object({ modele: slug, mode: z.enum(["brouillon", "service"]), lettres: z.enum(LETTRES), mots: z.union(NOMBRES.map((n) => z.literal(n))), diagonales: z.boolean(), indice: z.boolean(), voix: z.boolean() }),
  operation: ({ tx, qui, entree: { modele: m, mode, ...reglages } }) => reglerVersion(tx, qui, m, reglages, mode === "service"),
  journal: ({ entree }, r) => (r.id && r.version ? { action: r.etat === "enService" ? "modele_en_service" : "modele_brouillon", cible: { genre: "modele_version", id: r.id }, avant: { modele: entree.modele, version: r.avant ?? null }, apres: { modele: entree.modele, version: r.version } } : null),
});

export const revenirVersion = definirAction({
  nom: "admin.revenirVersion",
  acces: regler,
  ligne: modele,
  entree: z.object({ modele: slug, version: z.uuid() }),
  operation: ({ tx, entree }) => revenirA(tx, entree.modele, entree.version),
  journal: ({ entree }, r) => (r.etat === "revenue" ? { action: "modele_revenu", cible: { genre: "modele_version", id: r.id }, avant: { modele: entree.modele, version: r.avant }, apres: { modele: entree.modele, version: r.version } } : null),
});

export const basculerModeleJeu = definirAction({
  nom: "admin.basculerModele",
  acces: regler,
  ligne: modele,
  entree: z.object({ modele: slug, vers: z.enum(["actif", "desactive"]), motif }),
  limite: sensible,
  operation: ({ tx, entree }) => basculerModele(tx, entree.modele, entree.vers),
  // La cible du journal est un UUID : la clé d'un modèle est écrite avant et après.
  journal: ({ entree }, r) => (r.etat === "fait" ? { action: entree.vers === "actif" ? "modele_reactive" : "modele_desactive", motif: entree.motif, avant: { modele: entree.modele, etat: entree.vers === "actif" ? "desactive" : "actif" }, apres: { modele: entree.modele, etat: entree.vers } } : null),
});

// ---------------------------------------------------------------- AdmTournoi, AdmScores

const UN_AN = 366 * 86_400_000;
export const creerTournoiPublic = definirAction({
  nom: "admin.creerTournoi",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.creerTournoi },
  entree: z
    .object({ nom: z.string().trim().min(3).max(NOM_MAX), annee: z.enum(ANNEES_TOURNOI).transform(Number), jeu: z.uuid(), debut: date(0), finale: date(HEURE_FINALE), recompense: z.enum(["badge", "bourse"]) })
    .superRefine((d, ctx) => {
      if (d.debut.getTime() < maintenant().getTime() - 86_400_000) ctx.addIssue({ code: "custom", path: ["debut"], message: "passe" });
      if (d.finale <= d.debut || d.finale <= maintenant()) ctx.addIssue({ code: "custom", path: ["finale"], message: "ordre" });
      else if (d.finale.getTime() - d.debut.getTime() > UN_AN) ctx.addIssue({ code: "custom", path: ["finale"], message: "loin" });
    }),
  operation: async ({ tx, qui, entree }) => {
    const r = await programmerTournoi(tx, qui, entree);
    return r.etat === "cree" ? { ...versPage(route("AdminTournois")), id: r.id } : r;
  },
  journal: ({ entree }, r) => (r.id ? { action: "tournoi_cree", cible: { genre: "tournoi", id: r.id }, apres: { annee: entree.annee, recompense: entree.recompense, debut: entree.debut.toISOString(), finale: entree.finale.toISOString() } } : null),
});

export const verifierScore = definirAction({
  nom: "admin.verifierScore",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.verifierScore },
  ligne: { champ: "inscription", droit: estInscription },
  entree: z.object({ inscription: z.uuid(), decision: z.enum(["valide", "refuse"]), vu: z.enum(["ok", "a_verifier", "refuse"]), motif }),
  operation: ({ tx, entree }) => trancherScore(tx, entree),
  journal: ({ entree }, r) => (r.etat === "fait" ? { action: r.decision === "valide" ? "score_valide" : "score_refuse", motif: entree.motif, cible: { genre: "inscription", id: entree.inscription }, avant: { etat: r.avant }, apres: { etat: r.apres } } : null),
});

// ---------------------------------------------------------------- AdmSupport

const support = { genre: "equipe", roles: ROLES_PAR_GESTE.repondreSupport } as const;
const demande = { champ: "demande", droit: existe.demande } as const;

export const repondreSupport = definirAction({
  nom: "admin.repondreSupport",
  acces: support,
  ligne: demande,
  entree: z.object({ demande: z.uuid(), texte: z.string().trim().min(2, "texte").max(5000, "texte") }),
  operation: async ({ tx, qui, entree, ensuite }) => {
    const r = await repondre(tx, qui, entree.demande, entree.texte);
    if (r.etat === "close") return r;
    ensuite(async () => {
      const parti = await ecrire("reponseSupport", r.courriel, { texte: entree.texte, adresse: adressePage(route("Contact")) }, `support-${r.message}`);
      if (!parti) await noterEchec(qui, entree.demande);
    });
    return { etat: "repondu" as const, avant: r.avant };
  },
  // Ni l'adresse ni le texte : seulement qu'une réponse est partie.
  journal: ({ entree }, r) => (r.etat === "repondu" ? { action: "demande_repondue", cible: { genre: "demande", id: entree.demande }, avant: { etat: r.avant }, apres: { etat: "en_cours" } } : null),
});

export const changerEtatDemande = definirAction({
  nom: "admin.changerDemande",
  acces: support,
  ligne: demande,
  entree: z.object({ demande: z.uuid(), vers: z.enum(["clos", "en_cours"]) }),
  operation: ({ tx, entree }) => changerDemande(tx, entree.demande, entree.vers),
  journal: ({ entree }, r) => (r.etat === "fait" ? { action: entree.vers === "clos" ? "demande_close" : "demande_rouverte", cible: { genre: "demande", id: entree.demande }, apres: { etat: entree.vers } } : null),
});

// ---------------------------------------------------------------- AdmAnnonces

const annoncer = { genre: "equipe", roles: ROLES_PAR_GESTE.programmerAnnonce } as const;

export const publierAnnonce = definirAction({
  nom: "admin.programmerAnnonce",
  acces: annoncer,
  entree: z
    .object({ message: z.string().trim().min(3).max(MESSAGE_MAX), publics: z.array(z.enum(PUBLICS)).min(1).max(PUBLICS.length).transform((l) => PUBLICS.filter((p) => l.includes(p))), commerciale: z.boolean(), du: date(0), au: date(23, 59) })
    .superRefine((d, ctx) => {
      if (d.au <= d.du || d.au <= maintenant()) ctx.addIssue({ code: "custom", path: ["au"], message: "ordre" });
    }),
  operation: ({ tx, qui, entree }) => programmerAnnonce(tx, qui, entree),
  journal: ({ entree }, r) => (r.etat === "programmee" ? { action: "annonce_programmee", cible: { genre: "annonce", id: r.id }, apres: { publics: entree.publics, commerciale: entree.commerciale, du: entree.du.toISOString(), au: entree.au.toISOString() } } : null),
});

export const retirerAnnonceProgrammee = definirAction({
  nom: "admin.retirerAnnonce",
  acces: annoncer,
  ligne: { champ: "annonce", droit: existe.annonce },
  entree: z.object({ annonce: z.uuid() }),
  operation: ({ tx, entree }) => retirerAnnonce(tx, entree.annonce),
  journal: ({ entree }, r) => (r.etat === "retiree" ? { action: "annonce_retiree", cible: { genre: "annonce", id: entree.annonce }, avant: { etat: "programmee" }, apres: { etat: "retiree" } } : null),
});
