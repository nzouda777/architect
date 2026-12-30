import { Barre } from "@/ui";
import css from "./Mesure.module.css";

/** Une notion, son pourcentage et sa barre. Sous 60 %, elle est à soutenir. */
export function Mesure({ nom, taux, epaisse, forte = "bleu" }: { nom: string; taux: number; epaisse?: boolean; forte?: "bleu" | "vert" }) {
  return (
    <div>
      <div className={css.ligne}>
        <strong>{nom}</strong>
        <span>{taux} %</span>
      </div>
      <Barre epaisse={epaisse} valeur={taux} couleur={taux < 60 ? "ambre" : forte} />
    </div>
  );
}
