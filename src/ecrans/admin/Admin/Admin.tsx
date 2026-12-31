"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { chercher } from "@/server/actions/admin-listes";
import { Aller, BoutonLien, cx, Formulaire, Icone, MaisonLogo, Note, type EntreeAdministration, type Utilisateur } from "@/ui";
import { CourbeParties, CourbeReelle, DecorAdmin } from "./dessins";
import { cheminScores, ENTREES, VUES, type Accueil, type Contenu, type Rangee, type ReglageManquant, type Vue } from "./vues";
import css from "./Admin.module.css";

type Props = {
  vue?: Vue;
  utilisateur: Utilisateur;
  /** Entrées de menu permises au rôle. Absent : tout le menu, comme dans la maquette. */
  visibles?: readonly EntreeAdministration[];
  /** Titre et phrase calculés, à la place de ceux de la maquette. */
  phrases?: { titre: string; sousTitre: string };
  /** La base a plus de lignes que la liste. */
  suite?: boolean;
  /** Nombre à traiter, à côté de l'entrée de menu. */
  pastilles?: Partial<Record<Vue, number>>;
  contenu: Contenu;
  /** Seulement pour la vue d'ensemble. */
  accueil?: Accueil;
  /** Réglages du serveur absents. Seulement pour le rôle administration. */
  manques?: readonly ReglageManquant[];
  /** Ajoute « extrait d'exemple » sous la liste : maquettes et démonstrations. */
  exemple?: boolean;
  /** Vue `ai` : le moteur IA. */
  children?: ReactNode;
};

const simple = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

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
    case "chal":
      return cheminScores(id);
    default:
      return null;
  }
}

