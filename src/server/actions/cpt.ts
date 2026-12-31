"use server";

import { z } from "zod";
import { sql } from "drizzle-orm";
import { definirAction, versPage } from "@/server/acces/cadre";
import { ajouterEnfant, changerAccord, donnerAccord, ouvrirDemande, ouvrirEspaceFamille, refuserAccord, rouvrirAccord } from "@/server/acces/accords";
import { deconnecter, fermerAutres, fermerSession } from "@/server/acces/appareils";
import { confirmerChangement, demanderChangement, prevenirAncienne } from "@/server/acces/changer-courriel";
import { ACCUEILS, cheminInterne, CHEMINS, espaceDuChemin } from "@/server/acces/chemins";
import { preparerApplication, verifierCode } from "@/server/acces/double";
import { choisirEleve, deconnecterEleve, IMAGES, lireCarte, nettoyerCode, ouvrirAppareilFamille, ouvrirClasse, toucherImage } from "@/server/acces/eleves";
import { commencerFournisseur } from "@/server/acces/fournisseurs";
import { accepterInvitation, ouvrirInvitation } from "@/server/acces/invitations";
import { ajouterEspaces, demanderLien, lireTemoinRefus, examinerLien, ouvrirLien, renvoyerLien, type LienOuvert, type ResultatDemande } from "@/server/acces/liens";
import { aMotDePasse, choisirMotDePasse, commencerParMotDePasse, confirmerParMotDePasse, finirParCode } from "@/server/acces/motdepasse";
import { MOT_MAX, MOT_MIN } from "@/server/acces/motdepasse-regles";
import { CHAMP_PIEGE } from "@/server/securite/robots";
import { journaliser } from "@/server/securite/journal";
import { limiter } from "@/server/securite/limiter";
import type { Adulte } from "@/server/acces/identite";
import type { Visite } from "@/server/acces/visite";

// Actions du groupe « Comptes et connexion ». Chacune passe par `definirAction` : voir docs/acces.md.

const vide = z.object({});
const espace = z.enum(["enseignant", "famille", "ecole"]);
const suite = z.string().max(200).nullish().transform((v) => v ?? null);
const nom = z.string().trim().min(2).max(120).regex(/^[^<>@\p{Cc}]+$/u);
const jeton = z.string().max(200);
const publique = (raison: string) => ({ genre: "public", raison }) as const;

type Ensuite = (f: () => Promise<void>) => void;

