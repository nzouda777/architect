import { redirect } from "next/navigation";
import { EtatSupprOk } from "@/ecrans/sys/EtatSupprOk/EtatSupprOk";
import { dateLongue } from "@/server/acces/compte";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("sys", "EtatSupprOk");

export default definirPage({ nom: "sys.EtatSupprOk", acces: { genre: "public", raison: "La date vient du témoin posé à la fermeture" } }, ({ visite }) => {
  const fin = Number(visite.lire("ferme"));
  if (!Number.isFinite(fin) || fin <= 0) redirect("/");
  return (
    <Textes lots={["sys"]}>
      <EtatSupprOk date={dateLongue(new Date(fin))} />
    </Textes>
  );
});