function Liste({ vue, rangees, total, exemple }: { vue: Vue; rangees: Rangee[]; total: string; exemple?: boolean }) {
  const t = useTranslations("admin.Admin");
  const [faits, setFaits] = useState<Record<string, boolean>>({});
  const colonnes: string[] = t.raw(`vues.${vue}.colonnes` as "vues.users.colonnes");
  const agir = exemple && t.has(`vues.${vue}.faire` as "vues.users.faire");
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
                  // La maquette des tournois n'a pas de fiche : la sienne est un écran ajouté.
                  const lien = i === 0 && !(exemple && vue === "chal") ? fiche(vue, r.id) : null;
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
                  ) : r.action && fiche(vue, r.id) ? (
                    // Le geste demande un motif et parfois un code : il se fait sur la fiche.
                    <Aller href={fiche(vue, r.id)!} aria-label={t("actionPour", { action: r.action, nom: r.cellules[0]?.texte ?? "" })} className={cx(css.bouton, css.boutonLien)}>
                      {r.action}
                    </Aller>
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
          {accueil.graphique.trace === undefined ? <CourbeParties {...accueil.graphique} /> : accueil.graphique.trace ? <CourbeReelle {...accueil.graphique} trace={accueil.graphique.trace} /> : <p className={css.parcoursTexte}>{accueil.graphique.description}</p>}
        </section>
        <section className={css.aTraiter}>
          <h2 className={css.aTraiterTitre}>{t("aTraiter")}</h2>
          {accueil.aTraiter.length ? null : <p className={css.parcoursTexte}>{t("rienATraiter")}</p>}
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
          <p className={css.parcoursTexte}>{accueil.perte ?? t("parcours.texte")}</p>
          {accueil.parcours.map((e, i) => (
            <div key={e.nom} className={css.etape}>
              <span>{e.nom}</span>
              <div className={css.etapeFond}>
                <div className={cx(css.etapeBarre, i > 0 && i === pire && (pertes[i] ?? 0) > 0 && css.perte)} style={{ width: `${(e.nombre / depart) * 100}%` }} />
              </div>
              <strong className={css.etapeNombre}>{e.nombre}</strong>
            </div>
          ))}
        </section>
        <section className={css.services}>
          <h2 className={css.servicesTitre}>{t("services")}</h2>
          {accueil.services.length ? null : <p className={css.parcoursTexte}>{t("listes.pasMesure")}</p>}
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

/** « Chercher partout » : ce qui est trouvé, avec le nom de sa liste. */
function Trouvees({ rangees }: { rangees: Rangee[] }) {
  const t = useTranslations("admin.Admin");
  return (
    <section aria-live="polite" className={css.liste}>
      <h2 className={css.trouveesTitre}>{t("trouvees", { nombre: rangees.length })}</h2>
      {rangees.map((r) => (
        <Aller key={`${r.vue}${r.id}`} href={fiche(r.vue ?? "home", r.id) ?? route("Admin")} className={cx(css.tache, css.trouvee)}>
          <span className={css.souple}>
            <strong className={css.tacheTitre}>{r.cellules[0]?.texte}</strong>
            {[t(`vues.${r.vue ?? "home"}.menu`), ...r.cellules.slice(1).map((c) => c.texte)].filter((x) => x !== "–").join(", ")}
          </span>
        </Aller>
      ))}
    </section>
  );
}

export function Admin({ vue = "home", utilisateur, visibles, phrases, suite, pastilles = {}, contenu, accueil, manques = [], exemple, children }: Props) {
  const t = useTranslations("admin.Admin");
  const [filtre, setFiltre] = useState("");
  /** Réponse de la base pour le texte cherché. Tant que rien n'est envoyé, on filtre les lignes déjà là. */
  const [reponse, setReponse] = useState<{ q: string; r: Reponse<{ etat: "trouve"; rangees: Rangee[]; suite: boolean } | { etat: "ferme" }> } | null>(null);
  const [enCours, demarrer] = useTransition();
  const message = useMessage();
  const cherche = simple(filtre);
  const deLaBase = reponse && simple(reponse.q) === cherche && reponse.r.etat === "ok" && reponse.r.donnees.etat === "trouve" ? reponse.r.donnees : null;
  const rangees = deLaBase?.rangees ?? contenu.rangees.filter((r) => !cherche || simple(r.cellules.map((c) => c.texte).join(" ")).includes(cherche));
  const reste = deLaBase ? deLaBase.suite : suite;
  const envoyer = () => {
    const q = filtre.trim();
    if (exemple || q.length < 2 || vue === "ai") return;
    demarrer(async () => setReponse({ q, r: await chercher({ vue, q }) }));
  };
  const voit = (e: EntreeAdministration) => !visibles || visibles.includes(e);
  const noms: string[] = t.raw(`vues.${vue}.chiffres`);
  const valeurs = { prenom: utilisateur.nom.split(" ")[0] ?? "", nombre: pastilles.review ?? 0 };
  return (
    <div className={css.coque}>
      <nav aria-label={t("navigation")} className={css.menu}>
        <div className={css.marque}>
          <MaisonLogo cote={34} porte="#101A45" />
          <span className={css.nom}>{t("nom")}</span>
        </div>
        {VUES.filter((v) => voit(ENTREES[v].ecran)).map((v) => (
          <Aller key={v} href={route(ENTREES[v].ecran)} aria-current={v === vue ? "page" : undefined} className={css.entree}>
            <Icone nom={ENTREES[v].icone} trait={2} />
            <span className={css.souple}>{t(`vues.${v}.menu`)}</span>
            {pastilles[v] ? <span className={css.pastille}>{pastilles[v]}</span> : null}
          </Aller>
        ))}
        {voit("AdmSupport") ? (
          <Aller href={route("AdmSupport")} className={css.entree}>
          <Icone nom="question" />
          {t("support")}
          </Aller>
        ) : null}
        {voit("AdmAnnonces") ? (
          <Aller href={route("AdmAnnonces")} className={css.entree}>
          <Icone nom="cloche" />
          {t("annonces")}
          </Aller>
        ) : null}
        {voit("AdmEquipe") ? (
          <Aller href={route("AdmEquipe")} className={css.entree}>
          <Icone nom="engrenage" />
          {t("equipe")}
          </Aller>
        ) : null}
        <div className={css.compte}>
          <span className={css.initiales}>{utilisateur.initiales}</span>
          <span>
            <strong className={css.compteNom}>{utilisateur.nom}</strong>
            {utilisateur.detail}
          </span>
        </div>
      </nav>
      <main className={css.contenu}>
        <header className={css.entete}>
          <DecorAdmin />
          <div className={css.enteteLigne}>
            <div className={css.enteteTexte}>
              <h1 className={css.titre}>{phrases?.titre ?? t(`vues.${vue}.titre`, valeurs)}</h1>
              <p className={css.sousTitre}>{phrases?.sousTitre ?? t(`vues.${vue}.sousTitre`, valeurs)}</p>
              {vue === "log" || vue === "chal" ? (
                <p className={css.raccourci}>
                  <BoutonLien variante="y" href={route(vue === "log" ? "AdmSecurite" : "AdmTournoi")}>
                    {t(vue === "log" ? "connexions" : "creerTournoi")}
                  </BoutonLien>
                </p>
              ) : null}
            </div>
            {vue !== "ai" ? (
              <Formulaire
                role="search"
                aria-busy={enCours || undefined}
                onSubmit={(e) => {
                  e.preventDefault();
                  envoyer();
                }}
                className={css.recherche}
              >
                <label className={css.rechercheChamp}>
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
                  maxLength={120}
                  className={css.saisie}
                />
                </label>
              </Formulaire>
            ) : null}
          </div>
        </header>
        <div className={css.corps}>
          {manques.length ? (
            <Note ton="alerte">
              <strong>{t("manques.titre", { nombre: manques.reduce((n, m) => n + m.noms.length, 0) })}</strong>
              <ul className={css.manques}>
                {manques.map((m) => (
                  <li key={m.effet}>
                    {m.texte} <code className={css.variables}>{m.noms.join(", ")}</code>
                  </li>
                ))}
              </ul>
              {t("manques.suite")}
            </Note>
          ) : null}
          <div className={css.chiffres}>
            {contenu.chiffres.map((x, i) => x && (
              <div key={noms[i]} className={css.chiffre}>
                <span className={css.chiffreNom}>{noms[i]}</span>
                <span className={css.chiffreValeur}>{x.valeur}</span>
                <span className={cx(css.chiffreDetail, x.detail.startsWith("+") && css.hausse)}>{x.detail}</span>
              </div>
            ))}
          </div>
          {reponse && simple(reponse.q) === cherche && !deLaBase ? <Souci>{message(reponse.r) ?? t("rechercheFermee")}</Souci> : null}
          {vue === "home" && deLaBase ? <Trouvees rangees={deLaBase.rangees} /> : null}
          {vue === "home" && accueil ? <VueEnsemble accueil={accueil} /> : null}
          {vue === "ai" ? children : null}
          {vue !== "home" && vue !== "ai" ? <Liste vue={vue} rangees={rangees} exemple={exemple} total={`${t(exemple ? "lignesExemple" : "lignes", { nombre: rangees.length })}${reste ? ` ${t(deLaBase ? "precisez" : "chercherSuite")}` : ""}`} /> : null}
        </div>
      </main>
    </div>
  );
}
