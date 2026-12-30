"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { DUREES_ECOLE, DUREES_FIN, HEURES_APRES, HEURES_AVANT, SANS_LIMITE } from "@/ecrans/fam/FamTemps/choix";
import { route } from "@/routes";
import { ajouterEnfant } from "@/server/acces/accords";
import { definirAction, versPage, type QuiAdulte } from "@/server/acces/cadre";
import { demanderChangement } from "@/server/acces/changer-courriel";
import { CHEMINS } from "@/server/acces/chemins";
import { adressePage, ecrire } from "@/server/acces/courriels";
import { nettoyerCode } from "@/server/acces/eleves";
import { t, uuidV7, type Tx } from "@/server/db";
import { apresSuppression, demanderSuppression, enregistrerDemandeCopie, ouvrirCopie } from "@/server/fam/donnees";
import { estMonEnfant, mesEnfants } from "@/server/fam/lectures";
import { PLACES } from "@/server/fam/offre";
import { maintenant } from "@/server/horloge";
import { ecrireMessage, estMembre, marquerLus, prevenir, signalerFil, TEXTE_MAX } from "@/server/messages";
import { verifierCourriel } from "@/server/securite/courriel";
import { empreinteJeton, nouveauJeton } from "@/server/securite/empreintes";
import { limiter } from "@/server/securite/limiter";
import { momentLocal } from "@/server/temps-de-jeu";

// Actions de l'espace famille. Un parent ne touche que ses enfants : la ligne est vérifiée ici, puis par la base.

