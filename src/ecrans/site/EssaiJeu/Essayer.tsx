"use client";

import { useState } from "react";
import { Jeu } from "@/ecrans/jeux/Jeu/Jeu";
import { creerEssai } from "@/jeux/essai";
import type { Source } from "@/jeux/moteur";
import type { DonneesIntro } from "@/jeux/partie";
import { route } from "@/routes";

/** Le vrai jeu, corrigé dans la page. Ses sorties mènent au catalogue, jamais à l'espace élève. */
export function Essayer({ intro, source }: { intro: DonneesIntro; source: Source }) {
  const [essai] = useState(() => ({ ...creerEssai(intro.modele, source), sortie: route("SitJeux") }));
  return <Jeu lieu={{ modele: intro.modele }} intro={intro} essai={essai} />;
}
