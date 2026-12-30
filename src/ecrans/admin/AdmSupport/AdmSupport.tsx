"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { changerEtatDemande, repondreSupport } from "@/server/actions/administration-b";
import { Aller, Bouton, BoutonLien, Carte, CoqueEspace, cx, EntetePage, Etiquette, Formulaire, Lien, Ligne, Note, Rang, Texte, Titre, TitreDetail, ZoneTexte, type NomIcone, type Ton } from "@/ui";
import type { PropsCadre } from "../types";
import css from "./AdmSupport.module.css";

type Etat = "urgent" | "nouveau" | "en_cours" | "clos";
const TONS: Record<Etat, Ton> = { urgent: "alerte", nouveau: "attente", en_cours: "info", clos: "neutre" };
export const REPONSE_MAX = 5000;

interface Demande {
  id: string;
  sujet: string;
  close: boolean;
  /** Note interne : jamais envoyée. */
  note: string | null;
  /** `null` : la personne n'a pas de compte. */
  fiche: string | null;
  messages: { id: string; equipe: boolean; texte: string; quand: string }[];
}
export interface DonneesSupport {
  ouvertes: number;
  /** La liste montre les demandes closes. */
  closes: boolean;
  /** `client` : « Julie Bergeron, parent ». */
  demandes: { id: string; sujet: string; client: string; etat: Etat }[];
  choisie: Demande | null;
}
/** Texte et icône de la maquette. */
type Exemple = { reponse: string; icone: NomIcone };

const adresse = (v: Record<string, string>) => `${route("AdmSupport")}?${new URLSearchParams(v)}`;

function Fil({ demande: d, exemple }: { demande: Demande; exemple?: Exemple }) {
  const t = useTranslations("admin.AdmSupport");
  const router = useRouter();
  const message = useMessage();
  const [texte, setTexte] = useState(exemple?.reponse ?? "");
  const [reponse, setReponse] = useState<Reponse<{ etat: "repondu" | "close" }> | null>(null);
  const [change, setChange] = useState<Reponse<{ etat: "fait" | "deja"; vers: "clos" | "en_cours" }> | null>(null);
  const [presse, setPresse] = useState<"envoi" | "etat">("envoi");
  const [enCours, demarrer] = useTransition();
  const envoyer = () => {
    setPresse("envoi");
    setChange(null);
    demarrer(async () => {
      const r = await repondreSupport({ demande: d.id, texte });
      setReponse(r);
      if (r.etat !== "ok") return;
      if (r.donnees.etat === "repondu") setTexte("");
      router.refresh();
    });
  };
  const changer = (vers: "clos" | "en_cours") => {
    setPresse("etat");
    setReponse(null);
    demarrer(async () => {
      const r = await changerEtatDemande({ demande: d.id, vers });
      setChange(r);
      if (r.etat === "ok") router.refresh();
    });
  };
  const vide = reponse?.etat === "invalide" && "texte" in reponse.champs;
  const envoye = reponse?.etat === "ok" ? reponse.donnees.etat : null;
  const fait = change?.etat === "ok" ? change.donnees : null;
  return (
    <Carte id="demande">
      <Titre niveau={2}>{d.sujet}</Titre>
      {d.messages.map((m) => (
        <div key={m.id} className={cx(css.bulle, m.equipe && css.equipe)}>
          {m.texte}
          <div className={css.quand}>{m.quand}</div>
        </div>
      ))}
      {d.note ? <Note icone={exemple?.icone ?? "personne"}>{t("fiche", { note: d.note })}</Note> : null}
      {envoye === "repondu" ? (
        <Note ton="reussite" annonce>
          {t("envoye")}
        </Note>
      ) : null}
      {fait?.etat === "fait" ? (
        <Note ton="reussite" annonce>
          {t(`fait.${fait.vers}`)}
        </Note>
      ) : null}
      <Souci>{envoye === "close" ? t("entreTemps") : fait?.etat === "deja" ? t("deja") : vide ? null : (message(reponse) ?? message(change))}</Souci>
      {d.close ? (
        <Rang>
          <Bouton variante="s" enCours={enCours} onClick={() => changer("en_cours")}>
            {t("rouvrir")}
          </Bouton>
          {d.fiche ? (
            <BoutonLien variante="s" href={d.fiche}>
              {t("voirFiche")}
            </BoutonLien>
          ) : null}
        </Rang>
      ) : (
        <Formulaire
          noValidate
          className={css.form}
          onSubmit={(e) => {
            e.preventDefault();
            envoyer();
          }}
        >
          <ZoneTexte etiquette={t("reponse")} name="texte" maxLength={REPONSE_MAX} autoComplete="off" value={texte} onChange={(e) => setTexte(e.target.value)} erreur={vide ? t("reponseVide") : undefined} />
          <Rang>
            <Bouton type="submit" disabled={enCours} enCours={enCours && presse === "envoi"}>
              {t("envoyer")}
            </Bouton>
            {d.fiche ? (
              <BoutonLien variante="s" href={d.fiche}>
                {t("voirFiche")}
              </BoutonLien>
            ) : null}
            <Bouton variante="s" disabled={enCours} enCours={enCours && presse === "etat"} onClick={() => changer("clos")}>
              {t("clore")}
            </Bouton>
          </Rang>
        </Formulaire>
      )}
    </Carte>
  );
}

export function AdmSupport({ utilisateur, visibles, exemple, ...s }: PropsCadre & DonneesSupport & { exemple?: Exemple }) {
  const t = useTranslations("admin.AdmSupport");
  return (
    <CoqueEspace espace="administration" actif="AdmSupport" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage titre={t("titre")} sousTitre={t("ouvertes", { n: s.ouvertes })} />
      <div className={css.colonnes}>
        <div className={css.liste}>
          <Carte>
            {s.closes ? <Titre niveau={2}>{t("closes")}</Titre> : null}
            {s.demandes.length ? (
              <div>
                {s.demandes.map((d, i) => (
                  <Ligne key={d.id} premiere={i === 0} droite={<Etiquette ton={TONS[d.etat]}>{t(`etats.${d.etat}`)}</Etiquette>}>
                    <Aller href={`${adresse({ ...(s.closes ? { closes: "1" } : {}), demande: d.id })}#demande`} aria-current={!exemple && d.id === s.choisie?.id ? "true" : undefined} className={css.lien}>
                      <TitreDetail titre={d.sujet} detail={d.client} />
                    </Aller>
                  </Ligne>
                ))}
              </div>
            ) : (
              <Texte>{t(s.closes ? "aucuneClose" : "aucune")}</Texte>
            )}
            {exemple ? null : <Lien href={s.closes ? route("AdmSupport") : adresse({ closes: "1" })}>{t(s.closes ? "voirOuvertes" : "voirCloses")}</Lien>}
          </Carte>
        </div>
        <div className={css.fil}>{s.choisie ? <Fil key={s.choisie.id} demande={s.choisie} exemple={exemple} /> : null}</div>
      </div>
    </CoqueEspace>
  );
}
