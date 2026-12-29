import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

export const site: Registre = {
  Accueil: async () => {
    const { Accueil } = await import("@/ecrans/site/Accueil/Accueil");
    return (
      <Textes lots={["site", "jeux"]}>
        <Accueil />
      </Textes>
    );
  },
};
