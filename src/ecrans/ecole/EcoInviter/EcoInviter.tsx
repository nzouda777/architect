"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { changerMembre, inviterEquipe, remettreMembre, retirerMembre } from "@/server/actions/ecole";
import { Bouton, BoutonLien, Carte, Case, ChoixCartes, CoqueEspace, EntetePage, Formulaire, Lien, Note, Rang, Texte, Titre, ZoneTexte } from "@/ui";
import type { CadreEcole } from "../types";
import css from "./EcoInviter.module.css";

type Role = "enseignant" | "direction";
export interface DonneesInviter extends CadreEcole {
  courriels?: string;
  /** Changer une personne déjà dans l'équipe, au lieu d'inviter. */
  membre?: { id: string; nom: string; role: Role; classes: { id: string; nom: string; sienne: boolean }[] };
}

export function EcoInviter({ utilisateur, courriels, membre }: DonneesInviter) {
  const t = useTranslations("ecole.EcoInviter");
  return (
    <CoqueEspace espace="ecole" actif="EcoEnseignants" utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={route("EcoEnseignants")}>{t("retour")}</Lien>} titre={membre?.nom ?? t("titre")} />
      <div className={css.largeur}>{membre ? <Changer membre={membre} /> : <Inviter depart={courriels ?? ""} />}</div>
    </CoqueEspace>
  );
}

function ChoixRole({ role, setRole }: { role: Role; setRole: (r: Role) => void }) {
  const t = useTranslations("ecole.EcoInviter");
  return (
    <>
      <Titre niveau={3}>{t("role")}</Titre>
      <ChoixCartes
        min={200}
        etiquette={t("role")}
        options={[
          { valeur: "enseignant", texte: t("enseignant"), detail: t("enseignantDetail") },
          { valeur: "direction", texte: t("direction"), detail: t("directionDetail") },
        ]}
        valeur={role}
        onChange={setRole}
      />
      <input type="hidden" name="role" value={role} />
    </>
  );
}

function Inviter({ depart }: { depart: string }) {
  const t = useTranslations("ecole.EcoInviter");
  const message = useMessage();
  const [courriels, setCourriels] = useState(depart);
  const [role, setRole] = useState<Role>("enseignant");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(async (...a: unknown[]) => {
    const r = await inviterEquipe(...a);
    // Ce qui est parti quitte la liste. Il ne reste que les adresses à revoir.
    if (r.etat === "ok") setCourriels(r.donnees.refuses.map((x) => x.courriel).join("\n"));
    return r;
  });
  return (
    <Carte marge={28}>
      <Formulaire onSubmit={soumettre(envoyer)} className={commun.form} noValidate>
        <ZoneTexte etiquette={t("courriels")} hauteur={130} name="courriels" autoComplete="off" autoCapitalize="none" spellCheck={false} value={courriels} onChange={(e) => setCourriels(e.target.value)} erreur={reponse?.etat === "invalide" ? t("courrielsFaux") : undefined} />
        <ChoixRole role={role} setRole={setRole} />
        <Bouton type="submit" variante="y" grand enCours={enCours}>
          {t("envoyer")}
        </Bouton>
        {donnees?.envoyees ? (
          <Note ton="reussite" icone="coche" annonce>
            {t("envoyees", { nombre: donnees.envoyees })}
          </Note>
        ) : null}
        {donnees?.refuses.length ? (
          <Note ton="attente" annonce>
            <ul className={css.liste}>
              {donnees.refuses.map((r) => (
                <li key={r.courriel}>{t(r.raison === "deja" ? "refusDeja" : "refusInvalide", { courriel: r.courriel })}</li>
              ))}
            </ul>
          </Note>
        ) : null}
        <Souci>{reponse?.etat === "invalide" ? null : message(reponse)}</Souci>
      </Formulaire>
    </Carte>
  );
}

const SECONDES = 10;
function Changer({ membre }: { membre: NonNullable<DonneesInviter["membre"]> }) {
  const t = useTranslations("ecole.EcoInviter");
  const message = useMessage();
  const [role, setRole] = useState(membre.role);
  const [siennes, setSiennes] = useState(() => new Set(membre.classes.filter((c) => c.sienne).map((c) => c.id)));
  const [reponse, setReponse] = useState<Reponse<unknown> | null>(null);
  const [retire, setRetire] = useState<{ classes: string[]; annulable: boolean } | null>(null);
  const [enCours, lancer] = useTransition();
  useEffect(() => {
    if (!retire?.annulable) return;
    const x = setTimeout(() => setRetire((r) => r && { ...r, annulable: false }), SECONDES * 1000);
    return () => clearTimeout(x);
  }, [retire?.annulable]);
  const enregistrer = () => lancer(async () => setReponse(await changerMembre({ membre: membre.id, role, classes: [...siennes] })));
  const retirer = () =>
    lancer(async () => {
      const r = await retirerMembre({ membre: membre.id });
      setReponse(r);
      if (r.etat === "ok" && r.donnees.etat === "retire") setRetire({ classes: r.donnees.classes, annulable: true });
    });
  const remettre = () =>
    lancer(async () => {
      const r = await remettreMembre({ membre: membre.id, classes: retire?.classes ?? [] });
      setReponse(r);
      if (r.etat === "ok") setRetire(null);
    });
  if (retire)
    return (
      <Carte marge={28}>
        <Note ton="reussite" icone="coche" annonce>
          {t("retiree", { nom: membre.nom })}
        </Note>
        <Rang>
          {retire.annulable ? (
            <Bouton variante="s" grand autoFocus onClick={remettre} enCours={enCours}>
              {t("annuler")}
            </Bouton>
          ) : null}
          <BoutonLien grand href={route("EcoEnseignants")}>
            {t("retourCourt")}
          </BoutonLien>
        </Rang>
        <Souci>{message(reponse)}</Souci>
      </Carte>
    );
  return (
    <>
      <Carte marge={28}>
        <ChoixRole role={role} setRole={setRole} />
        <Titre niveau={3}>{t("classes")}</Titre>
        {membre.classes.length ? (
          <div role="group" aria-label={t("classes")} className={css.classes}>
            {membre.classes.map((c) => (
              <Case key={c.id} actif={siennes.has(c.id)} onChange={(oui) => setSiennes((s) => new Set(oui ? [...s, c.id] : [...s].filter((x) => x !== c.id)))}>
                {c.nom}
              </Case>
            ))}
          </div>
        ) : (
          <Texte taille={16}>{t("sansClasse")}</Texte>
        )}
        <Bouton variante="y" grand onClick={enregistrer} enCours={enCours}>
          {t("enregistrer")}
        </Bouton>
        <Souci>{message(reponse)}</Souci>
      </Carte>
      <Carte marge={28} className={css.retirer}>
        <Titre niveau={3}>{t("quitter")}</Titre>
        <Texte taille={16}>{t("quitterTexte")}</Texte>
        <Bouton variante="r" onClick={retirer} enCours={enCours}>
          {t("retirer")}
        </Bouton>
      </Carte>
    </>
  );
}
