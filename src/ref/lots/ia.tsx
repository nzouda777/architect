import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const LOTS = ["ia", "prof-a", "cpt"] as const;
const cours = (ajout: boolean) => async function Ecran() {
  const [{ CoursIA }, f, { prof }] = await Promise.all([import("@/ecrans/ia/CoursIA/CoursIA"), import("@/fixtures/ia"), import("@/fixtures/prof-a")]);
  const ecran = (
    <Textes lots={LOTS}>
      <CoursIA prof={prof} vue={f.enseignant(ajout)} quota={f.QUOTA} depart={ajout ? f.DEPART : undefined} />
    </Textes>
  );
  return ajout ? <div style={{ minHeight: "100vh" }}>{ecran}</div> : ecran;
};
const studio = (depart: 1 | 3 | 4) => async function Ecran() {
  const [{ StudioIA }, f, { prof }] = await Promise.all([import("@/ecrans/ia/StudioIA/StudioIA"), import("@/fixtures/ia"), import("@/fixtures/prof-a")]);
  const ecran = (
    <Textes lots={LOTS}>
      <StudioIA prof={prof} vue={f.STUDIO} depart={depart} />
    </Textes>
  );
  return depart === 1 ? ecran : <div style={{ minHeight: "100vh" }}>{ecran}</div>;
};
/** La vue « Moteur IA » de l'administration, avec un de ses quatre contenus. */
const equipe = (contenu: () => Promise<ReactNode>) => async function Ecran() {
  const [{ Admin }, { CadreMoteur }, f, enfant] = await Promise.all([import("@/ecrans/admin/Admin/Admin"), import("@/ecrans/ia/MoteurIA/MoteurIA"), import("@/fixtures/Admin"), contenu()]);
  return (
    <div style={{ minHeight: "100vh" }}>
      <Textes lots={["admin", "cpt", "ia"]}>
        <Admin vue="ai" utilisateur={f.ADMINISTRATRICE} pastilles={f.PASTILLES} contenu={f.CONTENUS.ai}>
          <CadreMoteur>{enfant}</CadreMoteur>
        </Admin>
      </Textes>
    </div>
  );
};
const propositions = (ajout: boolean) => async function Ecran() {
  const [{ MoteurIA, Onglets }, f] = await Promise.all([import("@/ecrans/ia/MoteurIA/MoteurIA"), import("@/fixtures/ia")]);
  return (
    <>
      <Onglets actif="cours" />
      <MoteurIA admin vue={f.equipe(ajout)} depart={ajout ? f.DEPART : undefined} />
    </>
  );
};

export const ia: Registre = {
  CoursIA: cours(false),
  CoursIAAjout: cours(true),
  StudioIA: studio(1),
  IAJeux: studio(3),
  IARelecture: studio(4),
  AdminIA: equipe(propositions(false)),
  AdminIAAjout: equipe(propositions(true)),
  AdminIATypes: equipe(async function Types() {
    const [{ Onglets }, { TypesJeux }, { TYPES }] = await Promise.all([import("@/ecrans/ia/MoteurIA/MoteurIA"), import("@/ecrans/ia/MoteurIA/TypesJeux"), import("@/ecrans/ia/contrats")]);
    return (
      <>
        <Onglets actif="modeles" />
        <TypesJeux offerts={TYPES} />
      </>
    );
  }),
  AdminIAReglages: equipe(async function Regler() {
    const [{ Onglets }, { Reglages }, f] = await Promise.all([import("@/ecrans/ia/MoteurIA/MoteurIA"), import("@/ecrans/ia/MoteurIA/Reglages"), import("@/fixtures/ia")]);
    return (
      <>
        <Onglets actif="reglages" />
        <Reglages depart={f.REGLAGES} qualite={f.QUALITE} />
      </>
    );
  }),
};
