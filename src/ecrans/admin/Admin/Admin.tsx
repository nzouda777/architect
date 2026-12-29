"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { route } from "@/routes";
import { Aller, BoutonLien, cx, Icone, MaisonLogo } from "@/ui";
import { CourbeParties, DecorAdmin } from "./dessins";
import { ENTREES, VUES, type Accueil, type Contenu, type Rangee, type Vue } from "./vues";
import css from "./Admin.module.css";

type Props = {
  vue?: Vue;
  administrateur: { nom: string; prenom: string; initiales: string; detail: string };
  /** Nombre à traiter, à côté de l'entrée de menu. */
  pastilles?: Partial<Record<Vue, number>>;
  contenu: Contenu;
  /** Seulement pour la vue d'ensemble. */
  accueil?: Accueil;
  /** Ajoute « extrait d'exemple » sous la liste : maquettes et démonstrations. */
  exemple?: boolean;
  /** Vue `ai` : le moteur IA. */
  children?: ReactNode;
};

/** Page de détail ouverte par la première cellule. */
function fiche(vue: Vue, id: string): string | null {
  switch (vue) {
    case "users":
      return route("AdmFiche", { id });
    case "schools":
      return route("AdmEcole", { id });
    case "games":
      return route("AdmModele", { id });
    case "review":
      return route("AdmRelecture", { id });
    case "pay":
      return route("AdmPaiement", { id });
    default:
      return null;
  }
}