/** Un robot voit la même page qu'une personne. L'essai est noté. */
async function pieger(v: Visite, champ: string | undefined, e: "enseignant" | "famille" | "ecole" | "admin" | "public") {
  if (!champ) return false;
  await journaliser({ raison: "robot", espace: e, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
  return true;
}

const suiteDemande = (r: ResultatDemande | { etat: "oublie" }, ensuite: Ensuite) => {
  switch (r.etat) {
    case "envoye":
      ensuite(r.finir);
      return versPage(CHEMINS.lienEnvoye);
    case "refuse":
      return r.raison === "invalide" ? { etat: "invalide" as const } : versPage(CHEMINS.inscription);
    case "bloque":
      return versPage(CHEMINS.pause);
    case "oublie":
      return versPage(CHEMINS.connexion);
    case "arrete":
      return { etat: "arrete" as const };
    case "sans_courriel":
      return { etat: "sans_courriel" as const };
  }
};

export const demanderConnexion = definirAction({
  nom: "cpt.demanderConnexion",
  entretien: "L'équipe demande son lien ici",
  acces: publique("Porte d'entrée des adultes"),
  entree: z.object({ courriel: z.string().max(320), espace, suite, [CHAMP_PIEGE]: z.string().optional() }),
  limite: { interne: "lien.demande" },
  operation: async ({ entree, visite, ensuite }) => {
    if (await pieger(visite, entree[CHAMP_PIEGE], entree.espace)) return versPage(CHEMINS.lienEnvoye);
    return suiteDemande(await demanderLien(visite, { courriel: entree.courriel, voulu: entree.espace, suite: entree.suite }), ensuite);
  },
});

/** Courriel et mot de passe : la première preuve. */
export const entrerParMotDePasse = definirAction({
  nom: "cpt.entrerParMotDePasse",
  entretien: "L'équipe entre ; les autres apprennent la pause",
  acces: publique("Porte d'entrée des adultes"),
  entree: z.object({ courriel: z.string().max(320), motDePasse: z.string().max(MOT_MAX), espace: z.enum([...espace.options, "admin"]), suite, [CHAMP_PIEGE]: z.string().optional() }),
  limite: { interne: "motdepasse.essai" },
  operation: async ({ entree, visite, ensuite }) => {
    if (await pieger(visite, entree[CHAMP_PIEGE], entree.espace)) return { etat: "mot_faux" as const };
    const equipe = entree.espace === "admin";
    const r = await commencerParMotDePasse(visite, { courriel: entree.courriel, mot: entree.motDePasse, voulu: entree.espace === "admin" ? null : entree.espace, suite: entree.suite, equipe });
    if (r.etat === "bloque") return versPage(CHEMINS.pause);
    if (r.etat === "sans_courriel" || r.etat === "entretien") return r;
    if (r.etat === "faux") return { etat: "mot_faux" as const };
    ensuite(r.finir);
    return versPage(CHEMINS.code);
  },
});

/** Le code reçu par courriel : la seconde preuve. */
export const entrerParCode = definirAction({
  nom: "cpt.entrerParCode",
  entretien: "L'équipe entre ; les autres apprennent la pause",
  acces: publique("Le témoin de ce navigateur prouve que le mot de passe était juste"),
  entree: z.object({ code: z.string().transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)), equipe: z.literal("1").optional() }),
  limite: { interne: "code.courriel" },
  operation: async ({ entree, visite, ensuite }) => {
    const r = await finirParCode(visite, entree.code);
    if (r.etat === "faux") return { etat: "faux" as const };
    // `equipe` choisit seulement la page où recommencer. Il ne donne aucun droit.
    if (r.etat === "recommencer") return versPage(entree.equipe ? CHEMINS.equipe : CHEMINS.connexion);
    return suiteLien(r, ensuite);
  },
});

export const changerMotDePasse = definirAction({
  nom: "cpt.changerMotDePasse",
  acces: { genre: "connecte" },
  entree: z.object({ motDePasse: z.string().min(MOT_MIN).max(MOT_MAX) }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ entree, qui, tx, ensuite }) => {
    const r = await choisirMotDePasse(tx, qui, entree.motDePasse);
    if (r.etat === "change") ensuite(r.finir);
    return { etat: r.etat };
  },
});

export const inscrire = definirAction({
  nom: "cpt.inscrire",
  acces: publique("Création d'un compte enseignant ou parent"),
  entree: z.object({ nom, courriel: z.string().max(320), espace: z.enum(["enseignant", "famille"]), [CHAMP_PIEGE]: z.string().optional() }),
  limite: { interne: "compte.inscription" },
  operation: async ({ entree, visite, ensuite }) => {
    if (await pieger(visite, entree[CHAMP_PIEGE], entree.espace)) return versPage(CHEMINS.lienEnvoye);
    // Le parent revient à l'étape « Votre enfant ».
    const apres = entree.espace === "famille" ? CHEMINS.inscriptionParent : null;
    return suiteDemande(await demanderLien(visite, { courriel: entree.courriel, voulu: entree.espace, suite: apres, inscription: { nom: entree.nom, espace: entree.espace } }), ensuite);
  },
});

/** CptMail : la même demande, avec une autre adresse. */
export const corrigerCourriel = definirAction({
  nom: "cpt.corrigerCourriel",
  entretien: "Suite de la demande de lien",
  acces: publique("Remplacer une adresse temporaire"),
  entree: z.object({ courriel: z.string().max(320) }),
  limite: { interne: "lien.demande" },
  operation: async ({ entree, visite, ensuite }) => {
    // Le nom et l'espace déjà donnés sont gardés : la personne ne recommence pas.
    const avant = lireTemoinRefus(visite);
    return suiteDemande(await demanderLien(visite, { voulu: avant?.voulu ?? null, suite: avant?.suite, inscription: avant?.inscription, courriel: entree.courriel }), ensuite);
  },
});

