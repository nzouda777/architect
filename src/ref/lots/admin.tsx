import type { Vue } from "@/ecrans/admin/Admin/vues";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const vue = async (v: Vue) => {
  const [{ Admin }, f] = await Promise.all([import("@/ecrans/admin/Admin/Admin"), import("@/fixtures/Admin")]);
  return (
    <Textes lots={["admin", "cpt"]}>
      <Admin vue={v} utilisateur={f.ADMINISTRATRICE} pastilles={f.PASTILLES} contenu={f.CONTENUS[v]} accueil={v === "home" ? f.ACCUEIL : undefined} exemple />
    </Textes>
  );
};
/** Dans les maquettes, ces vues sont posées dans un bloc de la hauteur de l'écran. */
function seule(v: Vue) {
  return async function VueSeule() {
    return <div style={{ minHeight: "100vh" }}>{await vue(v)}</div>;
  };
}

export const admin: Registre = {
  Admin: () => vue("home"),
  AdminUsers: seule("users"),
  AdminEcoles: seule("schools"),
  AdminJeux: seule("games"),
  AdminContenus: seule("review"),
  AdminTournois: seule("chal"),
  AdminPaiements: seule("pay"),
  AdminJournal: seule("log"),
  AdmSecurite: async () => {
    const [{ AdmSecurite }, f] = await Promise.all([import("@/ecrans/admin/AdmSecurite/AdmSecurite"), import("@/fixtures/AdmSecurite")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmSecurite {...f.AdmSecurite} />
      </Textes>
    );
  },
  AdmDomaines: async () => {
    const [{ AdmDomaines }, f] = await Promise.all([import("@/ecrans/admin/AdmDomaines/AdmDomaines"), import("@/fixtures/AdmDomaines")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmDomaines {...f.AdmDomaines} />
      </Textes>
    );
  },
  AdmEquipe: async () => {
    const [{ AdmEquipe }, f] = await Promise.all([import("@/ecrans/admin/AdmEquipe/AdmEquipe"), import("@/fixtures/AdmEquipe")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmEquipe {...f.AdmEquipe} />
      </Textes>
    );
  },
  AdmFiche: async () => {
    const [{ AdmFiche }, f] = await Promise.all([import("@/ecrans/admin/AdmFiche/AdmFiche"), import("@/fixtures/AdmFiche")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmFiche {...f.AdmFiche} />
      </Textes>
    );
  },
  AdmPaiement: async () => {
    const [{ AdmPaiement }, f] = await Promise.all([import("@/ecrans/admin/AdmPaiement/AdmPaiement"), import("@/fixtures/AdmPaiement")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmPaiement {...f.AdmPaiement} />
      </Textes>
    );
  },
  AdmRembourse: async () => {
    const [{ AdmRembourse }, f] = await Promise.all([import("@/ecrans/admin/AdmRembourse/AdmRembourse"), import("@/fixtures/AdmRembourse")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmRembourse {...f.AdmRembourse} />
      </Textes>
    );
  },
  AdmEcole: async () => {
    const [{ AdmEcole }, f] = await Promise.all([import("@/ecrans/admin/AdmEcole/AdmEcole"), import("@/fixtures/AdmEcole")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmEcole {...f.AdmEcole} />
      </Textes>
    );
  },
  AdmRelecture: async () => {
    const [{ AdmRelecture }, f] = await Promise.all([import("@/ecrans/admin/AdmRelecture/AdmRelecture"), import("@/fixtures/AdmRelecture")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmRelecture {...f.AdmRelecture} />
      </Textes>
    );
  },
  AdmModele: async () => {
    const [{ AdmModele }, f] = await Promise.all([import("@/ecrans/admin/AdmModele/AdmModele"), import("@/fixtures/AdmModele")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmModele {...f.AdmModele} />
      </Textes>
    );
  },
  AdmTournoi: async () => {
    const [{ AdmTournoi }, f] = await Promise.all([import("@/ecrans/admin/AdmTournoi/AdmTournoi"), import("@/fixtures/AdmTournoi")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmTournoi {...f.AdmTournoi} />
      </Textes>
    );
  },
  AdmSupport: async () => {
    const [{ AdmSupport }, f] = await Promise.all([import("@/ecrans/admin/AdmSupport/AdmSupport"), import("@/fixtures/AdmSupport")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmSupport {...f.AdmSupport} />
      </Textes>
    );
  },
  AdmAnnonces: async () => {
    const [{ AdmAnnonces }, f] = await Promise.all([import("@/ecrans/admin/AdmAnnonces/AdmAnnonces"), import("@/fixtures/AdmAnnonces")]);
    return (
      <Textes lots={["admin", "cpt"]}>
        <AdmAnnonces {...f.AdmAnnonces} />
      </Textes>
    );
  },
};
