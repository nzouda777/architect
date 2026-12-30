// Le premier jour en production : migrations et socle, aucune démonstration, aucune ligne écrite à la main.
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { accorder, inscrire, presenterAccord, presenterLien } from "@/server/actions/cpt";
import { ajouterEleves, creerClasse, demanderAccord, donnerDefi } from "@/server/actions/prof-a";
import { garderJeu } from "@/server/actions/prof-b";
import { t } from "@/server/db";
import { MODELES_STUDIO } from "@/jeux/contenu/modeles";
import { proprietaire, type Proprietaire } from "./monde";
import { courrielsDe, jetonDe, Visiteur } from "./visiteur";

let p: Proprietaire;
beforeAll(async () => {
  p = await proprietaire();
});
afterAll(() => p.fermer());
const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const idDans = (vers: string | null) => /[0-9a-f]{8}-[0-9a-f-]{27}/.exec(vers ?? "")?.[0] ?? "";

it("un enseignant crée sa classe, un parent accepte, un jeu naît dans le Studio, un défi est donné", async () => {
  expect(await p.db.select().from(t.users)).toEqual([]);
  // 1. L'enseignant s'inscrit et crée sa classe.
  const prof = new Visiteur();
  expect((await prof.action(inscrire, { nom: "Camille Neuve", courriel: "camille.neuve@exemple.ca", espace: "enseignant" })).vers).toBe("/connexion/lien-envoye");
  expect((await prof.action(presenterLien, { jeton: jetonDe(courrielsDe("camille.neuve@exemple.ca").at(-1)) })).vers).toMatch(/^\/enseignant/);
  const classe = idDans((await prof.action(creerClasse, { nom: "4e A", annee: "4", francais: "oui", mathematique: "oui", sciences: "non", univers_social: "non", programme: "QC" })).vers);
  expect((await prof.action(ajouterEleves, { classe, eleves: JSON.stringify([{ prenom: "Lou", initiale: "B.", annee: 4 }]) })).vers).toContain(classe);
  const [eleve] = await p.db.select().from(t.students);
  expect(eleve).toMatchObject({ firstName: "Lou", grade: 4 });

  // 2. Le parent reçoit la demande et accepte.
  expect((await prof.action(demanderAccord, { classe, eleve: eleve!.id, courriel: "parent.neuf@exemple.ca" })).reponse).toMatchObject({ etat: "ok", donnees: { etat: "envoyee" } });
  const parent = new Visiteur();
  expect((await parent.action(presenterAccord, { jeton: jetonDe(courrielsDe("parent.neuf@exemple.ca").at(-1)) })).vers).toBe("/accord/demande");
  await parent.action(accorder, { compte: "oui", tournois: "non", partage: "oui", signataire: "Parent Neuf" });
  const accords = await p.db.select({ portee: t.consents.scope, oui: t.consents.granted, version: t.consentVersions.version }).from(t.consents).innerJoin(t.consentVersions, eq(t.consentVersions.id, t.consents.versionId)).orderBy(t.consents.scope);
  expect(accords).toEqual([{ portee: "compte", oui: true, version: 1 }, { portee: "partage", oui: true, version: 1 }, { portee: "tournois", oui: false, version: 1 }]);
  expect(courrielsDe("parent.neuf@exemple.ca").at(-1)!.texte).toContain("Accepté : Partager ses progrès avec son enseignante. Uniquement pour la classe 4e A");

  // 3. Chaque modèle du Studio donne un jeu, relié à la version en service.
  const lignes = JSON.stringify(["maçon", "peintre", "plombier", "menuisier"].map((mot, i) => ({ mot, indice: `Métier ${i + 1}` })));
  const jeux: string[] = [];
  for (const modele of MODELES_STUDIO) {
    const r = await prof.action(garderJeu, { modele, titre: `Les métiers : ${modele}`, matiere: "francais", classe: "", jeu: "", lignes });
    expect(r.reponse, modele).toMatchObject({ etat: "ok" });
    jeux.push((r.reponse as { donnees: { jeu: string } }).donnees.jeu);
  }
  const versions = await p.db.select({ jeu: t.gameVersions.gameId, modele: t.gameTemplateVersions.templateSlug }).from(t.gameVersions).innerJoin(t.gameTemplateVersions, and(eq(t.gameTemplateVersions.id, t.gameVersions.templateVersionId), eq(t.gameTemplateVersions.status, "en_service"))).innerJoin(t.games, and(eq(t.games.id, t.gameVersions.gameId), eq(t.games.origin, "manuel")));
  expect(jeux.map((j) => versions.find((v) => v.jeu === j)?.modele)).toEqual([...MODELES_STUDIO]);

  // 4. Un défi avec son jeu, puis un autre avec un jeu d'Architect.
  const [archi] = await p.db.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.templateSlug, "tri"), eq(t.games.title, "Marché du tri")));
  for (const jeu of [jeux[0]!, archi!.id]) {
    const r = await prof.action(donnerDefi, { classe, jeu, pour: "classe", groupe: "", eleves: "[]", ouvre: jour(1), rendre: jour(5), troisEssais: "oui", lecon: "", rappel: "oui" });
    expect(r.vers, JSON.stringify(r.reponse)).toContain("/enseignant/defis/");
    expect(await p.db.select({ eleve: t.assignmentTargets.studentId }).from(t.assignmentTargets).where(eq(t.assignmentTargets.assignmentId, idDans(r.vers)))).toEqual([{ eleve: eleve!.id }]);
  }
});
