import { route } from "@/routes";
import { BoutonLien, Carte, Champ, Colonnes, CoqueEspace, EntetePage, Lien, Liste, Logo, Rang, Texte, Titre } from "@/ui";
import { CartesFigees, InterrupteurFige } from "./Figes";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

export function PrfDefi() {
  const { PrfDefi: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="enseignant" actif="PrfDefis" classe="exemple" utilisateur={comptes.enseignant}>
      <EntetePage retour={<Lien href={route("PrfDefis")}>{a.retour}</Lien>} titre={a.titre} />
      <Colonnes
        large={
          <Carte>
            <Liste etiquette={a.jeu}>
              {a.jeux.map((j) => (
                <option key={j}>{j}</option>
              ))}
            </Liste>
            <Titre niveau={3}>{a.pourQui}</Titre>
            <CartesFigees etiquette={a.groupe} options={a.groupes} valeur="classe" />
            <Rang>
              <Champ etiquette={a.ouvre} className={css.date} defaultValue={a.ouvreLe} />
              <Champ etiquette={a.rendre} className={css.date} defaultValue={a.rendreLe} />
            </Rang>
            {a.reglages.map((r) => (
              <InterrupteurFige key={r} titre={r} />
            ))}
          </Carte>
        }
        etroite={
          <Carte fond="creme">
            <Titre niveau={2}>{a.verront}</Titre>
            <p className={css.trier}>{a.trier}</p>
            <Texte taille={16}>{a.duree}</Texte>
            <BoutonLien variante="s" bloc href={route("SitJeux")}>
              {a.essayer}
            </BoutonLien>
            <BoutonLien variante="y" grand bloc href={route("PrfDefis")}>
              {a.donner}
            </BoutonLien>
          </Carte>
        }
      />
    </CoqueEspace>
  );
}

const FORMES = ["M20 3L38 36H2Z", "M20 2L38 20L20 38L2 20Z", "M20 2A18 18 0 1 1 19.9 2Z", "M4 4H36V36H4Z"];
const FONDS = [css.orange, css.jaune, css.vert, css.lilas];

export function PrfDirect() {
  const a = useApercu().PrfDirect;
  return (
    <div className={css.direct}>
      <Rang repartir="entre">
        <Logo taille="page" />
        <div className={css.directDroite}>
          <strong className={css.directQuestion}>{a.question}</strong>
          <BoutonLien variante="s" href={route("PrfAccueil")}>
            {a.arreter}
          </BoutonLien>
        </div>
      </Rang>
      <div className={css.directTitre}>
        <Titre aspect="vitrine">{a.titre}</Titre>
      </div>
      <div className={css.directReponses}>
        {a.reponses.map((r, i) => (
          <div key={r} className={`${css.directReponse} ${FONDS[i]}`}>
            <svg width="46" height="46" viewBox="0 0 40 40" aria-hidden="true">
              <path d={FORMES[i]} fill="#141B3D" />
            </svg>
            {r}
          </div>
        ))}
      </div>
      <Rang repartir="entre">
        <Texte taille={19}>{a.consigne}</Texte>
        <Rang>
          <BoutonLien variante="s" href={route("PrfAccueil")}>
            {a.cartons}
          </BoutonLien>
          <BoutonLien variante="y" grand href={route("PrfAccueil")}>
            {a.montrer}
          </BoutonLien>
        </Rang>
      </Rang>
    </div>
  );
}