export const renvoyer = definirAction({
  nom: "cpt.renvoyer",
  entretien: "Suite de la demande de lien",
  acces: publique("Renvoyer le lien demandé depuis ce navigateur"),
  entree: vide,
  limite: { interne: "lien.demande" },
  operation: async ({ visite, ensuite }) => {
    const r = await renvoyerLien(visite);
    if (r.etat !== "envoye") return suiteDemande(r, ensuite);
    ensuite(r.finir);
    return versPage(`${CHEMINS.lienEnvoye}?renvoye=1`);
  },
});

const suiteLien = (r: LienOuvert, ensuite: Ensuite) => {
  if (r.etat === "entre") {
    ensuite(r.finir);
    return versPage(r.chemin);
  }
  if (r.etat === "bloque") return versPage(CHEMINS.pause);
  if (r.etat === "entretien") return r;
  return r.raison === "jeton_expire" || r.raison === "jeton_utilise" ? versPage("/connexion/lien-expire") : { etat: r.raison };
};

/** Page « Entrer » : regarde le lien, et ne l'ouvre que dans le navigateur qui l'a demandé. Ailleurs, elle rend le nom du bouton. */
export const presenterLien = definirAction({
  nom: "cpt.presenterLien",
  entretien: "L'équipe ouvre son lien ; les autres apprennent la pause, et leur lien n'est pas consommé",
  acces: publique("Lien reçu par courriel"),
  entree: z.object({ jeton }),
  limite: { interne: "lien.ouverture" },
  operation: async ({ entree, visite, ensuite }) => {
    const r = await examinerLien(visite, entree.jeton);
    if (r.etat === "valide") return r.memeNavigateur ? suiteLien(await ouvrirLien(visite, entree.jeton), ensuite) : { etat: "confirmer" as const, courriel: r.courriel };
    return r.etat === "bloque" ? versPage(CHEMINS.pause) : versPage("/connexion/lien-expire");
  },
});

export const entrerParLien = definirAction({
  nom: "cpt.entrerParLien",
  entretien: "L'équipe ouvre son lien ; les autres apprennent la pause, et leur lien n'est pas consommé",
  acces: publique("Bouton « Entrer » d'un lien ouvert ailleurs"),
  entree: z.object({ jeton }),
  limite: { interne: "lien.ouverture" },
  operation: async ({ entree, visite, ensuite }) => suiteLien(await ouvrirLien(visite, entree.jeton), ensuite),
});

export const entrerParFournisseur = definirAction({
  nom: "cpt.entrerParFournisseur",
  entretien: "L'équipe peut entrer avec Google ou Microsoft",
  acces: publique("Google et Microsoft"),
  entree: z.object({ fournisseur: z.enum(["google", "microsoft"]), espace, suite }),
  limite: { interne: "compte.inscription" },
  operation: async ({ entree, visite }) => {
    const r = await commencerFournisseur(visite, entree.fournisseur, entree.espace, entree.suite);
    if (r.etat === "aller") return versPage(r.adresse);
    return r.etat === "bloque" ? versPage(CHEMINS.pause) : { etat: "absent" as const };
  },
});

export const quitter = definirAction({
  nom: "cpt.quitter",
  entretien: "On peut toujours se déconnecter",
  acces: publique("Se déconnecter, même avec une session déjà fermée"),
  entree: vide,
  limite: { action: "ecriture", cles: ({ visite }) => ({ session: visite.lire("adulte") ?? visite.reseau.cle }) },
  operation: async ({ visite }) => {
    await deconnecter(visite);
    return versPage(CHEMINS.connexion);
  },
});

