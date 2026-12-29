import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

export const cpt: Registre = {
  CptConnexion: async () => {
    const [{ CptConnexion }, f] = await Promise.all([import("@/ecrans/cpt/CptConnexion/CptConnexion"), import("@/fixtures/CptConnexion")]);
    return (
      <Textes lots={["cpt"]}>
        <CptConnexion {...f.CptConnexion} />
      </Textes>
    );
  },
};