const famille = { genre: "adulte", espace: "famille" } as const;
const ligneEleve = { champ: "eleve", droit: (tx: Tx, id: string, qui: QuiAdulte) => estMonEnfant(tx, id, qui) };
const ligneFil = { champ: "fil", droit: (tx: Tx, id: string, qui: QuiAdulte) => estMembre(tx, id, "famille", qui.userId) };
const eleve = z.uuid();
const compte = ({ qui }: { qui: QuiAdulte }) => ({ compte: qui.userId });
const prenom = z.string().trim().min(1).max(40).regex(/^[\p{L}\p{M}' ’-]+$/u);
const annee = z.coerce.number().int().min(1).max(6);

// ---------------------------------------------------------------- Temps de jeu

export const reglerTemps = definirAction({
  nom: "fam.reglerTemps",
  acces: famille,
  ligne: ligneEleve,
  entree: z.object({ eleve, ecole: z.enum(DUREES_ECOLE), fin: z.enum(DUREES_FIN), avant: z.enum(HEURES_AVANT), apres: z.enum(HEURES_APRES) }),
  operation: async ({ tx, entree: e, qui }) => {
    const l = { schoolDayMinutes: Number(e.ecole), weekendMinutes: e.fin === SANS_LIMITE ? null : Number(e.fin), notBefore: e.avant, notAfter: e.apres, updatedBy: qui.userId, updatedAt: new Date() };
    await tx.insert(t.playLimits).values({ studentId: e.eleve, ...l }).onConflictDoUpdate({ target: t.playLimits.studentId, set: l });
    return { etat: "enregistre" as const };
  },
});

const PAS = 10;
const BONUS_MAX = 60;
export const ajouterMinutes = definirAction({
  nom: "fam.ajouterMinutes",
  acces: famille,
  ligne: ligneEleve,
  entree: z.object({ eleve }),
  operation: async ({ tx, entree, qui }) => {
    const { jour } = momentLocal(maintenant());
    const p = t.playLimits;
    // Une seule requête : deux parents qui appuient ensemble ajoutent bien vingt minutes.
    const r = await tx
      .insert(p)
      .values({ studentId: entree.eleve, bonusOn: jour, bonusMinutes: PAS, updatedBy: qui.userId })
      .onConflictDoUpdate({ target: p.studentId, set: { bonusMinutes: sql`case when ${p.bonusOn} = ${jour}::date then ${p.bonusMinutes} else 0 end + ${PAS}`, bonusOn: jour, updatedBy: qui.userId, updatedAt: new Date() }, setWhere: sql`${p.bonusOn} is distinct from ${jour}::date or ${p.bonusMinutes} <= ${BONUS_MAX - PAS}` })
      .returning({ minutes: p.bonusMinutes });
    return r[0] ? { etat: "ajoute" as const, minutes: r[0].minutes } : { etat: "maximum" as const };
  },
});

// ---------------------------------------------------------------- Messages

const texte = (max: number, min = 1) => z.string().transform((v) => v.replace(/\r\n?/g, "\n").replace(/[^\P{C}\n]/gu, "").trim()).pipe(z.string().min(min).max(max));

export const ecrireALEnseignant = definirAction({
  nom: "fam.ecrireALEnseignant",
  acces: famille,
  ligne: ligneEleve,
  entree: z.object({ eleve, classe: z.uuid(), enseignant: z.uuid(), texte: texte(TEXTE_MAX) }),
  limite: { action: "compte.sensible", cles: compte },
  operation: async ({ tx, entree: e, qui, ensuite }) => {
    const r = await ecrireMessage(tx, { classe: e.classe, enseignant: e.enseignant, parent: qui.userId, eleve: e.eleve }, "famille", qui.userId, e.texte);
    if (r.etat === "impossible") return r;
    if (r.prevenir) ensuite(() => prevenir(e.enseignant, "famille", uuidV7()));
    return { etat: "envoye" as const };
  },
});

export const lireFil = definirAction({
  nom: "fam.lireFil",
  acces: famille,
  ligne: ligneFil,
  entree: z.object({ fil: z.uuid() }),
  operation: async ({ tx, entree, qui }) => {
    await marquerLus(tx, entree.fil, qui.userId);
    return { etat: "lu" as const };
  },
});

export const signalerConversation = definirAction({
  nom: "fam.signalerConversation",
  acces: famille,
  ligne: ligneFil,
  entree: z.object({ fil: z.uuid(), raison: texte(1000, 3) }),
  limite: { action: "compte.sensible", cles: compte },
  operation: async ({ tx, entree, qui }) => ({ etat: await signalerFil(tx, entree.fil, qui.userId, entree.raison) }),
  journal: ({ entree }, r) => (r.etat === "signale" ? { action: "fil_signale", cible: { genre: "fil", id: entree.fil } } : null),
});

// ---------------------------------------------------------------- Enfants

export const ajouterUnEnfant = definirAction({
  nom: "fam.ajouterUnEnfant",
  acces: famille,
  entree: z.object({ prenom, annee, code: z.string().max(40).optional() }),
  limite: { action: "accord.demande", cles: ({ qui }) => ({ compte: qui.userId, courriel: `enfant:${qui.userId}` }) },
  operation: async ({ tx, entree, qui, visite }) => {
    // Deux envois en même temps ne prennent pas quatre places.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`places:${qui.userId}`}))`);
    if ((await mesEnfants(tx, qui.userId)).length >= PLACES) return { etat: "complet" as const };
    const brut = entree.code?.trim() ?? "";
    const code = brut ? nettoyerCode(brut) : null;
    if (brut) {
      const l = await limiter("classe.code", { appareil: `parent:${qui.userId}`, reseau: visite.reseau.cle });
      if (!l.autorise) return versPage(CHEMINS.pause);
      const connu = code ? await tx.execute<{ ok: boolean }>(sql`select app.code_existe(${code}) as ok`) : null;
      if (!connu?.rows[0]?.ok) return { etat: "code_inconnu" as const };
    }
    const r = await ajouterEnfant(tx, visite, qui, { prenom: entree.prenom, annee: entree.annee, code });
    // La demande d'accord suit tout de suite. Sans accord, l'enfant n'entre nulle part.
    return r.etat === "ajoute" ? versPage("/accord/demande") : r;
  },
  journal: ({ entree }, r) => ("etat" in r ? null : { action: "enfant_ajoute", apres: { annee: entree.annee } }),
});

export const corrigerEnfant = definirAction({
  nom: "fam.corrigerEnfant",
  acces: famille,
  ligne: ligneEleve,
  // Une ou deux lettres, un point au plus : jamais le nom de famille.
  entree: z.object({ eleve, prenom, initiale: z.string().trim().regex(/^(?:\p{L}\p{M}*){0,2}\.?$/u).transform((v) => (/^\.?$/.test(v) ? "" : `${v.charAt(0).toUpperCase()}${v.slice(1).replace(".", "").toLowerCase()}.`)), annee }),
  operation: async ({ tx, entree: e }) => {
    await tx.update(t.students).set({ firstName: e.prenom, lastInitial: e.initiale, grade: e.annee, updatedAt: new Date() }).where(eq(t.students.id, e.eleve));
    return versPage(route("FamDonnees", { id: e.eleve }));
  },
  // Ni l'ancien prénom, ni le nouveau : le journal dit qui et quand.
  journal: ({ entree }) => ({ action: "eleve_corrige", cible: { genre: "eleve", id: entree.eleve } }),
});

export const supprimerEnfant = definirAction({
  nom: "fam.supprimerEnfant",
  acces: famille,
  ligne: ligneEleve,
  entree: z.object({ eleve, mot: z.literal("SUPPRIMER") }),
  limite: { action: "compte.sensible", cles: compte },
  operation: async ({ tx, entree, qui, visite, ensuite }) => {
    const fin = await demanderSuppression(tx, qui, entree.eleve);
    visite.poser("ferme", String(fin.getTime()));
    ensuite(() => apresSuppression(qui, entree.eleve, fin));
    return versPage(route("EtatSupprOk"));
  },
  journal: ({ entree }) => ({ action: "eleve_ferme", cible: { genre: "eleve", id: entree.eleve } }),
});

export const demanderCopie = definirAction({
  nom: "fam.demanderCopie",
  acces: famille,
  ligne: ligneEleve,
  entree: z.object({ eleve }),
  limite: { action: "fichier", cles: compte },
  operation: async ({ tx, entree, qui, ensuite }) => {
    const id = await enregistrerDemandeCopie(tx, entree.eleve, qui.userId);
    if (id) ensuite(() => ouvrirCopie(id));
    return versPage(route("FamCopie", { id: entree.eleve }));
  },
  journal: ({ entree }) => ({ action: "copie_demandee", cible: { genre: "eleve", id: entree.eleve } }),
});

// ---------------------------------------------------------------- Compte

export const modifierCompte = definirAction({
  nom: "fam.modifierCompte",
  acces: famille,
  entree: z.object({ nom: z.string().trim().min(2).max(80).regex(/^[^<>@\p{Cc}]+$/u), courriel: z.string().trim().min(3).max(254), langue: z.enum(["fr-CA", "en-CA"]) }),
  limite: { action: "compte.sensible", cles: compte },
  operation: async ({ tx, entree, qui, ensuite }) => {
    const demande = entree.courriel.toLowerCase() === qui.courriel ? null : await demanderChangement(qui, entree.courriel);
    if (demande?.etat === "refus") return demande;
    await tx.update(t.users).set({ name: entree.nom, locale: entree.langue, updatedAt: new Date() }).where(eq(t.users.id, qui.userId));
    if (!demande) return { etat: "enregistre" as const, langue: entree.langue };
    ensuite(demande.finir);
    return { etat: "confirmer" as const, adresse: demande.adresse };
  },
  // L'adresse n'est pas dans le journal : seulement le fait.
  journal: (_, r) => (r.etat === "confirmer" ? { action: "compte.courriel_demande" } : null),
});

export const modifierAvis = definirAction({
  nom: "fam.modifierAvis",
  acces: famille,
  entree: z.object({ avis: z.enum(["bilan", "message", "nouvelles"]), actif: z.boolean() }),
  operation: async ({ tx, entree, qui }) => {
    const s = t.userSettings;
    const un = JSON.stringify({ [entree.avis]: entree.actif });
    await tx.insert(s).values({ userId: qui.userId, emailPreferences: { [entree.avis]: entree.actif } }).onConflictDoUpdate({ target: s.userId, set: { emailPreferences: sql`${s.emailPreferences} || ${un}::jsonb`, updatedAt: new Date() } });
    return { etat: "enregistre" as const };
  },
});

const JOURS_INVITATION = 14;
export const inviterParent = definirAction({
  nom: "fam.inviterParent",
  acces: famille,
  ligne: ligneEleve,
  entree: z.object({ eleve, courriel: z.string().trim().min(3).max(254) }),
  limite: { action: "accord.demande", cles: ({ qui, entree }) => ({ compte: qui.userId, courriel: entree.courriel.toLowerCase() }) },
  operation: async ({ tx, entree, qui, ensuite }) => {
    const v = await verifierCourriel(entree.courriel);
    if (!v.accepte) return { etat: "courriel" as const };
    if (v.courriel === qui.courriel) return { etat: "soi" as const };
    const i = t.invitations;
    await tx.update(i).set({ status: "annulee" }).where(and(eq(i.kind, "parent"), eq(i.studentId, entree.eleve), eq(i.email, v.courriel), eq(i.status, "envoyee")));
    const [id, jeton] = [uuidV7(), nouveauJeton()];
    await tx.insert(i).values({ id, kind: "parent", email: v.courriel, studentId: entree.eleve, invitedBy: qui.userId, tokenHash: empreinteJeton(jeton), expiresAt: new Date(Date.now() + JOURS_INVITATION * 86_400_000), lastSentAt: new Date() });
    ensuite(async () => void (await ecrire("invitationParent", v.courriel, { jours: JOURS_INVITATION, adresse: adressePage("/invitation/ouvrir", jeton) }, `invitation-${id}`)));
    return { etat: "invite" as const };
  },
  journal: ({ entree }, r) => (r.etat === "invite" ? { action: "parent_invite", cible: { genre: "eleve", id: entree.eleve } } : null),
});
