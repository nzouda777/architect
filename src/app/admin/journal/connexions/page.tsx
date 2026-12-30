import { AdmSecurite, type LigneTentative } from "@/ecrans/admin/AdmSecurite/AdmSecurite";
import { heure } from "@/i18n/dates";
import { initiales } from "@/i18n/initiales";
import { lireAlertes, lireResume, lireTentatives, type Tentative } from "@/server/securite/equipe";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("admin", "AdmSecurite");
const LIGNES = 50;
const ligne = ({ le, espace, ...x }: Tentative): LigneTentative => ({ ...x, moment: heure(le), espace: espace as LigneTentative["espace"] });

export default definirPage({ nom: "admin.AdmSecurite", acces: { genre: "equipe", roles: ["administration"] } }, async ({ qui, lire }) => {
  const d = await lire(async (tx) => ({
    resume: await lireResume(tx),
    alertes: await lireAlertes(tx),
    toutes: await lireTentatives(tx, "toutes", LIGNES),
    echecs: await lireTentatives(tx, "echecs", LIGNES),
    bloquees: await lireTentatives(tx, "bloquees", LIGNES),
  }));
  const n = (v: number) => v.toLocaleString("fr-CA");
  return (
    <Textes lots={["admin", "cpt"]}>
      <AdmSecurite
        utilisateur={{ nom: qui.nom, initiales: initiales(qui.nom), detail: "Administration" }}
        resume={{ reussies: n(d.resume.reussies), echecs: n(d.resume.echecs), part: d.resume.partEchecs.toLocaleString("fr-CA", { style: "percent", maximumFractionDigits: 1 }), bloques: n(d.resume.bloques), temporaires: n(d.resume.temporaires) }}
        alertes={d.alertes}
        lignes={{ toutes: d.toutes.map(ligne), echecs: d.echecs.map(ligne), bloquees: d.bloquees.map(ligne) }}
      />
    </Textes>
  );
});
