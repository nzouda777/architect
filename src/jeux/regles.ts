import { bingo } from "./bingo/regles";
import { calcul } from "./calcul/regles";
import { carte } from "./carte/regles";
import { cartes } from "./cartes/regles";
import { enquete } from "./enquete/regles";
import { frise } from "./frise/regles";
import { atelier } from "./lettres/regles";
import { mots } from "./mots/regles";
import type { Regles } from "./moteur";
import { paires } from "./paires/regles";
import { phrase } from "./phrase/regles";
import { quiz } from "./quiz/regles";
import { tri } from "./tri/regles";
import { trous } from "./trous/regles";

/** Les jeux que le serveur sait corriger, par `games.template_slug`. Un modèle absent d'ici ne s'ouvre pas. */
const REGLES: Record<string, Regles> = { mots, quiz, calcul, tri, paires, phrase, lettres: atelier, bingo, cartes, trous, frise, carte, enquete };
export const reglesDe = (modele: string): Regles | null => (Object.hasOwn(REGLES, modele) ? REGLES[modele]! : null);
export const MODELES_JOUABLES = Object.keys(REGLES);
