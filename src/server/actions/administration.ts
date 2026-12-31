"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { ROLES, ROLES_PAR_GESTE } from "@/ecrans/admin/roles";
import { ELEVES_MAX } from "@/ecrans/site/licence";
import { dateLongue } from "@/i18n/echeance";
import { definirAction } from "@/server/acces/cadre";
import { creerLien } from "@/server/acces/auth";
import { CHEMINS } from "@/server/acces/chemins";
import { adressePage, ecrire } from "@/server/acces/courriels";
import { reinitialiserDouble } from "@/server/acces/double";
import { existe } from "@/server/admin/commun";
import { aUnParent, estEnfantDe, lireDossier } from "@/server/admin/comptes";
import { adresseEcole, factureAPayer, noter, offrirLicence, prolonger } from "@/server/admin/ecoles";
import { annulerInvitation, changerRoles, estCollegue, estInvitationEquipe, inviter } from "@/server/admin/equipe";
import { cadeauDe, CHOIX_DUREE, offrir, retirer } from "@/server/paiement/offerts";
import { envoyerFactureEcole } from "@/server/paiement/courriels";
import { avecDossier, t, uuidV7 } from "@/server/db";
import { masquerCourriel, verifierCourriel } from "@/server/securite/courriel";
import { empreinteJeton, nouveauJeton } from "@/server/securite/empreintes";

// Gestes de l'équipe : comptes, écoles, droits. La sécurité (AdmSecurite, AdmDomaines) est dans `admin.ts`.
// Un geste sensible demande un motif, un code de moins de dix minutes, et une ligne au journal avec avant et après.

const motif = z.string().trim().min(3, "motif").max(300, "motif");
const role = z.enum(ROLES);
const sensible = { action: "compte.sensible", cles: ({ qui }: { qui: { userId: string } }) => ({ compte: qui.userId }) } as const;
/** Droits de l'équipe : l'administration, avec une confirmation récente. */
const droits = { genre: "equipe", roles: ["administration"], recente: true } as const;

// ---------------------------------------------------------------- AdmFiche : abonnement offert

const fin = { duree: z.enum(CHOIX_DUREE), date: z.preprocess((v) => v || null, z.iso.date("date").nullable()) };
const finDonnee = (d: { duree: string; date: string | null }) => d.duree !== "date" || d.date !== null;
const DATE_FAUSSE = { path: ["date"], message: "date" };

/** Ouvre une offre sans paiement. Rien ne part chez Stripe, et la personne ne reçoit ni reçu ni relance. */
export const offrirAbonnement = definirAction({
  nom: "admin.offrirAbonnement",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.offrirAbonnement, recente: true },
  ligne: { champ: "compte", droit: existe.compte },
  entree: z.object({ compte: z.uuid(), offre: z.enum(["pro", "famille"]), ...fin, motif }).refine(finDonnee, DATE_FAUSSE),
  limite: sensible,
  operation: async ({ tx, qui, entree }) => {
    const r = await offrir(tx, qui.userId, entree);
    return r.etat === "offert" ? { ...r, date: dateLongue(r.fin) } : r;
  },
  journal: ({ entree }, r) => (r.etat === "offert" ? { action: "abonnement_offert", motif: entree.motif, cible: { genre: "compte", id: entree.compte }, apres: { offre: entree.offre, fin: r.fin } } : null),
});
export const retirerAbonnement = definirAction({
  nom: "admin.retirerAbonnement",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.offrirAbonnement, recente: true },
  ligne: { champ: "cadeau", droit: existe.cadeau },
  entree: z.object({ cadeau: z.uuid(), motif }),
  limite: sensible,
  operation: async ({ tx, qui, entree }) => ({ ...(await retirer(tx, qui.userId, entree.cadeau)), avant: await cadeauDe(tx, entree.cadeau) }),
  journal: ({ entree }, r) => (r.etat === "retire" && r.avant ? { action: "abonnement_offert_retire", motif: entree.motif, cible: { genre: "compte", id: r.avant.compte }, avant: { offre: r.avant.offre, fin: r.avant.fin } } : null),
});

// ---------------------------------------------------------------- AdmEquipe

