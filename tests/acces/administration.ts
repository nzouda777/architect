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
  "admin.AdmFiche": { valide: (m) => ({ id: m.parentAna }), autre: () => ({ id: uuidV7() }) },
  "admin.envoyerLienConnexion": { valide: (m) => ({ compte: m.parentAna, motif }), autre: () => ({ compte: uuidV7(), motif }) },
  "admin.ouvrirDossier": { valide: (m) => ({ compte: m.parentAna, enfant: m.ana, motif }), autre: (m) => ({ compte: m.parentAna, enfant: uuidV7(), motif }) },
};
