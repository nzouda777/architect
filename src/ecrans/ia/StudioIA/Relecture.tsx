"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { route } from "@/routes";
import { Aller, Texte } from "@/ui";
import { BORNES_IA, type ClasseVue, type TypeVue } from "../contrats";
import type { GestesIA } from "../gestes";
import { Apercu } from "../MoteurIA/Apercu";
import { Details, useFaute } from "../MoteurIA/Proposition";
import { useLignes } from "../useLignes";
import { styleSuite } from "./StudioIA";
import css from "./StudioIA.module.css";

type Props = { v: TypeVue; titre: string; gestes?: GestesIA; modifiable: boolean; classe: ClasseVue | null; precedent: () => void; publier: (jeu: string) => void };

/** Étape 4 : chaque ligne se corrige et se valide. Sans toutes les validations, rien ne part. */
export function Relecture({ v, titre, gestes, modifiable, classe, precedent, publier }: Props) {
  const t = useTranslations("ia.StudioIA");
  const tia = useTranslations("ia");
  const texteFaute = useFaute();
  const x = useLignes(v, gestes, (cle) => tia(`erreurs.${cle}`));
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [fini, setFini] = useState(false);
  const gardees = x.lignes.filter((l) => l.garde);
  const reste = gardees.filter((l) => !l.validee).length;
  const peu = gestes !== undefined && gardees.length < BORNES_IA[v.type].min;
  const publie = !gestes && fini;
  const bloque = reste > 0 || peu || publie || x.occupe || !modifiable;
  const nom = classe?.nom ?? "";
  const message = publie ? t("messagePublie", { classe: nom }) : reste ? t("reste", { n: reste }) : peu ? tia("MoteurIA.jeu.gardez", { n: BORNES_IA[v.type].min }) : t("pret");
  const simple = v.type === "tri";
  return (
    <>
      <div className={css.colonnes}>
        <div className={css.relecture}>
          <h2 className={css.sousTitre}>{t("relire")}</h2>
          <Texte>{t("relireTexte")}</Texte>
          {x.lignes.map((l) => {
            const fautes = x.fautes.filter((f) => f.ligne === l.id);
            return (
              <div key={l.id} className={css.ligne} style={l.garde ? undefined : { opacity: 0.5 }}>
                <input type="text" aria-label={t(simple ? "element" : "contenu")} aria-invalid={fautes.length > 0 || undefined} value={l.a} readOnly={!modifiable} onChange={(e) => x.changer(l.id, { a: e.target.value })} onBlur={() => l.doute === "corrigee" && x.enregistrer()} className={css.saisie} />
                {simple ? (
                  <select aria-label={t("reponse")} value={l.b} disabled={!modifiable} onChange={(e) => x.enregistrer(x.changer(l.id, { b: e.target.value }))} className={css.reponse}>
                    {v.etals.map((e) => (
                      <option key={e}>{e}</option>
                    ))}
                  </select>
                ) : null}
                <button
                  type="button"
                  aria-pressed={l.validee}
                  disabled={!l.garde || x.occupe || !modifiable}
                  onClick={() => x.enregistrer(x.changer(l.id, { validee: !l.validee }))}
                  className={css.valider}
                  style={l.validee ? { background: "#2340C8", color: "#FFFFFF" } : { background: "#FFFFFF", color: "#2340C8" }}
                >
                  {t(l.validee ? "valide" : "valider")}
                </button>
                {gestes ? (
                  <>
                    <button type="button" disabled={x.occupe || !modifiable} onClick={() => x.enregistrer(x.changer(l.id, { garde: !l.garde, validee: false }))} className={css.bouton}>
                      {t(l.garde ? "retirer" : "remettre")}
                    </button>
                    <div className={css.detail}>
                      {simple ? null : <strong className={css.notionTitre}>{tia(`MoteurIA.types.${v.type}.detail`, { b: l.b })}</strong>}
                      <span>{t("source", { n: l.phrase, texte: l.source })}</span>
                      {simple ? null : <Details l={l} v={v} ouverte={ouverte === l.id} ouvrir={() => setOuverte(ouverte === l.id ? null : l.id)} modifiable={modifiable} changer={(avec) => x.changer(l.id, avec)} enregistrer={() => x.enregistrer()} />}
                      {l.doute && l.garde ? (
                        <p className={css.doute}>
                          <strong>{tia("doutes.titre")}</strong> : {tia(`doutes.${l.doute}`)}
                        </p>
                      ) : null}
                      {fautes.map((f, i) => (
                        <p key={i} role="alert" className={css.faute}>
                          {texteFaute(f, v.type)}
                        </p>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className={css.voit}>
          <h2 className={css.sousTitre}>{t("voit")}</h2>
          {simple ? (
            <div className={css.tableau}>
              <strong className={css.tableauTitre}>{titre}</strong>
              {gardees[0] ? <div className={css.element}>{gardees[0].a}</div> : null}
              <div className={css.etals} style={{ gridTemplateColumns: `repeat(${Math.max(1, v.etals.length)}, minmax(0, 1fr))` }}>
                {v.etals.map((e) => (
                  <div key={e} className={css.etal}>
                    {e}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <Apercu type={v.type} lignes={gardees} etals={v.etals} />
          )}
          <p aria-live="polite" className={css.message} style={{ background: publie ? "#BFE8CB" : "#FFE08A" }}>
            {message}
          </p>
          {x.fautes
            .filter((f) => !f.ligne)
            .map((f, i) => (
              <Souci key={i}>{texteFaute(f, v.type)}</Souci>
            ))}
          <Souci>{x.souci}</Souci>
          {/* L'archipel demande une session d'élève : un adulte y serait refusé. Le lien reste dans la maquette. */}
          {gestes ? null : (
            <Aller href={route("Monde")} className={css.gras}>
              {t("archipel")}
            </Aller>
          )}
        </div>
      </div>
      <div className={css.pied}>
        <button type="button" onClick={precedent} className={css.precedente} style={{ color: "#141B3D" }}>
          {t("precedente")}
        </button>
        <button type="button" onClick={() => (gestes ? x.valider(publier) : setFini(true))} disabled={bloque} className={css.suivante} style={styleSuite(bloque)}>
          {publie ? t("publie") : classe ? t("publier", { classe: nom }) : t("creerClasse")}
        </button>
      </div>
    </>
  );
}
