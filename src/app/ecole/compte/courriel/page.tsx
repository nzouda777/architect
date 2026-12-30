import { EcoCourriel } from "@/ecrans/ecole/EcoCourriel/EcoCourriel";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreEcole } from "@/server/ecole/lectures";

export const metadata = titre("cpt", "Courriel");

export default definirPage({ nom: "ecole.EcoCourriel", acces: { genre: "adulte", espace: "ecole" } }, ({ qui }) => <PageEcole>{Promise.resolve(<EcoCourriel {...cadreEcole(qui)} />)}</PageEcole>);