const JOURS_INVITATION = 7;
export const inviterMembre = definirAction({
  nom: "admin.inviterMembre",
  acces: droits,
  entree: z.object({ courriel: z.string().max(320), role, motif }),
  limite: sensible,
  operation: async ({ tx, qui, entree, ensuite }) => {
    const v = await verifierCourriel(entree.courriel);
    if (!v.accepte) return { etat: "adresse" as const };
    const [id, jeton] = [uuidV7(), nouveauJeton()];
    if (!(await inviter(tx, qui.userId, { id, courriel: v.courriel, role: entree.role, empreinte: empreinteJeton(jeton), jours: JOURS_INVITATION }))) return { etat: "deja" as const };
    ensuite(async () => void (await ecrire("invitationEquipe", v.courriel, { jours: JOURS_INVITATION, adresse: adressePage("/invitation/ouvrir", jeton) }, `invitation-${id}`)));
    return { etat: "invite" as const, id, courriel: masquerCourriel(v.courriel) };
  },
  // Le journal garde l'adresse masquée : l'invitation, elle, porte l'adresse complète.
  journal: ({ entree }, r) => (r.etat === "invite" ? { action: "equipe_membre_invite", motif: entree.motif, cible: { genre: "invitation", id: r.id }, apres: { role: entree.role, courriel: r.courriel } } : null),
});

export const annulerInvitationEquipe = definirAction({
  nom: "admin.annulerInvitationEquipe",
  acces: { genre: "equipe", roles: ["administration"] },
  ligne: { champ: "invitation", droit: estInvitationEquipe },
  entree: z.object({ invitation: z.uuid() }),
  operation: async ({ tx, qui, entree }) => {
    await annulerInvitation(tx, qui.userId, entree.invitation);
    return { etat: "annulee" as const };
  },
  journal: ({ entree }) => ({ action: "equipe_invitation_annulee", cible: { genre: "invitation", id: entree.invitation } }),
});

export const changerRole = definirAction({
  nom: "admin.changerRole",
  acces: droits,
  ligne: { champ: "membre", droit: estCollegue },
  entree: z.object({ membre: z.uuid(), role, motif }),
  limite: sensible,
  operation: ({ tx, qui, entree }) => changerRoles(tx, qui.userId, entree.membre, entree.role),
  journal: ({ entree }, r) => (r.etat === "fait" ? { action: "role_modifie", motif: entree.motif, cible: { genre: "compte", id: entree.membre }, avant: { roles: r.avant }, apres: { roles: [entree.role] } } : null),
});

export const retirerMembre = definirAction({
  nom: "admin.retirerMembre",
  acces: droits,
  ligne: { champ: "membre", droit: estCollegue },
  entree: z.object({ membre: z.uuid(), motif }),
  limite: sensible,
  operation: ({ tx, qui, entree }) => changerRoles(tx, qui.userId, entree.membre, null),
  journal: ({ entree }, r) => (r.etat === "fait" ? { action: "role_retire", motif: entree.motif, cible: { genre: "compte", id: entree.membre }, avant: { roles: r.avant }, apres: { roles: [] } } : null),
});

/** Seulement après avoir vérifié l'identité de la personne autrement : son prochain courriel suffira pour poser une nouvelle application. */
export const remettreDouble = definirAction({
  nom: "admin.remettreDouble",
  acces: droits,
  ligne: { champ: "membre", droit: estCollegue },
  entree: z.object({ membre: z.uuid(), motif }),
  limite: sensible,
  operation: async ({ entree }) => {
    await reinitialiserDouble(entree.membre);
    return { etat: "fait" as const };
  },
  journal: ({ entree }) => ({ action: "double_verification_remise", motif: entree.motif, cible: { genre: "compte", id: entree.membre }, avant: { double: true }, apres: { double: false } }),
});

// ---------------------------------------------------------------- AdmFiche

/** Un lien neuf part à l'adresse du compte. La personne de l'équipe ne le voit jamais. */
export const envoyerLienConnexion = definirAction({
  nom: "admin.envoyerLienConnexion",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.envoyerLien },
  ligne: { champ: "compte", droit: existe.compte },
  entree: z.object({ compte: z.uuid(), motif }),
  limite: sensible,
  operation: async ({ tx, entree, visite, ensuite }) => {
    const [u] = await tx.select({ courriel: t.users.email, etat: t.users.status }).from(t.users).where(eq(t.users.id, entree.compte));
    if (!u || u.etat === "suspendu" || u.etat === "ferme") return { etat: "ferme" as const };
    ensuite(async () => {
      const jeton = await creerLien(u.courriel, undefined, visite.entetes);
      await ecrire("lien", u.courriel, { adresse: adressePage(CHEMINS.entrer, jeton) }, `lien-${empreinteJeton(jeton)}`);
    });
    return { etat: "envoye" as const, courriel: masquerCourriel(u.courriel) };
  },
  journal: ({ entree }, r) => (r.etat === "envoye" ? { action: "lien_envoye", motif: entree.motif, cible: { genre: "compte", id: entree.compte } } : null),
});

