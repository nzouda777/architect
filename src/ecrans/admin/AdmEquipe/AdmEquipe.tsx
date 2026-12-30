"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { route } from "@/routes";
import { annulerInvitationEquipe, changerRole, inviterMembre, remettreDouble, retirerMembre } from "@/server/actions/administration";
import { Bouton, Carte, Champ, CoqueEspace, EntetePage, Etiquette, Icone, Ligne, Liste, Note, Pile, Tableau, Texte, Titre, TitreDetail } from "@/ui";
import { Geste } from "../Geste/Geste";
import { DROITS, ROLES, type Role } from "../roles";
import type { PropsCadre } from "../types";
import css from "./AdmEquipe.module.css";

export interface Membre {
  id: string;
  nom: string;
  roles: Role[];
  /** Double vérification en place. */
  double: boolean;
  moi: boolean;
}
export interface Invite {
  id: string;
  courriel: string;
  role: Role;
  expire: string;
}
export type PropsAdmEquipe = PropsCadre & {
  membres: Membre[];
  invitations: Invite[];
  /** La maquette accorde les rôles au genre et ne montre pas encore les gestes. */
  maquette?: Record<string, string>;
};

/** Plusieurs rôles : le droit le plus large l'emporte. */
const ORDRE = ["oui", "relire", "lire", "sansNotes", "non"] as const;
const droit = (roles: Role[], quoi: "paiements" | "eleves" | "ia") => ORDRE.find((d) => roles.some((r) => DROITS[r][quoi] === d)) ?? "non";

export function AdmEquipe({ utilisateur, visibles, membres, invitations, maquette }: PropsAdmEquipe) {
  const t = useTranslations("admin.AdmEquipe");
  const r = useTranslations("admin.roles");
  const [invite, setInvite] = useState(false);
  const [choisi, setChoisi] = useState<string | null>(null);
  const membre = membres.find((m) => m.id === choisi && !m.moi);
  return (
    <CoqueEspace espace="administration" actif="AdmEquipe" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage titre={t("titre")} sousTitre={t("sousTitre")}>
        <Bouton variante="y" aria-expanded={maquette ? undefined : invite} onClick={() => setInvite(!invite)}>
          <Icone nom="plus" />
          {t("inviter")}
        </Bouton>
      </EntetePage>
      {invite ? (
        <Carte>
          <Titre niveau={2}>{t("inviter")}</Titre>
          <Geste
            action={inviterMembre}
            chemin={route("AdmEquipe")}
            nom={t("preparer")}
            envoyer={t("envoyer")}
            motif
            reussi={(d) => (d.etat === "invite" ? t("invite", { courriel: d.courriel }) : null)}
            refuse={(d) => (d.etat === "deja" ? t("deja") : d.etat === "adresse" ? t("adresse") : null)}
          >
            <Champ etiquette={t("courriel")} type="email" name="courriel" autoComplete="off" maxLength={320} required />
            <ChoixRole nom={t("role")} />
          </Geste>
        </Carte>
      ) : null}
      <Carte>
        <div className={css.tableau}>
          <Tableau legende={t("titre")} entetes={[t("personne"), t("role"), t("paiements"), t("eleves"), t("ia"), ...(maquette ? [] : [t("action")])]}>
            {membres.map((m) => (
              <tr key={m.id}>
                <th scope="row">{m.nom}</th>
                <td>{maquette?.[m.id] ?? m.roles.map((x) => r(x)).join(", ")}</td>
                <td>{t(`droits.${droit(m.roles, "paiements")}`)}</td>
                <td>{t(`droits.${droit(m.roles, "eleves")}`)}</td>
                <td>{t(`droits.${droit(m.roles, "ia")}`)}</td>
                {maquette ? null : (
                  <td>
                    {m.moi ? (
                      t("vous")
                    ) : (
                      <Bouton variante="s" aria-pressed={choisi === m.id} aria-label={t("modifierNom", { nom: m.nom })} onClick={() => setChoisi(choisi === m.id ? null : m.id)}>
                        {t("modifier")}
                      </Bouton>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </Tableau>
        </div>
      </Carte>
      {membre ? <Reglages key={membre.id} membre={membre} /> : null}
      {invitations.length ? (
        <Carte>
          <Titre niveau={2}>{t("attente")}</Titre>
          <div>
            {invitations.map((i, n) => (
              <Ligne
                key={i.id}
                premiere={n === 0}
                droite={
                  <FormAction action={annulerInvitationEquipe} champs={{ invitation: i.id }} variante="s">
                    {t("annuler")}
                  </FormAction>
                }
              >
                <TitreDetail titre={i.courriel} detail={t("invitation", { role: r(i.role), date: i.expire })} />
              </Ligne>
            ))}
          </div>
        </Carte>
      ) : null}
      <Note>{t("note")}</Note>
    </CoqueEspace>
  );
}

function ChoixRole({ nom, depart }: { nom: string; depart?: Role }) {
  const r = useTranslations("admin.roles");
  return (
    <Liste etiquette={nom} name="role" defaultValue={depart ?? "support"}>
      {ROLES.map((x) => (
        <option key={x} value={x}>
          {r(x)}
        </option>
      ))}
    </Liste>
  );
}

function Reglages({ membre }: { membre: Membre }) {
  const t = useTranslations("admin.AdmEquipe");
  const commun = { champs: { membre: membre.id }, chemin: route("AdmEquipe"), motif: true };
  const refuse = () => t("dernier");
  return (
    <Carte>
      <Titre niveau={2}>{membre.nom}</Titre>
      <Etiquette ton={membre.double ? "reussite" : "attente"}>{t(membre.double ? "double" : "sansDouble")}</Etiquette>
      <Pile>
        <Geste {...commun} action={changerRole} nom={t("changer")} envoyer={t("enregistrer")} reussi={(d) => (d.etat === "fait" ? t("change") : null)} refuse={refuse}>
          <ChoixRole nom={t("nouveauRole")} depart={membre.roles[0]} />
          <Texte taille={15} gris>
            {t("changerDetail")}
          </Texte>
        </Geste>
        <Geste {...commun} action={remettreDouble} nom={t("remettre")} reussi={() => t("remise")}>
          <Texte>{t("remettreDetail")}</Texte>
        </Geste>
        <Geste {...commun} action={retirerMembre} nom={t("retirer")} variante="r" reussi={(d) => (d.etat === "fait" ? t("retire") : null)} refuse={refuse}>
          <Texte>{t("retirerDetail")}</Texte>
        </Geste>
      </Pile>
    </Carte>
  );
}
