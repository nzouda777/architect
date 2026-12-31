"use client";

import { useTranslations } from "next-intl";
import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { ecrireCents, ecrireTaxe, PROVINCES_NOMS, type Province } from "@/ecrans/site/licence";
import { route } from "@/routes";
import { preparer } from "@/server/actions/pay";
import { Aller, BoutonLien, cx, Icone, Note, Rang, Titre } from "@/ui";
import { lireCodePostal, vaEnsemble } from "../adresse";
import { Caisse, type Encaisse } from "../Caisse/Caisse";
import { PagePaiement } from "../Coque";
import { calculerDevis, PRIX, RYTHMES, type Offre, type Rythme } from "../prix";
import css from "./AboPaiement.module.css";

type Reponse = Awaited<ReturnType<typeof preparer>>;
type Prete = { secret: string; devis: { sousTotal: number; rabais: number; taxes: { nom: string | null; taux: number; cents: number }[]; total: number }; code: "aucun" | "applique" | "inconnu"; cle: string };

export type PropsPaiement = {
  offre: Offre;
  rythme?: Rythme;
  /** Offres que cette personne peut acheter dans ses espaces. */
  offres: readonly Offre[];
  provinces: readonly Province[];
  depart: { courriel: string; province: Province; codePostal: string };
  /** Offre déjà donnée par Architect, et sa date de fin. */
  offerts?: Record<Offre, string | null>;
  /** Date du paiement suivant, écrite par le serveur. */
  prochain: Record<Rythme, string>;
  encaisse: Encaisse;
  /** `/ref` seulement : l'état de la maquette, accord coché. */
  exemple?: "form" | "erreur" | "refus";
};

const pareil = (d: { offre: Offre; rythme: Rythme; province: Province; cp: string | null; code: string }) => [d.offre, d.rythme, d.province, d.cp, d.code].join("|");

