import { Barre, Bouton, Carte, CoqueEspace, EntetePage, Icone, Note, Titre } from "@/ui";
import { SegmenteFige } from "./Figes";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

export function EcoRapport() {
  const { EcoRapport: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="ecole" actif="EcoRapport" utilisateur={comptes.ecole}>
      <EntetePage titre={a.titre} sousTitre={a.texte}>
        <Bouton variante="s">
          <Icone nom="telecharger" />
          {a.pdf}
        </Bouton>
      </EntetePage>
      <SegmenteFige etiquette={a.niveau} options={a.niveaux} choisi={1} />
      <Carte>
        <Titre niveau={2}>{a.reussite}</Titre>
        {a.notions.map((n) => (
          <div key={n.nom} className={css.epaisse}>
            <div className={css.notion}>
              <strong>{n.nom}</strong>
              <span>{`${n.taux} %`}</span>
            </div>
            <Barre valeur={n.taux} couleur={n.taux < 60 ? "ambre" : "bleu"} />
          </div>
        ))}
      </Carte>
      <Note icone="bouclier">{a.note}</Note>
    </CoqueEspace>
  );
}
