import { sql } from "drizzle-orm";
import * as t from "../schema";
import { ajouter, demoId, hasard, le, repartir, type BaseDemo } from "./outils";
import { c, e, SUIVI, u, type EleveDemo } from "./personnes";
import { j, jv, ligneJeu } from "./contenu";

const d = (nom: string) => demoId(`defi:${nom}`);
type Partie = typeof t.attempts.$inferInsert;

export async function semerTravail(db: BaseDemo, eleves: EleveDemo[]) {
  const quatreA = eleves.filter((x) => x.classe === "4e A");
  // Joue en classe : un accord, même celui de l'an dernier. Emma et Noah n'ont pas de compte.
  const actifs = quatreA.filter((x) => x.accord === "recu" || x.accord === "ancien");
  const connu = (prenom: string) => e(prenom.toLowerCase());
  const classeA = c("4e A");

  // --- Leçons
  await ajouter(db, t.lessons, [
    { id: demoId("lecon:arbre"), ownerId: u("melanie.gagnon"), classId: classeA, title: "Les parties de l'arbre", subject: "sciences" as const, grade: 4, minutes: 5, status: "terminee" as const, visibleAt: le("2026-12-14"), sequenceTitle: "La forêt", materials: "Feuilles séchées et loupe", pages: [["Les racines boivent l'eau dans le sol.", "Le tronc porte l'arbre et fait monter l'eau.", "Les feuilles attrapent la lumière du soleil."], ["Les branches portent les feuilles."], ["L'écorce protège le tronc."]] },
    { id: demoId("lecon:animaux"), ownerId: u("melanie.gagnon"), classId: classeA, title: "Les animaux", subject: "sciences" as const, grade: 4, minutes: 5, status: "programmee" as const, visibleAt: le("2027-01-04", "08:00"), sequenceTitle: "La forêt", pages: [["L'orignal et le lynx vivent dans la forêt toute l'année."]] },
    { id: demoId("lecon:eau"), ownerId: u("melanie.gagnon"), classId: classeA, title: "Les états de l'eau", subject: "sciences" as const, grade: 4, minutes: 5, status: "visible" as const, visibleAt: le("2026-12-18"), pages: [["L’eau existe sous trois états : solide, liquide et gazeux."]], summary: "La glace est solide. L'eau du robinet est liquide. La vapeur est un gaz." },
    { id: demoId("lecon:soustraire"), ownerId: u("melanie.gagnon"), classId: classeA, title: "Soustraire avec retenue", subject: "mathematique" as const, grade: 4, minutes: 5, status: "visible" as const, visibleAt: le("2026-11-20"), pages: [["Quand le chiffre du haut est trop petit, on emprunte une dizaine."]] },
  ]);
  await ajouter(db, t.lessonReads, quatreA.map((x) => ({ id: demoId(`lu:${x.id}`), lessonId: demoId("lecon:arbre"), studentId: x.id, readAt: le("2026-12-15") })));

  // --- Groupe à renforcer : les 6 élèves sous 50 % en fractions.
  const autres = actifs.filter((x) => !SUIVI.some((s) => connu(s[0]) === x.id));
  const faibles = [connu("Jacob"), connu("Félix"), connu("Naomi"), ...autres.slice(0, 3).map((x) => x.id)];
  const groupe = demoId("groupe:renforcer");
  await ajouter(db, t.classGroups, [{ id: groupe, classId: classeA, name: "À renforcer", createdAt: le("2026-12-21") }]);
  await ajouter(db, t.classGroupMembers, faibles.map((studentId) => ({ id: demoId(`groupe:${studentId}`), groupId: groupe, classId: classeA, studentId })));

  // --- Défis
  type Defi = Partial<typeof t.assignments.$inferInsert> & { cle: string; title: string };
  const defis: Defi[] = [
    { cle: "eau", title: "Trier les états de l'eau", gameId: j("eau"), lessonId: demoId("lecon:eau"), status: "ouvert", opensAt: le("2026-12-21", "08:00"), dueAt: le("2027-01-01", "16:00"), maxAttempts: 3, remindDayBefore: true },
    { cle: "mots", title: "Les mots de la forêt", gameId: j("boreale-mots"), status: "ouvert", opensAt: le("2026-12-18", "08:00"), dueAt: le("2026-12-30", "16:00"), maxAttempts: 3 },
    { cle: "trouver", title: "Trouver le mot", gameId: j("trouver-mot"), lessonId: demoId("lecon:arbre"), status: "ouvert", opensAt: le("2026-12-16", "08:00"), dueAt: le("2027-01-01", "16:00"), maxAttempts: 3, sequenceTitle: "La forêt" },
    { cle: "quiz", kind: "quiz", title: "Quiz : la forêt", gameId: j("quiz-foret"), status: "termine", opensAt: le("2026-12-21", "08:00"), dueAt: le("2026-12-23", "16:00"), maxAttempts: 1, sequenceTitle: "La forêt" },
    { cle: "evaluation", kind: "quiz", title: "Évaluation de fin de séquence", instructions: "10 questions, 20 minutes", gameId: j("quiz-foret"), status: "brouillon", sequenceTitle: "La forêt", createdAt: le("2026-12-22") },
    { cle: "texte", kind: "texte", title: "Écrire sur la forêt", instructions: "Décris la forêt boréale. Nomme un arbre et un petit animal.", status: "ouvert", opensAt: le("2026-12-21", "08:00"), dueAt: le("2026-12-28", "16:00") },
    { cle: "calcul", title: "La tour de calcul", gameId: j("archi-calcul"), status: "termine", opensAt: le("2026-12-14", "08:00"), dueAt: le("2026-12-22", "16:00"), maxAttempts: 3 },
    { cle: "phrases", title: "Pont des phrases", gameId: j("archi-phrase"), status: "termine", opensAt: le("2026-12-14", "08:00"), dueAt: le("2026-12-22", "16:00"), maxAttempts: 3 },
    { cle: "janvier", title: "Trier les états de l'eau", gameId: j("eau"), lessonId: demoId("lecon:eau"), status: "programme", opensAt: le("2027-01-04", "08:00"), dueAt: le("2027-01-08", "16:00"), maxAttempts: 3, remindDayBefore: true },
  ];
  await ajouter(db, t.assignments, defis.map(({ cle, ...x }) => ({ createdAt: x.opensAt ?? le("2026-12-01"), ...x, id: d(cle), classId: classeA, createdBy: u("melanie.gagnon") })));
  // « Trouver le mot » : le rappel est parti pour Liam seulement.
  await ajouter(db, t.assignmentTargets, defis.filter((x) => x.cle !== "evaluation").flatMap((x) => quatreA.map((s) => ({
    id: demoId(`cible:${x.cle}:${s.id}`), assignmentId: d(x.cle), classId: classeA, studentId: s.id, remindedAt: x.cle === "trouver" && s.id === connu("Liam") ? le("2026-12-28", "17:00") : null,
  }))));

  // --- Parties
  const parties: Partie[] = [];
  const gestes: (typeof t.attemptEvents.$inferInsert)[] = [];
  const jouer = (cle: string, studentId: string, jeu: string, fin: Date, points: number, maxPoints: number, justes: number, itemCount: number, plus: Partial<Partie> = {}) => {
    const id = demoId(`partie:${cle}:${studentId}`);
    const durationSeconds = plus.durationSeconds ?? 480;
    parties.push({ id, studentId, gameId: j(jeu), gameVersionId: jv(jeu), context: "classe", classId: classeA, status: "terminee", startedAt: new Date(fin.getTime() - durationSeconds * 1000), finishedAt: fin, createdAt: fin, points, maxPoints, firstTryCorrect: justes, itemCount, durationSeconds, ...plus });
    return id;
  };

  // « Trier les états de l'eau » : 19 finis, 76 % en moyenne, 7 sous 50 %, buée 42 %, neige 68 %, jus 95 %.
  const sept = [connu("Jacob"), connu("Naomi"), connu("Félix"), ...autres.slice(0, 4).map((x) => x.id)];
  const douze = [connu("Aïcha"), connu("Maya"), connu("Zoé"), connu("Samuel"), ...autres.slice(4, 12).map((x) => x.id)];
  const BUEE = 6, NEIGE = 5, JUS = 7;
  const simples = [0, 1, 2, 3, 4, 8, 9];
  [...sept, ...douze].forEach((studentId, i) => {
    const faible = i < 7;
    // Les sept : 4 justes chacun. La neige pour un seul, le jus pour les six autres, puis trois faciles à tour de rôle.
    const justes = new Set<number>(faible ? [i === 6 ? NEIGE : JUS, ...[0, 1, 2].map((k) => simples[(i * 3 + k) % 7]!)] : [...simples, NEIGE, JUS, ...(i < 15 ? [BUEE] : [])]);
    const partie = jouer("eau", studentId, "eau", le("2026-12-22", `1${i % 5}:20`), 50 + justes.size * 5, 100, justes.size, 10, { assignmentId: d("eau") });
    let seq = 0;
    for (let n = 0; n < 10; n++) {
      const ok = justes.has(n);
      const geste = (answer: string, correct: boolean, firstTry: boolean, points: number) => gestes.push({ id: demoId(`geste:${partie}:${++seq}`), attemptId: partie, seq, kind: "reponse", gameItemId: ligneJeu("eau", n), answer, correct, firstTry, points, createdAt: le("2026-12-22", "11:00") });
      const bonne = ["Solide", "Liquide", "Gaz", "Solide", "Liquide", "Solide", "Gaz", "Liquide", "Liquide", "Solide"][n]!;
      if (!ok) geste(bonne === "Liquide" ? "Gaz" : "Liquide", false, true, 0);
      geste(bonne, true, ok, ok ? 10 : 5);
    }
  });

  // Jours de dernière activité en classe : ceux de Suivi.
  const dernier = new Map(SUIVI.map((s) => [connu(s[0]), s[6]]));
  const alea = hasard(2026);
  // « Les mots de la forêt » : 25 sur 28. Il manque Liam, Emma et Noah.
  actifs.filter((x) => x.id !== connu("Liam")).forEach((x) => jouer("mots", x.id, "boreale-mots", le(dernier.get(x.id) ?? "2026-12-27", "11:00"), 60 + Math.floor(alea() * 13) * 5, 120, 6 + Math.floor(alea() * 7), 12, { assignmentId: d("mots") }));
  jouer("activite", connu("Liam"), "archi-tri", le("2026-12-23", "11:00"), 60, 80, 6, 8);

  // « Trouver le mot » : 19 finis. Résultats de Classe : Aïcha 40, Félix 30, Maya 50, Jacob 20.
  const trouve: [string, number][] = [[connu("Aïcha"), 40], [connu("Félix"), 30], [connu("Maya"), 50], [connu("Jacob"), 20], [connu("Zoé"), 40], [connu("Samuel"), 40], ...autres.slice(0, 13).map((x, i): [string, number] => [x.id, 30 + (i % 5) * 5])];
  trouve.forEach(([id, points]) => jouer("trouver", id, "trouver-mot", le("2026-12-18", "10:30"), points, 50, Math.floor(points / 10), 5, { assignmentId: d("trouver") }));
  // Quiz sur 10 : Aïcha 9, Félix 4, Liam 6, Maya 8, Jacob 3, Naomi 7.
  const notes: Record<string, number> = { [connu("Aïcha")]: 9, [connu("Félix")]: 4, [connu("Liam")]: 6, [connu("Maya")]: 8, [connu("Jacob")]: 3, [connu("Naomi")]: 7 };
  actifs.forEach((x) => {
    const n = notes[x.id] ?? 5 + Math.floor(alea() * 5);
    jouer("quiz", x.id, "quiz-foret", le("2026-12-22", "14:00"), n * 10, 100, n, 10, { assignmentId: d("quiz") });
  });
  // « Derniers jeux » de Suivi : les trois formules de la maquette.
  for (const [prenom, , [, phrases, calcul, , sciences]] of SUIVI) {
    const id = connu(prenom);
    const p = [Math.round(calcul / 20), Math.round(sciences / 12.5), Math.round(phrases / 33)] as const;
    jouer("calcul", id, "archi-calcul", le("2026-12-21", "10:00"), p[0] * 10, 50, p[0], 5, { assignmentId: d("calcul") });
    jouer("tri", id, "archi-tri", le("2026-12-21", "10:15"), p[1] * 10, 80, p[1], 8);
    jouer("phrases", id, "archi-phrase", le("2026-12-21", "10:30"), p[2] * 10, 30, p[2], 3, { assignmentId: d("phrases") });
  }
  // À la maison, vu par Nadia seulement.
  const maison = { context: "maison" as const, classId: null };
  jouer("maison-fractions", e("naomi"), "fractions", le("2026-12-24", "17:00"), 95, 130, 6, 13, maison);
  jouer("maison-mots", e("naomi"), "archi-mots", le("2026-12-25", "17:00"), 50, 65, 5, 5, maison);

  // --- Tournois : trois ouverts, finale le 31 décembre.
  const tournoi = (n: string) => demoId(`tournoi:${n}`);
  await ajouter(db, t.tournaments, [
    { id: tournoi("mots"), name: "Trouver le mot", gameId: j("archi-mots"), status: "ouvert" as const, startsAt: le("2026-12-01", "00:00"), endsAt: le("2026-12-31", "23:59"), finalAt: le("2026-12-31", "14:00") },
    { id: tournoi("calcul"), name: "Tour de calcul", gameId: j("archi-calcul"), status: "ouvert" as const, startsAt: le("2026-12-01", "00:00"), endsAt: le("2026-12-31", "23:59"), finalAt: le("2026-12-31", "15:00") },
    { id: tournoi("phrases"), name: "Pont des phrases", gameId: j("archi-phrase"), status: "ouvert" as const, startsAt: le("2026-12-01", "00:00"), endsAt: le("2027-01-03", "23:59"), finalAt: le("2027-01-03", "14:00") },
  ].map((x) => ({ ...x, createdBy: u("camille.tremblay"), createdAt: le("2026-11-25") })));
  const ligues = [["mots", 4], ["calcul", 5], ["phrases", 3]] as const;
  await ajouter(db, t.leagues, ligues.map(([n, grade]) => ({ id: demoId(`ligue:${n}`), tournamentId: tournoi(n), grade })));
  // Semaine du 28 décembre : cinq parties chacun. 290, 275, 260, 245, 230, 215, puis moins.
  const rivaux = eleves.filter((x) => x.annee === 4 && x.tournois && x.id !== e("naomi")).slice(-9).map((x) => x.id);
  const table: [string, string, number[]][] = [
    [rivaux[0]!, "Castor12", [60, 60, 60, 55, 55]],
    [rivaux[1]!, "Étoile7", [55, 55, 55, 55, 55]],
    [rivaux[2]!, "Érable", [55, 55, 50, 50, 50]],
    [e("naomi"), "Renard-des-neiges", [50, 50, 50, 50, 45]],
    [rivaux[3]!, "Comète", [50, 45, 45, 45, 45]],
    [rivaux[4]!, "Caribou", [45, 45, 45, 40, 40]],
    ...["Harfang", "Ouaouaron", "Lièvre", "Épinette"].map((p, i): [string, string, number[]] => [rivaux[5 + i]!, p, [40, 40, 35, 35, 35 - i * 5]]),
  ];
  await ajouter(db, t.tournamentEntries, [
    ...table.map(([studentId, pseudo], i) => ({ id: demoId(`inscrit:mots:${studentId}`), leagueId: demoId("ligue:mots"), studentId, pseudo, finalist: true, readyAt: i < 9 && i !== 3 ? le("2026-12-29", "22:55") : null, ...(i === 0 ? { checkStatus: "a_verifier" as const, checkReason: "score_inhabituel" as const } : {}), createdAt: le("2026-12-02") })),
    ...eleves.filter((x) => x.annee === 5 && x.tournois).slice(0, 2).map((x, i) => ({ id: demoId(`inscrit:calcul:${x.id}`), leagueId: demoId("ligue:calcul"), studentId: x.id, pseudo: `Truite${i + 1}`, ...(i === 0 ? { checkStatus: "a_verifier" as const, checkReason: "double_compte" as const } : {}), createdAt: le("2026-12-02") })),
  ]);
  table.forEach(([studentId, , points], i) => points.forEach((p, k) => jouer(`tournoi${k}`, studentId, "archi-mots", le(k < 3 ? "2026-12-28" : "2026-12-29", `1${k}:${10 + i * 3}`), p, 65, Math.min(5, Math.floor(p / 10)), 5, { context: "tournoi", classId: null, tournamentId: tournoi("mots"), durationSeconds: 240, ...(i === 0 && k === 0 ? { checkStatus: "a_verifier", checkReason: "Score inhabituel" } : {}) })));
  await ajouter(db, t.titles, [{ id: demoId("titre:naomi"), studentId: e("naomi"), tournamentId: tournoi("mots"), label: "Championne des mots", period: "janvier 2027", awardedAt: le("2027-01-31", "16:00") }]);

  await ajouter(db, t.attempts, parties);
  await ajouter(db, t.attemptEvents, gestes);

  // --- Notions. Les moyennes de l'école tombent juste : EcoRapport (4e) et EcoAccueil.
  const jouent = eleves.filter((x) => x.accord === "recu" || x.accord === "ancien");
  const progres = new Map<string, number>();
  const cle = (id: string, notion: string) => `${id}|${notion}`;
  for (const [prenom, , v] of SUIVI) (["vocabulaire", "phrases", "calcul", "fractions", "sciences"] as const).forEach((n, i) => progres.set(cle(connu(prenom), n), v[i]!));
  // Trois autres élèves de 4e A sous 50 % en fractions, et personne d'autre.
  [44, 41, 47].forEach((v, i) => progres.set(cle(autres[i]!.id, "fractions"), v));
  autres.slice(3).forEach((x, i) => progres.set(cle(x.id, "fractions"), 50 + ((i * 7) % 15)));
  const CIBLES: Record<string, number[]> = {
    // années :     1   2   3   4   5   6
    vocabulaire: [76, 78, 79, 81, 80, 82],
    lecture: [70, 71, 73, 74, 75, 76],
    calcul: [70, 71, 71, 72, 73, 74],
    accord_verbe: [60, 61, 62, 58, 63, 66],
    fractions: [60, 60, 58, 52, 52, 61],
    phrases: [66, 67, 68, 70, 71, 72],
    sciences: [70, 71, 72, 74, 74, 75],
  };
  for (const [notion, cibles] of Object.entries(CIBLES)) {
    cibles.forEach((cible, i) => {
      const niveau = jouent.filter((x) => x.annee === i + 1);
      const libres = niveau.filter((x) => !progres.has(cle(x.id, notion)));
      const deja = niveau.reduce((s, x) => s + (progres.get(cle(x.id, notion)) ?? 0), 0);
      repartir(libres.length, cible * niveau.length - deja, 20, 98, hasard(i * 31 + notion.length)).forEach((v, k) => progres.set(cle(libres[k]!.id, notion), v));
    });
  }
  const classeDe = new Map(eleves.map((x) => [x.id, c(x.classe)]));
  await ajouter(db, t.skillProgress, [...progres].map(([k, percent]) => {
    const [studentId, skillSlug] = k.split("|") as [string, string];
    const erreur = studentId === e("naomi") && skillSlug === "fractions" ? { frequentError: "elle additionne les dénominateurs", errorExample: "1/4 + 2/4 = 3/8" } : {};
    return { id: demoId(`notion:${k}`), studentId, skillSlug, classId: classeDe.get(studentId)!, percent, ...erreur, updatedAt: le("2026-12-27") };
  }));
  const semaines = ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"];
  await ajouter(db, t.skillHistory, [
    ...SUIVI.flatMap((s) => s[3].map((percent, i) => ({ id: demoId(`semaine:${s[0]}:${i}`), studentId: connu(s[0]), classId: classeA, weekStart: semaines[i]!, percent }))),
    // Vocabulaire de Naomi : +12 % depuis novembre.
    { id: demoId("semaine:naomi:vocabulaire"), studentId: e("naomi"), skillSlug: "vocabulaire", classId: classeA, weekStart: "2026-11-16", percent: 72 },
  ]);
  await ajouter(db, t.studentInsights, SUIVI.map((s) => ({ id: demoId(`bloque:${s[0]}`), studentId: connu(s[0]), classId: classeA, body: s[4] })));

  // --- Temps, semaine du 21 décembre. L'école : 41 minutes par élève en classe.
  const temps: (typeof t.playTime.$inferInsert)[] = [];
  const ajoute = (studentId: string, day: string, classId: string | null, activity: "jeu" | "lecon", minutes: number) => minutes > 0 && temps.push({ id: demoId(`temps:${studentId}:${day}:${classId}:${activity}`), studentId, day, classId, activity, minutes });
  // Naomi : 110 minutes de jeu dont 40 en classe, et 90 minutes de leçon. Sa fiche montre donc 2 h 10, son bilan 1 h 50.
  const naomi: [string, number, number][] = [["2026-12-21", 20, 0], ["2026-12-22", 10, 15], ["2026-12-23", 10, 5], ["2026-12-24", 0, 30], ["2026-12-25", 0, 20]];
  for (const [jour, classe, chezElle] of naomi) {
    ajoute(e("naomi"), jour, classeA, "jeu", classe);
    ajoute(e("naomi"), jour, null, "jeu", chezElle);
  }
  ajoute(e("naomi"), "2026-12-21", classeA, "lecon", 45);
  ajoute(e("naomi"), "2026-12-22", classeA, "lecon", 45);
  for (const s of SUIVI) if (s[0] !== "Naomi") ajoute(connu(s[0]), "2026-12-22", classeA, "jeu", s[5]);
  const reste = jouent.filter((x) => !SUIVI.some((s) => connu(s[0]) === x.id));
  const dejaCompte = SUIVI.reduce((a, s) => a + s[5], 0) + 90;
  repartir(reste.length, 41 * eleves.length - dejaCompte, 10, 90, hasard(41)).forEach((m, i) => ajoute(reste[i]!.id, "2026-12-22", c(reste[i]!.classe), "jeu", m));
  await ajouter(db, t.playTime, temps);

  // --- Textes : 12 à lire. Naomi a déjà eu une réponse, puis a rendu son texte amélioré.
  const TEXTE = "Dans la forêt boréale, il y a des sapins et des orignaux. En automne, le mélèze perd ses aiguilles.";
  const rendu = (studentId: string, version: number, heure: string, status: "rendu" | "corrige", body: string) => ({ id: demoId(`texte:${studentId}:${version}`), assignmentId: d("texte"), classId: classeA, studentId, version, body, status, submittedAt: le("2026-12-28", heure) });
  await ajouter(db, t.submissions, [
    rendu(e("naomi"), 1, "08:45", "corrige", TEXTE),
    rendu(e("naomi"), 2, "09:00", "rendu", TEXTE),
    ...actifs.filter((x) => x.id !== e("naomi")).slice(0, 11).map((x, i) => rendu(x.id, 1, `1${i % 6}:${10 + i}`, "rendu", "La forêt est grande. On y trouve des épinettes et des écureuils.")),
  ]);
  await ajouter(db, t.feedback, [{ id: demoId("reponse:naomi"), submissionId: demoId(`texte:${e("naomi")}:1`), authorId: u("melanie.gagnon"), ideas: "tres_bien", sentences: "bien", message: "Tu as bien trouvé le mélèze ! Ajoute maintenant un animal plus petit.", sentAt: le("2026-12-28", "08:55") }]);
  await ajouter(db, t.aiJobs, [{ id: demoId("ia:avis:naomi"), userId: u("melanie.gagnon"), kind: "avis_correction", submissionId: demoId(`texte:${e("naomi")}:2`), status: "pret", result: { avis: "le mélèze est bien décrit. Il manque un petit animal, demandé dans la consigne." }, createdAt: le("2026-12-28", "09:01") }]);
  await ajouter(db, t.teacherNotes, [{ id: demoId("note:naomi"), authorId: u("melanie.gagnon"), studentId: e("naomi"), body: "À asseoir près du tableau." }]);

  // --- Équipe, tableau, planification, bilan
  await ajouter(db, t.teams, [{ id: demoId("equipe-jeu:1"), classId: classeA, gameId: j("archi-enquete") }]);
  const indices = ["Son numéro est un multiple de 3.", "Son numéro est pair.", "Son numéro est plus petit que 30.", "La somme de ses deux chiffres est 9."];
  await ajouter(db, t.teamMembers, ["Naomi", "Samuel", "Aïcha", "Félix"].map((p, i) => ({ id: demoId(`equipier:${p}`), teamId: demoId("equipe-jeu:1"), classId: classeA, studentId: connu(p), readyAt: i < 3 ? le("2026-12-29", "13:00") : null, clue: indices[i] })));
  await ajouter(db, t.teamPhrases, ["On y va !", "Bien joué !", "Attends-moi", "J'ai une idée"].map((body, position) => ({ slug: ["on-y-va", "bien-joue", "attends-moi", "idee"][position]!, body, position })));
  await ajouter(db, t.boardSessions, [{ id: demoId("tableau:1"), classId: classeA, hostId: u("melanie.gagnon"), gameId: j("quiz-foret"), currentQuestion: 3, estimates: { "1": "presque_tous", "2": "moitie" }, createdAt: le("2026-12-22", "09:00") }]);
  await ajouter(db, t.planItems, ([
    ["2027-01-04", "Fractions", "Leçon"], ["2027-01-04", "Tour de calcul", "Défi ouvert"], ["2027-01-05", "États de l’eau", "Au tableau"], ["2027-01-06", "Dictée", "Hors plateforme"],
    ["2027-01-06", "Atelier des lettres", "Défi"], ["2027-01-07", "Fractions", "Groupe à renforcer"], ["2027-01-08", "Bilan", "À rendre 16 h"],
  ] as const).map(([day, title, detail], i, tous) => ({ id: demoId(`plan:${i}`), classId: classeA, day, title, detail, position: tous.slice(0, i).filter((x) => x[0] === day).length })));
  await ajouter(db, t.weeklyReports, [{
    id: demoId("bilan:naomi"), studentId: e("naomi"), weekStart: "2026-12-21", goodSkill: "vocabulaire", goodDetail: "Elle a retenu 10 mots sur 12.", hardSkill: "fractions", hardDetail: "Elle additionne le chiffre du bas.",
    familyActivity: "Coupez une pizza ou une pomme en huit. Demandez à Naomi de vous donner trois huitièmes, puis la moitié.", challengesDone: 6, challengesTotal: 7, sentAt: le("2026-12-27", "18:00"),
  }]);

  // --- Maison de Naomi : trois décors posés, 340 briques.
  await ajouter(db, t.houseCatalog, ([["erable", "Un érable", 20], ["cloture", "Une clôture", 15], ["drapeau", "Un drapeau", 10], ["chat", "Un chat", 30], ["serre", "Une serre", 60]] as const).map(([slug, name, bricks], position) => ({ slug, name, bricks, position })));
  const poses = [["erable", 20], ["cloture", 15], ["chat", 30]] as const;
  await ajouter(db, t.houseItems, poses.map(([itemSlug]) => ({ id: demoId(`decor:${itemSlug}`), studentId: e("naomi"), itemSlug, createdAt: le("2026-12-20") })));
  await ajouter(db, t.brickLedger, poses.map(([slug, prix]) => ({ id: demoId(`paye:${slug}`), studentId: e("naomi"), delta: -prix, reason: "decor" as const, houseItemId: demoId(`decor:${slug}`), createdAt: le("2026-12-20") })));
  // Les parties ont déjà écrit leurs briques. Cette ligne, une seule fois, complète ce que Naomi avait avant.
  await db.execute(sql`insert into brick_ledger (id, student_id, delta, reason, created_at)
    select ${demoId("briques:depart")}::uuid, ${e("naomi")}::uuid, 340 - coalesce(sum(delta), 0), 'depart', ${le("2026-09-01")} from brick_ledger where student_id = ${e("naomi")}::uuid on conflict (id) do nothing`);
  await ajouter(db, t.badges, ["Première maison", "10 leçons lues", "Bon coéquipier", "Champion des mots", "5 défis de suite", "Un mois entier"].map((name, position) => ({ slug: ["premiere-maison", "dix-lecons", "bon-coequipier", "champion-mots", "cinq-defis", "un-mois"][position]!, name, position })));
  await ajouter(db, t.studentBadges, ["premiere-maison", "dix-lecons", "bon-coequipier", "champion-mots"].map((badgeSlug, i) => ({ id: demoId(`badge:${badgeSlug}`), studentId: e("naomi"), badgeSlug, earnedAt: badgeSlug === "bon-coequipier" ? le("2026-12-28", "14:00") : le(`2026-1${i ? 1 : 0}-15`) })));
  await ajouter(db, t.notifications, [
    { id: demoId("nouvelle:defi"), studentId: e("naomi"), kind: "defi" as const, title: "Un nouveau défi de Mme Gagnon", screen: "ElvDefi", targetId: d("eau"), createdAt: le("2026-12-29", "08:00") },
    { id: demoId("nouvelle:badge"), studentId: e("naomi"), kind: "badge" as const, title: "Tu as gagné un badge : Bon coéquipier", screen: "ElvProfil", createdAt: le("2026-12-28", "14:00") },
    { id: demoId("nouvelle:ligue"), studentId: e("naomi"), kind: "ligue" as const, title: "Tu es 4e de ta ligue", screen: "ElvTournoi", createdAt: le("2026-12-27", "18:00") },
    { id: demoId("nouvelle:ia"), userId: u("melanie.gagnon"), kind: "jeu_ia" as const, title: "2 jeux proposés par l'IA", body: "Leçon : la forêt boréale", screen: "CoursIA", createdAt: le("2026-12-28", "16:00") },
  ]);
}
