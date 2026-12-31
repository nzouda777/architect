import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Carte, Colonnes, CoqueEspace, EntetePage, Etiquette, Lien, Ligne, Tableau, Texte, Titre, TitreDetail, type Ton } from "@/ui";
import type { PropsCadre } from "../types";
import css from "./AdmPaiement.module.css";
import { Refuser } from "./Refuser";
import { Rembourser, type PropsRembourser } from "./Rembourser";
import { Virement } from "./Virement";

export interface DonneesPaiement {
  id: string;
  client: string;
  resume: string;
  lignes: { nom: string; valeur: string }[];
  statut: { texte: string; ton: Ton };
  remboursements: { id: string; titre: string; date: string; montant: string }[];
  messages: { id: string; heure: string; type: string; effet: string }[];
  /** Paiement reçu, et rôle qui peut rembourser. Sinon, rien à rendre d'ici. */
  rendre: Pick<PropsRembourser, "reste" | "demande"> | null;
  /** Facture d'école à payer, et rôle qui peut confirmer un virement : son total. */
  virement?: string | null;
  exemple?: boolean;
}

export function AdmPaiement({ utilisateur, visibles, ...p }: PropsCadre & DonneesPaiement) {
  const t = useTranslations("admin.AdmPaiement");
  return (
    <CoqueEspace espace="administration" actif="AdminPaiements" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage retour={<Lien href={route("AdminPaiements")}>{t("retour")}</Lien>} titre={t("titre", { nom: p.client })} sousTitre={p.resume} />
      <Colonnes
        large={
          <>
            <Carte>
              <Titre niveau={2}>{t("detail")}</Titre>
              <div>
                {p.lignes.map((x, i) => (
                  <Ligne key={x.nom} premiere={i === 0} droite={x.valeur}>
                    {x.nom}
                  </Ligne>
                ))}
                <Ligne droite={<Etiquette ton={p.statut.ton}>{p.statut.texte}</Etiquette>}>{t("statut")}</Ligne>
                {p.remboursements.map((r) => (
                  <Ligne key={r.id} droite={r.montant}>
                    <TitreDetail titre={r.titre} detail={r.date} />
                  </Ligne>
                ))}
              </div>
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("messages")}</Titre>
              {p.messages.length ? (
                <div className={css.tableau}>
                  <Tableau legende={t("messages")} entetes={[t("heure"), t("message"), t("effet")]}>
                    {p.messages.map((m) => (
                      <tr key={m.id}>
                        <th scope="row">{m.heure}</th>
                        <td>{m.type}</td>
                        <td>{m.effet}</td>
                      </tr>
                    ))}
                  </Tableau>
                </div>
              ) : (
                <Texte>{t("sansMessage")}</Texte>
              )}
            </Carte>
          </>
        }
        etroite={
          p.rendre ? (
            <>
              <Rembourser id={p.id} client={p.client} {...p.rendre} exemple={p.exemple} />
              {p.rendre.demande ? <Refuser id={p.id} /> : null}
            </>
          ) : p.virement ? <Virement id={p.id} client={p.client} total={p.virement} /> : null
        }
      />
    </CoqueEspace>
  );
}
