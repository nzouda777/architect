import "server-only";
import { MODELES_ARCADE, type PropsArcade } from "@/ecrans/jeux/Arcade/Arcade";
import type { Tx } from "@/server/db";
import type { Qui } from "@/server/eleve/commun";
import { lireBriques } from "@/server/eleve/niveau";
import { modelesActifs } from "@/server/modeles";
import { mesEquipes } from "./equipes";

/** L'archipel du savoir d'un élève : ses briques, et les jeux que l'équipe laisse ouverts. */
export async function lireArcade(tx: Tx, qui: Qui): Promise<PropsArcade> {
  const { solde } = await lireBriques(tx, qui.eleveId);
  const actifs = await modelesActifs(tx);
  return { briques: solde, reel: { fermees: MODELES_ARCADE.filter((m) => !actifs.includes(m)), equipe: (await mesEquipes(tx, qui)).find((e) => e.modele === "enquete")?.id ?? null } };
}
