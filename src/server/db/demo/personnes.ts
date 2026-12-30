import * as t from "../schema";
import { ajouter, demoId, hasard, le, type BaseDemo } from "./outils";

export const u = (nom: string) => demoId(`adulte:${nom}`);
export const e = (nom: string) => demoId(`eleve:${nom}`);
export const c = (nom: string) => demoId(`classe:${nom}`);
export const ec = (nom: string) => demoId(`ecole:${nom}`);

export interface EleveDemo {
  id: string;
  prenom: string;
  initiale: string;
  classe: string;
  annee: number;
  /** recu, attente (dont un ancien accord à renouveler) ou refus */
  accord: "recu" | "attente" | "ancien" | "refus";
  tournois: boolean;
}

const PRENOMS = ["Alice", "Amir", "Béatrice", "Charlie", "Clara", "David", "Éli", "Élodie", "Farah", "Gabriel", "Hana", "Hugo", "Inaya", "Jade", "Jules", "Kim", "Léa", "Léo", "Livia", "Louis", "Mathis", "Mia", "Nathan", "Nora", "Olivia", "Rayan", "Rosalie", "Théo", "Victor", "William", "Yasmine", "Zack"];
const INITIALES = "ABCDEFGHIJKLMNOPRSTV";

/** Les 8 élèves montrés dans Suivi : vocabulaire, phrases, calcul, fractions, sciences ; six semaines ; ce qui bloque ; minutes ; dernier jour. */
export const SUIVI = [
  ["Aïcha", "B.", [92, 88, 85, 78, 90], [74, 78, 80, 83, 85, 87], "Rien de bloquant. Elle peut passer au niveau suivant.", 45, "2026-12-29"],
  ["Félix", "G.", [68, 61, 55, 38, 64], [60, 58, 59, 55, 56, 57], "Il compare les dénominateurs comme des nombres entiers : 1/8 lui paraît plus grand que 1/4.", 32, "2026-12-28"],
  ["Liam", "R.", [74, 70, 66, 58, 71], [61, 63, 64, 66, 67, 68], "Il répond vite et se trompe surtout en fin de partie.", 8, "2026-12-23"],
  ["Maya", "T.", [86, 90, 79, 76, 83], [70, 74, 77, 79, 81, 83], "Quelques hésitations sur les équivalences de fractions.", 50, "2026-12-29"],
  ["Jacob", "L.", [57, 48, 52, 31, 60], [55, 53, 52, 50, 49, 50], "Il confond numérateur et dénominateur, et lit les consignes trop vite.", 20, "2026-12-27"],
  ["Naomi", "K.", [84, 80, 71, 46, 78], [62, 65, 68, 69, 71, 72], "Elle réussit avec un dessin, mais pas encore avec les nombres seuls.", 40, "2026-12-29"],
  ["Zoé", "P.", [79, 82, 77, 69, 81], [66, 70, 72, 74, 77, 78], "Le partage en parts inégales la trompe encore.", 38, "2026-12-28"],
  ["Samuel", "D.", [71, 65, 80, 62, 75], [64, 66, 67, 69, 70, 71], "L’accord du verbe dans les phrases longues.", 28, "2026-12-28"],
] as const;

/** 14 classes, 340 élèves. Dans l'ordre : nom, année, effectif, en attente, refus. */
const CLASSES = [
  ["4e A", 4, 28, 2, 1],
  ["4e B", 4, 26, 0, 0],
  ["5e B", 5, 27, 2, 1],
  ["1re A", 1, 24, 2, 0],
  ["1re B", 1, 24, 2, 1],
  ["2e A", 2, 24, 2, 0],
  ["2e B", 2, 24, 1, 1],
  ["3e A", 3, 24, 2, 0],
  ["3e B", 3, 24, 1, 1],
  ["3e C", 3, 23, 2, 0],
  ["5e A", 5, 23, 1, 1],
  ["6e A", 6, 23, 2, 0],
  ["6e B", 6, 23, 1, 1],
  ["6e C", 6, 23, 1, 0],
] as const;

