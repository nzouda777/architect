// Ce que l'équipe relit, vérifie et répond : une ligne neuve à chaque appel, pour qu'aucun cas ne gêne l'autre.
import { t } from "@/server/db";
import { uuidV7 } from "@/server/db/uuid";
import { dans, proprietaire, type Monde, type Proprietaire } from "./monde";

export async function enBase<T>(faire: (db: Proprietaire["db"]) => Promise<T>): Promise<T> {
  const p = await proprietaire();
  try {
    return await faire(p.db);
  } finally {
    await p.fermer();
  }
}
type Jeu = { titre?: string; modele?: string; de?: string | null };
/** Un jeu prêt et relu. `de` absent : celui de l'enseignante. `null` : un jeu d'Architect. */
export const jeuPret = (m: Monde, o: Jeu = {}) =>
  enBase(async (db) => {
    const [jeu, version] = [uuidV7(), uuidV7()];
    await db.insert(t.games).values({ id: jeu, ownerId: o.de === undefined ? m.anne : o.de, templateSlug: o.modele ?? "mots", title: o.titre ?? "Les mots de la forêt", subject: "francais", grade: 4, status: "pret", skillSlug: m.notion });
    await db.insert(t.gameVersions).values({ id: version, gameId: jeu, version: 1, validatedBy: m.anne, validatedAt: new Date() });
    await db.insert(t.gameItems).values([["Je perds mes aiguilles", "MELEZE"], ["Je suis vert", "MOUSSE"]].map(([prompt, answer], i) => ({ gameVersionId: version, position: i + 1, prompt: prompt!, answer: answer!, choices: ["A", "B", "C"] })));
    return jeu;
  });
export async function contenu(m: Monde, o: Jeu & { par?: string; etat?: "en_attente" | "publie" } = {}) {
  const jeu = await jeuPret(m, o);
  const [id, vu] = [uuidV7(), new Date()];
  await enBase((db) => db.insert(t.libraryItems).values({ id, gameId: jeu, sharedBy: o.par ?? m.anne, authorLabel: "Anne B.", subjectLabel: "Français, 4e année", status: o.etat ?? "en_attente", submittedAt: vu, publishedAt: o.etat === "publie" ? vu : null }));
  return { id, jeu, vu: vu.toISOString() };
}
export async function inscription(m: Monde, o: { etat?: "ouvert" | "termine"; check?: "ok" | "a_verifier" | "refuse"; finaliste?: boolean; classe?: string } = {}) {
  const jeu = await jeuPret(m, { de: null });
  const [tournoi, ligue, id] = [uuidV7(), uuidV7(), uuidV7()];
  await enBase(async (db) => {
    await db.insert(t.tournaments).values({ id: tournoi, name: `Tournoi ${id.slice(-6)}`, gameId: jeu, classId: o.classe, status: o.etat ?? "ouvert", startsAt: dans(-10), endsAt: dans(o.etat === "termine" ? -1 : 5) });
    await db.insert(t.leagues).values({ id: ligue, tournamentId: tournoi, grade: 4 });
    await db.insert(t.tournamentEntries).values({ id, leagueId: ligue, studentId: m.ana, pseudo: `Lynx ${id.slice(-6)}`, finalist: o.finaliste ?? false, checkStatus: o.check ?? "a_verifier", checkReason: (o.check ?? "a_verifier") === "a_verifier" ? "score_inhabituel" : null });
  });
  return { id, tournoi };
}
export async function demande(m: Monde, o: { compte?: string | null; etat?: "nouveau" | "clos" } = {}) {
  const id = uuidV7();
  await enBase(async (db) => {
    await db.insert(t.supportTickets).values({ id, userId: o.compte === undefined ? m.parentAna : o.compte, contactName: "Julie Bergeron", contactEmail: `ancienne-${id}@exemple.ca`, contactRole: "parent", subject: "Mon paiement est refusé", status: o.etat ?? "nouveau" });
    await db.insert(t.supportMessages).values({ ticketId: id, body: "Le paiement ne passe pas." });
  });
  return id;
}
export async function annonce(m: Monde) {
  const id = uuidV7();
  await enBase((db) => db.insert(t.announcements).values({ id, message: "Pause d'entretien", audiences: ["parents"], status: "programmee", startsAt: dans(-1), endsAt: dans(2), createdBy: m.admin }));
  return id;
}
/** Une version retirée du modèle « mots », ou d'un autre. */
export const versionRetiree = (modele = "mots") =>
  enBase(async (db) => {
    const id = uuidV7();
    await db.insert(t.gameTemplateVersions).values({ id, templateSlug: modele, version: 1000 + Math.floor(Math.random() * 1e8), status: "retiree", settings: { lettres: "3 à 6", mots: 12, diagonales: true, indice: false, voix: true } });
    return id;
  });
