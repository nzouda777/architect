"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type ClasseCourte, type Prof } from "@/ecrans/prof-a/commun";
import impression from "@/ecrans/prof-a/commun.module.css";
import { Papier } from "@/ecrans/prof-a/Impression";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { donnerLecon, modifierLecon } from "@/server/actions/prof-b";
import { Bouton, cx, Formulaire, Lien, Liste, Note } from "@/ui";
import type { Matiere } from "../contrats";
import { Arbre } from "./Arbre";
import css from "./Ressource.module.css";

export type Bloc = { genre: "consigne" | "mots" | "retiens"; texte: string } | { genre: "arbre" } | { genre: "phrase"; texte: string; rang: number };
export type RessourceVue = {
  lecon: string;
  titre: string;
  matiere: Matiere;
  annee: number;
  minutes: number | null;
  corrige: boolean;
  pages: Bloc[][];
  /** « leçon « Les animaux », matériel : feuilles séchées et loupe. » */
  sequence: string | null;
  /** Vraie route. */
  reel?: { modifiable: boolean; classes: ClasseCourte[] };
};
const FORMATS = ["docx", "pptx", "canva", "pdf"] as const;

export function Ressource({ prof, vue: v }: { prof: Prof; vue: RessourceVue }) {
  const t = useTranslations("prof-b.Ressource");
  const c = useTranslations("prof-b.commun");
  const message = useMessage();
  const [page, setPage] = useState(0);
  const [titre, setTitre] = useState(v.titre);
  const [pages, setPages] = useState(v.pages);
  const [reponse, setReponse] = useState<Reponse<unknown> | null>(null);
  const [vide, setVide] = useState(false);
  const [, lancer] = useTransition();
  const [refuse, setRefuse] = useState<string | null>(null);
  const [papier, setPapier] = useState<object | null>(null);
  const [choisir, setChoisir] = useState(false);
  const modifiable = v.reel?.modifiable ?? false;

  /** Rend le texte gardé : le nouveau, ou l'ancien si le nouveau est vide. */
  const garder = (cible: { titre: true } | { rang: number }, texte: string): string => {
    const avant = "titre" in cible ? titre : (pages[page]!.find((b) => b.genre === "phrase" && b.rang === cible.rang) as { texte: string }).texte;
    const propre = texte.replace(/\s+/g, " ").trim();
    setVide(!propre);
    if (!propre || propre === avant) return avant;
    if ("titre" in cible) setTitre(propre);
    else setPages(pages.map((p, i) => (i === page ? p.map((b) => (b.genre === "phrase" && b.rang === cible.rang ? { ...b, texte: propre } : b)) : p)));
    lancer(async () => setReponse(await modifierLecon({ lecon: v.lecon, texte: propre, ...("titre" in cible ? { quoi: "titre" } : { quoi: "phrase", page, rang: cible.rang }) })));
    return propre;
  };
  const blocs = (l: readonly Bloc[], edition: boolean) => {
    let numero = 0;
    return l.map((b, i) =>
      b.genre === "arbre" ? (
        <Arbre key={i} nom={t("dessin")} />
      ) : b.genre === "mots" ? (
        <p key={i} className={css.mots}>
          {b.texte}
        </p>
      ) : b.genre === "phrase" ? (
        edition && modifiable ? (
          <Modifiable key={`${page}:${i}`} balise="p" className={css.phrase} nom={t("modifierPhrase", { n: b.rang + 1 })} texte={b.texte} garder={(x) => garder({ rang: b.rang }, x)} />
        ) : (
          <p key={i} className={css.phrase}>
            {b.texte}
          </p>
        )
      ) : (
        <p key={i} className={css.phrase}>
          <strong>{b.genre === "retiens" ? `${t("retiens")} :` : `${++numero}.`}</strong> {b.texte}
        </p>
      ),
    );
  };
  const total = v.pages.length;
  const sortir = (f: (typeof FORMATS)[number]) => {
    setRefuse(null);
    if (!v.reel) return;
    if (f === "pdf") setPapier({});
    else setRefuse(f === "canva" ? "Canva" : t(f));
  };
  return (
    <CoqueProf prof={prof} actif="PrfBiblio" className={cx(css.fond, impression.imprimable)} classeContenu={css.contenu}>
      <section aria-label={t("apercu")} className={css.papier}>
        <div className={css.haut}>
          <span>{!v.reel || modifiable ? t("cliquez") : t("lecture")}</span>
          <span>{t("page", { n: page + 1, total })}</span>
        </div>
        <article className={css.feuille}>
          <div className={css.nomDate}>
            <span>{t("nom")}</span>
            <span>{t("date")}</span>
          </div>
          {modifiable ? <Modifiable balise="h2" className={css.titreFeuille} nom={t("modifierTitre")} texte={titre} garder={(x) => garder({ titre: true }, x)} /> : <h2 className={cx(css.titreFeuille, !v.reel && css.choisi)}>{titre}</h2>}
          {blocs(pages[page] ?? [], true)}
        </article>
        {v.reel && total > 1 ? (
          <div className={css.pages}>
            <Bouton variante="s" disabled={page === 0} onClick={() => setPage(page - 1)}>
              {t("precedente")}
            </Bouton>
            <Bouton variante="s" disabled={page === total - 1} onClick={() => setPage(page + 1)}>
              {t("suivante")}
            </Bouton>
          </div>
        ) : null}
        {vide ? (
          <Note ton="attente" annonce>
            {t("vide")}
          </Note>
        ) : reponse?.etat === "ok" ? (
          <Note ton="reussite" icone="coche" annonce>
            {t("enregistre")}
          </Note>
        ) : null}
        <Souci>{message(reponse)}</Souci>
      </section>
      <aside aria-label={t("actions")} className={css.actions}>
        <div>
          <h1 className={css.titre}>{t("titre", { titre: titre.charAt(0).toLowerCase() + titre.slice(1) })}</h1>
          <p className={css.detail}>
            {v.minutes
              ? t("detail", { matiere: c("matiere", { m: v.matiere }), annee: c("annee", { n: v.annee }), pages: total, corrige: v.corrige ? "oui" : "non", minutes: v.minutes })
              : t("detailCourt", { matiere: c("matiere", { m: v.matiere }), annee: c("annee", { n: v.annee }), pages: total })}
          </p>
        </div>
        <button type="button" className={css.donner} aria-expanded={v.reel ? choisir : undefined} onClick={() => setChoisir(!choisir)}>
          {t("donner")}
        </button>
        {choisir && v.reel ? <Donner lecon={v.lecon} classes={v.reel.classes} /> : null}
        <div className={css.formats}>
          <h2 className={css.titreFormats}>{t("emporter")}</h2>
          {FORMATS.map((f) => (
            <button key={f} type="button" className={css.format} onClick={() => sortir(f)}>
              {t(f)}
              <br />
              <span>{t(`${f}Detail`)}</span>
            </button>
          ))}
          {refuse ? <Note annonce>{t("pasOffert", { format: refuse })}</Note> : null}
        </div>
        {v.sequence ? (
          <div className={css.sequence}>
            <h2 className={css.titreSequence}>{t("sequence")}</h2>
            <p>{v.sequence}</p>
          </div>
        ) : null}
      </aside>
      {papier ? (
        <Papier de={papier}>
          {pages.map((p, i) => (
            <section key={i} className={css.imprimee}>
              <div className={css.nomDate}>
                <span>{t("nom")}</span>
                <span>{t("date")}</span>
              </div>
              {i === 0 ? <h2>{titre}</h2> : null}
              {blocs(p, false)}
            </section>
          ))}
        </Papier>
      ) : null}
    </CoqueProf>
  );
}