/** Une personne ouvre un second espace avec le même compte. L'espace école vient toujours d'une invitation. */
export const ajouterEspace = definirAction({
  nom: "cpt.ajouterEspace",
  acces: { genre: "connecte" },
  entree: z.object({ espace: z.enum(["enseignant", "famille"]) }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  ecrans: true,
  operation: async ({ entree, qui }) => {
    await ajouterEspaces(qui.userId, [entree.espace]);
    return versPage(entree.espace === "famille" ? CHEMINS.inscriptionParent : ACCUEILS.enseignant);
  },
  journal: ({ entree }) => ({ action: "espace_ajoute", apres: { espace: entree.espace } }),
});

// ---------------------------------------------------------------- Élève

export const donnerCode = definirAction({
  nom: "cpt.donnerCode",
  acces: publique("Entrée d'un élève par le code de sa classe"),
  entree: z.object({ code: z.string().max(40) }),
  limite: { interne: "classe.code" },
  operation: async ({ entree, visite }) => {
    const r = await ouvrirClasse(visite, entree.code);
    return r.etat === "bloque" ? versPage(CHEMINS.pause) : r;
  },
});

export const donnerCarte = definirAction({
  nom: "cpt.donnerCarte",
  acces: publique("Entrée d'un élève par sa carte"),
  entree: z.object({ carte: z.string().max(200) }),
  limite: { interne: "classe.code" },
  operation: async ({ entree, visite }) => {
    const r = await lireCarte(visite, entree.carte);
    return r.etat === "lue" ? versPage(CHEMINS.image) : r.etat === "bloque" ? versPage(CHEMINS.pause) : r;
  },
});

export const choisir = definirAction({
  nom: "cpt.choisir",
  acces: publique("L'élève touche son prénom ; la preuve (code, carte, appareil familial) est relue"),
  entree: z.object({ eleve: z.uuid() }),
  limite: { action: "ecriture", cles: ({ visite }) => ({ session: visite.lire("appareil") ?? visite.reseau.cle }) },
  operation: async ({ entree, visite }) => versPage((await choisirEleve(visite, entree.eleve)) ? CHEMINS.image : CHEMINS.classe),
});

export const toucher = definirAction({
  nom: "cpt.toucher",
  acces: publique("Image secrète ; trois erreurs la ferment, comptées par élève dans la base"),
  ecrans: true,
  entree: z.object({ image: z.enum(IMAGES) }),
  limite: { action: "image.essai", cles: ({ visite }) => ({ appareil: visite.lire("appareil") ?? visite.reseau.cle }) },
  operation: async ({ entree, visite }) => {
    const r = await toucherImage(visite, entree.image);
    if (r.etat === "ouvert") return versPage(r.premiereFois ? "/eleve/bienvenue" : CHEMINS.eleve);
    return r.etat === "recommencer" ? versPage(CHEMINS.classe) : r;
  },
});

export const quitterEleve = definirAction({
  nom: "cpt.quitterEleve",
  entretien: "On peut toujours se déconnecter",
  acces: publique("L'élève ferme sa session sur un appareil partagé"),
  entree: vide,
  limite: { action: "ecriture", cles: ({ visite }) => ({ session: visite.lire("eleve") ?? visite.reseau.cle }) },
  operation: async ({ visite }) => {
    await deconnecterEleve(visite);
    return versPage(visite.lire("famille") ? "/profils" : CHEMINS.classe);
  },
});

/** « Faire entrer Naomi » : l'appareil de la famille garde la liste des enfants. */
export const ouvrirFamille = definirAction({
  nom: "cpt.ouvrirFamille",
  acces: { genre: "adulte", espace: "famille" },
  entree: vide,
  ecrans: true,
  operation: async ({ qui, visite }) => versPage((await ouvrirAppareilFamille(visite, qui.userId)) ? "/profils" : CHEMINS.inscriptionParent),
});

// ---------------------------------------------------------------- Équipe

export const verifier = definirAction({
  nom: "cpt.verifier",
  acces: { genre: "verification" },
  entree: z.object({ code: z.string().transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)), suite }),
  limite: { interne: "double.verification" },
  ecrans: true,
  operation: async ({ entree, qui, visite, ensuite }) => suiteCode(await verifierCode(visite, qui, entree.code, "application"), ensuite, qui, entree.suite),
});

