import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

export const eleve: Registre = {
  ElvMaison: async () => {
    const [{ ElvMaison }, f] = await Promise.all([import("@/ecrans/eleve/ElvMaison/ElvMaison"), import("@/fixtures/ElvMaison")]);
    return (
      <Textes lots={["eleve"]}>
        <ElvMaison {...f.ElvMaison} />
      </Textes>
    );
  },
};
