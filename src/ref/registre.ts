import "server-only";
import type { Registre } from "./types";
import { site } from "./lots/site";
import { cpt } from "./lots/cpt";
import { sys } from "./lots/sys";
import { eleve } from "./lots/eleve";
import { profA } from "./lots/prof-a";
import { profB } from "./lots/prof-b";
import { fam } from "./lots/fam";
import { ecole } from "./lots/ecole";
import { admin } from "./lots/admin";
import { pay } from "./lots/pay";
import { mel } from "./lots/mel";
import { jeux } from "./lots/jeux";
import { ia } from "./lots/ia";

/** Un fichier par lot d'écrans. Ajoute ton écran dans src/ref/lots/<lot>.tsx, jamais ici. */
export const LOTS = { site, cpt, sys, eleve, profA, profB, fam, ecole, admin, pay, mel, jeux, ia };

const registre: Registre = Object.assign(Object.create(null), ...Object.values(LOTS));

export const chargeur = (ecran: string) => registre[ecran];
