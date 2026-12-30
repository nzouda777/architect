"use client";

import { ConfirmerCourriel } from "@/ecrans/cpt/Courriel/ConfirmerCourriel";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";

export const PrfCourriel = ({ prof }: { prof: Prof }) => (
  <CoqueProf prof={prof}>
    <ConfirmerCourriel espace="enseignant" />
  </CoqueProf>
);
