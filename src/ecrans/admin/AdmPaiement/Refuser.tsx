"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition, type FormEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { refuserRemboursement } from "@/server/actions/pay-equipe";
import { Bouton, Carte, Formulaire, Rang, Texte, Titre, ZoneTexte } from "@/ui";
import css from "./AdmPaiement.module.css";
import { CodeRecent } from "./CodeRecent";

/** Dire non à une demande de remboursement : une réponse pour la personne, un motif pour le journal. */
export function Refuser({ id }: { id: string }) {
  const t = useTranslations("admin.AdmPaiement");
  const message = useMessage();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [textes, setTextes] = useState({ reponse: "", motif: "" });
  const [faux, setFaux] = useState({ reponse: false, motif: false });
  const [reponse, setReponse] = useState<Awaited<ReturnType<typeof refuserRemboursement>> | null>(null);
  const [enCours, demarrer] = useTransition();
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = { reponse: textes.reponse.trim().length < 10, motif: textes.motif.trim().length < 3 };
    setFaux(f);
    if (f.reponse || f.motif) return;
    demarrer(async () => {
      const r = await refuserRemboursement({ paiement: id, ...textes });
      setReponse(r);
      if (r.etat === "ok" && r.donnees.etat === "refusee") router.refresh();
    });
  };
  const zone = (cle: "reponse" | "motif", etiquette: string, erreur: string, max: number) => (
    <ZoneTexte etiquette={etiquette} name={cle} hauteur={80} maxLength={max} autoComplete="off" required value={textes[cle]} erreur={faux[cle] ? erreur : undefined} onChange={(e) => setTextes({ ...textes, [cle]: e.target.value })} />
  );
  return (
    <Carte>
      {ouvert ? (
        <>
          <Titre niveau={2}>{t("refus.titre")}</Titre>
          <Formulaire onSubmit={soumettre} noValidate className={css.form}>
            {zone("reponse", t("refus.reponse"), t("refus.reponseFausse"), 400)}
            <Texte taille={15} gris>
              {t("refus.aide")}
            </Texte>
            {zone("motif", t("motif"), t("motifFaux"), 300)}
            {reponse?.etat === "confirmation" ? <CodeRecent id={id} /> : null}
            <Souci>{reponse?.etat === "ok" ? (reponse.donnees.etat === "absente" ? t("refus.absente") : null) : reponse?.etat === "confirmation" ? null : message(reponse)}</Souci>
            <Rang>
              <Bouton type="submit" variante="r" enCours={enCours}>
                {t("refus.confirmer")}
              </Bouton>
              <Bouton variante="s" disabled={enCours} onClick={() => setOuvert(false)}>
                {t("annuler")}
              </Bouton>
            </Rang>
          </Formulaire>
        </>
      ) : (
        <Bouton variante="s" bloc onClick={() => setOuvert(true)}>
          {t("refus.ouvrir")}
        </Bouton>
      )}
    </Carte>
  );
}
