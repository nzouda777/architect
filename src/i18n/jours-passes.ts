import { jourMois, jourNomme, joursEntre } from "./dates-prof";

/** « aujourd'hui », « hier », « lundi » dans la semaine, puis « le 18 décembre ». */
export function jourPasse(d: Date, maintenant: Date): string {
  const n = joursEntre(d, maintenant);
  if (n <= 0) return "aujourd'hui";
  if (n === 1) return "hier";
  return n < 7 ? jourNomme(d).split(" ")[0]! : `le ${jourMois(d)}`;
}
/** Le même, au début d'une ligne : « Dimanche », « 18 décembre ». */
export function jourPasseTitre(d: Date, maintenant: Date): string {
  const s = jourPasse(d, maintenant).replace(/^le /, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
