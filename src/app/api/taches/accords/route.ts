import { relancerAccords } from "@/server/ecole/accords";
import { jouer, routeTache } from "@/server/taches/cadre";

export const maxDuration = 60;
/** Sept fois par jour, le jour : une relance pour les parents silencieux depuis sept jours, deux au plus. Rejouée, elle n'écrit à personne une deuxième fois. */
export const GET = routeTache("accords", () =>
  jouer(
    "accords",
    "jour",
    async () => {
      const r = await relancerAccords();
      return { choisis: r.nombre, envoyes: await r.envoyer() };
    },
    { rejouable: true },
  ));
