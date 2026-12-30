import { useTranslations } from "next-intl";
import { apresDeuxPoints } from "@/i18n/deux-points";
import { route } from "@/routes";
import { Barre, BoutonLien, Carte, Colonnes, EntetePage, Icone, Lien, Ligne, Rang, Texte, Titre, TitreDetail } from "@/ui";
import { Lecon } from "../Lecon";
import { CoqueProf, useNotion, type Notion, type Prof } from "../commun";
import css from "../commun.module.css";

export type Accueil = {
  prenom: string;
  date: string;
  /** Absent : bloc caché dans « Organiser mon accueil ». */
  aVoir?: {
    blocage?: { eleves: number; notion: Notion; classe: { id: string; nom: string } };
    textes?: { nombre: number; titre: string; premier: string };
    jeuxIA?: { nombre: number; cours: string };
    accords?: { nombre: number; classe: string };
  };
  defis?: { id: string; titre: string; classe: string; faits: number; total: number }[];
  classes?: { id: string; nom: string; eleves: number }[];
  planification?: { id: string; jour: string; titre: string; detail: string }[];
  nouveautes?: { id: string; titre: string; auteur: string }[];
  /** Défi ou jeu ouvert par « Jouer au tableau ». */
  tableau: string | null;
};

export function PrfAccueil({ prof, accueil: a }: { prof: Prof; accueil: Accueil }) {
  const t = useTranslations("prof-a.PrfAccueil");
  const commun = useTranslations("prof-a.commun");
  const notion = useNotion();
  const v = a.aVoir;
  const lignes = v
    ? [
        v.blocage && {
          cle: "blocage",
          titre: t("bloquent", { n: v.blocage.eleves, notion: notion(v.blocage.notion) }),
          detail: t("derniersQuiz", { classe: v.blocage.classe.nom }),
          action: <BoutonLien href={`${route("Suivi")}?classe=${v.blocage.classe.id}`}>{t("voirQuiAider")}</BoutonLien>,
        },
        v.textes && {
          cle: "textes",
          titre: t("textes", { n: v.textes.nombre }),
          detail: v.textes.titre,
          action: (
            <BoutonLien variante="s" href={route("PrfCorrection", { id: v.textes.premier })}>
              {t("corriger")}
            </BoutonLien>
          ),
        },
        v.jeuxIA && {
          cle: "ia",
          titre: t("jeuxIA", { n: v.jeuxIA.nombre }),
          detail: t("lecon", { titre: apresDeuxPoints(v.jeuxIA.cours) }),
          action: (
            <BoutonLien variante="s" href={route("IARelecture")}>
              {t("relire")}
            </BoutonLien>
          ),
        },
        v.accords && {
          cle: "accords",
          titre: t("parents", { n: v.accords.nombre }),
          detail: t("accordPour"),
          action: (
            <BoutonLien variante="s" href={route("PrfEleves", { id: v.accords.classe })}>
              {t("relancer")}
            </BoutonLien>
          ),
        },
      ].filter((x) => x !== undefined)
    : [];
  const rien = !a.aVoir && !a.defis && !a.classes && !a.planification && !a.nouveautes;
  return (
    <CoqueProf prof={prof} actif="PrfAccueil">
      <EntetePage titre={t("bonjour", { prenom: a.prenom })} sousTitre={a.date}>
        <Rang>
          <BoutonLien variante="s" href={route("PrfRecherche")}>
            <Icone nom="loupe" />
            {t("chercher")}
          </BoutonLien>
          <BoutonLien variante="s" href={route("PrfOrganiser")}>
            {t("organiser")}
          </BoutonLien>
        </Rang>
      </EntetePage>
      <Lecon />
      <Colonnes
        large={
          <>
            {a.aVoir ? (
              <Carte>
                <Titre niveau={2}>{t("aVoir")}</Titre>
                {lignes.length ? (
                  <div>
                    {lignes.map((l, i) => (
                      <Ligne key={l.cle} premiere={i === 0} droite={l.action}>
                        <TitreDetail titre={l.titre} detail={l.detail} />
                      </Ligne>
                    ))}
                  </div>
                ) : (
                  <Texte>{t("rienAVoir")}</Texte>
                )}
              </Carte>
            ) : null}
            {a.defis ? (
              <Carte>
                <Rang repartir="entre">
                  <Titre niveau={2}>{t("defisEnCours")}</Titre>
                  <Lien href={route("PrfDefis")}>{t("tousLesDefis")}</Lien>
                </Rang>
                {a.defis.map((d) => (
                  <div key={d.id}>
                    <div className={css.mesure}>
                      <strong>{t("defiClasse", { titre: d.titre, classe: d.classe })}</strong>
                      <span>{t("avancement", { faits: d.faits, total: d.total })}</span>
                    </div>
                    <Barre valeur={d.total ? Math.round((d.faits / d.total) * 100) : 0} />
                  </div>
                ))}
                {a.defis.length === 0 ? <Texte>{t("aucunDefi")}</Texte> : null}
              </Carte>
            ) : null}
            {a.planification ? (
              <Carte>
                <Rang repartir="entre">
                  <Titre niveau={2}>{t("semaine")}</Titre>
                  <Lien href={route("PrfPlan")}>{t("voirLaSemaine")}</Lien>
                </Rang>
                {a.planification.length ? (
                  <div>
                    {a.planification.map((p, i) => (
                      <Ligne key={p.id} premiere={i === 0} droite={p.jour}>
                        <TitreDetail titre={p.titre} detail={p.detail} />
                      </Ligne>
                    ))}
                  </div>
                ) : (
                  <Texte>{t("rienDePrevu")}</Texte>
                )}
              </Carte>
            ) : null}
            {a.nouveautes ? (
              <Carte>
                <Rang repartir="entre">
                  <Titre niveau={2}>{t("nouveautes")}</Titre>
                  <Lien href={route("PrfBiblio")}>{t("voirLaBibliotheque")}</Lien>
                </Rang>
                {a.nouveautes.length ? (
                  <div>
                    {a.nouveautes.map((n, i) => (
                      <Ligne key={n.id} premiere={i === 0}>
                        <TitreDetail titre={n.titre} detail={t("partagePar", { auteur: n.auteur })} />
                      </Ligne>
                    ))}
                  </div>
                ) : (
                  <Texte>{t("aucuneNouveaute")}</Texte>
                )}
              </Carte>
            ) : null}
            {rien ? (
              <Carte>
                <Texte>{t("toutCache")}</Texte>
              </Carte>
            ) : null}
          </>
        }
        etroite={
          <>
            <Carte>
              <Titre niveau={2}>{t("commencer")}</Titre>
              <BoutonLien variante="y" bloc href={route("PrfDefi")}>
                {t("donnerUnDefi")}
              </BoutonLien>
              <BoutonLien variante="s" bloc href={route("CoursIAAjout")}>
                {t("creerUnJeu")}
              </BoutonLien>
              <BoutonLien variante="s" bloc href={a.tableau ? route("PrfDirect", { id: a.tableau }) : route("PrfMateriel")}>
                {t("jouerAuTableau")}
              </BoutonLien>
            </Carte>
            {a.classes ? (
              <Carte>
                <Titre niveau={2}>{t("mesClasses")}</Titre>
                <div>
                  {a.classes.map((c, i) => (
                    <Ligne
                      key={c.id}
                      premiere={i === 0}
                      droite={
                        <BoutonLien variante="g" href={route("Classe", { id: c.id })} aria-label={t("ouvrirClasse", { classe: c.nom })}>
                          {t("ouvrir")}
                        </BoutonLien>
                      }
                    >
                      <TitreDetail titre={c.nom} detail={commun("eleves", { n: c.eleves })} />
                    </Ligne>
                  ))}
                </div>
              </Carte>
            ) : null}
          </>
        }
      />
    </CoqueProf>
  );
}
