import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

type Partie = "JeuMots" | "JeuPhare" | "JeuCalcul" | "JeuTri" | "JeuPaires" | "JeuPhrase" | "JeuIntro" | "JeuFin" | "JeuLettres" | "JeuBingo" | "JeuCartes" | "JeuTrous" | "JeuFrise" | "JeuGeo" | "JeuEnquete";
async function partie(nom: Partie) {
  const [{ Jeu }, f] = await Promise.all([import("@/ecrans/jeux/Jeu/Jeu"), import("@/fixtures/jeux")]);
  return (
    <Textes lots={["jeux"]}>
      <Jeu {...f[nom]} />
    </Textes>
  );
}

export const jeux: Registre = {
  Arcade: async () => {
    const { Arcade } = await import("@/ecrans/jeux/Arcade/Arcade");
    return (
      <Textes lots={["jeux"]}>
        <Arcade briques={340} />
      </Textes>
    );
  },
  Monde: async () => {
    const [{ Monde }, d] = await Promise.all([import("@/ecrans/jeux/Monde/Monde"), import("@/ecrans/jeux/Monde/demonstration")]);
    return (
      <Textes lots={["jeux"]}>
        <Monde joueur={d.JOUEUR_DEMO} mission={d.MISSION_DEMO} />
      </Textes>
    );
  },
  JeuMots: () => partie("JeuMots"),
  JeuPhare: () => partie("JeuPhare"),
  JeuCalcul: () => partie("JeuCalcul"),
  JeuTri: () => partie("JeuTri"),
  JeuPaires: () => partie("JeuPaires"),
  JeuPhrase: () => partie("JeuPhrase"),
  JeuIntro: () => partie("JeuIntro"),
  JeuFin: () => partie("JeuFin"),
  JeuLettres: () => partie("JeuLettres"),
  JeuBingo: () => partie("JeuBingo"),
  JeuCartes: () => partie("JeuCartes"),
  JeuTrous: () => partie("JeuTrous"),
  JeuFrise: () => partie("JeuFrise"),
  JeuGeo: () => partie("JeuGeo"),
  JeuEnquete: () => partie("JeuEnquete"),
};
