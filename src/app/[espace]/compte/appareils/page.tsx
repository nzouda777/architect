import { CptAppareils } from "@/ecrans/cpt/CptAppareils/CptAppareils";
import { momentPhrase, momentTitre } from "@/i18n/dates";
import { initiales } from "@/i18n/initiales";
import { lireAppareils } from "@/server/acces/appareils";
import { maintenant } from "@/server/horloge";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptAppareils");

export default definirPage({ nom: "cpt.CptAppareils", acces: { genre: "adulte", espace: "choisi" } }, async ({ qui, lire }) => {
  const { sessions, essais } = await lire((tx) => lireAppareils(tx, qui));
  const ensemble = (...parts: (string | null)[]) => parts.filter(Boolean).join(", ");
  return (
    <Textes lots={["cpt"]}>
      <CptAppareils
        espace={qui.espace}
        utilisateur={{ nom: qui.nom, initiales: initiales(qui.nom) }}
        sessions={sessions.map((s) => ({ id: s.id, nom: ensemble(s.appareil, s.lieu), ici: s.ici, vue: momentPhrase(s.vueLe, maintenant()) }))}
        essais={essais.map((e) => ({ id: e.id, moment: momentTitre(e.le, maintenant()), detail: ensemble(e.appareil, e.lieu), raison: e.raison, reussi: e.resultat === "reussi" }))}
      />
    </Textes>
  );
});
