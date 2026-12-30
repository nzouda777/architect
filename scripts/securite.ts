// Gestes d'urgence, pour la personne qui a les clés du serveur. Procédure : docs/acces.md.
//   pnpm securite deconnecter-tous
//   pnpm securite arreter inscription        (ou ia, paiement, tournois)
//   pnpm securite relancer inscription
//   pnpm securite entretien oui          (ou non : aussi le secours si l'équipe ne peut plus entrer)
//   pnpm securite etat
import { deconnecterTous, enEntretien, poserEntretien, reglerArret, servicesArretes, SERVICES, type Service } from "../src/server/securite/drapeaux";
import { fermerBases } from "../src/server/db/connexion";

const [geste, service] = process.argv.slice(2);
const estService = (s: string | undefined): s is Service => (SERVICES as readonly string[]).includes(s ?? "");
try {
  if (geste === "deconnecter-tous") {
    const n = await deconnecterTous();
    console.log(`Sessions fermées : ${n.adultes} adultes, ${n.eleves} élèves.`);
  } else if ((geste === "arreter" || geste === "relancer") && estService(service)) {
    await reglerArret(service, geste === "arreter");
    console.log(await servicesArretes());
  } else if (geste === "entretien" && (service === "oui" || service === "non")) {
    await poserEntretien(service === "oui");
    console.log(`Mode entretien : ${service}. Les serveurs suivent en cinq secondes.`);
  } else if (geste === "etat") console.log({ entretien: await enEntretien(), arretes: await servicesArretes() });
  else {
    console.error(`Gestes : deconnecter-tous, etat, entretien oui ou non, arreter ou relancer suivi de ${SERVICES.join(", ")}`);
    process.exitCode = 1;
  }
} finally {
  await fermerBases();
}