export function AboPaiement(p: PropsPaiement) {
  const t = useTranslations("pay.AboPaiement");
  const commun = useTranslations("pay.commun");
  const message = useMessage();
  const [offre, setOffre] = useState(p.offre);
  const [rythme, setRythme] = useState<Rythme>(p.rythme ?? "mois");
  const [courriel, setCourriel] = useState(p.depart.courriel);
  const [province, setProvince] = useState(p.depart.province);
  const [codePostal, setCodePostal] = useState(p.depart.codePostal);
  const [saisi, setSaisi] = useState("");
  const [code, setCode] = useState("");
  // Jamais cochée d'avance sur la vraie page.
  const [accepte, setAccepte] = useState(p.exemple !== undefined);
  const [refus, setRefus] = useState(p.exemple === "refus");
  const [quitte, setQuitte] = useState<{ courriel?: boolean; cp?: boolean }>({});
  const [prete, setPrete] = useState<Prete | null>(null);
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const alerte = useRef<HTMLDivElement>(null);
  const tour = useRef(0);

  const cp = lireCodePostal(codePostal);
  const courrielBon = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel.trim());
  const cpFaux = !cp ? t("codePostalFaux") : vaEnsemble(cp, province) ? null : t("provinceFausse");
  const complet = courrielBon && !cpFaux;
  const cle = pareil({ offre, rythme, province, cp, code });
  const actif = p.encaisse !== null && p.encaisse.genre !== "ferme";

  const demander = useCallback(async () => {
    const n = ++tour.current;
    const r = await preparer({ offre, rythme, courriel, province, codePostal, code });
    // Une réponse en retard ne remplace pas un choix plus récent.
    if (n !== tour.current) return;
    startTransition(() => {
      setReponse(r);
      setPrete(r.etat === "ok" && r.donnees.etat === "prete" ? { ...r.donnees, cle } : null);
    });
  }, [offre, rythme, courriel, province, codePostal, code, cle]);
  useEffect(() => {
    if (!actif || !complet) return;
    const minuterie = setTimeout(() => void demander(), 500);
    return () => clearTimeout(minuterie);
  }, [actif, complet, demander]);
  useEffect(() => {
    if (refus && !p.exemple) alerte.current?.focus();
  }, [refus, p.exemple]);

  // Le même calcul que le serveur, montré tout de suite. Dès que le serveur a répondu, c'est son montant qui s'affiche.
  const bonne = prete?.cle === cle ? prete : null;
  const devis = bonne?.devis ?? calculerDevis(offre, rythme, province);
  const total = ecrireCents(devis.total);
  const dit = reponse?.etat === "ok" ? reponse.donnees.etat : null;
  const conditions = { lien: (mots: React.ReactNode) => <Aller href={route("Legal", { document: "conditions" })}>{mots}</Aller> };
  const gestion = route(offre === "pro" ? "PrfAbonnement" : "AboGestion");

  // Rien à remplir quand rien ne peut être payé.
  if (p.encaisse?.genre === "ferme")
    return (
      <PagePaiement>
        <main className={css.contenu}>
          <div className={css.gauche}>
            <Titre>{t(p.encaisse.bientot ? "bientotTitre" : "fermeTitre")}</Titre>
            <Note ton="attente">{p.encaisse.bientot ? t("bientot") : commun("ferme")}</Note>
            <Rang>
              <BoutonLien href={gestion}>{t("voirAbonnement")}</BoutonLien>
            </Rang>
          </div>
        </main>
      </PagePaiement>
    );
  const offert = p.offerts?.[offre];
  return (
    <PagePaiement>
      <main className={css.contenu}>
        <div className={css.gauche}>
          <div>
            <Titre>{t("titre")}</Titre>
            <p className={css.sousTitre}>{t("sousTitre")}</p>
          </div>
          {refus ? (
            <div role="alert" ref={alerte} tabIndex={-1} className={css.refus}>
              <Icone nom="attention" taille={26} />
              <div>
                <strong className={css.refusTitre}>{t("refusTitre")}</strong>
                <br />
                {t("refusTexte")}
              </div>
            </div>
          ) : null}
          {offert ? <Note>{t("dejaOffert", { date: offert })}</Note> : null}
          {dit === "ferme" ? (
            <Note ton="attente" annonce>
              {commun("ferme")}
            </Note>
          ) : null}
          {dit === "deja" ? (
            <Note ton="reussite" annonce>
              {t("deja")} <Aller href={gestion}>{t("voirAbonnement")}</Aller>
            </Note>
          ) : null}
          {dit === "ecole" ? (
            <Note ton="reussite" annonce>
              {t("ecole")}
            </Note>
          ) : null}
          <section className={css.bloc}>
            <h2 className={css.titre}>{t("votreOffre")}</h2>
            <div role="group" aria-label={t("offre")} className={css.paire}>
              {p.offres.map((o) => (
                <button key={o} type="button" onClick={() => setOffre(o)} aria-pressed={o === offre} className={css.choix}>
                  <strong className={css.choixNom}>{t(`noms.${o}`)}</strong>
                  {t(`pour.${o}`)}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t("facturation")} className={css.paire}>
              {RYTHMES.map((r) => (
                <button key={r} type="button" onClick={() => setRythme(r)} aria-pressed={r === rythme} className={cx(css.choix, css.petit)}>
                  <strong className={css.choixNom}>{t(`rythmes.${r}`)}</strong>
                  {r === "an" ? t("prixAn", { prix: ecrireCents(PRIX[offre].an) }) : ecrireCents(PRIX[offre].mois)}
                </button>
              ))}
            </div>
          </section>
          <section className={css.bloc}>
            <h2 className={css.titre}>{t("facturation")}</h2>
            <Case nom={t("courriel")} erreur={quitte.courriel && !courrielBon ? t("courrielFaux") : null} cle="courriel">
              {(a) => <input type="email" name="courriel" autoComplete="email" maxLength={254} value={courriel} onChange={(e) => setCourriel(e.target.value)} onBlur={() => setQuitte((q) => ({ ...q, courriel: true }))} className={css.saisie} {...a} />}
            </Case>
            <div className={css.adresse}>
              <Case nom={t("province")} className={css.province} cle="province">
                {(a) => (
                  <select name="province" autoComplete="billing address-level1" value={province} onChange={(e) => setProvince(e.target.value as Province)} className={css.saisie} {...a}>
                    {p.provinces.map((x) => (
                      <option key={x} value={x}>
                        {PROVINCES_NOMS[x]}
                      </option>
                    ))}
                  </select>
                )}
              </Case>
              <Case nom={t("codePostal")} className={css.codePostal} erreur={quitte.cp ? cpFaux : null} cle="cp">
                {(a) => <input type="text" name="codePostal" autoComplete="billing postal-code" maxLength={12} value={codePostal} onChange={(e) => setCodePostal(e.target.value)} onBlur={() => setQuitte((q) => ({ ...q, cp: true }))} className={css.saisie} {...a} />}
              </Case>
            </div>
          </section>
          <section className={cx(css.bloc, css.blocPaiement)}>
            <h2 className={css.titre}>{t("paiement")}</h2>
            <Caisse encaisse={p.encaisse} exemple={p.exemple === "erreur" ? "erreur" : "rempli"} secret={bonne?.secret ?? null} attente={complet && actif && dit !== "deja" && dit !== "ecole" ? t("attentePrete") : t("attenteAdresse")} total={total} onRefus={() => setRefus(true)} vers={(s) => `${route(offre === "pro" ? "ProOk" : "PayOk")}?session=${s}`}>
              {({ payer, pret }) => (
                <>
                  <button type="button" role="checkbox" aria-checked={accepte} aria-labelledby="accord" onClick={() => setAccepte(!accepte)} className={css.accord}>
                    <span className={css.carre}>
                      <Icone nom="cocheCase" taille={16} trait={4} couleur="#FFFFFF" />
                    </span>
                    <span id="accord">{devis.rabais ? t.rich("accordPromo", { total, ensuite: ecrireCents(calculerDevis(offre, rythme, province).total), rythme, ...conditions }) : t.rich("accord", { total, rythme, ...conditions })}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRefus(false);
                      payer();
                    }}
                    disabled={!accepte || !pret}
                    className={css.payer}
                  >
                    {!accepte ? t("accepter") : pret ? t("payer", { total }) : complet ? t("preparation") : t("completer")}
                  </button>
                </>
              )}
            </Caisse>
            <Souci>{message(reponse)}</Souci>
          </section>
        </div>
        <aside className={css.resume}>
          <h2 className={css.resumeTitre}>{t("titreOffre", { offre: t(`noms.${offre}`), rythme })}</h2>
          <ul className={css.inclus}>
            {(["a", "b", "c"] as const).map((x) => (
              <li key={x}>
                <Icone nom="coche" trait={3} couleur="#FFC21A" />
                {t(`inclus.${offre}.${x}`)}
              </li>
            ))}
          </ul>
          <div className={css.promo}>
            <label className={css.promoNom}>
              {t("codePromo")}
              <input type="text" name="promo" autoComplete="off" maxLength={40} value={saisi} onChange={(e) => setSaisi(e.target.value)} placeholder={p.exemple ? "RENTREE" : undefined} className={cx(css.saisie, css.saisiePromo)} />
            </label>
            <button type="button" onClick={() => setCode(saisi.trim().toUpperCase())} className={css.appliquer}>
              {t("appliquer")}
            </button>
          </div>
          <p aria-live="polite" className={css.reponsePromo}>
            {bonne?.code === "applique" ? t("codeBon") : bonne?.code === "inconnu" ? t("codeFaux") : code && !complet ? t("completer") : null}
          </p>
          <dl className={css.compte}>
            <dt>{t("abonnement")}</dt>
            <dd>{ecrireCents(devis.sousTotal)}</dd>
            {devis.rabais ? (
              <>
                <dt>{t("rabais", { code })}</dt>
                <dd>{`−${ecrireCents(devis.rabais)}`}</dd>
              </>
            ) : null}
            {devis.taxes.map((x) => (
              <LigneTaxe key={x.nom ?? "taxes"} nom={x.nom ? ecrireTaxe({ ...x, nom: x.nom as "TPS" }) : t("taxes")} cents={x.cents} />
            ))}
            <dt className={css.totalNom}>{t("aujourdhui")}</dt>
            <dd className={css.total}>{total}</dd>
          </dl>
          <p className={css.prochain}>{t("prochain", { date: p.prochain[rythme] })}</p>
        </aside>
      </main>
    </PagePaiement>
  );
}
const LigneTaxe = ({ nom, cents }: { nom: string; cents: number }) => (
  <>
    <dt>{nom}</dt>
    <dd>{ecrireCents(cents)}</dd>
  </>
);

/** Un champ avec son nom et son erreur, annoncée aux lecteurs d'écran. */
function Case({ nom, erreur, className, cle, children }: { nom: string; erreur?: string | null; className?: string; cle: string; children: (a: { "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode }) {
  return (
    <div className={className}>
      <label className={css.nom}>
        {nom}
        {children(erreur ? { "aria-invalid": true, "aria-describedby": `faute-${cle}` } : {})}
      </label>
      {erreur ? (
        <p id={`faute-${cle}`} role="alert" className={css.faute}>
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