/** `avecDossier` écrit lui-même l'accès au journal, avec le motif, avant la première lecture. */
export const ouvrirDossier = definirAction({
  nom: "admin.ouvrirDossier",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.ouvrirDossier },
  ligne: { champ: "enfant", droit: aUnParent },
  entree: z.object({ compte: z.uuid(), enfant: z.uuid(), motif }),
  limite: sensible,
  operation: async ({ tx, qui, entree }) => {
    if (!(await estEnfantDe(tx, entree.enfant, entree.compte))) return { etat: "absent" as const };
    const dossier = await avecDossier({ userId: qui.userId, eleveId: entree.enfant, motif: entree.motif }, (d) => lireDossier(d, entree.enfant));
    return dossier ? { etat: "ouvert" as const, dossier } : { etat: "absent" as const };
  },
});

// ---------------------------------------------------------------- AdmEcole

const ligneEcole = { champ: "ecole", droit: existe.ecole };
/** Le lien de la facture part à l'école : elle l'ouvre avec le compte de sa direction. */
export const envoyerFacture = definirAction({
  nom: "admin.envoyerFacture",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.envoyerFacture },
  ligne: ligneEcole,
  entree: z.object({ ecole: z.uuid() }),
  limite: sensible,
  operation: async ({ tx, entree, ensuite }) => {
    const facture = await factureAPayer(tx, entree.ecole);
    if (!facture) return { etat: "sans_facture" as const };
    const { courriel } = await adresseEcole(tx, entree.ecole);
    if (!courriel) return { etat: "sans_adresse" as const };
    ensuite(() => envoyerFactureEcole(facture.id, courriel));
    return { etat: "envoyee" as const, courriel: masquerCourriel(courriel), numero: facture.numero };
  },
  journal: ({ entree }, r) => (r.etat === "envoyee" ? { action: "facture_envoyee", cible: { genre: "ecole", id: entree.ecole }, apres: { numero: r.numero } } : null),
});

export const prolongerLicence = definirAction({
  nom: "admin.prolongerLicence",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.prolonger, recente: true },
  ligne: ligneEcole,
  entree: z.object({ ecole: z.uuid(), motif }),
  limite: sensible,
  operation: async ({ tx, qui, entree }) => {
    const r = await prolonger(tx, qui.userId, entree.ecole, entree.motif);
    return r.etat === "prolongee" ? { ...r, date: dateLongue(r.apres) } : r;
  },
  journal: ({ entree }, r) => (r.etat === "prolongee" ? { action: "licence_prolongee", motif: entree.motif, cible: { genre: "ecole", id: entree.ecole }, avant: { fin: r.avant }, apres: { fin: r.apres } } : null),
});

/** Une école sans licence en cours en reçoit une, sans prix ni facture. */
export const offrirLicenceEcole = definirAction({
  nom: "admin.offrirLicenceEcole",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.prolonger, recente: true },
  ligne: ligneEcole,
  entree: z.object({ ecole: z.uuid(), eleves: z.coerce.number("eleves").int("eleves").min(1, "eleves").max(ELEVES_MAX, "eleves"), ...fin, motif }).refine(finDonnee, DATE_FAUSSE),
  limite: sensible,
  operation: async ({ tx, qui, entree }) => {
    const r = await offrirLicence(tx, qui.userId, entree);
    return r.etat === "offerte" ? { ...r, date: dateLongue(r.fin) } : r;
  },
  journal: ({ entree }, r) => (r.etat === "offerte" ? { action: "licence_offerte", motif: entree.motif, cible: { genre: "ecole", id: entree.ecole }, apres: { fin: r.fin, eleves: entree.eleves } } : null),
});

export const noterAppel = definirAction({
  nom: "admin.noterAppel",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.noterAppel },
  ligne: ligneEcole,
  entree: z.object({ ecole: z.uuid(), resume: z.string().trim().min(3).max(1000) }),
  operation: async ({ tx, qui, entree }) => {
    await noter(tx, qui.userId, entree.ecole, "appel", entree.resume);
    return { etat: "note" as const };
  },
  journal: ({ entree }) => ({ action: "appel_note", cible: { genre: "ecole", id: entree.ecole } }),
});
