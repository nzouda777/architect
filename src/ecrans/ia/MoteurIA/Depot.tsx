"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { usePreparation } from "@/ecrans/prof-a/Lecon";
import { oublierPreparation } from "@/ecrans/site/preparation";
import { Texte } from "@/ui";
import { COURS_MAX, TITRE_COURS_MAX, type EtatIA, type NomTrouve } from "../contrats";
import { ChampFichier, NomsTrouves, useFichier } from "../Fichiers";
import { useLancer, type GestesIA } from "../gestes";
import { Etapes } from "./Etapes";
import css from "./MoteurIA.module.css";

const MATIERES = ["sciences", "francais", "mathematique", "univers_social", "anglais"] as const;
const ANNEES = [4, 3, 5, 6, 1, 2] as const;
export interface Depart {
  titre: string;
  texte: string;
  annee?: number;
}

const phrasesDe = (x: string) => x.split(/[.!?\n]+/).map((p) => p.trim()).filter(Boolean);
/** Le cours déposé est-il encore la leçon préparée ? Une leçon remplacée par un autre texte reste sur l'appareil. */
export function vientDe(depose: string, lecon: string): boolean {
  const l = phrasesDe(lecon);
  const d = new Set(phrasesDe(depose));
  return l.length > 0 && l.filter((p) => d.has(p)).length * 2 >= l.length;
}
/** La leçon écrite avant l'inscription remplit le formulaire. Elle n'est oubliée qu'une fois enregistrée par le serveur. */
export function DepotAvecLecon(props: { ia: EtatIA; gestes: GestesIA; vers: (cours: string) => string }) {
  const p = usePreparation();
  const lecon = p?.lecon.trim() ? p : null;
  return <Depot key={lecon ? "lecon" : "vide"} {...props} depart={lecon ? { titre: "", texte: lecon.lecon, annee: Number(lecon.niveau) } : undefined} enregistre={lecon ? (texte) => vientDe(texte, lecon.lecon) && oublierPreparation() : undefined} />;
}

/** « Déposer un cours » : le texte, son titre, sa matière. Le bouton envoie ; le serveur cherche les noms avant tout. */
export function Depot({ ia, gestes, depart, vers, enregistre }: { enregistre?: (texte: string) => void; ia: EtatIA; gestes?: GestesIA; depart?: Depart; vers: (cours: string) => string }) {
  const t = useTranslations("ia.MoteurIA.form");
  const tia = useTranslations("ia");
  const router = useRouter();
  const [titre, setTitre] = useState(depart?.titre ?? "");
  const [texte, setTexte] = useState(depart?.texte ?? "");
  const [matiere, setMatiere] = useState<string>("sciences");
  const [annee, setAnnee] = useState(ANNEES.find((a) => a === depart?.annee) ?? 4);
  const [noms, setNoms] = useState<NomTrouve[]>([]);
  const fichier = useFichier(gestes?.fichier, setTexte);
  const { souci, setSouci, occupe, demander, lancer } = useLancer();
  const [parti, setParti] = useState(false);
  const enCours = occupe || parti;
  const bloque = enCours || !texte.trim() || !ia.ouverte || fichier.occupe;
  const proposer = () =>
    gestes &&
    lancer(async () => {
      setNoms([]);
      const r = await demander(gestes.deposer, { titre, texte, matiere, annee });
      if (r?.etat === "noms") setNoms(r.noms);
      else if (r?.etat === "court") setSouci(tia("erreurs.court"));
      else if (r?.etat === "ferme") setSouci(tia(`etat.${r.raison}`));
      else if (r?.etat === "depose") {
        setParti(true);
        enregistre?.(texte);
        router.push(vers(r.cours));
      }
    });
  return (
    <section className={css.depot}>
      <div className={css.formulaire}>
        <h2 className={css.depotTitre}>{t("titre")}</h2>
        {enregistre ? <Texte>{tia("StudioIA.leconPrete")}</Texte> : null}
        <div className={css.champs}>
          <label className={css.champTitre}>
            {t("nom")}
            <input type="text" value={titre} maxLength={TITRE_COURS_MAX} onChange={(e) => setTitre(e.target.value)} className={css.saisie} />
          </label>
          <label className={css.champMatiere}>
            {t("matiere")}
            <select value={matiere} onChange={(e) => setMatiere(e.target.value)} className={css.saisie}>
              {MATIERES.map((m) => (
                <option key={m} value={m}>
                  {tia(`matieres.${m}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={css.champNiveau}>
            {t("niveau")}
            <select value={annee} onChange={(e) => setAnnee(ANNEES.find((a) => a === Number(e.target.value)) ?? 4)} className={css.saisie}>
              {(gestes ? ANNEES : ANNEES.slice(0, 4)).map((a) => (
                <option key={a} value={a}>
                  {tia("annee", { n: a })}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={css.gras}>
          {t("texte")}
          <textarea value={texte} maxLength={COURS_MAX} onChange={(e) => setTexte(e.target.value)} className={css.texteCours} />
        </label>
        <div className={css.boutons}>
          <button type="button" onClick={fichier.choisir} disabled={fichier.occupe} className={css.bouton}>
            {t("importer")}
          </button>
          <button type="button" onClick={() => fichier.dire("photo")} className={css.bouton}>
            {t("photo")}
          </button>
          <button type="button" onClick={() => fichier.dire("drive")} className={css.bouton}>
            {t("drive")}
          </button>
        </div>
        {gestes ? <ChampFichier f={fichier} etiquette={t("importer")} /> : null}
        <NomsTrouves noms={noms} />
        <Souci>{souci}</Souci>
      </div>
      <div className={css.etapes}>
        <h3 className={css.sousTitre}>{t(enCours ? "lit" : "vaFaire")}</h3>
        <Etapes faites={0} />
        <Texte gris>{t("noms")}</Texte>
        <button type="button" onClick={proposer} disabled={bloque} className={css.principal} style={bloque ? { background: "#DDE1F3", color: "#4A5275" } : { background: "#2340C8", color: "#FFFFFF" }}>
          {t(enCours ? "enCours" : "proposer")}
        </button>
      </div>
    </section>
  );
}
