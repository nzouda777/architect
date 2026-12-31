import "server-only";
import type { Contenu } from "@/ecrans/mel/rendre";
import { ecrits } from "./habits";
import { envoyer, type Piece } from "./index";

/** Envoie un courriel des maquettes, en HTML et en texte. Un échec est noté avec le nom du gabarit, jamais avec l'adresse. */
export async function poster(gabarit: string, a: string, contenu: Contenu, cle?: string, pieces?: Piece[]): Promise<boolean> {
  try {
    await envoyer({ a, ...ecrits(contenu), cle, pieces });
    return true;
  } catch {
    console.error(`Courriel « ${gabarit} » non envoyé`);
    return false;
  }
}
