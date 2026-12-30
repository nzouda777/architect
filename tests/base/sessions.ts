// Ouvre de vraies sessions, par les vraies actions. Aucune ligne de session n'est écrite à la main.
import { createOTP } from "@better-auth/utils/otp";
import { eq } from "drizzle-orm";
import { t } from "@/server/db";
import { empreinteImage, nouvelleCarte } from "@/server/acces/eleves";
import { choisir, demanderConnexion, donnerCarte, preparerDouble, presenterLien, toucher, verifier } from "@/server/actions/cpt";
import { oublierEssais } from "@/server/securite/limiter";
import { proprietaire } from "./monde";
import { courrielsDe, jetonDe, Visiteur } from "./visiteur";

/** Oublie les demandes déjà faites pour ce courriel : les tests en font plus de trois. */
export const pardonner = (courriel: string) => oublierEssais("lien.demande", { courriel, reseau: "", connu: "" });

export async function demander(v: Visiteur, courriel: string, espace: "enseignant" | "famille" | "ecole" = "enseignant", suite?: string) {
  await pardonner(courriel);
  const avant = courrielsDe(courriel).length;
  const r = await v.action(demanderConnexion, { courriel, espace, ...(suite ? { suite } : {}) });
  return { ...r, jeton: jetonDe(courrielsDe(courriel).slice(avant).at(-1)) };
}
/** `espaces` : donnés à la personne avant, comme si elle les avait choisis à son inscription. */
export async function adulteConnecte(courriel: string, espace: "enseignant" | "famille" | "ecole" = "enseignant", v = new Visiteur()) {
  if (espace !== "ecole") {
    const p = await proprietaire();
    await p.db.update(t.users).set({ spaces: [espace] }).where(eq(t.users.email, courriel));
    await p.fermer();
  }
  const { jeton } = await demander(v, courriel, espace);
  const r = await v.action(presenterLien, { jeton });
  if (!r.vers || r.vers.startsWith("/connexion/lien")) throw new Error(`Connexion impossible : ${JSON.stringify(r)}`);
  return v;
}

export const codeActuel = (secret: string, decalage = 0) => createOTP(base32(secret), { period: 30, digits: 6 }).hotp(Math.floor(Date.now() / 30_000) + decalage);
function base32(texte: string): string {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...texte.replace(/=+$/, "")].map((c) => A.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2))).toString("utf8");
}
/** Un membre de l'équipe, double vérification passée. */
export async function equipeConnectee(courriel: string, v = new Visiteur()) {
  const { jeton } = await demander(v, courriel);
  await v.action(presenterLien, { jeton });
  const r = await v.action(preparerDouble);
  if (r.reponse?.etat !== "ok" || !("codes" in r.reponse.donnees)) throw new Error(`Double vérification : ${JSON.stringify(r)}`);
  const { secret, codes } = r.reponse.donnees;
  const code = await codeActuel(secret);
  const f = await v.action(verifier, { code });
  if (f.vers !== "/admin") throw new Error(`Code refusé : ${JSON.stringify(f)}`);
  // `code` : celui qui vient de servir. Le recalculer en donnerait parfois un neuf, toutes les 30 secondes.
  return { v, secret, codes, code };
}

/** Une carte neuve pour l'élève, puis son image. */
export async function eleveConnecte(eleveId: string, v = new Visiteur()) {
  const carte = nouvelleCarte();
  const p = await proprietaire();
  await p.db.insert(t.studentCredentials).values({ studentId: eleveId, cardHash: carte.empreinte, imageHash: empreinteImage(eleveId, "sapin") }).onConflictDoUpdate({ target: t.studentCredentials.studentId, set: { cardHash: carte.empreinte, imageHash: empreinteImage(eleveId, "sapin"), failedImageCount: 0, imageLockedAt: null } });
  await p.fermer();
  await v.action(donnerCarte, { carte: carte.texte });
  await v.action(choisir, { eleve: eleveId });
  const r = await v.action(toucher, { image: "sapin" });
  if (!r.vers?.startsWith("/eleve")) throw new Error(`Élève non connecté : ${JSON.stringify(r)}`);
  return { v, carte };
}
