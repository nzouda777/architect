"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { verifierScore } from "@/server/actions/administration-b";
import { Carte, CoqueEspace, EntetePage, Etiquette, Lien, Ligne, Note, Rang, Texte, Titre, TitreDetail, type Ton } from "@/ui";
import { cheminScores } from "../Admin/vues";
import { Geste } from "../Geste/Geste";
import type { PropsCadre } from "../types";

type Etat = "ok" | "a_verifier" | "valide" | "refuse";
export interface DonneesScores {
  id: string;
  nom: string;
  etat: "brouillon" | "programme" | "ouvert" | "termine";
  debut: string;
  fin: string;
  ligues: {
    id: string;
    annee: number;
    /** Un pseudo, jamais un prénom. `place` vide : hors des cinquante premiers, ou refusé. */
    entrees: { id: string; pseudo: string; finaliste: boolean; etat: Etat; raison: "score_inhabituel" | "double_compte" | null; place: { rang: number; points: number } | null; decidable: boolean }[];
  }[];
}
const TONS: Record<Etat, Ton> = { ok: "attente", a_verifier: "alerte", valide: "reussite", refuse: "neutre" };

/** Les scores d'un tournoi qu'une personne doit voir. Écran absent des maquettes : voir docs/decisions.md. */
export function AdmScores({ utilisateur, visibles, ...s }: PropsCadre & DonneesScores) {
  const t = useTranslations("admin.AdmScores");
  const [fait, setFait] = useState<"valide" | "refuse" | null>(null);
  const [retenus, reste] = [s.ligues.filter((l) => l.entrees.length), s.ligues.some((l) => l.entrees.some((e) => e.decidable && e.etat !== "refuse"))];
  return (
    <CoqueEspace espace="administration" actif="AdminTournois" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage retour={<Lien href={route("AdminTournois")}>{t("retour")}</Lien>} titre={s.nom} sousTitre={t(`etats.${s.etat}`, { debut: s.debut, fin: s.fin })} />
      {fait ? (
        <Note ton="reussite" annonce>
          {t(`fait.${fait}`)}
        </Note>
      ) : null}
      <Note>{t(s.etat === "termine" ? "regleFin" : "regle")}</Note>
      {reste ? null : (
        <Carte>
          <Texte>{t("rien")}</Texte>
        </Carte>
      )}
      {retenus.map((l) => (
        <Carte key={l.id}>
          <Titre niveau={2}>{t("ligue", { n: l.annee })}</Titre>
          <div>
            {l.entrees.map((e, i) => (
              <div key={e.id}>
                <Ligne premiere={i === 0} droite={<Etiquette ton={TONS[e.etat]}>{t(`controle.${e.etat}`)}</Etiquette>}>
                  <TitreDetail titre={e.pseudo} detail={[e.place ? t("place", { rang: e.place.rang, points: e.place.points }) : e.etat === "refuse" ? null : t("sansPlace"), e.finaliste ? t("finaliste") : null, e.raison ? t(`raisons.${e.raison}`) : null].filter(Boolean).join(", ")} />
                </Ligne>
                {e.decidable ? (
                  <Rang>
                    {(e.etat === "refuse" ? (["valide"] as const) : (["valide", "refuse"] as const)).map((decision) => (
                      <Geste
                        key={decision}
                        action={verifierScore}
                        champs={{ inscription: e.id, decision, vu: e.etat }}
                        chemin={cheminScores(s.id)}
                        nom={t(e.etat === "refuse" ? "lever" : `gestes.${decision}`, { pseudo: e.pseudo })}
                        variante={decision === "refuse" ? "r" : "s"}
                        motif
                        reussi={(d) => (d.etat === "fait" ? t(`fait.${d.decision}`) : null)}
                        apres={(d) => {
                          if (d.etat === "fait") setFait(d.decision);
                          return false;
                        }}
                        refuse={() => t("deja")}
                      />
                    ))}
                  </Rang>
                ) : null}
              </div>
            ))}
          </div>
        </Carte>
      ))}
    </CoqueEspace>
  );
}