export const verifierMotDePasse = definirAction({
  nom: "cpt.verifierMotDePasse",
  acces: { genre: "verification" },
  entree: z.object({ motDePasse: z.string().max(MOT_MAX), suite }),
  limite: { interne: "double.verification" },
  ecrans: true,
  operation: async ({ entree, qui, visite }) => {
    const r = await confirmerParMotDePasse(visite, qui, entree.motDePasse);
    if (r.etat === "bloque") return versPage(CHEMINS.pause);
    return r.etat === "faux" ? r : versPage(apresEquipe(qui, entree.suite));
  },
});

export const verifierSecours = definirAction({
  nom: "cpt.verifierSecours",
  acces: { genre: "verification" },
  entree: z.object({ code: z.string().trim().min(6).max(40), suite }),
  limite: { interne: "double.verification" },
  ecrans: true,
  operation: async ({ entree, qui, visite, ensuite }) => suiteCode(await verifierCode(visite, qui, entree.code, "secours"), ensuite, qui, entree.suite),
});

const suiteCode = (r: Awaited<ReturnType<typeof verifierCode>>, ensuite: Ensuite, qui: Adulte, voulu: string | null) => {
  if (r.etat === "bloque") return versPage(CHEMINS.pause);
  if (r.etat === "faux") return { etat: "faux" as const };
  ensuite(r.finir);
  return versPage(apresEquipe(qui, voulu));
};
function apresEquipe(qui: Adulte, voulu: string | null): string {
  const chemin = cheminInterne(voulu);
  const espace = chemin ? espaceDuChemin(chemin) : null;
  return chemin && espace && (espace === "admin" || (espace !== "eleve" && qui.espaces.includes(espace))) ? chemin : CHEMINS.admin;
}

/** Première connexion d'un membre de l'équipe : son application d'authentification et ses codes de secours. */
export const preparerDouble = definirAction({
  nom: "cpt.preparerDouble",
  acces: { genre: "verification" },
  entree: vide,
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  ecrans: true,
  // Avec un mot de passe, il faut d'abord le donner : une boîte de courriel volée n'ajoute pas sa propre application.
  operation: async ({ qui, visite }) => (qui.mfaLe === null && (await aMotDePasse(qui.userId)) ? null : await preparerApplication(visite, qui)) ?? { etat: "deja" as const },
});

// ---------------------------------------------------------------- Accord et invitation

export const presenterAccord = definirAction({
  nom: "cpt.presenterAccord",
  acces: publique("Demande d'accord reçue par courriel"),
  entree: z.object({ jeton }),
  limite: { interne: "accord.reponse" },
  operation: async ({ entree, visite }) => {
    const r = await ouvrirDemande(visite, entree.jeton);
    return r.etat === "ouverte" ? versPage("/accord/demande") : r.etat === "bloque" ? versPage(CHEMINS.pause) : r;
  },
});

const oui = z.union([z.boolean(), z.literal("oui"), z.literal("non")]).transform((v) => v === true || v === "oui");
const limiteAccord = { action: "accord.reponse", cles: ({ visite }: { visite: Visite }) => ({ jeton: visite.lire("accord") ?? "", reseau: visite.reseau.cle }) } as const;

export const accorder = definirAction({
  nom: "cpt.accorder",
  acces: publique("Le jeton de la demande, gardé dans un témoin, prouve l'adresse du parent"),
  entree: z.object({ compte: oui, tournois: oui, partage: oui, signataire: nom }),
  limite: limiteAccord,
  operation: async ({ entree, visite, ensuite }) => {
    const r = await donnerAccord(visite, entree);
    if (r.etat === "compte_requis") return r;
    if (r.etat === "donne") ensuite(r.finir);
    return versPage("/accord/demande/merci");
  },
});

export const refuser = definirAction({
  nom: "cpt.refuser",
  acces: publique("Le jeton de la demande prouve l'adresse du parent"),
  entree: vide,
  limite: limiteAccord,
  operation: async ({ visite }) => {
    await refuserAccord(visite);
    return versPage("/accord/demande/refus");
  },
});