export function elevesErables(): EleveDemo[] {
  const sortie: EleveDemo[] = [];
  for (const [nom, annee, effectif, attente, refus] of CLASSES) {
    const connus: [string, string][] = nom === "4e A" ? [...SUIVI.map((s): [string, string] => [s[0], s[1]]), ["Emma", "P."], ["Noah", "D."]] : [];
    const alea = hasard(effectif * 97 + annee * 13 + nom.charCodeAt(nom.length - 1));
    const pris = new Set(connus.map(([p]) => p));
    while (connus.length < effectif) {
      const p = PRENOMS[Math.floor(alea() * PRENOMS.length)]!;
      if (pris.has(p) && pris.size < PRENOMS.length) continue;
      pris.add(p);
      connus.push([p, `${INITIALES[Math.floor(alea() * INITIALES.length)]}.`]);
    }
    connus.forEach(([prenom, initiale], i) => {
      const cle = nom === "4e A" && i < 10 ? prenom.toLowerCase() : `${nom}:${i}`;
      let accord: EleveDemo["accord"] = i >= effectif - refus ? "refus" : i >= effectif - refus - attente ? "attente" : "recu";
      if (nom === "4e A") accord = prenom === "Jacob" ? "ancien" : prenom === "Emma" && i === 8 ? "attente" : prenom === "Noah" && i === 9 ? "refus" : "recu";
      sortie.push({ id: e(cle), prenom, initiale, classe: nom, annee, accord, tournois: false });
    });
  }
  // 4e A : 22 accords pour les tournois sur les 25 reçus. Ailleurs, trois sur quatre.
  sortie.filter((x) => x.classe === "4e A" && x.accord === "recu").forEach((x, i) => (x.tournois = i < 22));
  sortie.filter((x) => x.classe !== "4e A" && x.accord === "recu").forEach((x, i) => (x.tournois = i % 4 !== 3));
  return sortie;
}

type Adulte = [cle: string, nom: string, affiche: string | null, vuLe: Date | null, etat?: "invite" | "actif"];
const vu = le("2026-12-28", "15:30");
export const ENSEIGNANTS_AUTRES = ["Chantal Morin", "Patrick Lemay", "Isabelle Caron", "Samir Haddou", "Annie Bouchard", "Éric Fortin", "Lucie Tran", "Daniel Roy", "Josée Lavigne", "Omar Diallo", "Geneviève Côté", "Martin Leblanc", "Stéphanie Paquet", "Kevin Nadeau"];

