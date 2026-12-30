import { route } from "@/routes";
import { Barre, Bouton, BoutonLien, Carte, Colonnes, CoqueEspace, EntetePage, Etiquette, Grille, Icone, Ligne, Liste, Rang, Texte, Titre, TitreDetail } from "@/ui";
import { SegmenteFige } from "./Figes";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

export function FamBilan() {
  const { FamBilan: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="famille" actif="FamBilan" enfant={{ id: "exemple", prenom: comptes.enfant }} utilisateur={comptes.famille}>
      <EntetePage titre={a.titre} sousTitre={a.semaine}>
        <Bouton variante="s">
          <Icone nom="telecharger" />
          {a.pdf}
        </Bouton>
      </EntetePage>
      <Grille min={280}>
        <Carte fond="vert">
          <Titre niveau={2}>{a.bien}</Titre>
          <Texte taille={18}>{a.bienTexte}</Texte>
          <div className={css.epaisse}>
            <Barre valeur={84} couleur="vert" />
          </div>
        </Carte>
        <Carte fond="creme">
          <Titre niveau={2}>{a.resiste}</Titre>
          <Texte taille={18}>{a.resisteTexte}</Texte>
          <div className={css.epaisse}>
            <Barre valeur={46} couleur="ambre" />
          </div>
        </Carte>
      </Grille>
      <Carte>
        <Titre niveau={2}>{a.temps}</Titre>
        <div role="img" aria-label={a.tempsTexte} className={css.jours}>
          {a.jours.map((j) => (
            <div key={j.jour}>
              <strong>{j.minutes}</strong>
              <div className={css.jour} style={{ height: j.minutes * 4 }} />
              {j.jour}
            </div>
          ))}
        </div>
      </Carte>
      <Carte>
        <Titre niveau={2}>{a.derniers}</Titre>
        <div>
          <Ligne premiere droite={<Etiquette ton="reussite">{a.reussi}</Etiquette>}>
            <TitreDetail titre={a.foret} detail={a.foretTexte} />
          </Ligne>
          <Ligne droite={<Etiquette ton="attente">{a.reprendre}</Etiquette>}>
            <TitreDetail titre={a.tour} detail={a.tourTexte} />
          </Ligne>
        </div>
      </Carte>
    </CoqueEspace>
  );
}

export function FamTemps() {
  const { FamTemps: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="famille" actif="FamTemps" enfant={{ id: "exemple", prenom: comptes.enfant }} utilisateur={comptes.famille}>
      <EntetePage titre={a.titre} sousTitre={a.texte} />
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{a.parJour}</Titre>
            <SegmenteFige etiquette={a.ecole} options={a.durees} choisi={1} />
            <Titre niveau={2}>{a.fin}</Titre>
            <SegmenteFige etiquette={a.fin} options={a.dureesFin} choisi={1} />
            <Rang>
              {([[a.avant, a.heuresAvant], [a.apres, a.heuresApres]] as const).map(([nom, heures]) => (
                <Liste key={nom} etiquette={nom} className={css.heure}>
                  {heures.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </Liste>
              ))}
            </Rang>
            <Bouton grand>{a.enregistrer}</Bouton>
          </Carte>
        }
        etroite={
          <Carte fond="lac">
            <Titre niveau={2}>{a.verra}</Titre>
            <Texte taille={19}>{a.dormir}</Texte>
            <BoutonLien variante="s" href={route("SitFamilles")}>
              {a.voir}
            </BoutonLien>
            <Titre niveau={3}>{a.aujourdhui}</Titre>
            <Bouton variante="s" bloc>
              {a.ajouter}
            </Bouton>
          </Carte>
        }
      />
    </CoqueEspace>
  );
}
