"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type ClasseCourte, type Prof } from "@/ecrans/prof-a/commun";
import impression from "@/ecrans/prof-a/commun.module.css";
import { Papier } from "@/ecrans/prof-a/Impression";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { apercu } from "@/jeux/contenu/apercu";
import { BORNES, INDICE_MAX, MODELES_STUDIO, TITRE_MAX, type LigneStudio, type ModeleStudio } from "@/jeux/contenu/modeles";
import { construire, fautes, type FauteStudio } from "@/jeux/contenu/studio";
import { route } from "@/routes";
import { garderJeu } from "@/server/actions/prof-b";
import { Aller, cx, Formulaire, Icone, Rang } from "@/ui";
import { MATIERES, type FicheVue, type Matiere } from "../contrats";
import { Fiche } from "../Fiche";
import css from "./Studio.module.css";

export type StudioVue = {
  /** Classe du bouton « Donner ». Vide : le jeu s'enregistre seulement. */
  classe: ClasseCourte | null;
  /** Jeu rouvert. Vide : un jeu neuf. */
  jeu: string | null;
  modele: ModeleStudio;
  titre: string;
  lignes: LigneStudio[];
  /** Vraie route : la bibliothèque et la recherche en ont besoin. */
  matiere?: Matiere;
  /** Modèles en service. Absent : tous, comme dans la maquette. */
  modeles?: readonly ModeleStudio[];
};
type Saisie = LigneStudio & { cle: number };

