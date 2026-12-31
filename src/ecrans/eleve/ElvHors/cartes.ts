import type { useTranslations } from "next-intl";
import type { Paquet } from "@/jeux/hors/paquet";

/** « Le défi de ta classe », « Le jeu du jour », ou la matière. */
export function detailsDe(p: Paquet, t: ReturnType<typeof useTranslations<"eleve.ElvHors">>, m: ReturnType<typeof useTranslations<"jeux.Partie">>) {
  const jour = p.jeux.find((j) => !j.defi)?.partie;
  return (j: Paquet["jeux"][number]): string => {
    const cle = `matieres.${j.matiere}` as "matieres.francais";
    return j.defi ? t("defi") : j.partie === jour ? t("jour") : m.has(cle) ? m(cle) : t("jeu");
  };
}
