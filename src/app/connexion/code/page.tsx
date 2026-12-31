import { redirect } from "next/navigation";
import { CptCode } from "@/ecrans/cpt/CptCode/CptCode";
import { CHEMINS } from "@/server/acces/chemins";
import { codeAttendu } from "@/server/acces/motdepasse";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptCode");

export default definirPage({ nom: "cpt.CptCode", acces: { genre: "public", raison: "L'adresse vient du témoin de ce navigateur, après un mot de passe juste" }, entretien: "L'équipe entre par ici" }, async ({ visite }) => {
  const attendu = await codeAttendu(visite);
  if (!attendu) redirect(CHEMINS.connexion);
  return (
    <Textes lots={["cpt"]}>
      <CptCode courriel={attendu.courriel} console={attendu.console} equipe={attendu.equipe} />
    </Textes>
  );
});