function Liste({ vue, rangees, total }: { vue: Vue; rangees: Rangee[]; total: string }) {
  const t = useTranslations("admin.Admin");
  const [faits, setFaits] = useState<Record<string, boolean>>({});
  const colonnes: string[] = t.raw(`vues.${vue}.colonnes` as "vues.users.colonnes");
  const agir = t.has(`vues.${vue}.faire` as "vues.users.faire");
  return (
    <section className={css.liste}>
      <div className={css.defile}>
        <table className={css.tableau}>
          <thead>
            <tr>
              {colonnes.map((nom, i) => (
                <th key={i} scope="col" className={css.colonne}>
                  {nom}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rangees.map((r) => (
              <tr key={r.id}>
                {r.cellules.map((c, i) => {
                  const lien = i === 0 ? fiche(vue, r.id) : null;
                  return (
                    <td key={i} className={i === 0 || c.statut ? css.premiere : undefined}>
                      {lien ? <Aller href={lien}>{c.texte}</Aller> : <span className={cx(css.cellule, i === 0 && css.premiere, c.statut && css[c.statut])}>{c.texte}</span>}
                    </td>
                  );
                })}
                <td className={css.action}>
                  {agir ? (
                    <button type="button" aria-pressed={!!faits[r.id]} onClick={() => setFaits({ ...faits, [r.id]: !faits[r.id] })} className={css.bouton}>
                      {t(`vues.${vue}.${faits[r.id] ? "fait" : "faire"}` as "vues.users.faire")}
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p aria-live="polite" className={css.compteur}>
        {total}
      </p>
    </section>
  );
}

function VueEnsemble({ accueil }: { accueil: Accueil }) {
  const t = useTranslations("admin.Admin");
  const depart = accueil.parcours[0]?.nombre || 1;
  // L'étape rouge est celle où l'on perd le plus de monde.
  const pertes = accueil.parcours.map((e, i) => (i ? (accueil.parcours[i - 1]?.nombre ?? 0) - e.nombre : 0));
  const pire = pertes.indexOf(Math.max(...pertes));
  return (
    <>
      <div className={css.rang}>
        <section className={css.graphique}>
          <div className={css.graphiqueHaut}>
            <h2 className={css.blocTitre}>{t("graphique.titre")}</h2>
            <span className={css.legende}>
              <span className={css.ceMois}>{t("graphique.ceMois")}</span>
              <span className={css.moisPrecedent}>{t("graphique.moisPrecedent")}</span>
            </span>
          </div>
          <CourbeParties {...accueil.graphique} />
        </section>
        <section className={css.aTraiter}>
          <h2 className={css.aTraiterTitre}>{t("aTraiter")}</h2>
          {accueil.aTraiter.map((x) => (
            <Aller key={x.vue} href={route(ENTREES[x.vue].ecran)} className={css.tache}>
              <strong className={cx(css.tacheNombre, css[x.ton])}>{x.nombre}</strong>
              <span className={css.souple}>
                <strong className={css.tacheTitre}>{x.titre}</strong>
                {x.detail}
              </span>
            </Aller>
          ))}
        </section>
      </div>
      <div className={css.rang}>
        <section className={css.parcours}>
          <h2 className={css.blocTitre}>{t("parcours.titre")}</h2>
          <p className={css.parcoursTexte}>{t("parcours.texte")}</p>
          {accueil.parcours.map((e, i) => (
            <div key={e.nom} className={css.etape}>
              <span>{e.nom}</span>
              <div className={css.etapeFond}>
                <div className={cx(css.etapeBarre, i === pire && css.perte)} style={{ width: `${(e.nombre / depart) * 100}%` }} />
              </div>
              <strong className={css.etapeNombre}>{e.nombre}</strong>
            </div>
          ))}
        </section>
        <section className={css.services}>
          <h2 className={css.servicesTitre}>{t("services")}</h2>
          {accueil.services.map((x) => (
            <div key={x.nom} className={css.service}>
              <strong>{x.nom}</strong>
              <span className={cx(css.serviceEtat, x.enService && css.enService)}>{x.etat}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export function Admin({ vue = "home", administrateur, pastilles = {}, contenu, accueil, exemple, children }: Props) {
  const t = useTranslations("admin.Admin");
  const [filtre, setFiltre] = useState("");
  const cherche = filtre.trim().toLowerCase();
  const rangees = contenu.rangees.filter((r) => !cherche || r.cellules.map((c) => c.texte).join(" ").toLowerCase().includes(cherche));
  const noms: string[] = t.raw(`vues.${vue}.chiffres`);
  const valeurs = { prenom: administrateur.prenom, nombre: pastilles.review ?? 0 };
  return (
    <div className={css.coque}>
      <nav aria-label={t("navigation")} className={css.menu}>
        <div className={css.marque}>
          <MaisonLogo cote={34} porte="#101A45" />
          <span className={css.nom}>{t("nom")}</span>
        </div>
        {VUES.map((v) => (
          <Aller key={v} href={route(ENTREES[v].ecran)} aria-current={v === vue ? "page" : undefined} className={css.entree}>
            <Icone nom={ENTREES[v].icone} trait={2} />
            <span className={css.souple}>{t(`vues.${v}.menu`)}</span>
            {pastilles[v] ? <span className={css.pastille}>{pastilles[v]}</span> : null}
          </Aller>
        ))}
        <Aller href={route("AdmSupport")} className={css.entree}>
          <Icone nom="question" />
          {t("support")}
        </Aller>
        <Aller href={route("AdmAnnonces")} className={css.entree}>
          <Icone nom="cloche" />
          {t("annonces")}
        </Aller>
        <Aller href={route("AdmEquipe")} className={css.entree}>
          <Icone nom="engrenage" />
          {t("equipe")}
        </Aller>
        <div className={css.compte}>
          <span className={css.initiales}>{administrateur.initiales}</span>
          <span>
            <strong className={css.compteNom}>{administrateur.nom}</strong>
            {administrateur.detail}
          </span>
        </div>
      </nav>
      <main className={css.contenu}>
        <header className={css.entete}>
          <DecorAdmin />
          <div className={css.enteteLigne}>
            <div className={css.enteteTexte}>
              <h1 className={css.titre}>{t(`vues.${vue}.titre`, valeurs)}</h1>
              <p className={css.sousTitre}>{t(`vues.${vue}.sousTitre`, valeurs)}</p>
              {vue === "log" || vue === "chal" ? (
                <p className={css.raccourci}>
                  <BoutonLien variante="y" href={route(vue === "log" ? "AdmSecurite" : "AdmTournoi")}>
                    {t(vue === "log" ? "connexions" : "creerTournoi")}
                  </BoutonLien>
                </p>
              ) : null}
            </div>
            {vue !== "ai" ? (
              <label className={css.recherche}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2340C8" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className={css.fixe}>
                  <circle cx="11" cy="11" r="7" />
                  <path d="M16.5 16.5L21 21" />
                </svg>
                <input
                  type="search"
                  aria-label={t("filtrer")}
                  placeholder={t(vue === "home" ? "chercherPartout" : "filtrerListe")}
                  value={filtre}
                  onChange={(e) => setFiltre(e.target.value)}
                  className={css.saisie}
                />
              </label>
            ) : null}
          </div>
        </header>
        <div className={css.corps}>
          <div className={css.chiffres}>
            {contenu.chiffres.map((x, i) => (
              <div key={noms[i]} className={css.chiffre}>
                <span className={css.chiffreNom}>{noms[i]}</span>
                <span className={css.chiffreValeur}>{x.valeur}</span>
                <span className={cx(css.chiffreDetail, x.detail.startsWith("+") && css.hausse)}>{x.detail}</span>
              </div>
            ))}
          </div>
          {vue === "home" && accueil ? <VueEnsemble accueil={accueil} /> : null}
          {vue === "ai" ? children : null}
          {vue !== "home" && vue !== "ai" ? <Liste vue={vue} rangees={rangees} total={t(exemple ? "lignesExemple" : "lignes", { nombre: rangees.length })} /> : null}
        </div>
      </main>
    </div>
  );
}
