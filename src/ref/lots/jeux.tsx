import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

export const jeux: Registre = {
  Monde: async () => {
    const [{ Monde }, d] = await Promise.all([import("@/ecrans/jeux/Monde/Monde"), import("@/ecrans/jeux/Monde/demonstration")]);
    return (
      <Textes lots={["jeux"]}>
        <Monde joueur={d.JOUEUR_DEMO} mission={d.MISSION_DEMO} />
      </Textes>
    );
  },
};
