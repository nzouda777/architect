"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import { Jeu, type Essai } from "@/ecrans/jeux/Jeu/Jeu";
import { COQUE } from "@/jeux/hors/appareil";
import { lirePaquet, lireParties } from "@/jeux/hors/magasin";
import { partieHors } from "@/jeux/hors/partie";
import { perime, peutJouerHors, type JeuGarde, type Paquet, type PartieGardee } from "@/jeux/hors/paquet";
import { route } from "@/routes";
import { Bouton, Carte, Note, Rang, Texte, Titre } from "@/ui";
import { Espace } from "../Espace";
import { REGLAGES } from "../reglages";
import { detailsDe } from "./cartes";
import { ElvHors } from "./ElvHors";

/**
 * L'espace élève sans réseau. Cette page est gardée par l'appareil et ne contient aucune donnée : tout vient du magasin local.
 * Sans réseau, personne ne peut vérifier qui tient la tablette : l'élève dit d'abord que c'est bien lui.
 */
export function HorsLigne() {
  const t = useTranslations("eleve.ElvHors");
  const m = useTranslations("jeux.Partie");
  const [garde, setGarde] = useState<{ paquet: Paquet | null; parties: PartieGardee[] } | null>(null);
  const [qui, setQui] = useState<"question" | "oui" | "non">("question");
  const [jeu, setJeu] = useState<JeuGarde | null>(null);
  const [pause, setPause] = useState(false);
  const relire = useCallback(async () => {
    const vide = { paquet: null, parties: [] };
    const p = await lirePaquet().catch(() => null);
    setGarde(p && !perime(p.emis, Date.now()) ? { paquet: p, parties: (await lireParties()).filter((x) => x.cle === p.cle) } : vide);
  }, []);
  useEffect(() => {
    void Promise.resolve().then(relire);
  }, [relire]);

  // Le réseau est revenu et aucune partie n'est ouverte : on retourne à la vraie page, qui envoie tout.
  const enJeu = jeu !== null;
  useEffect(() => {
    if (enJeu) return;
    const verifier = async () => {
      const r = await fetch(COQUE, { method: "HEAD", cache: "no-store" }).catch(() => null);
      if (r?.ok) location.replace(route("ElvHors"));
    };
    if (navigator.onLine) void verifier();
    const retour = () => void verifier();
    addEventListener("online", retour);
    return () => removeEventListener("online", retour);
  }, [enJeu]);

  const paquet = garde?.paquet ?? null;
  const parties = garde?.parties;
  const essai = useMemo((): Essai | null => (jeu && paquet ? { ...partieHors(jeu, paquet.cle, parties?.find((p) => p.partie === jeu.partie)), horsLigne: true, sortie: COQUE } : null), [jeu, paquet, parties]);

  // Sans réseau, aucun lien ne mène ailleurs : la liste des jeux remplace la page.
  const retenir = (e: MouseEvent) => {
    if (!(e.target instanceof Element) || !e.target.closest("a[href]")) return;
    if (!enJeu && navigator.onLine) return;
    e.preventDefault();
    e.stopPropagation();
    setJeu(null);
    void relire();
  };
  const ouvrir = (j: JeuGarde) => {
    if (!paquet || !peutJouerHors(paquet, parties ?? [], j.defi, new Date())) return setPause(true);
    setPause(false);
    setJeu(j);
  };

  if (!garde) return null;
  if (!paquet) return <ElvHors titre={t("vide.titre")} texte={t("vide.texte")} jeux={[]} />;
  if (qui !== "oui")
    return (
      <ElvHors
        titre={t("horsTitre")}
        texte={t(qui === "non" ? "autre" : "horsTexte")}
        jeux={[]}
        avant={
          qui === "non" ? null : (
            <Carte marge={28} ecart={18}>
              <Titre niveau={2}>{t("question", { prenom: paquet.eleve.prenom })}</Titre>
              <Texte taille={18}>{t("questionTexte")}</Texte>
              <Rang>
                <Bouton variante="y" grand onClick={() => setQui("oui")}>
                  {t("oui")}
                </Bouton>
                <Bouton variante="s" grand onClick={() => setQui("non")}>
                  {t("non")}
                </Bouton>
              </Rang>
            </Carte>
          )
        }
      />
    );
  const detail = detailsDe(paquet, t, m);
  const etatDe = (j: JeuGarde) => parties?.find((p) => p.partie === j.partie);
  return (
    <Espace cle={paquet.cle} reglages={{ ...REGLAGES, ...paquet.reglages }} version={0}>
      <div onClickCapture={retenir}>
        {jeu && essai ? (
          <Jeu
            key={jeu.partie}
            lieu={{ modele: jeu.modele }}
            intro={{ modele: jeu.modele, titre: jeu.titre, architect: jeu.architect, matiere: jeu.matiere, minutes: jeu.minutes, enCours: (etatDe(jeu)?.gestes.length ?? 0) > 0, defi: jeu.defi ? { reste: null } : null, choisi: "hors" }}
            essai={essai}
          />
        ) : (
          <ElvHors
            eleve={paquet.eleve}
            titre={t("horsTitre")}
            texte={t("horsTexte")}
            avant={pause ? <Note annonce>{t("pause")}</Note> : null}
            jeux={paquet.jeux.map((j) => ({ cle: j.partie, titre: j.titre, detail: detail(j), ...(etatDe(j)?.finie ? { arret: t("joue") } : { jouer: () => ouvrir(j) }) }))}
          />
        )}
      </div>
    </Espace>
  );
}
