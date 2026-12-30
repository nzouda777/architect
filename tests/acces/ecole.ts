import { eq } from "drizzle-orm";
import { t, uuidV7 } from "@/server/db";
import { dans, proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

const soi = "Lit ou change l'école de la session, jamais une école nommée dans la demande";
type Cote = "ecole" | "autreEcole";
const directionDe = (m: Monde, e: Cote) => (e === "ecole" ? m.direction : m.autreDirection);
const ecrire = async <T>(faire: (p: Awaited<ReturnType<typeof proprietaire>>) => Promise<T>) => {
  const p = await proprietaire();
  try {
    return await faire(p);
  } finally {
    await p.fermer();
  }
};
/** Une personne neuve dans l'équipe : retirer quelqu'un ne touche pas les autres cas. */
const membre = (m: Monde, e: Cote, status: "actif" | "retire" = "actif") =>
  ecrire(async ({ db }) => {
    const [userId, id] = [uuidV7(), uuidV7()];
    await db.insert(t.users).values({ id: userId, name: "Lou Roy", email: `${userId}@exemple.ca`, emailVerified: true });
    await db.insert(t.memberships).values({ id, userId, schoolId: m[e], role: "enseignant", status });
    return id;
  });
const invitation = (m: Monde, e: Cote) =>
  ecrire(async ({ db }) => {
    const id = uuidV7();
    await db.insert(t.invitations).values({ id, kind: "enseignant", email: `${id}@exemple.ca`, schoolId: m[e], invitedBy: directionDe(m, e), tokenHash: id, expiresAt: dans(3), createdAt: dans(-5), lastSentAt: dans(-5) });
    return id;
  });
const liste = (m: Monde, e: Cote) =>
  ecrire(async ({ db }) => {
    const id = uuidV7();
    await db.update(t.imports).set({ status: "annule" }).where(eq(t.imports.schoolId, m[e]));
    await db.insert(t.imports).values({ id, schoolId: m[e], createdBy: directionDe(m, e), fileName: "essai.csv", eraseAt: dans(7) });
    await db.insert(t.importRows).values({ importId: id, lineNumber: 2, firstName: "Lia", lastInitial: "M.", className: "4A", problem: "classe_inconnue" });
    return id;
  });
let suite = 0;
const facture = (m: Monde, e: Cote) =>
  ecrire(async ({ db }) => {
    const number = `ARC-E-9${String(Date.now()).slice(-5)}${suite++}`;
    await db.insert(t.billingCustomers).values({ schoolId: m[e], billingEmail: "ecole@exemple.ca", province: "QC" }).onConflictDoNothing();
    const [c] = await db.select({ id: t.billingCustomers.id }).from(t.billingCustomers).where(eq(t.billingCustomers.schoolId, m[e]));
    await db.insert(t.invoices).values({ number, customerId: c!.id, description: "Essai", subtotalCents: 1000, gstCents: 50, qstCents: 100, totalCents: 1150, province: "QC", issuedAt: new Date() });
    return number;
  });
const deux = <C extends string>(champ: C, faire: (m: Monde, e: Cote) => Promise<string>, plus: Record<string, unknown> = {}) => ({
  valide: async (m: Monde) => ({ [champ]: await faire(m, "ecole"), ...plus }),
  autre: async (m: Monde) => ({ [champ]: await faire(m, "autreEcole"), ...plus }),
});
const rien = { valide: () => ({}), sansObjet: soi };

export const cas: CasDuLot = {
  "ecole.inviterEquipe": { valide: (m) => ({ courriels: `nouveau.${m.marque}@exemple.ca`, role: "enseignant" }), sansObjet: soi },
  "ecole.relancerInvitation": deux("invitation", invitation),
  "ecole.changerMembre": deux("membre", membre, { role: "enseignant", classes: [] }),
  "ecole.retirerMembre": deux("membre", membre),
  "ecole.remettreMembre": deux("membre", (m, e) => membre(m, e, "retire"), { classes: [] }),
  "ecole.corrigerLigne": deux("import", liste, { ligne: 2, classe: "4e A" }),
  "ecole.confirmerImport": deux("import", liste),
  "ecole.annulerImport": deux("import", liste),
  "ecole.recevoirFacture": { valide: () => ({ eleves: "12" }), sansObjet: soi },
  "ecole.relancerAccords": rien,
  "ecole.modifierEcole": { valide: () => ({ nom: "École d'essai", adresse: "", courriel: "", annee: "aout_juin" }), sansObjet: soi },
  "ecole.lireFichier": { methode: "POST", valide: () => ({ nom: "liste.csv", contenu: Buffer.from("Prénom;Initiale;Classe\nLia;M;4e A").toString("base64") }), sansObjet: soi },
  "ecole.modele": rien,
  "ecole.rapportPdf": rien,
  "ecole.evaluationPdf": rien,
  "ecole.contratPdf": rien,
  "ecole.registre": rien,
  "ecole.facturePdf": { valide: async (m) => ({ numero: await facture(m, "ecole") }), sansObjet: "Le numéro est cherché parmi les factures de l'école. Voir tests/base/ecole.test.ts" },
  "ecole.EcoAccueil": rien,
  "ecole.EcoEnseignants": rien,
  "ecole.EcoInviter": rien,
  "ecole.EcoClasses": rien,
  "ecole.EcoImport": deux("id", liste),
  "ecole.EcoRapport": rien,
  "ecole.EcoLicence": rien,
  "ecole.EcoDonnees": rien,
  "ecole.EcoCompte": rien,
  "ecole.EcoCourriel": rien,
  "ecole.EcoFacture": { valide: async (m) => ({ numero: await facture(m, "ecole") }), sansObjet: "Le numéro est cherché parmi les factures de l'école. Voir tests/base/ecole.test.ts" },
};
