"use client";

import { useState } from "react";
import {
  Barre, Bouton, Carte, Champ, ChoixCartes, ChoixSegmente, Colonnes, CoqueEleve, CoqueEspace, EntetePage, Etapes, Etiquette, Grille, Interrupteur, Lien, Ligne, Note,
  Rang, Statistique, Tableau, Texte, Titre, TitreDetail, ZoneTexte,
} from "@/ui";
import { COQUES, type NomCoque } from "./coques";
import css from "./Galerie.module.css";

// Page interne : chaque coque grandeur nature, avec ce que les écrans y posent. Sert au contrôle des petites largeurs.

const PERIODES = [
  { valeur: "semaine", texte: "Cette semaine" },
  { valeur: "mois", texte: "Ce mois" },
  { valeur: "annee", texte: "Cette année" },
] as const;
const CHOIX = [
  { valeur: "a", texte: "Toute la classe", detail: "28 élèves" },
  { valeur: "b", texte: "Un groupe", detail: "À renforcer, 6 élèves" },
] as const;

function Contenu() {
  const [periode, setPeriode] = useState<(typeof PERIODES)[number]["valeur"]>("semaine");
  const [choix, setChoix] = useState<"a" | "b">("a");
  const [oui, setOui] = useState(true);
  return (
    <>
      <ChoixSegmente etiquette="Période" options={PERIODES} valeur={periode} onChange={setPeriode} />
      <Grille min={380}>
        <Statistique nom="Parties terminées" valeur="1 940" detail="+18 % en un mois" />
        <Statistique nom="À aider" valeur="3" attention />
      </Grille>
      <Colonnes
        large={
          <Carte>
            <Rang repartir="entre">
              <Titre niveau={2}>Renseignements personnels</Titre>
              <Lien href="#suite">Demander un remboursement</Lien>
            </Rang>
            <Tableau legende="Exemple" entetes={["Nom", "État", ""]}>
              <tr>
                <th scope="row">Une ligne</th>
                <td>
                  <Etiquette ton="reussite">Prêt</Etiquette>
                </td>
                <td>
                  <Lien href="#suite">Voir</Lien>
                </td>
              </tr>
            </Tableau>
            <Ligne premiere droite={<Bouton variante="s">Changer d&apos;offre</Bouton>}>
              <TitreDetail titre="Prochain paiement" detail="Le 29 janvier 2027, taxes comprises" />
            </Ligne>
            <Barre valeur={60} epaisse />
          </Carte>
        }
        etroite={
          <Carte>
            <Etapes etiquette="Étapes" etapes={["Votre classe", "Votre leçon", "Votre jeu"]} actuelle={1} />
            <ChoixCartes etiquette="Pour qui" options={CHOIX} valeur={choix} onChange={setChoix} />
            <Champ etiquette="Votre courriel" name="courriel" type="email" />
            <ZoneTexte etiquette="Votre message" name="message" />
            <Interrupteur titre="Rappel la veille aux élèves" detail="Dans leurs nouvelles" actif={oui} onChange={setOui} />
            <Note>Rien ne part sans votre accord.</Note>
            <Bouton variante="y" grand bloc>Recevoir mon lien de connexion</Bouton>
          </Carte>
        }
      />
    </>
  );
}

export function Coque({ nom }: { nom: NomCoque }) {
  const espace = COQUES[nom];
  if (!espace) {
    return (
      <CoqueEleve actif="ElvClasses" eleve={{ prenom: "Marie-Hélène", niveau: 12 }}>
        <Titre aspect="eleve" className={css.blanc}>Mes classes</Titre>
        <Contenu />
      </CoqueEleve>
    );
  }
  return (
    <CoqueEspace {...espace} utilisateur={{ nom: "Marie-Hélène Beauchamp-Tremblay", initiales: "MB" }}>
      <EntetePage titre="Renseignements personnels" sousTitre="Une phrase sous le titre">
        <Bouton>Donner un nouveau défi</Bouton>
      </EntetePage>
      <Texte>Un paragraphe.</Texte>
      <Contenu />
    </CoqueEspace>
  );
}