export async function semerPersonnes(db: BaseDemo, eleves: EleveDemo[]) {
  // --- Écoles
  await ajouter(db, t.schools, [
    { id: ec("erables"), name: "École des Érables", province: "QC", billingAddress: "120, rue des Érables, Québec", billingEmail: "direction@exemple.ca", joinCode: "ERABLES-2026", status: "active", createdAt: le("2025-08-18") },
    { id: ec("fleuve"), name: "École du Fleuve", province: "QC", status: "active", createdAt: le("2025-09-02") },
    { id: ec("boise"), name: "École du Boisé", province: "ON", status: "active", createdAt: le("2026-01-20") },
    { id: ec("baie"), name: "École de la Baie", province: "NB", status: "active", createdAt: le("2026-08-24") },
  ]);
  await ajouter(db, t.schoolFollowups, [{ id: demoId("suivi:erables:evaluation"), schoolId: ec("erables"), kind: "evaluation_vie_privee", happenedOn: "2026-01-14", createdAt: le("2026-01-14") }]);
  await ajouter(db, t.schoolDomains, [{ id: demoId("domaine:erables"), schoolId: ec("erables"), domain: "erables.ca" }]);

  // --- Adultes. Courriels en @exemple.ca seulement.
  const adultes: Adulte[] = [
    ["melanie.gagnon", "Mélanie Gagnon", "Mme Gagnon", le("2026-12-29", "08:02")],
    ["marc.tremblay", "Marc Tremblay", "M. Tremblay", le("2026-12-28", "16:05")],
    ["sophie.roy", "Sophie Roy", null, null, "invite"],
    ["luc.pelletier", "Luc Pelletier", null, null, "invite"],
    ["karim.haddad", "Karim Haddad", null, le("2026-12-29", "09:10")],
    ["david.lavoie", "David Lavoie", "M. Lavoie", vu],
    ["julie.benoit", "Julie Benoit", "Mme Benoit", vu],
    ["nadia.benali", "Nadia Benali", "Mme Benali", vu],
    ["sophie.roy.fleuve", "Sophie Roy", "Mme Roy", null, "invite"],
    ["nadia", "Nadia Keïta", null, le("2026-12-29", "20:35")],
    ["paul.bouchard", "Paul Bouchard", null, vu],
    ["julie.b", "Julie Bergeron", null, le("2026-12-28", "19:20")],
    ["marcandre.cote", "Marc-André Côté", null, vu],
    ["camille.tremblay", "Camille Tremblay", null, le("2026-12-29", "22:10")],
    ["emilie.nguyen", "Émilie Nguyen", null, vu],
    ["olivier.morin", "Olivier Morin", null, vu],
    ["rosalie.girard", "Rosalie Girard", null, vu],
    ["hugo.lambert", "Hugo Lambert", null, vu],
    ["ines.caron", "Inès Caron", null, vu],
    ...ENSEIGNANTS_AUTRES.map((n, i): Adulte => [`enseignant${i + 1}`, n, null, le("2026-12-22", "15:00")]),
  ];
  const equipe = ["camille.tremblay", "emilie.nguyen", "olivier.morin", "rosalie.girard", "hugo.lambert", "ines.caron"];
  await ajouter(
    db,
    t.users,
    adultes.map(([cle, name, displayName, lastSeenAt, status = "actif"]) => ({
      id: u(cle), name, displayName, lastSeenAt, status, email: `${cle}@exemple.ca`, emailCanonical: `${cle}@exemple.ca`, emailVerified: status === "actif",
      twoFactorEnabled: equipe.includes(cle), createdAt: cle === "julie.b" ? new Date("2026-10-03T10:00:00-04:00") : le("2026-09-01"),
    })),
  );
  const roles = ["administration", "relecture", "support", "finance", "support", "relecture"] as const;
  await ajouter(db, t.staffRoles, equipe.map((cle, i) => ({ id: demoId(`equipe:${cle}`), userId: u(cle), role: roles[i]!, createdAt: le("2025-08-18") })));
  await ajouter(db, t.memberships, [
    { userId: u("karim.haddad"), schoolId: ec("erables"), role: "direction" as const, status: "actif" as const },
    ...["melanie.gagnon", "marc.tremblay", ...ENSEIGNANTS_AUTRES.map((_, i) => `enseignant${i + 1}`)].map((cle) => ({ userId: u(cle), schoolId: ec("erables"), role: "enseignant" as const, status: "actif" as const })),
    ...["sophie.roy", "luc.pelletier"].map((cle) => ({ userId: u(cle), schoolId: ec("erables"), role: "enseignant" as const, status: "invite" as const })),
    { userId: u("sophie.roy.fleuve"), schoolId: ec("fleuve"), role: "enseignant" as const, status: "invite" as const },
    { userId: u("david.lavoie"), schoolId: ec("fleuve"), role: "enseignant" as const, status: "actif" as const },
  ].map((m) => ({ ...m, id: demoId(`membre:${m.userId}:${m.schoolId}`) })));
  await ajouter(db, t.invitations, ["sophie.roy", "luc.pelletier"].map((cle) => ({
    id: demoId(`invitation:${cle}`), kind: "enseignant" as const, email: `${cle}@exemple.ca`, schoolId: ec("erables"), invitedBy: u("karim.haddad"),
    tokenHash: demoId(`invitation-jeton:${cle}`), expiresAt: le("2027-01-31"), lastSentAt: le("2026-12-14"), createdAt: le("2026-12-14"),
  })));
  await ajouter(db, t.userSettings, [
    { userId: u("melanie.gagnon"), emailPreferences: { message: true, jeu_ia: true, resume_lundi: false }, homeBlocks: { a_voir: true, defis: true, classes: true, planification: false, nouveautes: false } },
    { userId: u("nadia"), emailPreferences: { bilan: true, message: true, nouvelles: false } },
  ]);
  await ajouter(db, t.integrations, [{ id: demoId("integration:melanie:drive"), userId: u("melanie.gagnon"), provider: "google_drive", connectedAt: le("2026-11-04") }]);

  // --- Classes
  await ajouter(db, t.classes, [
    ...CLASSES.map(([nom, grade]) => ({ id: c(nom), schoolId: ec("erables"), name: nom, grade, schoolYear: "2026-2027", createdBy: nom === "4e A" ? u("melanie.gagnon") : null, subjects: ["francais", "mathematique", "sciences"], createdAt: le("2026-08-27") })),
    { id: c("soutien"), schoolId: ec("erables"), name: "Soutien lecture", grade: 3, kind: "soutien" as const, schoolYear: "2026-2027", createdBy: u("melanie.gagnon"), subjects: ["francais"], createdAt: le("2026-09-14") },
  ]);
  const titulaire = (nom: string, i: number) => (nom === "4e A" ? "melanie.gagnon" : nom === "4e B" ? "sophie.roy" : nom === "5e B" ? "marc.tremblay" : `enseignant${i - 2}`);
  await ajouter(db, t.classTeachers, [
    ...CLASSES.map(([nom], i) => ({ id: demoId(`titulaire:${nom}`), classId: c(nom), userId: u(titulaire(nom, i)) })),
    { id: demoId("titulaire:soutien"), classId: c("soutien"), userId: u("melanie.gagnon") },
  ]);
  await ajouter(db, t.classCodes, [{ id: demoId("code:4e A"), classId: c("4e A"), code: "FORET-28", expiresAt: le("2027-06-30") }]);

  // --- Élèves
  await ajouter(db, t.students, [
    ...eleves.map((x) => ({
      id: x.id, firstName: x.prenom, lastInitial: x.initiale, grade: x.annee, schoolId: ec("erables"), origin: "import" as const, createdBy: u("karim.haddad"), createdAt: le("2026-08-28"),
      ...(x.id === e("naomi") ? { pseudo: "Renard-des-neiges", avatar: { style: 1, casque: "jaune" } } : {}),
    })),
    { id: e("isaac"), firstName: "Isaac", lastInitial: "K.", grade: 3, origin: "famille" as const, createdBy: u("nadia"), createdAt: le("2026-12-15") },
    { id: e("enfant-julie"), firstName: "Thomas", lastInitial: "B.", grade: 4, origin: "famille" as const, createdBy: u("julie.b"), createdAt: le("2026-12-15") },
    { id: e("enfant-marcandre"), firstName: "Rose", lastInitial: "C.", grade: 2, origin: "famille" as const, createdBy: u("marcandre.cote"), createdAt: le("2026-12-15") },
  ]);
  await ajouter(db, t.enrollments, [
    ...eleves.map((x) => ({ id: demoId(`inscription:${x.id}`), classId: c(x.classe), studentId: x.id, createdAt: le("2026-08-28") })),
    ...eleves.filter((x) => x.classe === "3e A" && x.accord === "recu").slice(0, 6).map((x) => ({ id: demoId(`soutien:${x.id}`), classId: c("soutien"), studentId: x.id, createdAt: le("2026-09-14") })),
  ]);
  await ajouter(db, t.studentCredentials, eleves.filter((x) => x.classe === "4e A" && x.accord !== "attente" && x.accord !== "refus").map((x) => ({ studentId: x.id, cardIssuedAt: le("2026-12-16") })));
  await ajouter(db, t.studentSettings, [{ studentId: e("naomi"), readAloud: true, sounds: true }]);
  await ajouter(db, t.guardianships, [
    { userId: u("nadia"), studentId: e("naomi"), relation: "mere" as const },
    { userId: u("nadia"), studentId: e("isaac"), relation: "mere" as const },
    { userId: u("paul.bouchard"), studentId: e("liam"), relation: "pere" as const },
    { userId: u("julie.b"), studentId: e("enfant-julie"), relation: "mere" as const },
    { userId: u("marcandre.cote"), studentId: e("enfant-marcandre"), relation: "pere" as const },
  ].map((g) => ({ ...g, id: demoId(`parent:${g.userId}:${g.studentId}`), createdAt: le("2026-12-15") })));
  // 30 minutes par jour d'école, 1 heure pour la fin de semaine : 3 h 30 prévues.
  await ajouter(db, t.playLimits, [{ studentId: e("naomi"), schoolDayMinutes: 30, weekendMinutes: 60, notBefore: "07:00", notAfter: "19:30", updatedBy: u("nadia") }]);

  // --- Accords
  const v1 = demoId("accord:v1");
  const v2 = demoId("accord:v2");
  const textes = { compte: "Créer son compte. Prénom, classe, réponses aux jeux et progrès", tournois: "Jouer dans les tournois. Sous un pseudo, avec sa ligue seulement", partage: "Partager ses progrès avec son enseignante. Uniquement pour sa classe" };
  await ajouter(db, t.consentVersions, [
    { id: v1, version: 1, texts: textes, publishedAt: le("2025-08-18") },
    { id: v2, version: 2, texts: textes, publishedAt: le("2026-12-01") },
  ]);
  const signe = (studentId: string, signerName: string, signerUserId: string | null, versionId: string, signedAt: Date, oui: { compte: boolean; tournois: boolean; partage: boolean }) =>
    t.PORTEES_ACCORD.map((scope) => ({ id: demoId(`accord:${studentId}:${versionId}:${scope}`), studentId, versionId, scope, granted: oui[scope], signerName, signerUserId, signedAt }));
  const parents: Record<string, [string, string]> = {
    [e("naomi")]: ["Nadia Keïta", u("nadia")],
    [e("liam")]: ["Paul Bouchard", u("paul.bouchard")],
  };
  await ajouter(db, t.consents, [
    ...eleves.flatMap((x) => {
      const [nom, id] = parents[x.id] ?? ["Parent de démonstration", null];
      if (x.accord === "recu") return signe(x.id, nom, id, v2, le("2026-12-15", "18:00"), { compte: true, tournois: x.tournois, partage: true });
      if (x.accord === "refus") return signe(x.id, nom, id, v2, le("2026-12-17", "18:00"), { compte: false, tournois: false, partage: false });
      // Un accord de l'an dernier, à renouveler : l'élève joue encore, la demande attend.
      if (x.accord === "ancien") return signe(x.id, nom, id, v1, le("2025-09-10"), { compte: true, tournois: false, partage: true });
      return [];
    }),
    ...signe(e("isaac"), "Nadia Keïta", u("nadia"), v2, le("2026-12-15", "18:05"), { compte: true, tournois: false, partage: false }),
    ...signe(e("enfant-julie"), "Julie Bergeron", u("julie.b"), v2, le("2026-12-15"), { compte: true, tournois: false, partage: false }),
    ...signe(e("enfant-marcandre"), "Marc-André Côté", u("marcandre.cote"), v2, le("2026-12-15"), { compte: true, tournois: false, partage: false }),
  ]);
  await ajouter(db, t.consentRequests, eleves.filter((x) => x.accord !== "recu" || x.id === e("naomi")).map((x) => ({
    id: demoId(`demande:${x.id}`), studentId: x.id, classId: c(x.classe), versionId: v2, requestedBy: x.classe === "4e A" ? u("melanie.gagnon") : u("karim.haddad"),
    tokenHash: demoId(`demande-jeton:${x.id}`), sentAt: x.accord === "recu" ? le("2026-12-14") : le("2026-12-15"), expiresAt: le("2027-03-15"),
    status: x.accord === "refus" ? ("refusee" as const) : x.accord === "recu" ? ("acceptee" as const) : ("envoyee" as const),
    answeredAt: x.accord === "refus" ? le("2026-12-17") : x.accord === "recu" ? le("2026-12-15") : null,
    parentEmail: x.accord === "refus" ? null : x.id === e("naomi") ? "nadia@exemple.ca" : `parent-${x.id.slice(-6)}@exemple.ca`,
  })));
}
