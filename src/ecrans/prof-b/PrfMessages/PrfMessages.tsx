"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { Bulle, Signaler } from "@/ecrans/fam/FamMessages/FamMessages";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { ecrireAClasse, ecrireAuParent, lireFilParent, signalerParent } from "@/server/actions/prof-b";
import { Aller, Avatar, Bouton, BoutonLien, Carte, EntetePage, Etiquette, Formulaire, Lien, Ligne, Liste, Note, Rang, Texte, Titre, TitreDetail, ZoneTexte } from "@/ui";
import css from "./PrfMessages.module.css";

/** `cle` : un rang, dans l'adresse. Aucun nom, aucun identifiant de personne. */
export type ContactVue = { cle: string; nom: string; sigle: string; detail: string; nouveau: boolean };
export type MessagesVue = {
  conversations: ContactVue[];
  /** Tous les parents à qui on peut écrire. */
  contacts: ContactVue[];
  ouverte:
    | (ContactVue & {
        /** Un parent, ou toute la classe. */
        prive?: { fil: string | null; eleve: string; classe: string; parent: string };
        classe?: string;
        active: boolean;
        messages: { id: string; deMoi: boolean; texte: string; quand: string }[];
      })
    | null;
  /** Vraie route. */
  reel?: { /** On vient de la fiche d'un élève sans parent relié. */ sansParent: boolean };
};
type Ouverte = NonNullable<MessagesVue["ouverte"]>;
const adresse = (cle: string) => `${route("PrfMessages")}?avec=${cle}`;

export function PrfMessages({ prof, vue: v }: { prof: Prof; vue: MessagesVue }) {
  const t = useTranslations("prof-b.PrfMessages");
  const [ecrire, setEcrire] = useState(false);
  const [choix, setChoix] = useState(v.contacts[0]?.cle ?? "");
  const o = v.ouverte;
  return (
    <CoqueProf prof={prof} actif="PrfMessages">
      <EntetePage titre={t("titre")} sousTitre={t("sousTitre")} />
      <div className={css.colonnes}>
        <nav aria-label={t("conversations")} className={css.liste}>
          <Carte>
            {v.conversations.length ? (
              <div>
                {v.conversations.map((c, i) => (
                  <Ligne key={c.cle} premiere={i === 0} droite={c.nouveau ? <Etiquette ton="attente">{t("nouveau")}</Etiquette> : null}>
                    <Aller href={adresse(c.cle)} className={css.gauche} aria-current={v.reel && c.cle === o?.cle ? "page" : undefined}>
                      <Avatar initiales={c.sigle} taille={42} />
                      <TitreDetail titre={c.nom} detail={c.detail} />
                    </Aller>
                  </Ligne>
                ))}
              </div>
            ) : (
              <Texte taille={16}>{t("aucun")}</Texte>
            )}
            {!v.contacts.length ? (
              <BoutonLien variante="s" bloc href={route("PrfNouvelle")}>
                {t("creerClasse")}
              </BoutonLien>
            ) : ecrire ? (
              <>
                <Liste autoFocus etiquette={t("aQui")} value={choix} onChange={(e) => setChoix(e.target.value)}>
                  {v.contacts.map((c) => (
                    <option key={c.cle} value={c.cle}>
                      {c.nom}, {c.detail}
                    </option>
                  ))}
                </Liste>
                <BoutonLien bloc href={adresse(choix)}>
                  {t("ouvrir")}
                </BoutonLien>
              </>
            ) : (
              <Bouton variante="s" bloc onClick={() => setEcrire(true)}>
                {t("ecrire")}
              </Bouton>
            )}
          </Carte>
        </nav>
        <div className={css.fil}>
          {o ? (
            <Fil key={o.cle} o={o} reel={v.reel !== undefined} />
          ) : (
            <Carte>
              <Titre niveau={2}>{t(v.reel?.sansParent ? "sansParent" : "choisir")}</Titre>
              <Texte taille={16}>{t(v.reel?.sansParent ? "sansParentTexte" : "choisirTexte")}</Texte>
            </Carte>
          )}
        </div>
      </div>
    </CoqueProf>
  );
}

