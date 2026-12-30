import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const cadre = (ecran: ReactNode) => <Textes lots={["cpt"]}>{ecran}</Textes>;

export const cpt: Registre = {
  CptConnexion: async () => {
    const [{ CptConnexion }, f] = await Promise.all([import("@/ecrans/cpt/CptConnexion/CptConnexion"), import("@/fixtures/CptConnexion")]);
    return cadre(<CptConnexion {...f.CptConnexion} />);
  },
  CptLien: async () => {
    const [{ CptLien }, f] = await Promise.all([import("@/ecrans/cpt/CptLien/CptLien"), import("@/fixtures/cpt")]);
    return cadre(<CptLien {...f.CptLien} />);
  },
  CptExpire: async () => {
    const { CptExpire } = await import("@/ecrans/cpt/CptExpire/CptExpire");
    return cadre(<CptExpire />);
  },
  CptDouble: async () => {
    const [{ CptDouble }, f] = await Promise.all([import("@/ecrans/cpt/CptDouble/CptDouble"), import("@/fixtures/cpt")]);
    return cadre(<CptDouble {...f.CptDouble} />);
  },
  CptEleve: async () => {
    const [{ CptEleve }, f] = await Promise.all([import("@/ecrans/cpt/CptEleve/CptEleve"), import("@/fixtures/cpt")]);
    return cadre(<CptEleve {...f.CptEleve} />);
  },
  CptImage: async () => {
    const [{ CptImage }, f] = await Promise.all([import("@/ecrans/cpt/CptImage/CptImage"), import("@/fixtures/cpt")]);
    return cadre(<CptImage {...f.CptImage} />);
  },
  CptProfils: async () => {
    const [{ CptProfils }, f] = await Promise.all([import("@/ecrans/cpt/CptProfils/CptProfils"), import("@/fixtures/cpt")]);
    return cadre(<CptProfils {...f.CptProfils} />);
  },
  CptParent: async () => {
    const [{ CptParent }, f] = await Promise.all([import("@/ecrans/cpt/CptParent/CptParent"), import("@/fixtures/cpt")]);
    return cadre(<CptParent {...f.CptParent} />);
  },
  CptAccord: async () => {
    const [{ CptAccord }, f] = await Promise.all([import("@/ecrans/cpt/CptAccord/CptAccord"), import("@/fixtures/cpt")]);
    return cadre(<CptAccord {...f.CptAccord} />);
  },
  CptAccordOk: async () => {
    const [{ CptAccordOk }, f] = await Promise.all([import("@/ecrans/cpt/CptAccordOk/CptAccordOk"), import("@/fixtures/cpt")]);
    return cadre(<CptAccordOk {...f.CptAccordOk} />);
  },
  CptRefus: async () => {
    const [{ CptRefus }, f] = await Promise.all([import("@/ecrans/cpt/CptRefus/CptRefus"), import("@/fixtures/cpt")]);
    return cadre(<CptRefus {...f.CptRefus} />);
  },
  CptInvitation: async () => {
    const [{ CptInvitation }, f] = await Promise.all([import("@/ecrans/cpt/CptInvitation/CptInvitation"), import("@/fixtures/cpt")]);
    return cadre(<CptInvitation {...f.CptInvitation} />);
  },
  CptBloque: async () => {
    const [{ CptBloque }, f] = await Promise.all([import("@/ecrans/cpt/CptBloque/CptBloque"), import("@/fixtures/cpt")]);
    return cadre(<CptBloque {...f.CptBloque} />);
  },
  CptMail: async () => {
    const [{ CptMail }, f] = await Promise.all([import("@/ecrans/cpt/CptMail/CptMail"), import("@/fixtures/cpt")]);
    return cadre(<CptMail {...f.CptMail} />);
  },
  CptAppareils: async () => {
    const [{ CptAppareils }, f] = await Promise.all([import("@/ecrans/cpt/CptAppareils/CptAppareils"), import("@/fixtures/cpt")]);
    return cadre(<CptAppareils {...f.CptAppareils} />);
  },
};