export const reprendreAccord = definirAction({
  nom: "cpt.reprendreAccord",
  acces: publique("Le parent change d'avis après un refus"),
  entree: vide,
  limite: limiteAccord,
  operation: async ({ visite }) => ((await rouvrirAccord(visite)) ? versPage("/accord/demande") : { etat: "impossible" as const }),
});

export const ouvrirEspace = definirAction({
  nom: "cpt.ouvrirEspace",
  acces: publique("Le jeton de la demande prouve l'adresse d'un compte neuf ; un compte existant reçoit un lien"),
  entree: z.object({ but: z.enum(["espace", "profils"]) }),
  limite: limiteAccord,
  operation: async ({ entree, visite, ensuite }) => {
    const r = await ouvrirEspaceFamille(visite);
    const fin = async () => {
      if (entree.but === "espace") return versPage(ACCUEILS.famille);
      const { lireAdulte } = await import("@/server/acces/identite");
      const s = await lireAdulte(visite);
      return versPage(s.etat === "ouverte" && (await ouvrirAppareilFamille(visite, s.adulte.userId)) ? "/profils" : ACCUEILS.famille);
    };
    switch (r.etat) {
      case "rattache":
        return fin();
      case "entre":
        ensuite(r.finir);
        return fin();
      case "compte_existant":
        return suiteDemande(await demanderLien(visite, { courriel: r.courriel, voulu: "famille", suite: "/accord/demande/merci" }), ensuite);
      case "bloque":
        return versPage(CHEMINS.pause);
      default:
        return versPage(CHEMINS.connexion);
    }
  },
});

