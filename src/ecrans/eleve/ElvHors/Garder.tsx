"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { envoyer, garder, possible, ranger, type Bilan } from "@/jeux/hors/appareil";
import { lirePaquet, lireParties } from "@/jeux/hors/magasin";
import type { Paquet } from "@/jeux/hors/paquet";
import { Bouton, Carte, Note, Texte, type Eleve } from "@/ui";
import { cheminJeu } from "../jeux";
import { usePret } from "../Espace";
import { detailsDe } from "./cartes";
import { ElvHors } from "./ElvHors";

type Fait = Awaited<ReturnType<typeof garder>>;

/** Avec Internet : garder des jeux pour plus tard, et envoyer ce qui a été joué. */
export function Garder({ eleve, cle }: { eleve: Eleve; cle: string }) {
  const t = useTranslations("eleve.ElvHors");
  const m = useTranslations("jeux.Partie");
  const pret = usePret();
  const [paquet, setPaquet] = useState<Paquet | null>(null);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [fait, setFait] = useState<Fait | null>(null);
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    let ici = true;
    void (async () => {
      if (!possible()) return;
      await ranger(cle);
      const b = (await lireParties()).some((p) => p.cle === cle && p.finie) ? await envoyer(cle) : null;
      const p = await lirePaquet();
      if (!ici) return;
      setBilan(b);
      setPaquet(p);
    })().catch(() => null);
    return () => {
      ici = false;
    };
  }, [cle]);
  const lancer = async () => {
    setOccupe(true);
    const r = await garder();
    setFait(r);
    if (r.etat === "garde") setPaquet(await lirePaquet().catch(() => null));
    setOccupe(false);
  };
  const detail = paquet && detailsDe(paquet, t, m);
  return (
    <ElvHors
      eleve={eleve}
      titre={t("garder.titre")}
      texte={t("garder.texte")}
      // Avec Internet, on joue au vrai jeu : le serveur corrige à chaque geste. Sans réseau, ce lien ramène ici, à la liste gardée.
      jeux={(paquet?.jeux ?? []).filter((j) => !j.defi).map((j) => ({ cle: j.partie, titre: j.titre, detail: detail!(j), href: cheminJeu(j.modele) }))}
      avant={
        <>
          {bilan?.comptees ? (
            <Note ton="reussite" annonce>
              {t("arrive", { nombre: bilan.comptees, briques: bilan.briques })}
            </Note>
          ) : null}
          {bilan?.refusees ? <Note annonce>{t("pasCompte", { nombre: bilan.refusees })}</Note> : null}
          {bilan?.restent ? <Note annonce>{t("encoreIci")}</Note> : null}
          <Carte>
            <Texte taille={18}>{paquet ? t("garder.gardes", { nombre: paquet.jeux.length, defis: paquet.jeux.filter((j) => j.defi).length }) : t("garder.rien")}</Texte>
            {fait ? (
              <Note ton={fait.etat === "garde" ? "reussite" : undefined} annonce>
                {t(`garder.${fait.etat}`)}
              </Note>
            ) : null}
            <Bouton variante="y" grand onClick={() => void lancer()} enCours={occupe} disabled={!pret}>
              {t(paquet ? "garder.encore" : "garder.bouton")}
            </Bouton>
            <Texte taille={16} gris>
              {t("garder.partage")}
            </Texte>
          </Carte>
        </>
      }
    />
  );
}
