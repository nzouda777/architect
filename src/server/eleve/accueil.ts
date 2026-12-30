import "server-only";
import { and, eq } from "drizzle-orm";
import type { DonneesPause } from "@/ecrans/eleve/ElvPause/ElvPause";
import { DECORS, type Decors } from "@/ecrans/eleve/MaisonDecors";
import type { ReelMonde } from "@/ecrans/jeux/Monde/Monde";
import { heureCourte, jourNomme, joursEntre } from "@/i18n/dates-prof";
import { route } from "@/routes";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { modelesActifs } from "@/server/modeles";
import { etatReel } from "@/server/prof-a/commun";
import { estFinDeSemaine, lireLimites, momentLocal, peutJouer, type DroitDeJouer } from "@/server/temps-de-jeu";
import { lireClasses, lireEleve, mesDefis, texteEleve as texte, type Qui } from "./commun";
import { avant } from "./lectures";
import { lireBriques } from "./niveau";

// L'accueil de l'élève et la pause. Le temps de jeu ferme le jeu libre, jamais un devoir.

const devoirOuvert = async (tx: Tx, qui: Qui, ici: Date) => {
  const classes = await lireClasses(tx);
  const d = (await mesDefis(tx, qui, classes)).find((x) => !x.fait && etatReel(x, ici) === "ouvert");
  return { classes, defi: d };
};
export async function lireDecors(tx: Tx, eleveId: string): Promise<Decors> {
  const poses = new Set((await tx.select({ slug: t.houseItems.itemSlug }).from(t.houseItems).where(and(eq(t.houseItems.studentId, eleveId), eq(t.houseItems.placed, true)))).map((x) => x.slug));
  return Object.fromEntries(DECORS.map((d) => [d, poses.has(d)])) as Decors;
}

/** « demain », sinon le jour : « lundi ». */
const retour = (reprise: Date, ici: Date) => (joursEntre(ici, reprise) <= 1 ? "demain" : jourNomme(reprise).split(" ")[0]!);

async function motifDe(tx: Tx, eleveId: string, r: Extract<DroitDeJouer, { peut: false }>, ici: Date): Promise<DonneesPause["motif"]> {
  if (r.raison === "trop_tot") return { cle: "tot", heure: heureCourte(r.reprise) };
  if (r.raison === "trop_tard") return { cle: "tard", retour: retour(r.reprise, ici) };
  const [l, m] = [await lireLimites(tx, eleveId), momentLocal(ici)];
  const minutes = ((estFinDeSemaine(m) ? l?.fin : l?.ecole) ?? 0) + (l?.bonusLe === m.jour ? l.bonus : 0);
  return { cle: "fini", minutes, retour: retour(r.reprise, ici) };
}

/** `null` : l'élève peut jouer. */
export async function lirePause(tx: Tx, qui: Qui): Promise<DonneesPause | null> {
  const ici = maintenant();
  const r = await peutJouer(tx, qui.eleveId, { maintenant: ici });
  if (r.peut) return null;
  const { defi } = await devoirOuvert(tx, qui, ici);
  return { decors: await lireDecors(tx, qui.eleveId), motif: await motifDe(tx, qui.eleveId, r, ici), devoir: defi && route("ElvDefi", { id: defi.id }) };
}

/** « Voir l'écran » : ce que l'enfant verra quand son temps sera fini, avec la durée choisie par le parent. */
export async function lirePauseParent(tx: Tx, enfant: { id: string; prenom: string }, minutes: number): Promise<DonneesPause> {
  const temps = route("FamTemps", { id: enfant.id });
  return { decors: await lireDecors(tx, enfant.id), motif: { cle: "fini", minutes, retour: "demain" }, parent: { prenom: enfant.prenom, bilan: route("FamBilan", { id: enfant.id }), temps } };
}

/** Les modèles qui ont leur île. L'île du quiz s'appelle « phare ». */
const ILES = ["mots", "calcul", "paires", "tri", "phrase", "quiz"] as const;
export interface DonneesMonde {
  joueur: { prenom: string; niveau: number; briques: number };
  reel: ReelMonde;
}
export async function lireMonde(tx: Tx, qui: Qui): Promise<DonneesMonde> {
  const ici = maintenant();
  const [eleve, briques, { classes, defi }] = [await lireEleve(tx, qui), await lireBriques(tx, qui.eleveId), await devoirOuvert(tx, qui, ici)];
  const actifs = await modelesActifs(tx);
  const nom = (id: string) => classes.find((c) => c.id === id)?.nom ?? "";
  return {
    joueur: { prenom: eleve.prenom, niveau: eleve.niveau, briques: briques.solde },
    reel: {
      personnage: eleve.personnage,
      avance: briques.avance,
      classe: classes[0]?.nom ?? null,
      mission: defi ? { classe: nom(defi.classe), texte: defi.dueAt ? texte("Monde.avant", { titre: defi.titre, quand: avant(defi.dueAt, ici) }) : defi.titre, lien: route("ElvDefi", { id: defi.id }) } : null,
      fermees: ILES.filter((m) => !actifs.includes(m)).map((m) => (m === "quiz" ? "phare" : m)),
    },
  };
}