export function Studio({ prof, vue: v }: { prof: Prof; vue: StudioVue }) {
  const t = useTranslations("prof-b.Studio");
  const c = useTranslations("prof-b.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(garderJeu);
  const [modele, setModele] = useState(v.modele);
  const [titre, setTitre] = useState(v.titre);
  const [matiere, setMatiere] = useState(v.matiere);
  const [lignes, setLignes] = useState<Saisie[]>(() => v.lignes.map((l, cle) => ({ ...l, cle })));
  const [montrer, setMontrer] = useState(false);
  const [papier, setPapier] = useState<{ fiche: FicheVue } | null>(null);
  const [change, setChange] = useState(false);
  const suivante = useRef(v.lignes.length);
  const liste = useRef<HTMLDivElement>(null);
  const viser = useRef<number | null>(null);
  // Après « Ajouter » ou « Supprimer », le clavier reste dans la liste.
  useEffect(() => {
    if (viser.current === null) return;
    const champs = liste.current?.querySelectorAll<HTMLInputElement>("input[data-mot]") ?? [];
    (champs[Math.min(viser.current, champs.length - 1)] ?? liste.current?.querySelector("button"))?.focus();
    viser.current = null;
  }, [lignes.length]);

  const max = BORNES[modele].max;
  const trouvees = fautes(modele, lignes);
  const sansTitre = !titre.trim();
  const dire = (f: FauteStudio) => `${f.ligne === undefined ? "" : t("ligne", { n: f.ligne + 1 })}${t("faute", { code: f.code, n: f.n ?? 0 })}`;
  const premiere = sansTitre ? t("titreFaux") : trouvees[0] ? dire(trouvees[0]) : null;
  const modifier = (cle: number, un: Partial<LigneStudio>) => {
    setChange(true);
    setLignes((l) => l.map((x) => (x.cle === cle ? { ...x, ...un } : x)));
  };
  const a = apercu(modele, lignes, { exemple: { mot: t("exempleMot"), indice: t("exempleIndice") }, retourner: t("retourner") });
  const pret = () => {
    setMontrer(true);
    return !premiere;
  };
  const imprimer = () => {
    if (!pret()) return;
    const j = construire(modele, lignes, titre);
    const { grille, colonnes, carte } = j.contenu as { grille?: string; colonnes?: number; carte?: string[] };
    setPapier({ fiche: { titre: titre.trim(), modele, lignes: j.lignes.map((l) => ({ question: l.prompt, reponse: l.answer, choix: l.choices, explication: l.explanation })), grille: grille && colonnes ? { grille, colonnes } : undefined, cases: carte } });
  };
  const retour = montrer && premiere ? premiere : !change && donnees ? t(donnees.jeu ? "enregistre" : "retire", { titre: donnees.titre }) : (message(reponse) ?? "");
  return (
    <CoqueProf prof={prof} actif="Studio" className={cx(css.fond, impression.imprimable)} classeContenu={css.contenu}>
      <Rang repartir="entre">
        <div>
          <h1 className={css.titre}>{t("titre")}</h1>
          <p className={css.sous}>{t("texte")}</p>
        </div>
        <Aller href={route("StudioIA")} className={css.avecIA}>
          {t("avecIA")}
        </Aller>
      </Rang>
      <div role="group" aria-label={t("modele")} className={css.modeles}>
        {MODELES_STUDIO.filter((m) => !v.modeles || v.modeles.includes(m)).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={m === modele}
            className={css.modele}
            onClick={() => {
              setModele(m);
              setMontrer(false);
              setChange(true);
            }}
          >
            {t(m)}
          </button>
        ))}
      </div>
      <Formulaire
        noValidate
        className={form.form}
        onSubmit={(e) => {
          if (!pret()) return e.preventDefault();
          setChange(false);
          soumettre(envoyer)(e);
        }}
      >
        <div className={css.blocs}>
          <section className={css.edition}>
            <label className={css.etiquette}>
              {t("titreDuJeu")}
              <input
                type="text"
                name="titre"
                className={cx(css.saisie, css.saisieTitre)}
                maxLength={TITRE_MAX}
                autoComplete="off"
                value={titre}
                aria-invalid={(montrer && sansTitre) || undefined}
                onChange={(e) => {
                  setChange(true);
                  setTitre(e.target.value);
                }}
              />
            </label>
            {matiere ? (
              <label className={css.etiquette}>
                {t("matiere")}
                <select name="matiere" className={css.saisie} value={matiere} onChange={(e) => setMatiere(e.target.value as Matiere)}>
                  {MATIERES.map((m) => (
                    <option key={m} value={m}>
                      {c("matiere", { m })}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <h2 className={css.sousTitre}>{t("mots2")}</h2>
            <div ref={liste} className={form.form}>
              {lignes.map((l, i) => {
                const faute = montrer ? trouvees.find((f) => f.ligne === i) : undefined;
                const invalide = faute ? { "aria-invalid": true, "aria-describedby": `faute-${l.cle}` } : {};
                const surIndice = faute?.code.startsWith("indice");
                return (
                  <div key={l.cle} className={form.form}>
                    <div className={css.ligne}>
                      <input type="text" data-mot aria-label={t("mot")} className={cx(css.saisie, css.mot)} maxLength={BORNES.cartes.mot} autoComplete="off" value={l.mot} onChange={(e) => modifier(l.cle, { mot: e.target.value })} {...(surIndice ? {} : invalide)} />
                      <input type="text" aria-label={t("indice")} className={cx(css.saisie, css.indice)} maxLength={INDICE_MAX} autoComplete="off" value={l.indice} onChange={(e) => modifier(l.cle, { indice: e.target.value })} {...(surIndice ? invalide : {})} />
                      <button
                        type="button"
                        className={css.supprimer}
                        aria-label={l.mot.trim() ? t("supprimer", { mot: l.mot }) : t("supprimerLigne", { n: i + 1 })}
                        onClick={() => {
                          viser.current = i;
                          setChange(true);
                          setLignes(lignes.filter((x) => x.cle !== l.cle));
                        }}
                      >
                        <Icone nom="croixLarge" taille={18} trait={2.4} />
                      </button>
                    </div>
                    {faute ? (
                      <p id={`faute-${l.cle}`} className={css.faute}>
                        {dire(faute)}
                      </p>
                    ) : null}
                  </div>
                );
              })}
              <button
                type="button"
                className={css.ajouter}
                disabled={lignes.length >= max}
                onClick={() => {
                  viser.current = lignes.length;
                  setLignes([...lignes, { mot: "", indice: "", cle: suivante.current++ }]);
                }}
              >
                {lignes.length >= max ? t("plein", { n: max }) : t("ajouter")}
              </button>
            </div>
          </section>
          <section className={css.rendu}>
            <div role="group" aria-label={t("apercu")} className={cx(css.planche, css[modele])}>
              <strong className={css.nom}>{titre}</strong>
              <p className={css.regle}>{t("regle", { m: modele })}</p>
              {a.grand ? <div className={css.grand}>{a.grand}</div> : null}
              <div className={css.tuiles} style={{ gridTemplateColumns: `repeat(${a.colonnes}, minmax(0, 1fr))` }}>
                {a.tuiles.map((x, i) => (
                  <div key={i} className={cx(css.tuile, css[x.ton])}>
                    {x.texte}
                  </div>
                ))}
              </div>
            </div>
            <input type="hidden" name="modele" value={modele} />
            <input type="hidden" name="lignes" value={JSON.stringify(lignes.map(({ mot, indice }) => ({ mot, indice })))} />
            {v.classe ? <input type="hidden" name="classe" value={v.classe.id} /> : null}
            {(donnees?.jeu ?? v.jeu) ? <input type="hidden" name="jeu" value={donnees?.jeu ?? v.jeu ?? ""} /> : null}
            <div className={css.boutons}>
              <button type="submit" className={css.donner} disabled={enCours} aria-busy={enCours || undefined}>
                {v.classe ? t("donner", { classe: v.classe.nom }) : t("enregistrer")}
              </button>
              <button type="button" className={css.imprimer} onClick={imprimer}>
                {t("imprimer")}
              </button>
            </div>
            <p aria-live="polite" className={css.message}>
              {retour}
            </p>
          </section>
        </div>
      </Formulaire>
      {papier ? (
        <Papier de={papier}>
          <Fiche fiche={papier.fiche} options={{ corrige: true, gros: false, niveaux: false }} />
        </Papier>
      ) : null}
    </CoqueProf>
  );
}