/** Un texte de la feuille, modifié sur place. Entrée ou quitter le texte : enregistrer. Échap : revenir. */
function Modifiable({ balise: Balise, className, nom, texte, garder }: { balise: "h2" | "p"; className?: string; nom: string; texte: string; garder: (texte: string) => string }) {
  const depart = useRef(texte);
  // Le navigateur écrit dans ce texte : React ne le change plus après le premier affichage.
  const [premier] = useState(texte);
  return (
    <Balise className={cx(className, css.modifiable)}>
      <span
        role="textbox"
        tabIndex={0}
        aria-label={nom}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        onFocus={(e) => (depart.current = e.currentTarget.textContent ?? "")}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.textContent = depart.current;
          if (e.key === "Escape" || e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          const garde = garder(e.currentTarget.textContent ?? "");
          if (e.currentTarget.textContent !== garde) e.currentTarget.textContent = garde;
        }}
      >
        {premier}
      </span>
    </Balise>
  );
}

function Donner({ lecon, classes }: { lecon: string; classes: readonly ClasseCourte[] }) {
  const t = useTranslations("prof-b.Ressource");
  const c = useTranslations("prof-b.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(donnerLecon);
  const [classe, setClasse] = useState(classes[0]?.id ?? "");
  if (!classes.length)
    return (
      <Note>
        {t("sansClasse")} <Lien href={route("PrfNouvelle")}>{t("creerClasse")}</Lien>
      </Note>
    );
  return (
    <Formulaire noValidate onSubmit={soumettre(envoyer)} className={form.form}>
      <input type="hidden" name="lecon" value={lecon} />
      <Liste autoFocus etiquette={t("quelleClasse")} name="classe" value={classe} onChange={(e) => setClasse(e.target.value)}>
        {classes.map((x) => (
          <option key={x.id} value={x.id}>
            {x.nom}
          </option>
        ))}
      </Liste>
      <Bouton type="submit" enCours={enCours}>
        {c("donner")}
      </Bouton>
      {donnees ? (
        <Note ton="reussite" icone="coche" annonce>
          {t("donnee", { classe: donnees.classe })}
        </Note>
      ) : null}
      <Souci>{message(reponse)}</Souci>
    </Formulaire>
  );
}
