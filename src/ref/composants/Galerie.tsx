"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  Apercu, Attente, Avatar, Barre, Bouton, BoutonLien, Briko, Carte, CarteCentree, Case, Champ, ChoixCartes, ChoixSegmente, Colonnes, CoqueEleve, CoqueEspace,
  EntetePage, EntetePublic, Etapes, Etiquette, Grille, Icone, Interrupteur, Lien, Ligne, Liste, Logo, Note, PERSONNAGES, PiedPublic, Portrait, Rang, RondIcone,
  Statistique, Tableau, Texte, Titre, TitreDetail, TRACES, ZoneTexte, type FondCarte, type NomIcone, type VarianteBouton,
} from "@/ui";
import { COQUES } from "./coques";
import css from "./Galerie.module.css";

// Page interne, jamais montrée au public : ses textes ne passent pas par les fichiers de messages.

const FORCES = { ":hover": "etat-survol", ":focus-visible": "etat-focus" } as const;

/**
 * Le survol et le focus ne se déclenchent pas par programme. On recopie chaque règle `:hover` et `:focus-visible` de la page
 * avec une classe à la place, dans la même couche CSS. Les composants restent intacts et la galerie montre leurs vraies règles.
 */
function useEtatsForces() {
  useEffect(() => {
    const parcourir = (groupe: CSSStyleSheet | CSSGroupingRule) => {
      for (let i = groupe.cssRules.length - 1; i >= 0; i--) {
        const regle = groupe.cssRules[i];
        if (regle instanceof CSSStyleRule) {
          for (const [pseudo, classe] of Object.entries(FORCES)) {
            if (regle.selectorText.includes(pseudo)) groupe.insertRule(`${regle.selectorText.replaceAll(pseudo, `.${classe}`)} { ${regle.style.cssText} }`, i + 1);
          }
        } else if (regle instanceof CSSGroupingRule) parcourir(regle);
      }
    };
    for (const feuille of document.styleSheets) parcourir(feuille);
  }, []);
}

const Partie = ({ titre, children }: { titre: string; children: ReactNode }) => (
  <Carte>
    <Titre niveau={2}>{titre}</Titre>
    {children}
  </Carte>
);
const Etat = ({ nom, children }: { nom: string; children: ReactNode }) => (
  <div className={css.etat}>
    <span className={css.nom}>{nom}</span>
    {children}
  </div>
);

const BOUTONS: Record<VarianteBouton, string> = { p: "Bleu", s: "Bordé", y: "Jaune", d: "Foncé", r: "Danger", g: "Pâle" };
const FONDS: FondCarte[] = ["blanc", "creme", "lac", "gris", "vert", "info", "bleu", "nuit"];
const SEGMENTS = [
  { valeur: "jour", texte: "Jour" },
  { valeur: "semaine", texte: "Semaine" },
  { valeur: "mois", texte: "Mois", disabled: true },
] as const;
const UTILISATEUR = { nom: "Prénom Nom", initiales: "PN" };
const NOMS = { enseignant: "Enseignant", famille: "Famille", ecole: "École", administration: "Administration" } as const;

