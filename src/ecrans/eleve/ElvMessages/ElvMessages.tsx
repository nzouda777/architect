"use client";

import { useTranslations } from "next-intl";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { ouvrirNouvelle } from "@/server/actions/eleve";
import { Bouton, Carte, CoqueEleve, Ligne, Rang, RondIcone, Texte, TitreDetail, type Eleve, type NomIcone, type TonRond } from "@/ui";
import commun from "../commun.module.css";
import { Entete } from "../Entete";

export type GenreNouvelle = "defi" | "badge" | "ligue" | "correction" | "autre";
export interface Nouvelle {
  id: string;
  genre: GenreNouvelle;
  titre: string;
  /** « Aujourd'hui », « Dimanche ». */
  quand: string;
  lue: boolean;
}
const DESSINS: Record<GenreNouvelle, { icone: NomIcone; ton?: TonRond }> = {
  defi: { icone: "drapeau", ton: "attente" },
  badge: { icone: "etoile", ton: "reussite" },
  ligue: { icone: "trophee" },
  correction: { icone: "coche", ton: "reussite" },
  autre: { icone: "cloche" },
};

export function ElvMessages({ eleve, nouvelles }: { eleve: Eleve; nouvelles: Nouvelle[] }) {
  const t = useTranslations("eleve.ElvMessages");
  return (
    <CoqueEleve eleve={eleve}>
      <Entete titre={t("titre")} />
      <Carte marge={28}>
        {nouvelles.length ? (
          <div>
            {nouvelles.map((n, i) => (
              <Ligne key={n.id} premiere={i === 0} droite={<Voir nouvelle={n} jaune={i === 0 && !n.lue} />}>
                <Rang uneLigne>
                  <RondIcone {...DESSINS[n.genre]} taille={48} />
                  <TitreDetail titre={n.titre} detail={n.quand} />
                </Rang>
              </Ligne>
            ))}
          </div>
        ) : (
          <Texte taille={18}>{t("vide")}</Texte>
        )}
      </Carte>
    </CoqueEleve>
  );
}

/** Marque la nouvelle comme lue, puis ouvre l'écran dont elle parle. C'est le serveur qui choisit la page. */
function Voir({ nouvelle, jaune }: { nouvelle: Nouvelle; jaune: boolean }) {
  const t = useTranslations("eleve.ElvMessages");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(ouvrirNouvelle);
  return (
    <form action={envoyer} className={commun.form}>
      <input type="hidden" name="nouvelle" value={nouvelle.id} />
      <Bouton type="submit" variante={jaune ? "y" : "s"} enCours={enCours} aria-label={t("vers", { titre: nouvelle.titre })}>
        {t("voir")}
      </Bouton>
      <Souci>{message(reponse)}</Souci>
    </form>
  );
}
