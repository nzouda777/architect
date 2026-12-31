import { t } from "@/server/db";
import { uuidV7 } from "@/server/db/uuid";
import { proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

const motif = "Vérification du cas";
/** Un collègue neuf à chaque appel : retirer un droit ne gêne pas les autres cas. */
async function collegue(m: Monde): Promise<string> {
  const p = await proprietaire();
  try {
    const id = uuidV7();
    await p.db.insert(t.users).values({ id, name: "Collègue", email: `collegue-${id}@exemple.ca`, emailVerified: true });
    await p.db.insert(t.staffRoles).values({ userId: id, role: "relecture", grantedBy: m.admin });
    return id;
  } finally {
    await p.fermer();
  }
}
/** Une école avec sa licence et sa facture à payer. */
async function ecole(): Promise<{ ecole: string; facture: string }> {
  const p = await proprietaire();
  try {
    const [id, client, licence, facture] = [uuidV7(), uuidV7(), uuidV7(), uuidV7()];
    const courriel = `ecole-${id}@exemple.ca`;
    await p.db.insert(t.schools).values({ id, name: "École du cas", province: "QC", status: "active", billingEmail: courriel });
    await p.db.insert(t.billingCustomers).values({ id: client, schoolId: id, billingEmail: courriel, province: "QC" });
    await p.db.insert(t.licences).values({ id: licence, schoolId: id, seats: 100, pricePerSeatCents: 500, startsOn: "2026-01-01", endsOn: "2027-01-31", status: "active" });
    await p.db.insert(t.invoices).values({ id: facture, number: `CAS-${id}`, customerId: client, licenceId: licence, description: "Licence", subtotalCents: 100, totalCents: 100, province: "QC" });
    return { ecole: id, facture };
  } finally {
    await p.fermer();
  }
}
async function ecoleSansLicence(): Promise<string> {
  const p = await proprietaire();
  try {
    const id = uuidV7();
    await p.db.insert(t.schools).values({ id, name: "École sans licence", province: "QC", status: "active" });
    return id;
  } finally {
    await p.fermer();
  }
}
/** Un parent neuf : un compte n'a qu'un cadeau vivant par offre. */
async function parent(): Promise<string> {
  const p = await proprietaire();
  try {
    const id = uuidV7();
    await p.db.insert(t.users).values({ id, name: "Parent du cas", email: `cas-${id}@exemple.ca`, emailVerified: true, spaces: ["famille"] });
    return id;
  } finally {
    await p.fermer();
  }
}
async function cadeau(m: Monde): Promise<string> {
  const userId = await parent();
  const p = await proprietaire();
  try {
    const jour = new Date().toISOString().slice(0, 10);
    const [l] = await p.db.insert(t.offeredPlans).values({ userId, plan: "famille", startsOn: jour, endsOn: `${Number(jour.slice(0, 4)) + 1}-01-15`, reason: motif, offeredBy: m.admin }).returning({ id: t.offeredPlans.id });
    return l!.id;
  } finally {
    await p.fermer();
  }
}
async function invitation(m: Monde, kind: "equipe" | "enseignant"): Promise<string> {
  const p = await proprietaire();
  try {
    const id = uuidV7();
    await p.db.insert(t.invitations).values({ id, kind, email: `invite-${id}@exemple.ca`, invitedBy: m.admin, tokenHash: id, expiresAt: new Date(Date.now() + 86_400_000), ...(kind === "equipe" ? { staffRole: "support" as const } : { schoolId: m.ecole }) });
    return id;
  } finally {
    await p.fermer();
  }
}

export const cas: CasDuLot = {
  "admin.AdmEquipe": { valide: () => ({}), sansObjet: "Toute l'équipe, réservée au rôle administration" },
  "admin.inviterMembre": { valide: () => ({ courriel: `nouveau-${uuidV7()}@exemple.ca`, role: "support", motif }), sansObjet: "Crée une invitation, ne vise aucun compte" },
  "admin.annulerInvitationEquipe": { valide: async (m) => ({ invitation: await invitation(m, "equipe") }), autre: async (m) => ({ invitation: await invitation(m, "enseignant") }) },
  // « autre » : ses propres droits, que personne ne change.
  "admin.changerRole": { valide: async (m) => ({ membre: await collegue(m), role: "support", motif }), autre: (m) => ({ membre: m.admin, role: "support", motif }) },
  "admin.retirerMembre": { valide: async (m) => ({ membre: await collegue(m), motif }), autre: (m) => ({ membre: m.admin, motif }) },
  "admin.remettreDouble": { valide: async (m) => ({ membre: await collegue(m), motif }), autre: (m) => ({ membre: m.admin, motif }) },
  "admin.Admin": { valide: () => ({}), sansObjet: "Chiffres de la plateforme, filtrés par rôle" },
  "admin.AdminUsers": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.AdminEcoles": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.AdminPaiements": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.AdminJournal": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.chercher": { valide: () => ({ vue: "home", q: "École" }), sansObjet: "Cherche dans les listes ouvertes au rôle" },
  "admin.AdmFiche": { valide: (m) => ({ id: m.parentAna }), autre: () => ({ id: uuidV7() }) },
  "admin.envoyerLienConnexion": { valide: (m) => ({ compte: m.parentAna, motif }), autre: () => ({ compte: uuidV7(), motif }) },
  "admin.ouvrirDossier": { valide: (m) => ({ compte: m.parentAna, enfant: m.ana, motif }), autre: (m) => ({ compte: m.parentAna, enfant: uuidV7(), motif }) },
  "admin.offrirAbonnement": { valide: async () => ({ compte: await parent(), offre: "famille", duree: "un_mois", motif }), autre: () => ({ compte: uuidV7(), offre: "famille", duree: "un_mois", motif }) },
  "admin.retirerAbonnement": { valide: async (m) => ({ cadeau: await cadeau(m), motif }), autre: () => ({ cadeau: uuidV7(), motif }) },
  "admin.AdmPaiement": { valide: async () => ({ id: (await ecole()).facture }), autre: () => ({ id: uuidV7() }) },
  "admin.AdmEcole": { valide: (m) => ({ id: m.ecole }), autre: () => ({ id: uuidV7() }) },
  "admin.envoyerFacture": { valide: async () => ({ ecole: (await ecole()).ecole }), autre: () => ({ ecole: uuidV7() }) },
  "admin.prolongerLicence": { valide: async () => ({ ecole: (await ecole()).ecole, motif }), autre: () => ({ ecole: uuidV7(), motif }) },
  "admin.offrirLicenceEcole": { valide: async () => ({ ecole: await ecoleSansLicence(), eleves: 50, duree: "un_mois", motif }), autre: () => ({ ecole: uuidV7(), eleves: 50, duree: "un_mois", motif }) },
  "admin.noterAppel": { valide: (m) => ({ ecole: m.ecole, resume: "Rappeler en janvier." }), autre: () => ({ ecole: uuidV7(), resume: "Rappeler en janvier." }) },
};
