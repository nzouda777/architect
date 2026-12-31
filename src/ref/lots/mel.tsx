import type { Registre } from "../types";

const NOMS = ["MelLien", "MelAccord", "MelBienvenue", "MelRecu", "MelEchec", "MelRenouv", "MelArret", "MelBilan", "MelInvite", "MelFacture", "MelRemb"];
export const mel: Registre = Object.fromEntries(
  NOMS.map((nom) => [
    nom,
    async () => {
      const [{ Mel }, { MEL }] = await Promise.all([import("@/ecrans/mel/Mel"), import("@/fixtures/mel")]);
      return <Mel contenu={MEL[nom]!} />;
    },
  ]),
);
