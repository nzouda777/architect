import { JOUEUR_DEMO, MISSION_DEMO } from "@/ecrans/jeux/Monde/demonstration";
import { Monde } from "@/ecrans/jeux/Monde/Monde";
import { Apercu, cx } from "@/ui";
import vitrine from "../Vitrine.module.css";
import { Etapes, type DepartInscription } from "./Etapes";
import css from "./Inscription.module.css";

export function Inscription(depart: DepartInscription) {
  return (
    <div className={cx(vitrine.page, vitrine.recit)}>
      <main className={css.page}>
        <Etapes
          {...depart}
          apercu={
            <Apercu className={css.apercu}>
              <Monde joueur={JOUEUR_DEMO} mission={MISSION_DEMO} depart="tri" integre />
            </Apercu>
          }
        />
      </main>
    </div>
  );
}
