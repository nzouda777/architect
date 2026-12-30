"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { Bouton, BoutonLien, Carte, CoqueEspace, EntetePage, Note, Pile, Rang, Tableau, Texte, Titre } from "@/ui";
import type { CadreEcole } from "../types";
import css from "./EcoClasses.module.css";

export interface DonneesClasses extends CadreEcole {
  nombre: number;
  classes: { id: string; nom: string; enseignant: string; eleves: number; accords: number }[];
  /** Un fichier lu, qui attend sa confirmation. */
  enCours: { id: string; nom: string } | null;
}
const OCTETS_MAX = 3_000_000;
const REFUS = ["format", "trop_gros", "trop_de_lignes", "macros", "illisible", "vide", "colonnes"] as const;

const enBase64 = (f: File) =>
  new Promise<string>((ok, non) => {
    const l = new FileReader();
    l.onload = () => ok(String(l.result).split(",")[1] ?? "");
    l.onerror = () => non(new Error("lecture"));
    l.readAsDataURL(f);
  });

export function EcoClasses({ utilisateur, nombre, classes, enCours }: DonneesClasses) {
  const t = useTranslations("ecole.EcoClasses");
  const message = useMessage();
  const router = useRouter();
  const fichier = useRef<HTMLInputElement>(null);
  const [lecture, setLecture] = useState(false);
  const [souci, setSouci] = useState<string | null>(null);
  const envoyer = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    // Le même fichier, corrigé, doit pouvoir être choisi une deuxième fois.
    e.target.value = "";
    if (!f) return;
    if (f.size > OCTETS_MAX) return setSouci(t("refus.trop_gros"));
    setLecture(true);
    setSouci(null);
    try {
      const r = await fetch(`${route("EcoClasses")}/import`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nom: f.name.slice(0, 120), contenu: await enBase64(f) }) });
      const d = (await r.json()) as { etat: "lu"; id: string } | { etat: "refus"; raison: (typeof REFUS)[number] } | Reponse<unknown>;
      if (d.etat === "lu" && "id" in d) return router.push(route("EcoImport", { id: d.id }));
      setSouci(d.etat === "refus" && "raison" in d && REFUS.includes(d.raison) ? t(`refus.${d.raison}`) : (message(d as Reponse<unknown>) ?? t("refus.illisible")));
    } catch {
      setSouci(t("reseau"));
    }
    setLecture(false);
  };
  return (
    <CoqueEspace espace="ecole" actif="EcoClasses" utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} sousTitre={t("nombre", { nombre })} />
      {enCours ? (
        <Note icone="horloge">
          {t.rich("enCours", {
            fichier: enCours.nom,
            lien: (x) => (
              <a className={css.reprendre} href={route("EcoImport", { id: enCours.id })}>
                {x}
              </a>
            ),
          })}
        </Note>
      ) : null}
      <Carte>
        {classes.length ? (
          <Tableau legende={t("titre")} entetes={[t("classe"), t("enseignant"), t("eleves"), t("accords")]}>
            {classes.map((c) => (
              <tr key={c.id}>
                <th scope="row">{c.nom}</th>
                <td>{c.enseignant || t("personne")}</td>
                <td>{c.eleves}</td>
                <td>{t("sur", { n: c.accords, total: c.eleves })}</td>
              </tr>
            ))}
          </Tableau>
        ) : (
          <Texte taille={16}>{t("vide")}</Texte>
        )}
      </Carte>
      <Carte>
        <Rang repartir="entre">
          <Pile ecart={4} className={css.texte}>
            <Titre niveau={2}>{t("importer")}</Titre>
            <Texte taille={16}>{t("colonnes")}</Texte>
          </Pile>
          <BoutonLien variante="s" href={`${route("EcoClasses")}/modele`} download>
            {t("modele")}
          </BoutonLien>
          <input ref={fichier} type="file" accept=".xlsx,.csv" onChange={envoyer} hidden aria-hidden="true" tabIndex={-1} />
          <Bouton onClick={() => fichier.current?.click()} enCours={lecture}>
            {t("choisir")}
          </Bouton>
        </Rang>
        <Souci>{souci}</Souci>
      </Carte>
    </CoqueEspace>
  );
}