export function Galerie() {
  useEtatsForces();
  const [oui, setOui] = useState(true);
  const [segment, setSegment] = useState<"jour" | "semaine" | "mois">("jour");
  const [profil, setProfil] = useState<"a" | "b" | "c">("a");
  return (
    <main className={css.page}>
      <Titre>Composants</Titre>
      <Partie titre="Boutons">
        <div className={css.boutons}>
          {["", "Normal", "Survol", "Focus", "Désactivé", "Chargement", "Grand"].map((e) => (
            <strong key={e}>{e}</strong>
          ))}
          {(Object.keys(BOUTONS) as VarianteBouton[]).map((v) => (
            <Fragment key={v}>
              <span>{v}</span>
              <Bouton variante={v}>{BOUTONS[v]}</Bouton>
              <Bouton variante={v} className="etat-survol">{BOUTONS[v]}</Bouton>
              <Bouton variante={v} className="etat-focus">{BOUTONS[v]}</Bouton>
              <Bouton variante={v} disabled>{BOUTONS[v]}</Bouton>
              <Bouton variante={v} enCours>{BOUTONS[v]}</Bouton>
              <Bouton variante={v} grand>{BOUTONS[v]}</Bouton>
            </Fragment>
          ))}
        </div>
        <BoutonLien href="/ref/composants" bloc>Bouton lien, toute la largeur</BoutonLien>
        <Rang>
          <Lien href="/ref/composants">Lien normal</Lien>
          <Lien href="/ref/composants" className="etat-survol">Lien survolé</Lien>
          <Lien href="/ref/composants" className="etat-focus">Lien au focus</Lien>
        </Rang>
      </Partie>
      <Partie titre="Champs">
        <Grille min={280}>
          <Champ etiquette="Normal" placeholder="Texte d'aide" />
          <Champ etiquette="Rempli" defaultValue="Une valeur" />
          <Champ etiquette="Focus" autoFocus />
          <Champ etiquette="Désactivé" defaultValue="Une valeur" disabled />
          <Champ etiquette="Erreur" defaultValue="Une valeur" erreur="Il manque une partie de l'adresse." />
          <Liste etiquette="Liste">
            <option>Première option</option>
            <option>Deuxième option</option>
          </Liste>
          <Liste etiquette="Liste en erreur" erreur="Choisissez une option.">
            <option>Première option</option>
          </Liste>
          <ZoneTexte etiquette="Zone de texte" hauteur={80} />
          <ZoneTexte etiquette="Zone en erreur" hauteur={80} erreur="Le texte est trop court." />
        </Grille>
      </Partie>
      <Partie titre="Choix">
        <Grille min={300}>
          <Etat nom="Interrupteur, à essayer">
            <Interrupteur titre="Réglage" detail="Un détail" actif={oui} onChange={setOui} />
            <Interrupteur titre="Réglage éteint" actif={!oui} onChange={(v) => setOui(!v)} />
            <Interrupteur titre="Désactivé" actif onChange={setOui} disabled />
          </Etat>
          <Etat nom="Case, à essayer">
            <Case actif={oui} onChange={setOui}>Cochée</Case>
            <Case actif={!oui} onChange={(v) => setOui(!v)}>Vide</Case>
            <Case actif onChange={setOui} disabled>Désactivée</Case>
          </Etat>
        </Grille>
        <Rang>
          <ChoixSegmente etiquette="Clair" options={SEGMENTS} valeur={segment} onChange={setSegment} />
          <div className={css.nuit}>
            <ChoixSegmente etiquette="Nuit" ton="nuit" options={SEGMENTS} valeur={segment} onChange={setSegment} />
          </div>
          <ChoixSegmente etiquette="Vitrine" ton="vitrine" options={SEGMENTS} valeur={segment} onChange={setSegment} />
          <ChoixSegmente etiquette="Vitrine, petit" ton="vitrine" petit options={SEGMENTS} valeur={segment} onChange={setSegment} />
        </Rang>
        <ChoixCartes
          etiquette="Cartes"
          options={[
            { valeur: "a", texte: "Première", detail: "Avec un détail" },
            { valeur: "b", texte: "Deuxième", detail: "Avec un détail" },
            { valeur: "c", texte: "Désactivée", detail: "Avec un détail", disabled: true },
          ]}
          valeur={profil}
          onChange={setProfil}
        />
      </Partie>
      <Partie titre="Étiquettes et notes">
        <Rang>
          <Etiquette ton="reussite">Réussite</Etiquette>
          <Etiquette ton="attente">Attente</Etiquette>
          <Etiquette ton="alerte">Alerte</Etiquette>
          <Etiquette ton="neutre">Neutre</Etiquette>
          <Etiquette ton="info">Info</Etiquette>
        </Rang>
        <Note>Information</Note>
        <Note ton="reussite">Réussite</Note>
        <Note ton="attente">Attente</Note>
        <Note ton="alerte">Alerte</Note>
      </Partie>
      <Partie titre="Textes">
        <Titre niveau={3} aspect="page">Page</Titre>
        <Titre niveau={3} aspect="eleve">Élève</Titre>
        <Titre niveau={3} aspect="vitrine">Vitrine</Titre>
        <Titre niveau={3} aspect="bloc">Bloc</Titre>
        <Titre niveau={3} aspect="section">Section</Titre>
        <Titre niveau={3}>Sous-titre</Titre>
        {([14, 15, 16, 17, 18, 19, 20, 21] as const).map((n) => (
          <Texte key={n} taille={n} gris={n % 2 === 0}>{`Texte de ${n} px`}</Texte>
        ))}
        <Ligne premiere droite={<Etiquette ton="neutre">À droite</Etiquette>}>
          <TitreDetail titre="Ligne" detail="Titre et détail" />
        </Ligne>
        <Ligne droite="Texte">
          <TitreDetail titre="Ligne suivante" />
        </Ligne>
      </Partie>
      <Partie titre="Cartes">
        <Grille min={180}>
          {FONDS.map((f) => (
            <Carte key={f} fond={f}>{f}</Carte>
          ))}
        </Grille>
        <Colonnes large={<Carte fond="gris">Colonne large</Carte>} etroite={<Carte fond="gris">Colonne étroite</Carte>} />
      </Partie>
      <Partie titre="Mesures">
        <Grille min={200}>
          <Statistique nom="Élèves" valeur="28" detail="dans la classe" />
          <Statistique nom="À aider" valeur="3" detail="cette semaine" attention />
        </Grille>
        <Barre valeur={0} etiquette="Vide" />
        <Barre valeur={40} etiquette="Bleu" />
        <Barre valeur={70} couleur="vert" etiquette="Vert" />
        <Barre valeur={100} couleur="ambre" etiquette="Ambre" />
        <Barre valeur={60} epaisse etiquette="Épaisse" />
        <Etapes etiquette="Étapes" etapes={["Faite", "En cours", "À venir"]} actuelle={1} />
        <Attente texte="Chargement" />
      </Partie>
      <Partie titre="Tableau">
        <Tableau legende="Exemple" entetes={["Nom", "État", ""]}>
          <tr>
            <th scope="row">Première ligne</th>
            <td>
              <Etiquette ton="reussite">Prêt</Etiquette>
            </td>
            <td>
              <Lien href="/ref/composants">Voir</Lien>
            </td>
          </tr>
          <tr>
            <th scope="row">Deuxième ligne</th>
            <td>
              <Etiquette ton="attente">En attente</Etiquette>
            </td>
            <td>
              <Lien href="/ref/composants">Voir</Lien>
            </td>
          </tr>
        </Tableau>
      </Partie>
      <Partie titre="Personnes">
        <Rang>
          <Avatar initiales="AB" />
          <Avatar initiales="AB" taille={42} />
          <Avatar initiales="AB" taille={42} jaune />
          <Avatar initiales="AB" taille={52} />
          {Object.entries(PERSONNAGES).map(([nom, p]) => (
            <Portrait key={nom} personnage={p} etiquette={nom} />
          ))}
          <Portrait personnage={{ ...PERSONNAGES.soleil, casque: "#FFFFFF" }} etiquette="Avec un casque" />
          <Briko etiquette="Briko" />
        </Rang>
        <Rang>
          {(["reussite", "info", "attente", "alerte", "lac", "neutre", "eteint", "jaune", "vert", "ciel", "cielBleu", "saumon"] as const).map((t) => (
            <Etat key={t} nom={t}>
              <RondIcone icone="etoile" ton={t} />
            </Etat>
          ))}
        </Rang>
      </Partie>
      <Partie titre="Icônes et logo">
        <div className={css.icones}>
          {(Object.keys(TRACES) as NomIcone[]).map((n) => (
            <Etat key={n} nom={n}>
              <Icone nom={n} taille={24} />
            </Etat>
          ))}
        </div>
        <Rang>
          {(["courriel", "espace", "entete", "page", "centre"] as const).map((t) => (
            <Logo key={t} taille={t} surClair />
          ))}
        </Rang>
      </Partie>
      <Titre niveau={2}>Coques et décors</Titre>
      {(Object.keys(NOMS) as (keyof typeof NOMS)[]).map((nom) => (
        <Etat key={nom} nom={NOMS[nom]}>
          <Lien href={`/ref/composants/${nom}`}>Grandeur nature</Lien>
          <Apercu>
            <CoqueEspace {...COQUES[nom]} utilisateur={UTILISATEUR}>
              <EntetePage titre={NOMS[nom]} sousTitre="Une phrase sous le titre">
                <Bouton>Une action</Bouton>
              </EntetePage>
            </CoqueEspace>
          </Apercu>
        </Etat>
      ))}
      <Etat nom="Élève">
        <Lien href="/ref/composants/eleve">Grandeur nature</Lien>
        <Apercu>
          <CoqueEleve actif="ElvMaison" eleve={{ prenom: "Naomi", niveau: 4 }}>
            <Titre aspect="eleve" className={css.blanc}>Un titre</Titre>
          </CoqueEleve>
        </Apercu>
      </Etat>
      <Etat nom="Élève, ciel violet, sans en-tête">
        <Apercu>
          <CoqueEleve ciel="violet" sansEntete>
            <Titre aspect="eleve" className={css.blanc}>Un titre</Titre>
          </CoqueEleve>
        </Apercu>
      </Etat>
      <Etat nom="Carte centrée">
        <Apercu>
          <CarteCentree>
            <Titre>Un titre</Titre>
            <Texte>Une phrase.</Texte>
          </CarteCentree>
        </Apercu>
      </Etat>
      <Etat nom="Site public">
        <EntetePublic />
        <PiedPublic />
      </Etat>
    </main>
  );
}
