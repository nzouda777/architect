import * as m from "@/ecrans/mel/contenus";
import type { Contenu } from "@/ecrans/mel/rendre";

// Les onze maquettes de courriel, telles quelles. Personnes et école inventées.
const c = { signature: "[RAISON SOCIALE], [ADRESSE]", adresse: "#" };
const nadia = { ...c, nom: "Nadia Keïta", enfant: "Naomi" };
const N = "\u00a0";

export const MEL: Record<string, Contenu> = {
  MelLien: m.melLien({ ...c, nom: "Mélanie Gagnon" }),
  MelAccord: m.melAccord({ ...c, qui: "Mme Gagnon", nom: "Mélanie Gagnon", ecole: "École des Érables", enfant: { prenom: "Naomi", classe: "4e A" } }),
  MelBienvenue: m.melBienvenue(c),
  MelRecu: m.melRecu({ ...c, offre: "famille", rythme: "mois", sousTotal: `6,99${N}$`, credit: null, taxes: [{ nom: `TPS (5${N}%)`, montant: `0,35${N}$` }, { nom: `TVQ (9,975${N}%)`, montant: `0,70${N}$` }], total: `8,04${N}$`, prochain: "29 janvier 2027" }),
  MelEchec: m.melEchec({ ...nadia, total: `8,04${N}$`, date: "29 janvier", jusque: "12 février", essais: "le 1er, le 5 et le 12 février" }),
  MelRenouv: m.melRenouv({ ...c, nom: nadia.nom, total: `80,37${N}$`, date: "29 décembre", dateLongue: "29 décembre 2027", fin4: "4242" }),
  MelArret: m.melArret({ ...nadia, jusque: "28 janvier 2027" }),
  MelBilan: m.melBilan({ ...c, detail: { enfant: "Naomi", resultat: "10 mots retenus sur 12", bien: "le vocabulaire.", resiste: "les fractions.", activite: "coupez une pomme en huit et demandez trois huitièmes." } }),
  MelInvite: m.melInvite({ ...c, par: "Karim Haddad", nom: "Sophie", ecole: "École des Érables", role: "enseignant" }),
  MelFacture: m.melFacture({ ...c, nom: "Karim Haddad", numero: "ARC-E-0148", ecole: "École des Érables", total: `1 954,58${N}$`, annee: "2027", eleves: 340, avant: "28 janvier 2027" }),
  MelRemb: m.melRemb({ ...nadia, montant: `8,04${N}$`, fin4: "4242", suite: "gratuit" }),
};
