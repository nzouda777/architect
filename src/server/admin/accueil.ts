import "server-only";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import type { Accueil, Contenu } from "@/ecrans/admin/Admin/vues";
import { tracerCourbe } from "@/ecrans/admin/Admin/courbe";
import { peutVoir } from "@/ecrans/admin/roles";
import { ecrireDollars } from "@/ecrans/site/licence";
import { jourCourt, jourMois } from "@/i18n/dates-admin";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { etatDuReleve } from "@/server/site/statut";
import { decalerJour, momentLocal } from "@/server/temps-de-jeu";
import { lireATraiter, pastilles, renouvellements, type ATraiter } from "./listes";
import { chiffre, ecrireListe as l, ecrireNombre, evolution, lireMesures, type Mesures } from "./mesures";

// La vue d'ensemble. Le titre ne dit « tout fonctionne » que si chaque service a été mesuré en service depuis moins de vingt minutes.

const ETAPES = ["compte_cree", "classe_creee", "premier_jeu", "classe_active_30j", "abonnement"] as const;

async function courbe(tx: Tx): Promise<Accueil["graphique"]> {
  const d = t.metricsDaily;
  // Les parties sont comptées la nuit : le premier du mois, le dernier jour connu est encore dans le mois d'avant.
  const hier = decalerJour(momentLocal(maintenant()).jour, -1);
  const debut = `${hier.slice(0, 7)}-01`;
  const finAvant = decalerJour(debut, -1);
  const debutAvant = `${finAvant.slice(0, 7)}-01`;
  const points = await tx.select({ jour: d.day, valeur: d.value }).from(d).where(and(eq(d.metric, "parties_jouees"), eq(d.dimension, ""), gte(d.day, debutAvant), lte(d.day, hier))).orderBy(asc(d.day));
  const duMois = (m: string) => points.filter((p) => p.jour.startsWith(m)).map((p) => ({ jour: Number(p.jour.slice(8)), valeur: p.valeur }));
  const ceMois = duMois(debut.slice(0, 7));
  if (!ceMois.length) return { description: l("sansParties"), sommet: "", trace: null };
  const trace = tracerCourbe(ceMois, duMois(debutAvant.slice(0, 7)));
  const s = trace.sommet!;
  const dernier = ceMois.at(-1)!;
  return {
    description: l("courbe", { debut: ecrireNombre(ceMois[0]!.valeur), fin: ecrireNombre(dernier.valeur), sommet: ecrireNombre(s.valeur), jour: s.jour }),
    sommet: l("sommet", { n: ecrireNombre(s.valeur), jour: s.jour }),
    trace: {
      ...trace,
      graduations: trace.graduations.map((g) => ({ y: g.y, texte: ecrireNombre(g.valeur) })),
      jours: trace.jours.map((j) => ({ x: j.x, texte: jourCourt(new Date(`${debut.slice(0, 8)}${String(j.jour).padStart(2, "0")}T17:00:00Z`)) })),
    },
  };
}

async function taches(tx: Tx, qui: Adulte, a: ATraiter): Promise<Accueil["aTraiter"]> {
  const ici = maintenant();
  const r = peutVoir(qui.roles, "AdminEcoles") ? await renouvellements(tx) : null;
  const jours = a.relire?.depuis ? Math.max(0, Math.floor((ici.getTime() - a.relire.depuis.getTime()) / 86_400_000)) : 0;
  const liste: { nombre: number; tache: Omit<Accueil["aTraiter"][number], "nombre"> }[] = [
    { nombre: a.relire?.nombre ?? 0, tache: { titre: l("taches.relire"), detail: l("taches.relireDetail", { n: jours }), vue: "review", ton: "jaune" } },
    { nombre: a.scores?.nombre ?? 0, tache: { titre: l("taches.scores"), detail: a.scores?.finale ? l("taches.scoresDetail", { date: jourMois(a.scores.finale, ici) }) : "", vue: "chal", ton: "saumon" } },
    { nombre: a.echecs?.nombre ?? 0, tache: { titre: l("taches.echecs"), detail: a.echecs?.relance ? l("taches.echecsRelance", { date: jourMois(a.echecs.relance, ici) }) : l("taches.echecsDetail"), vue: "pay", ton: "saumon" } },
    { nombre: r?.nombre ?? 0, tache: { titre: l("taches.licences"), detail: r?.debut && r.fin ? (r.debut.getTime() === r.fin.getTime() ? l("taches.licenceLe", { date: jourMois(r.fin, ici) }) : l("taches.licencesDetail", { debut: jourMois(r.debut, ici), fin: jourMois(r.fin, ici) })) : "", vue: "schools", ton: "ciel" } },
  ];
  return liste.filter((x) => x.nombre > 0).map((x) => ({ nombre: ecrireNombre(x.nombre), ...x.tache }));
}

