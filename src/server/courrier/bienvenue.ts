import "server-only";
import { count, eq } from "drizzle-orm";
import { melBienvenue } from "@/ecrans/mel/contenus";
import { route } from "@/routes";
import { adressePage } from "@/server/acces/courriels";
import { avecSysteme, t } from "@/server/db";
import { mettreEnFile, viderFile } from "./file";
import { signature } from "./habits";
import { poster } from "./poster";

const GABARIT = "bienvenueClasse";
export const viderBienvenues = (duree = 5_000) =>
  viderFile(GABARIT, async (x) => (x.objet ? poster(GABARIT, x.courriel, melBienvenue({ signature: signature(), adresse: adressePage(route("PrfEleves", { id: x.objet })) }), x.cle) : null), { duree });

/** MelBienvenue : à la toute première classe d'un enseignant, une fois par personne. */
export async function bienvenir(personne: string, classe: string): Promise<void> {
  try {
    const neuf = await avecSysteme("courriel de bienvenue", async (tx) => {
      const [n] = await tx.select({ n: count() }).from(t.classes).where(eq(t.classes.createdBy, personne));
      return n?.n === 1 ? mettreEnFile(tx, [{ gabarit: GABARIT, personne, objet: classe, cle: `bienvenue:${personne}` }]) : 0;
    });
    if (neuf) await viderBienvenues();
  } catch (e) {
    console.error("Courriel de bienvenue remis à plus tard", e instanceof Error ? e.name : "");
  }
}
