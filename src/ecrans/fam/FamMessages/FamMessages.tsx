"use client";

import { useTranslations } from "next-intl";
import { startTransition, useEffect, useRef, useState, type FormEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { ecrireALEnseignant, lireFil, signalerConversation } from "@/server/actions/fam";
import { route } from "@/routes";
import { Avatar, Bouton, BoutonLien, Carte, CoqueEspace, EntetePage, Note, Rang, Texte, Titre, ZoneTexte } from "@/ui";
import { cx } from "@/ui/cx";
import type { CadreFamille } from "../types";
import css from "./FamMessages.module.css";

export interface ConversationVue {
  /** Rang dans la liste, dans l'adresse : aucun nom, aucun identifiant de personne. */
  cle: string;
  nom: string;
  initiales: string;
  classe: string;
  prenom: string;
  nonLus: number;
}
export interface DonneesMessages extends CadreFamille {
  conversations: ConversationVue[];
  ouverte: {
    cle: string;
    /** Identifiant du fil, quand un premier message existe. */
    fil: string | null;
    eleve: string;
    classe: string;
    enseignant: string;
    active: boolean;
    messages: { id: string; deMoi: boolean; texte: string; quand: string }[];
  } | null;
}

export function FamMessages({ utilisateur, enfant, conversations, ouverte: o }: DonneesMessages) {
  const t = useTranslations("fam.FamMessages");
  const c = conversations.find((x) => x.cle === o?.cle);
  return (
    <CoqueEspace espace="famille" actif="FamMessages" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} />
      {conversations.length > 1 ? (
        <nav aria-label={t("conversations")}>
          <Rang>
            {conversations.map((x) => (
              <BoutonLien key={x.cle} variante={x.cle === o?.cle ? "d" : "s"} href={`${route("FamMessages")}?avec=${x.cle}`} aria-current={x.cle === o?.cle ? "page" : undefined}>
                {t("pour", { nom: x.nom, prenom: x.prenom })}
                {x.nonLus ? <span className={css.pastille} role="img" aria-label={t("nonLus", { nombre: x.nonLus })} /> : null}
              </BoutonLien>
            ))}
          </Rang>
        </nav>
      ) : null}
      <div className={css.largeur}>
        {o && c ? (
          <Fil key={o.cle} o={o} c={c} />
        ) : (
          <Carte>
            <Titre niveau={2}>{t("aucun")}</Titre>
            <Texte taille={16}>{t("aucunTexte")}</Texte>
          </Carte>
        )}
      </div>
    </CoqueEspace>
  );
}

function Fil({ o, c }: { o: NonNullable<DonneesMessages["ouverte"]>; c: ConversationVue }) {
  const t = useTranslations("fam.FamMessages");
  const message = useMessage();
  const [texte, setTexte] = useState("");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(async (...a: unknown[]) => {
    const r = await ecrireALEnseignant(...a);
    if (r.etat === "ok" && r.donnees.etat === "envoye") setTexte("");
    return r;
  });
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    startTransition(() => envoyer(d));
  };
  // Lu quand la conversation est affichée, une seule fois.
  const lu = useRef(false);
  useEffect(() => {
    if (lu.current || !o.fil || !c.nonLus) return;
    lu.current = true;
    startTransition(() => void lireFil({ fil: o.fil }));
  }, [o.fil, c.nonLus]);
  return (
    <Carte>
      <Rang>
        <Avatar initiales={c.initiales} taille={42} jaune />
        <Titre niveau={2}>{c.classe ? t("avec", { nom: c.nom, classe: c.classe }) : c.nom}</Titre>
      </Rang>
      {o.messages.length ? null : <Texte taille={16}>{t("vide")}</Texte>}
      {o.messages.map((m) => (
        <div key={m.id} role="group" aria-label={m.deMoi ? t("vous") : c.nom} className={cx(css.bulle, m.deMoi ? css.moi : css.autre)}>
          {m.texte}
          <div className={css.quand}>{m.quand}</div>
        </div>
      ))}
      {o.active ? (
        <form onSubmit={soumettre} className={commun.form} noValidate>
          <input type="hidden" name="eleve" value={o.eleve} />
          <input type="hidden" name="classe" value={o.classe} />
          <input type="hidden" name="enseignant" value={o.enseignant} />
          <ZoneTexte etiquette={t("votre")} hauteur={80} name="texte" maxLength={2000} autoComplete="off" value={texte} onChange={(e) => setTexte(e.target.value)} erreur={reponse?.etat === "invalide" ? t("trop") : undefined} />
          <Bouton type="submit" enCours={enCours}>
            {t("envoyer")}
          </Bouton>
          <Souci>{donnees?.etat === "impossible" ? t("impossible") : reponse?.etat === "invalide" ? null : message(reponse)}</Souci>
        </form>
      ) : (
        <Note icone="attention">{t("fermee")}</Note>
      )}
      <Texte taille={15} gris>
        {t("disponible")}
      </Texte>
      {o.fil ? <Signaler fil={o.fil} /> : null}
    </Carte>
  );
}

function Signaler({ fil }: { fil: string }) {
  const t = useTranslations("fam.FamMessages");
  const message = useMessage();
  const [ouvert, setOuvert] = useState(false);
  const [raison, setRaison] = useState("");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(signalerConversation);
  if (donnees)
    return (
      <Note ton="reussite" icone="coche" annonce>
        {t(donnees.etat)}
      </Note>
    );
  if (!ouvert)
    return (
      <button type="button" className={commun.lien} onClick={() => setOuvert(true)}>
        {t("signaler")}
      </button>
    );
  return (
    <form action={envoyer} className={commun.form} noValidate>
      <input type="hidden" name="fil" value={fil} />
      <ZoneTexte autoFocus etiquette={t("raison")} hauteur={80} name="raison" maxLength={1000} autoComplete="off" value={raison} onChange={(e) => setRaison(e.target.value)} erreur={reponse?.etat === "invalide" ? t("raisonFausse") : undefined} />
      <Texte taille={15} gris>
        {t("signalerAvis")}
      </Texte>
      <Rang>
        <Bouton type="submit" variante="r" enCours={enCours}>
          {t("envoyerSignal")}
        </Bouton>
        <Bouton variante="s" onClick={() => setOuvert(false)}>
          {t("annuler")}
        </Bouton>
      </Rang>
      <Souci>{reponse?.etat === "invalide" ? null : message(reponse)}</Souci>
    </form>
  );
}