export const ajouterMonEnfant = definirAction({
  nom: "cpt.ajouterMonEnfant",
  acces: { genre: "adulte", espace: "famille" },
  // L'année de naissance décide seulement si l'accord d'un parent est nécessaire. Elle n'est pas gardée.
  entree: z.object({ prenom: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{M}' ’-]+$/u), annee: z.coerce.number().int().min(1).max(6), naissance: z.coerce.number().int().min(2000).max(2100), code: z.string().max(40).optional() }),
  limite: { action: "accord.demande", cles: ({ qui }) => ({ compte: qui.userId, courriel: `enfant:${qui.userId}` }) },
  ecrans: true,
  operation: async ({ tx, entree, qui, visite }) => {
    const brut = entree.code?.trim() ?? "";
    const code = brut ? nettoyerCode(brut) : null;
    if (brut) {
      const l = await limiter("classe.code", { appareil: `parent:${qui.userId}`, reseau: visite.reseau.cle });
      if (!l.autorise) return versPage(CHEMINS.pause);
      if (!code) return { etat: "code_inconnu" as const };
      const connu = await tx.execute<{ ok: boolean }>(sql`select app.code_existe(${code}) as ok`);
      if (!connu.rows[0]?.ok) return { etat: "code_inconnu" as const };
    }
    const r = await ajouterEnfant(tx, visite, qui, { prenom: entree.prenom, annee: entree.annee, code });
    return r.etat === "ajoute" ? versPage("/accord/demande") : r;
  },
  journal: ({ entree }) => ({ action: "enfant_ajoute", apres: { annee: entree.annee } }),
});

/** Donner ou retirer un point de l'accord après coup (FamDonnees). */
export const modifierAccord = definirAction({
  nom: "cpt.modifierAccord",
  acces: { genre: "adulte", espace: "famille" },
  entree: z.object({ eleve: z.uuid(), portee: z.enum(["compte", "tournois", "partage"]), accorde: oui }),
  ligne: { champ: "eleve", droit: async (tx, id, qui) => (await tx.execute(sql`select 1 from guardianships where student_id = ${id}::uuid and user_id = ${qui.userId}::uuid`)).rows.length > 0 },
  operation: ({ tx, entree, qui }) => changerAccord(tx, qui, entree.eleve, entree.portee, entree.accorde),
  journal: ({ entree }, r) => (r.etat === "change" ? { action: "accord_modifie", cible: { genre: "eleve", id: entree.eleve }, apres: { [entree.portee]: entree.accorde } } : null),
});

export const presenterInvitation = definirAction({
  nom: "cpt.presenterInvitation",
  acces: publique("Invitation reçue par courriel"),
  entree: z.object({ jeton }),
  limite: { interne: "invitation.reponse" },
  operation: async ({ entree, visite }) => {
    const r = await ouvrirInvitation(visite, entree.jeton);
    return r.etat === "ouverte" ? versPage("/invitation/demande") : r.etat === "bloque" ? versPage(CHEMINS.pause) : r;
  },
});

export const accepter = definirAction({
  nom: "cpt.accepter",
  acces: publique("Le jeton de l'invitation prouve l'adresse invitée"),
  entree: z.object({ nom }),
  limite: { action: "invitation.reponse", cles: ({ visite }) => ({ jeton: visite.lire("invitation") ?? "", reseau: visite.reseau.cle }) },
  operation: async ({ entree, visite, ensuite }) => {
    const r = await accepterInvitation(visite, entree.nom);
    if (r.etat === "compte_existant") return suiteDemande(await demanderLien(visite, { courriel: r.courriel, voulu: r.voulu, suite: "/invitation/demande" }), ensuite);
    return r.etat === "autre_compte" || r.etat === "morte" ? r : suiteLien(r, ensuite);
  },
});

// ---------------------------------------------------------------- Appareils

export const deconnecterAppareil = definirAction({
  nom: "cpt.deconnecterAppareil",
  acces: { genre: "adulte", espace: "choisi" },
  entree: z.object({ session: z.uuid(), espace }),
  ligne: { champ: "session", droit: async (tx, id, qui) => (await tx.execute(sql`select 1 from sessions where id = ${id}::uuid and user_id = ${qui.userId}::uuid`)).rows.length > 0 },
  ecrans: true,
  operation: async ({ tx, entree, qui }) => {
    await fermerSession(tx, qui, entree.session);
    return versPage(entree.session === qui.sessionId ? CHEMINS.connexion : `/${entree.espace}/compte/appareils`);
  },
  journal: ({ entree }) => ({ action: "appareil_deconnecte", cible: { genre: "session", id: entree.session } }),
});

export const deconnecterAutres = definirAction({
  nom: "cpt.deconnecterAutres",
  acces: { genre: "adulte", espace: "choisi" },
  entree: z.object({ espace }),
  ecrans: true,
  operation: async ({ tx, entree, qui }) => {
    await fermerAutres(tx, qui);
    return versPage(`/${entree.espace}/compte/appareils`);
  },
  journal: () => ({ action: "autres_appareils_deconnectes" }),
});

// ---------------------------------------------------------------- Courriel de connexion

const sensible = { action: "compte.sensible", cles: ({ qui }: { qui: { userId: string } }) => ({ compte: qui.userId }) } as const;

/** Rien ne change avant l'ouverture du lien envoyé à la nouvelle adresse. L'adresse n'est pas dans le journal. */
export const demanderCourriel = definirAction({
  nom: "cpt.demanderCourriel",
  acces: { genre: "adulte", espace: "choisi" },
  entree: z.object({ courriel: z.string().trim().min(3).max(254), espace }),
  limite: sensible,
  operation: async ({ qui, entree, ensuite }) => {
    if (entree.courriel.toLowerCase() === qui.courriel) return { etat: "pareil" as const };
    const r = await demanderChangement(qui, entree.courriel);
    if (r.etat === "refus") return r;
    ensuite(r.finir);
    return { etat: "confirmer" as const, adresse: r.adresse };
  },
  journal: (_, r) => (r.etat === "confirmer" ? { action: "compte.courriel_demande" } : null),
});

export const confirmerCourriel = definirAction({
  nom: "cpt.confirmerCourriel",
  acces: { genre: "adulte", espace: "choisi" },
  entree: z.object({ jeton: z.string().max(200), espace }),
  limite: sensible,
  operation: async ({ tx, qui, entree, ensuite }) => {
    const r = await confirmerChangement(tx, qui, entree.jeton);
    if (r.etat === "fait") ensuite(prevenirAncienne(qui.courriel));
    return r;
  },
  journal: (_, r) => (r.etat === "fait" ? { action: "compte.courriel_change" } : null),
});