function Fil({ o, reel }: { o: Ouverte; reel: boolean }) {
  const t = useTranslations("prof-b.PrfMessages");
  const router = useRouter();
  const message = useMessage();
  const [texte, setTexte] = useState("");
  const [joindre, setJoindre] = useState(false);
  const { envoyer, enCours, reponse, donnees } = useEnvoi(async (...a: unknown[]) => {
    const r = await (o.classe ? ecrireAClasse(...a) : ecrireAuParent(...a));
    if (r.etat === "ok" && r.donnees.etat === "envoye") {
      setTexte("");
      router.refresh();
    }
    return r;
  });
  const fil = o.prive?.fil;
  // Lu quand la conversation est affichée, une seule fois.
  const lu = useRef(false);
  useEffect(() => {
    if (lu.current || !fil || !o.nouveau || !reel) return;
    lu.current = true;
    startTransition(async () => {
      await lireFilParent({ fil });
      router.refresh();
    });
  }, [fil, o.nouveau, reel, router]);
  const faux = reponse?.etat === "invalide";
  return (
    <Carte ecart={12}>
      <Titre niveau={2}>{o.nom}</Titre>
      {reel ? (
        <Texte taille={15} gris>
          {o.classe ? t("classeTexte") : o.detail}
        </Texte>
      ) : null}
      {o.messages.length ? null : <Texte taille={16}>{t("vide")}</Texte>}
      {o.messages.map((m) => (
        <Bulle key={m.id} deMoi={m.deMoi} de={m.deMoi ? t("vous") : o.nom} quand={m.quand}>
          {m.texte}
        </Bulle>
      ))}
      {o.active ? (
        <Formulaire noValidate onSubmit={soumettre(envoyer)} className={form.form}>
          {o.prive ? (
            <>
              <input type="hidden" name="eleve" value={o.prive.eleve} />
              <input type="hidden" name="parent" value={o.prive.parent} />
            </>
          ) : null}
          <input type="hidden" name="classe" value={o.prive?.classe ?? o.classe ?? ""} />
          <ZoneTexte etiquette={t(o.messages.length && !o.classe ? "reponse" : "message")} hauteur={80} name="texte" maxLength={2000} autoComplete="off" value={texte} onChange={(e) => setTexte(e.target.value)} erreur={faux ? t("trop") : undefined} />
          <Rang>
            <Bouton type="submit" enCours={enCours}>
              {t("envoyer")}
            </Bouton>
            {reel ? (
              <Bouton variante="s" aria-expanded={joindre} onClick={() => setJoindre(!joindre)}>
                {t("joindre")}
              </Bouton>
            ) : (
              <BoutonLien variante="s" href={route("PrfBiblio")}>
                {t("joindre")}
              </BoutonLien>
            )}
          </Rang>
          {joindre ? (
            <Note annonce>
              {t("sansFichier")} {o.prive ? <Lien href={`${route("PrfExport", { id: o.prive.eleve })}?type=bilan`}>{t("bilan")}</Lien> : null} <Lien href={route("PrfBiblio")}>{t("fiche")}</Lien>
            </Note>
          ) : null}
          {donnees?.etat === "envoye" && !texte ? (
            <Note ton="reussite" icone="coche" annonce>
              {t("envoye")}
            </Note>
          ) : null}
          <Souci>{donnees?.etat === "impossible" ? t("impossible") : faux ? null : message(reponse)}</Souci>
        </Formulaire>
      ) : (
        <Note icone="attention">{t(o.classe ? "classeVide" : "fermee")}</Note>
      )}
      {reel && fil ? <Signaler fil={fil} action={signalerParent} /> : null}
    </Carte>
  );
}
