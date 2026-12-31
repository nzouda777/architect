"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import impression from "@/ecrans/prof-a/commun.module.css";
import { Papier } from "@/ecrans/prof-a/Impression";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { exporterJeu } from "@/server/actions/prof-b";
import { Bouton, Carte, Case, ChoixCartes, Colonnes, cx, EntetePage, Formulaire, Icone, Lien, Note, Texte, Titre } from "@/ui";
import { FORMATS, type FicheVue, type Format, type OptionsFiche, type Quota } from "../contrats";
import { aDeuxNiveaux } from "../composition";
import { Fiche } from "../Fiche";
import css from "./PrfExport.module.css";

/** Un tableau à imprimer : les résultats d'un défi, ou le bilan d'un élève. */
export type TableauVue = { titre: string; sous: string; colonnes: readonly [string, string]; lignes: (readonly [string, string])[]; notes: string[]; retour: { href: string; texte: string }; entete: string };
export type ExportVue = {
  id: string;
  /** Formats que l'application sait fabriquer aujourd'hui. Absent sur `/ref`, où tout est montré comme prêt. */
  offerts?: readonly Format[];
  quota?: Quota;
} & ({ genre: "jeu"; fiche: FicheVue } | { genre: "tableau"; tableau: TableauVue });

const COCHES = ["corrige", "gros", "niveaux"] as const;

export function PrfExport({ prof, vue: v }: { prof: Prof; vue: ExportVue }) {
  const t = useTranslations("prof-b.PrfExport");
  const c = useTranslations("prof-b.commun");
  const f = useTranslations("prof-b.fiche");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(exporterJeu);
  const [format, setFormat] = useState<Format>(v.genre === "tableau" ? "pdf" : "docx");
  const [options, setOptions] = useState<OptionsFiche>({ corrige: true, gros: false, niveaux: true });
  const [papier, setPapier] = useState<object | null>(null);
  const jeu = v.genre === "jeu" ? v.fiche : null;
  // PowerPoint a une seule taille et un seul niveau. Un jeu sans version plus simple ne la propose pas.
  const coches = COCHES.filter((x) => x === "corrige" || (format !== "pptx" && (x === "gros" || (jeu !== null && aDeuxNiveaux(jeu)))));
  const offert = !v.offerts || (jeu !== null && v.offerts.includes(format));
  const fini = v.quota?.max != null && v.quota.reste <= 0;
  const imprimer = (variante: "s" | "y") => (
    <Bouton variante={variante} grand={variante === "y"} bloc onClick={() => setPapier({})}>
      <Icone nom="imprimante" />
      {t("imprimer")}
    </Bouton>
  );
  return (
    <CoqueProf prof={prof} actif="PrfBiblio" className={impression.imprimable}>
      <EntetePage retour={<Lien href={v.genre === "jeu" ? route("PrfBiblio") : v.tableau.retour.href}>{v.genre === "jeu" ? c("retourBiblio") : v.tableau.retour.texte}</Lien>} titre={v.genre === "jeu" ? t("titre", { titre: v.fiche.titre }) : v.tableau.entete} />
      <Colonnes
        large={
          <Carte>
            <Formulaire noValidate onSubmit={soumettre(envoyer)} className={form.form}>
              <Titre niveau={2}>{t("format")}</Titre>
              <ChoixCartes min={170} etiquette={t("format")} valeur={format} onChange={setFormat} options={FORMATS.map((x) => ({ valeur: x, texte: t(x), detail: t(`${x}Detail`) }))} />
              <input type="hidden" name="jeu" value={v.id} />
              <input type="hidden" name="format" value={format} />
              {jeu ? (
                <>
                  <Titre niveau={2}>{t("contenu")}</Titre>
                  {coches.map((x) => (
                    <Case key={x} nom={x} actif={options[x]} onChange={(oui) => setOptions({ ...options, [x]: oui })}>
                      {t(x !== "corrige" ? x : format === "pptx" ? "corrigePptx" : jeu.modele === "cartes" ? "corrigeCartes" : x)}
                    </Case>
                  ))}
                </>
              ) : null}
              {offert ? (
                <>
                  {fini ? <Note ton="attente">{c("quotaFini", { n: v.quota?.max ?? 0, date: v.quota?.repart ?? "" })}</Note> : v.quota?.max != null ? <Texte taille={15}>{c("quota", { n: v.quota.reste })}</Texte> : null}
                  <Bouton type="submit" variante="y" grand bloc enCours={enCours} disabled={fini}>
                    {c("exporter")}
                  </Bouton>
                  <div role="status">{enCours ? <Texte taille={15}>{t("fabrication", { format: t(format) })}</Texte> : null}</div>
                  {v.offerts ? imprimer("s") : null}
                </>
              ) : (
                <>
                  <Note annonce>{t("pasOffert", { format: t(format) })}</Note>
                  {imprimer("y")}
                </>
              )}
              <Souci>{donnees?.etat === "echec" ? t("echec") : donnees?.etat === "signes" ? t("signes") : donnees?.etat === "pas_offert" ? t("pasOffert", { format: t(format) })  : message(reponse)}</Souci>
            </Formulaire>
          </Carte>
        }
        etroite={
          <Carte>
            <Texte taille={15} gris>
              {t("apercu")}
            </Texte>
            <div className={cx(css.page, options.gros && css.gros)}>
              {jeu ? (
                <>
                  <Titre niveau={3}>{jeu.titre}</Titre>
                  <Texte taille={14}>{f("prenom")}</Texte>
                  {jeu.lignes.slice(0, 4).map((l, i) => (
                    <Texte key={i} taille={14}>
                      {i + 1}. {l.question}
                    </Texte>
                  ))}
                  <div className={css.cadre}>{f(jeu.modele === "mots" ? "grilleMots" : jeu.modele === "bingo" ? "grilleBingo" : "reponses")}</div>
                </>
              ) : v.genre === "tableau" ? (
                <>
                  <Titre niveau={3}>{v.tableau.titre}</Titre>
                  <Texte taille={14}>{v.tableau.sous}</Texte>
                  {v.tableau.lignes.slice(0, 6).map(([a, b], i) => (
                    <Texte key={i} taille={14}>
                      {a} : {b}
                    </Texte>
                  ))}
                </>
              ) : null}
            </div>
          </Carte>
        }
      />
      {papier ? (
        <Papier de={papier}>{v.genre === "jeu" ? <Fiche fiche={v.fiche} options={options} /> : <TableauPapier t={v.tableau} />}</Papier>
      ) : null}
    </CoqueProf>
  );
}

function TableauPapier({ t }: { t: TableauVue }) {
  return (
    <section>
      <h2 className={css.titreFeuille}>{t.titre}</h2>
      <p>{t.sous}</p>
      {t.notes.map((n) => (
        <p key={n}>{n}</p>
      ))}
      {t.lignes.length ? (
        <table className={css.tableau}>
          <thead>
            <tr>
              <th scope="col">{t.colonnes[0]}</th>
              <th scope="col">{t.colonnes[1]}</th>
            </tr>
          </thead>
          <tbody>
            {t.lignes.map(([a, b], i) => (
              <tr key={i}>
                <th scope="row">{a}</th>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}
