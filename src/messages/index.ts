import commun from "./fr-CA/commun.json";
import courriels from "./fr-CA/courriels.json";
import taches from "./fr-CA/taches.json";
import site from "./fr-CA/site.json";
import cpt from "./fr-CA/cpt.json";
import sys from "./fr-CA/sys.json";
import eleve from "./fr-CA/eleve.json";
import profA from "./fr-CA/prof-a.json";
import profB from "./fr-CA/prof-b.json";
import fam from "./fr-CA/fam.json";
import ecole from "./fr-CA/ecole.json";
import admin from "./fr-CA/admin.json";
import pay from "./fr-CA/pay.json";
import mel from "./fr-CA/mel.json";
import jeux from "./fr-CA/jeux.json";
import ia from "./fr-CA/ia.json";

// Un fichier par lot, pour que plusieurs personnes travaillent sans se gêner. Le nom du lot est l'espace de noms :
// useTranslations("cpt.CptConnexion") lit src/messages/fr-CA/cpt.json, clé « CptConnexion ».
// Pour l'anglais : un dossier en-CA avec les mêmes fichiers.
export const messages = {
  commun,
  site,
  cpt,
  sys,
  eleve,
  "prof-a": profA,
  "prof-b": profB,
  fam,
  ecole,
  admin,
  pay,
  mel,
  jeux,
  ia,
  /** Lu par le serveur seulement. */
  courriels,
  taches,
};

export type Messages = typeof messages;
export type Lot = Exclude<keyof Messages, "commun">;
