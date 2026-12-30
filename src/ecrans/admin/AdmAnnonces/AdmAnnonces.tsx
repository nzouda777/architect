"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { publierAnnonce, retirerAnnonceProgrammee } from "@/server/actions/administration-b";
import { Bouton, Carte, Case, Champ, Colonnes, CoqueEspace, EntetePage, Formulaire, Ligne, Note, Rang, Texte, Titre, TitreDetail, ZoneTexte } from "@/ui";
import { Geste } from "../Geste/Geste";
import type { PropsCadre } from "../types";
import css from "./AdmAnnonces.module.css";
import { MESSAGE_MAX, PUBLICS, type Public } from "./publics";

export interface DonneesAnnonces {
  depart: { message: string; publics: Public[]; du: string; au: string };
  /** `null` : la maquette n'a pas cette liste. */
  annonces: { id: string; message: string; publics: Public[]; du: string; au: string; commerciale: boolean }[] | null;
}

export function AdmAnnonces({ utilisateur, visibles, depart, annonces }: PropsCadre & DonneesAnnonces) {
  const t = useTranslations("admin.AdmAnnonces");
  const router = useRouter();
  const dire = useMessage();
  const [message, setMessage] = useState(depart.message);
  const [publics, setPublics] = useState<readonly Public[]>(depart.publics);
  const [commerciale, setCommerciale] = useState(false);
  const [du, setDu] = useState(depart.du);
  const [au, setAu] = useState(depart.au);
  const [reponse, setReponse] = useState<Reponse<{ etat: "programmee" | "commerciale" }> | null>(null);
  const [enCours, demarrer] = useTransition();
  const faux = reponse?.etat === "invalide" ? reponse.champs : {};
  const connus = ["message", "publics", "du", "au"].some((c) => c in faux);
  const issue = reponse?.etat === "ok" ? reponse.donnees.etat : null;
  const interdite = commerciale && publics.includes("eleves");
  const noms = (l: readonly Public[]) => l.map((p) => t(`publics.${p}`)).join(", ");
  return (
    <CoqueEspace espace="administration" actif="AdmAnnonces" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage titre={t("titre")} />
      <Colonnes
        large={
          <>
            <Carte>
              <Formulaire
                noValidate
                className={css.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  demarrer(async () => {
                    const r = await publierAnnonce({ message, publics: [...publics], commerciale, du, au });
                    setReponse(r);
                    if (r.etat === "ok" && r.donnees.etat === "programmee") {
                      setMessage("");
                      setCommerciale(false);
                      router.refresh();
                    }
                  });
                }}
              >
                <ZoneTexte etiquette={t("message")} hauteur={90} name="message" maxLength={MESSAGE_MAX} autoComplete="off" value={message} onChange={(e) => setMessage(e.target.value)} erreur={"message" in faux ? t("erreurs.message") : undefined} />
                <Titre niveau={3}>{t("qui")}</Titre>
                {PUBLICS.map((p) => (
                  <Case key={p} actif={publics.includes(p)} onChange={(v) => setPublics(PUBLICS.filter((x) => (x === p ? v : publics.includes(x))))}>
                    {t(`publics.${p}`)}
                  </Case>
                ))}
                {annonces ? (
                  <Case actif={commerciale} onChange={setCommerciale}>
                    {t("commerciale")}
                  </Case>
                ) : null}
                <Rang>
                  <Champ etiquette={t("du")} className={css.date} name="du" autoComplete="off" value={du} onChange={(e) => setDu(e.target.value)} erreur={"du" in faux ? t("erreurs.date") : undefined} />
                  <Champ etiquette={t("au")} className={css.date} name="au" autoComplete="off" value={au} onChange={(e) => setAu(e.target.value)} erreur={"au" in faux ? t(faux.au === "ordre" ? "erreurs.ordre" : "erreurs.date") : undefined} />
                </Rang>
                <Souci>{interdite || issue === "commerciale" ? t("interdite") : "publics" in faux ? t("erreurs.publics") : connus ? null : dire(reponse)}</Souci>
                {issue === "programmee" ? (
                  <Note ton="reussite" annonce>
                    {t("faite")}
                  </Note>
                ) : null}
                <Bouton type="submit" variante="y" grand className={css.envoi} enCours={enCours}>
                  {t("programmer")}
                </Bouton>
              </Formulaire>
            </Carte>
            {annonces ? (
              <Carte>
                <Titre niveau={2}>{t("programmees")}</Titre>
                {annonces.length ? null : <Texte>{t("aucune")}</Texte>}
                <div>
                  {annonces.map((x, i) => (
                    <Ligne
                      key={x.id}
                      premiere={i === 0}
                      droite={<Geste action={retirerAnnonceProgrammee} champs={{ annonce: x.id }} chemin={route("AdmAnnonces")} nom={t("retirer")} envoyer={t("confirmerRetrait")} variante="s" reussi={(d) => (d.etat === "retiree" ? t("retiree") : null)} refuse={() => t("deja")} />}
                    >
                      <TitreDetail titre={x.message} detail={[t("periode", { du: x.du, au: x.au }), noms(x.publics), x.commerciale ? t("estCommerciale") : null].filter(Boolean).join(". ")} />
                    </Ligne>
                  ))}
                </div>
              </Carte>
            ) : null}
          </>
        }
        etroite={
          <Carte>
            <Titre niveau={2}>{t("apercu")}</Titre>
            <Note ton="attente" icone="cloche">
              {message.trim() || t("apercuVide")}
            </Note>
            <Texte taille={15} gris>
              {t("regle")}
            </Texte>
            {annonces ? (
              <Texte taille={15} gris>
                {t("affichage")}
              </Texte>
            ) : null}
          </Carte>
        }
      />
    </CoqueEspace>
  );
}
