"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Piege, Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { entrerParFournisseur } from "@/server/actions/cpt";
import { demanderInscription, finirInscription } from "@/server/actions/site";
import type { Reponse } from "@/server/acces/cadre";
import { Aller, cx, Formulaire } from "@/ui";
import { ChampVitrine, TexteVitrine } from "../Contact/Formulaire";
import { ANNEES_INSCRIPTION, garderPreparation, LECON_MAX, lirePreparation, PROVINCES_INSCRIPTION, type Preparation } from "../preparation";
import vitrine from "../Vitrine.module.css";
import css from "./Inscription.module.css";

type Etape = 1 | 2 | 3;
const EXEMPLES = ["0", "1", "2"] as const;

export interface DepartInscription {
  etape?: Etape;
  courriel?: string;
  lecon?: string;
  google: boolean;
  microsoft: boolean;
  /** Faux : aucun courriel ne part, donc aucun compte ne se crée par courriel. */
  courrielOuvert?: boolean;
}

/** Les trois étapes, et la promesse de chacune à droite. `apercu` est rendu par la page. */
export function Etapes({ etape: premiere = 1, courriel: tape = "", lecon = "", google, microsoft, courrielOuvert = true, apercu }: DepartInscription & { apercu: React.ReactNode }) {
  const t = useTranslations("site.Inscription");
  const message = useMessage();
  const [etape, setEtape] = useState<Etape>(premiere);
  const [courriel, setCourriel] = useState(tape);
  const [envoye, setEnvoye] = useState(premiere > 1 ? tape : "");
  const [prep, setPrep] = useState<Preparation>({ niveau: "4", province: "QC", lecon });
  const [exemple, setExemple] = useState(-1);
  const [souci, setSouci] = useState<"vide" | "longue" | null>(null);
  const [fin, setFin] = useState<Reponse<unknown> | null>(null);
  const [part, partir] = useTransition();
  const externe = useEnvoi(entrerParFournisseur);
  const titre = useRef<HTMLHeadingElement>(null);
  const aBouge = useRef(false);

  // Le navigateur rend ce qui avait été préparé avant un rechargement ou une correction d'adresse.
  useEffect(() => {
    const avant = lirePreparation();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- le stockage n'existe que dans le navigateur
    if (avant) setPrep(avant);
  }, []);
  const changer = (p: Partial<Preparation>) => {
    const suite = { ...prep, ...p };
    setPrep(suite);
    garderPreparation(suite);
  };
  const aller = (e: Etape) => {
    aBouge.current = true;
    setEtape(e);
  };
  // Un lecteur d'écran et le clavier repartent du titre de la nouvelle étape, une fois qu'il est affiché.
  useEffect(() => {
    if (aBouge.current) titre.current?.focus();
  }, [etape]);

  const demande = useEnvoi(async (avant: unknown, donnees: unknown) => {
    const r = await demanderInscription(avant, donnees);
    if (r.etat === "ok" && r.donnees.etat === "envoye") {
      setEnvoye(courriel.trim());
      aller(2);
    }
    return r;
  });
  function finir(e: FormEvent) {
    e.preventDefault();
    const texte = prep.lecon.trim();
    const probleme = !texte ? "vide" : texte.length > LECON_MAX ? "longue" : null;
    setSouci(probleme);
    if (probleme) return;
    garderPreparation(prep);
    partir(async () => {
      const r = await finirInscription({});
      setFin(r);
      if (r.etat === "ok" && r.donnees.etat === "recommencer") aller(1);
    });
  }
  const choisirExemple = () => {
    const n = (exemple + 1) % EXEMPLES.length;
    setExemple(n);
    setSouci(null);
    changer({ lecon: t(`lecon.exemples.${EXEMPLES[n]!}`) });
  };
  const fournisseurs = [...(google ? (["google"] as const) : []), ...(microsoft ? (["microsoft"] as const) : [])];

  return (
    <>
      <div className={css.gauche}>
        <Aller href={route("Accueil")} className={css.marque}>
          {t("architect")}
        </Aller>
        <div role="progressbar" aria-label={t("etape", { n: String(etape) })} aria-valuemin={1} aria-valuemax={3} aria-valuenow={etape} className={css.barre}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={cx(css.trait, n <= etape && css.fait)} />
          ))}
        </div>
        {etape === 1 ? (
          <div className={css.compte}>
            <h1 ref={titre} tabIndex={-1} className={css.question}>
              {t("compte.titre")}
            </h1>
            {fournisseurs.length ? (
              <form action={externe.envoyer} className={css.fournisseurs}>
                <input type="hidden" name="espace" value="enseignant" />
                {fournisseurs.map((f) => (
                  <button key={f} type="submit" name="fournisseur" value={f} disabled={externe.enCours} aria-busy={externe.enCours || undefined} className={css.fournisseur}>
                    {t(`compte.${f}`)}
                  </button>
                ))}
                <Souci>{message(externe.reponse)}</Souci>
              </form>
            ) : null}
            {courrielOuvert ? null : <Souci>{t("compte.ferme")}</Souci>}
            {courrielOuvert ? <form action={demande.envoyer} noValidate className={css.courriel}>
              <Piege />
              <ChampVitrine
                etiquette={t(fournisseurs.length ? "compte.ou" : "compte.seul")}
                type="email"
                name="courriel"
                autoComplete="email"
                required
                placeholder={t("compte.exemple")}
                value={courriel}
                onChange={(e) => setCourriel(e.target.value)}
                erreur={message(demande.reponse) ?? undefined}
              />
              <button type="submit" className={vitrine.appel} disabled={demande.enCours} aria-busy={demande.enCours || undefined}>
                {demande.enCours ? t("envoi") : t("compte.recevoir")}
              </button>
            </form> : null}
            <p className={css.note}>{t("compte.note")}</p>
          </div>
        ) : null}
        {etape === 2 ? (
          <Formulaire
            className={css.formulaire}
            onSubmit={(e) => {
              e.preventDefault();
              garderPreparation(prep);
              aller(3);
            }}
          >
            <h1 ref={titre} tabIndex={-1} className={css.question}>
              {t("niveau.titre")}
            </h1>
            {envoye ? (
              <p role="status" className={css.parti}>
                {t("niveau.parti", { courriel: envoye })}
              </p>
            ) : null}
            <div role="group" aria-label={t("niveau.niveau")} className={css.niveaux}>
              {ANNEES_INSCRIPTION.map((n) => (
                <button key={n} type="button" aria-pressed={prep.niveau === n} onClick={() => changer({ niveau: n })} className={css.niveau}>
                  {t(`niveau.annees.${n}`)}
                </button>
              ))}
            </div>
            <label className={vitrine.champ}>
              {t("niveau.province")}
              <select value={prep.province} onChange={(e) => changer({ province: e.target.value as Preparation["province"] })} className={vitrine.saisie}>
                {PROVINCES_INSCRIPTION.map((p) => (
                  <option key={p} value={p}>
                    {t(`niveau.provinces.${p}`)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={vitrine.appel}>
              {t("niveau.continuer")}
            </button>
          </Formulaire>
        ) : null}
        {etape === 3 ? (
          <Formulaire onSubmit={finir} noValidate className={css.formulaire}>
            <h1 ref={titre} tabIndex={-1} className={css.question}>
              {t("lecon.titre")}
            </h1>
            <TexteVitrine etiquette={t("lecon.texte")} maxLength={LECON_MAX} value={prep.lecon} onChange={(e) => changer({ lecon: e.target.value })} erreur={souci ? t(`lecon.${souci}`) : undefined} className={css.lecon} />
            <button type="submit" className={vitrine.appel} disabled={part} aria-busy={part || undefined}>
              {part ? t("envoi") : t("lecon.voir")}
            </button>
            <button type="button" onClick={choisirExemple} className={css.exemple}>
              {t("lecon.exemple")}
            </button>
            <Souci>{message(fin)}</Souci>
          </Formulaire>
        ) : null}
        <button type="button" hidden={etape === 1} onClick={() => aller(etape === 3 ? 2 : 1)} className={css.retour}>
          {t("retour")}
        </button>
      </div>
      <div className={css.droite}>
        {apercu}
        <div className={css.promesse}>
          <h2 className={css.promesseTitre}>{t(`promesses.${etape}.titre`)}</h2>
          <p>{t(`promesses.${etape}.texte`)}</p>
        </div>
      </div>
    </>
  );
}