function parcours(m: Mesures): Pick<Accueil, "parcours" | "perte"> {
  const etapes = ETAPES.map((e) => ({ nom: l(`etapes.${e}`), nombre: m.lire("parcours", e) }));
  if (etapes.some((e) => e.nombre === null) || !etapes[0]!.nombre) return { parcours: [], perte: l("pasMesure") };
  const lues = etapes.map((e) => ({ nom: e.nom, nombre: e.nombre! }));
  const pertes = lues.map((e, i) => (i ? lues[i - 1]!.nombre - e.nombre : 0));
  const pire = Math.max(...pertes);
  return { parcours: lues, perte: pire > 0 ? l("perte", { etape: lues[pertes.indexOf(pire)]!.nom }) : l("sansPerte") };
}

export async function lireAccueil(tx: Tx, qui: Adulte) {
  const [m, a] = [await lireMesures(tx), await lireATraiter(tx, qui)];
  const releves = await tx.select({ service: t.serviceChecks.service, nom: t.serviceChecks.name, status: t.serviceChecks.status, checkedAt: t.serviceChecks.checkedAt }).from(t.serviceChecks).orderBy(t.serviceChecks.position);
  // L'heure réelle, pas celle de la démonstration : un relevé prouve seulement les vingt minutes qui le suivent.
  const services = releves.map((r) => ({ nom: r.nom, etat: etatDuReleve(r, Date.now()) }));
  const soucis = services.filter((s) => s.etat === "en_panne" || s.etat === "ralenti").length;
  const [actifs, avant] = [m.lire("eleves_actifs_7j"), m.avant("eleves_actifs_7j")];
  const prenom = qui.nom.split(" ")[0] ?? "";
  const contenu: Contenu = {
    chiffres: [
      chiffre(m, "eleves_actifs_7j", evolution(m, "eleves_actifs_7j", true)),
      chiffre(m, "enseignants_actifs_7j", evolution(m, "enseignants_actifs_7j", false)),
      chiffre(m, "ecoles_abonnees", evolution(m, "ecoles_abonnees", false)),
      // Le revenu ne part au navigateur que pour un rôle qui voit les paiements.
      peutVoir(qui.roles, "AdminPaiements") ? chiffre(m, "revenu_mensuel_cents", evolution(m, "revenu_mensuel_cents", true), ecrireDollars) : null,
    ],
    rangees: [],
  };
  const accueil: Accueil = {
    graphique: await courbe(tx),
    aTraiter: await taches(tx, qui, a),
    ...parcours(m),
    services: services.map((s) => ({ nom: s.nom, etat: l(`services.${s.etat}`), enService: s.etat === "en_service" })),
  };
  return {
    contenu,
    accueil,
    pastilles: pastilles(a),
    phrases: {
      titre: soucis ? l("bonjourSoucis", { prenom, n: soucis }) : services.length && services.every((s) => s.etat === "en_service") ? l("bonjourBon", { prenom }) : l("bonjour", { prenom }),
      sousTitre: [a.relire ? l("aRelire", { n: a.relire.nombre }) : "", actifs !== null && avant !== null && actifs !== avant ? l(actifs > avant ? "activiteMonte" : "activiteBaisse") : ""].filter(Boolean).join(" "),
    },
  };
}
