import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { avecAdulte, avecDossier, avecEleve, avecEquipe, avecSysteme, baseAuth, sansIdentite, t, uuidV7 } from "@/server/db";
import { baseApp } from "@/server/db/connexion";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";

// Tout ce fichier parle à la base avec architect_app. Le propriétaire ne sert qu'à préparer et à relire.
let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
});
afterAll(() => p.fermer());

const prof = (userId: string) => ({ userId, espace: "enseignant" as const });
const parent = (userId: string) => ({ userId, espace: "famille" as const });
const ecole = (userId: string) => ({ userId, espace: "ecole" as const });
const ids = (l: { id: string }[]) => l.map((x) => x.id).sort();
/** Drizzle enveloppe l'erreur de Postgres : le code est dans la cause. */
const code = async (promesse: Promise<unknown>) => {
  try {
    await promesse;
    return "accepté";
  } catch (e) {
    const cause = e instanceof Error ? e.cause : undefined;
    return cause && typeof cause === "object" && "code" in cause ? String(cause.code) : String(e);
  }
};
const REFUS = "42501";
const REGLE = "23514";

describe("le rôle de test", () => {
  it("est architect_app", async () => {
    const r = await sansIdentite((tx) => tx.execute<{ u: string }>(sql`select current_user as u`));
    expect(r.rows[0]!.u).toBe("architect_app");
  });
});

describe("sans identité", () => {
  it("ne rend aucune ligne, dans aucune table de personnes", async () => {
    const tables = await p.client.query<{ relname: string }>(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege('architect_app', c.oid, 'select')`);
    const ouvertes = new Set(["announcements", "badges", "consent_versions", "game_template_versions", "game_templates", "house_catalog", "service_checks", "service_incidents", "skills", "team_phrases"]);
    const pleines: string[] = [];
    for (const { relname } of tables.rows) {
      if (ouvertes.has(relname)) continue;
      const r = await sansIdentite((tx) => tx.execute<{ n: string }>(sql`select count(*) as n from ${sql.identifier(relname)}`));
      if (r.rows[0]!.n !== "0") pleines.push(relname);
    }
    expect(tables.rows.length).toBeGreaterThan(60);
    expect(pleines).toEqual([]);
  });

  it("ne rend rien non plus hors transaction d'identité", async () => {
    expect(await baseApp().select({ id: t.students.id }).from(t.students)).toEqual([]);
  });

  it("refuse une écriture", async () => {
    expect(await code(sansIdentite((tx) => tx.insert(t.students).values({ firstName: "X", grade: 3, origin: "classe" })))).toBe(REFUS);
  });

  it("ne trouve rien avec une identité inconnue ou mal formée", async () => {
    expect(await avecAdulte(prof(uuidV7()), (tx) => tx.select().from(t.classes))).toEqual([]);
    await expect(avecEleve("' or true --", (tx) => tx.select().from(t.students))).rejects.toThrow();
  });
});

describe("le pool", () => {
  it("ne garde aucune identité d'une demande à l'autre", async () => {
    const tours = Array.from({ length: 40 }, async (_, i) => {
      const [qui, attendu] = i % 2 ? [m.ana, "Ana"] : [m.ben, "Ben"];
      const vus = await avecEleve(qui!, async (tx) => {
        await tx.execute(sql`select pg_sleep(0.005)`);
        return tx.select({ prenom: t.students.firstName }).from(t.students);
      });
      expect(vus).toEqual([{ prenom: attendu }]);
      const reste = await baseApp().execute<{ a: string | null; n: string }>(sql`select nullif(current_setting('app.identite', true), '') as a, (select count(*) from students) as n`);
      expect(reste.rows[0]).toEqual({ a: null, n: "0" });
    });
    await Promise.all(tours);
  });

  it("oublie aussi l'identité quand l'opération échoue", async () => {
    await expect(avecEleve(m.ana, () => Promise.reject(new Error("panne")))).rejects.toThrow("panne");
    for (let i = 0; i < 6; i++) expect(await baseApp().select().from(t.students)).toEqual([]);
  });
});

describe("enseignant", () => {
  it("voit ses classes et ses élèves, pas ceux d'un collègue de la même école", async () => {
    await avecAdulte(prof(m.anne), async (tx) => {
      expect(ids(await tx.select({ id: t.classes.id }).from(t.classes))).toEqual([m.classeA]);
      expect(ids(await tx.select({ id: t.students.id }).from(t.students))).toEqual([m.ana, m.cleo].sort());
      // Même avec le bon identifiant : absent, comme un objet qui n'existe pas.
      expect(await tx.select().from(t.classes).where(eq(t.classes.id, m.classeB))).toEqual([]);
      expect(await tx.select().from(t.students).where(eq(t.students.id, m.ben))).toEqual([]);
      expect(await tx.select().from(t.assignments).where(eq(t.assignments.classId, m.classeB))).toEqual([]);
    });
    await avecAdulte(prof(m.bruno), async (tx) => {
      expect(await tx.select().from(t.assignments)).toEqual([]);
      expect(await tx.select().from(t.classCodes)).toEqual([]);
      expect((await tx.update(t.classes).set({ name: "Pris" }).where(eq(t.classes.id, m.classeA)).returning()).length).toBe(0);
    });
  });

  it("ne voit jamais une partie, un temps ou un progrès de la maison", async () => {
    await avecAdulte(prof(m.anne), async (tx) => {
      expect(ids(await tx.select({ id: t.attempts.id }).from(t.attempts))).toEqual([m.partieClasse]);
      expect(await tx.select().from(t.attempts).where(eq(t.attempts.id, m.partieMaison))).toEqual([]);
      expect(await tx.select().from(t.attemptEvents).where(eq(t.attemptEvents.attemptId, m.partieMaison))).toEqual([]);
      expect((await tx.select().from(t.playTime)).map((x) => x.minutes)).toEqual([20]);
      expect((await tx.select().from(t.skillProgress)).map((x) => x.percent)).toEqual([46]);
      expect(await tx.select().from(t.weeklyReports)).toEqual([]);
    });
  });

  it("ne voit pas les progrès d'un élève dont le parent refuse le partage", async () => {
    await avecAdulte(prof(m.anne), async (tx) => {
      expect(await tx.select().from(t.attempts).where(eq(t.attempts.studentId, m.cleo))).toEqual([]);
      expect((await tx.select().from(t.students).where(eq(t.students.id, m.cleo))).length).toBe(1);
    });
  });

  it("qui est aussi parent ne mélange pas ses deux espaces", async () => {
    expect(ids(await avecAdulte(prof(m.anne), (tx) => tx.select({ id: t.students.id }).from(t.students)))).not.toContain(m.zoe);
    expect(ids(await avecAdulte(parent(m.anne), (tx) => tx.select({ id: t.students.id }).from(t.students)))).toEqual([m.zoe]);
  });

  it("ne peut pas inscrire l'élève d'un autre dans sa classe", async () => {
    expect(await code(avecAdulte(prof(m.anne), (tx) => tx.insert(t.enrollments).values({ classId: m.classeA, studentId: m.ben })))).toBe(REFUS);
  });

  it("ne peut pas se déclarer parent d'un de ses élèves", async () => {
    expect(await code(avecAdulte(parent(m.anne), (tx) => tx.insert(t.guardianships).values({ userId: m.anne, studentId: m.cleo })))).toBe(REFUS);
    expect(await code(avecAdulte(prof(m.anne), (tx) => tx.update(t.students).set({ origin: "famille" }).where(eq(t.students.id, m.cleo))))).toBe(REFUS);
  });

  it("crée une classe et y ajoute un élève", async () => {
    const classe = uuidV7();
    const eleve = uuidV7();
    await avecAdulte(prof(m.anne), async (tx) => {
      await tx.insert(t.classes).values({ id: classe, name: "Soutien", kind: "soutien", schoolYear: "2026-2027", createdBy: m.anne, schoolId: m.ecole });
      await tx.insert(t.classTeachers).values({ classId: classe, userId: m.anne });
      await tx.insert(t.students).values({ id: eleve, firstName: "Lia", grade: 4, origin: "classe", createdBy: m.anne });
      await tx.insert(t.enrollments).values({ classId: classe, studentId: eleve });
      expect((await tx.select().from(t.students).where(eq(t.students.id, eleve))).length).toBe(1);
    });
    expect(await avecAdulte(prof(m.bruno), (tx) => tx.select().from(t.students).where(eq(t.students.id, eleve)))).toEqual([]);
    // Ce monde sert aux autres tests : on range.
    await p.db.delete(t.classes).where(eq(t.classes.id, classe));
    await p.db.delete(t.students).where(eq(t.students.id, eleve));
  });

  it("perd tout accès dès que son compte est suspendu, et ne se rétablit pas", async () => {
    await p.db.update(t.users).set({ status: "suspendu" }).where(eq(t.users.id, m.bruno));
    await avecAdulte(prof(m.bruno), async (tx) => {
      expect(await tx.select().from(t.classes)).toEqual([]);
      expect(await tx.select().from(t.students)).toEqual([]);
    });
    expect(await code(avecAdulte(prof(m.bruno), (tx) => tx.update(t.users).set({ status: "actif" }).where(eq(t.users.id, m.bruno))))).toBe(REFUS);
    await p.db.update(t.users).set({ status: "actif" }).where(eq(t.users.id, m.bruno));
  });
});

describe("parent", () => {
  it("ne voit que ses enfants, à la maison comme en classe", async () => {
    await avecAdulte(parent(m.parentAna), async (tx) => {
      expect(ids(await tx.select({ id: t.students.id }).from(t.students))).toEqual([m.ana]);
      expect(ids(await tx.select({ id: t.attempts.id }).from(t.attempts))).toEqual([m.partieClasse, m.partieMaison].sort());
      expect(await tx.select().from(t.students).where(eq(t.students.id, m.ben))).toEqual([]);
      expect(await tx.select().from(t.consents).where(eq(t.consents.studentId, m.ben))).toEqual([]);
      // Il voit le nom de l'enseignante de son enfant, jamais son courriel, et rien d'un autre parent.
      expect(ids(await tx.select({ id: t.users.id }).from(t.users))).toEqual([m.parentAna]);
      const proches = await tx.execute<{ id: string }>(sql`select id from app.adultes_proches()`);
      expect(ids(proches.rows)).toEqual([m.anne, m.parentAna].sort());
    });
  });

  it("ne signe pas pour l'enfant d'un autre", async () => {
    const [v] = await p.db.select().from(t.consentVersions).limit(1);
    const ligne = (studentId: string, signerUserId: string) => ({ studentId, signerUserId, versionId: v!.id, scope: "tournois" as const, granted: true, signerName: "Parent" });
    expect(await code(avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.consents).values(ligne(m.ben, m.parentAna))))).toBe(REFUS);
    expect(await code(avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.consents).values(ligne(m.ana, m.parentBen))))).toBe(REFUS);
    expect(await code(avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.consents).values(ligne(m.ana, m.parentAna))))).toBe("accepté");
  });

  it("ajoute son propre enfant", async () => {
    const eleve = uuidV7();
    await avecAdulte(parent(m.parentBen), async (tx) => {
      await tx.insert(t.students).values({ id: eleve, firstName: "Isa", grade: 3, origin: "famille", createdBy: m.parentBen });
      await tx.insert(t.guardianships).values({ userId: m.parentBen, studentId: eleve });
      expect((await tx.select().from(t.students).where(eq(t.students.id, eleve))).length).toBe(1);
    });
    await p.db.delete(t.students).where(eq(t.students.id, eleve));
  });
});

describe("élève", () => {
  it("ne voit que lui, et aucun courriel, message ni paiement", async () => {
    await avecEleve(m.ana, async (tx) => {
      expect(ids(await tx.select({ id: t.students.id }).from(t.students))).toEqual([m.ana]);
      expect(await tx.select().from(t.users)).toEqual([]);
      expect((await tx.execute(sql`select * from app.adultes_proches()`)).rows).toEqual([]);
      expect((await tx.execute(sql`select nom, eleves from app.classes_de_l_eleve()`)).rows).toEqual([{ nom: "4e A", eleves: "2" }]);
      expect(await tx.select().from(t.threads)).toEqual([]);
      expect(await tx.select().from(t.messages)).toEqual([]);
      expect(await tx.select().from(t.invoices)).toEqual([]);
      expect(await tx.select().from(t.consents)).toEqual([]);
      expect(await tx.select().from(t.teacherNotes)).toEqual([]);
      expect((await tx.select().from(t.assignments)).map((x) => x.id)).toEqual([m.defi]);
    });
    expect(await avecEleve(m.ben, (tx) => tx.select().from(t.assignments))).toEqual([]);
  });

  it("n'écrit ni briques, ni partie pour un autre", async () => {
    expect(await code(avecEleve(m.ana, (tx) => tx.insert(t.brickLedger).values({ studentId: m.ana, delta: 1000, reason: "depart" })))).toBe(REFUS);
    expect(await code(avecEleve(m.ana, (tx) => tx.insert(t.attempts).values({ studentId: m.ben, gameId: m.jeu, gameVersionId: m.version, context: "maison", maxPoints: 10, itemCount: 1 })))).toBe(REFUS);
  });
});

describe("exports", () => {
  const ligne = (userId: string, plus: Partial<typeof t.exports_.$inferInsert>) => ({ userId, kind: "bilan" as const, format: "pdf" as const, fileName: "f.pdf", ...plus });
  const essai = (id: string, plus: Partial<typeof t.exports_.$inferInsert>) => avecAdulte(prof(id), (tx) => tx.insert(t.exports_).values(ligne(id, plus)).returning({ id: t.exports_.id }));

  it("ne visent que ce que la personne peut lire", async () => {
    const lecon = uuidV7();
    await p.db.insert(t.lessons).values({ id: lecon, ownerId: m.anne, classId: m.classeA, title: "L'eau", subject: "sciences" });
    for (const plus of [{ studentId: m.ana }, { assignmentId: m.defi, kind: "resultats" as const }, { lessonId: lecon, kind: "cartes_memoire" as const }, { gameId: m.jeu, kind: "fiche" as const }, { studentId: m.cleo, kind: "diplomes" as const }]) expect(await essai(m.anne, plus)).toHaveLength(1);
    // Le collègue de la même école, puis un partage refusé.
    for (const plus of [{ studentId: m.ana }, { assignmentId: m.defi }, { lessonId: lecon }]) expect(await code(essai(m.bruno, plus))).toBe(REFUS);
    expect(await code(essai(m.anne, { studentId: m.cleo }))).toBe(REFUS);
    // Un parent : son enfant, jamais le défi de toute la classe.
    const demande = (plus: object) => avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.exports_).values(ligne(m.parentAna, plus)));
    await demande({ studentId: m.ana });
    expect(await code(demande({ studentId: m.ben }))).toBe(REFUS);
    expect(await code(demande({ assignmentId: m.defi }))).toBe(REFUS);
  });
  it("ne changent pas d'objet, et disparaissent quand l'élève n'est plus suivi", async () => {
    const [e] = await essai(m.bruno, { studentId: m.ben });
    const lire = () => avecAdulte(prof(m.bruno), (tx) => tx.select({ id: t.exports_.id }).from(t.exports_).where(eq(t.exports_.id, e!.id)));
    expect(await lire()).toHaveLength(1);
    expect(await code(avecAdulte(prof(m.bruno), (tx) => tx.update(t.exports_).set({ studentId: m.ana }).where(eq(t.exports_.id, e!.id))))).toBe(REFUS);
    const place = and(eq(t.enrollments.studentId, m.ben), eq(t.enrollments.classId, m.classeB));
    await p.db.update(t.enrollments).set({ leftAt: new Date() }).where(place);
    expect(await lire()).toHaveLength(0);
    await p.db.update(t.enrollments).set({ leftAt: null }).where(place);
  });
});

describe("note privée", () => {
  it("n'est visible que de son auteur", async () => {
    await avecAdulte(prof(m.anne), (tx) => tx.insert(t.teacherNotes).values({ authorId: m.anne, studentId: m.ana, body: "Près du tableau." }));
    // Un collègue de la même classe ne la voit pas non plus.
    await p.db.insert(t.classTeachers).values({ classId: m.classeA, userId: m.bruno });
    const lire = (tx: Parameters<Parameters<typeof avecEleve>[1]>[0]) => tx.select().from(t.teacherNotes);
    expect((await avecAdulte(prof(m.anne), lire)).length).toBe(1);
    expect(await avecAdulte(prof(m.bruno), lire)).toEqual([]);
    expect(await avecAdulte(parent(m.parentAna), lire)).toEqual([]);
    expect(await avecAdulte(ecole(m.direction), lire)).toEqual([]);
    expect(await avecEleve(m.ana, lire)).toEqual([]);
    expect(await avecDossier({ userId: m.admin, eleveId: m.ana, motif: "Demande du parent" }, lire)).toEqual([]);
    expect(await avecSysteme("test de la note", lire)).toEqual([]);
    await p.db.delete(t.classTeachers).where(eq(t.classTeachers.userId, m.bruno));
    await p.db.insert(t.classTeachers).values({ classId: m.classeB, userId: m.bruno });
  });
});

describe("école", () => {
  it("n'a que des comptes, jamais une ligne d'élève", async () => {
    await avecAdulte(ecole(m.direction), async (tx) => {
      expect(await tx.select().from(t.students)).toEqual([]);
      expect(await tx.select().from(t.enrollments)).toEqual([]);
      expect(await tx.select().from(t.attempts)).toEqual([]);
      expect(await tx.select().from(t.skillProgress)).toEqual([]);
      expect(await tx.select().from(t.consents)).toEqual([]);
      const r = await tx.execute<{ eleves: string; accords_recus: string; enseignants: string }>(sql`select * from app.ecole_synthese(${m.ecole}::uuid, current_date)`);
      expect(r.rows[0]).toMatchObject({ eleves: "3", enseignants: "2" });
    });
  });

  it("ne voit pas les comptes d'une autre école", async () => {
    await avecAdulte(ecole(m.autreDirection), async (tx) => {
      expect((await tx.execute(sql`select * from app.ecole_synthese(${m.ecole}::uuid, current_date)`)).rows).toEqual([]);
      expect((await tx.execute(sql`select * from app.ecole_classes(${m.ecole}::uuid)`)).rows).toEqual([]);
      expect(await tx.select().from(t.classes)).toEqual([]);
    });
    // Une enseignante de l'école n'a pas la vue de direction.
    expect((await avecAdulte(ecole(m.anne), (tx) => tx.execute(sql`select * from app.ecole_synthese(${m.ecole}::uuid, current_date)`))).rows).toEqual([]);
  });

  it("ne montre pas un niveau de moins de 10 élèves", async () => {
    expect((await avecAdulte(ecole(m.direction), (tx) => tx.execute(sql`select * from app.ecole_rapport(${m.ecole}::uuid)`))).rows).toEqual([]);
  });
});

describe("équipe Architect", () => {
  it("ne voit aucun élève sans dossier ouvert", async () => {
    expect(await avecEquipe({ userId: m.admin }, (tx) => tx.select().from(t.students))).toEqual([]);
  });

  it("voit un seul élève avec un motif, et l'accès est au journal", async () => {
    const vus = await avecDossier({ userId: m.support, eleveId: m.ana, motif: "Carte perdue" }, (tx) => tx.select({ id: t.students.id }).from(t.students));
    expect(ids(vus)).toEqual([m.ana]);
    const trace = await p.db.select().from(t.auditLog).where(eq(t.auditLog.actorId, m.support));
    expect(trace.map((x) => [x.action, x.reason, x.targetId])).toEqual([["dossier_eleve_consulte", "Carte perdue", m.ana]]);
  });

  it("refuse un motif vide, et un rôle qui n'y a pas droit", async () => {
    await expect(avecDossier({ userId: m.support, eleveId: m.ana, motif: "  " }, (tx) => tx.select().from(t.students))).rejects.toThrow();
    for (const userId of [m.finance, m.relecture, m.anne]) expect(await avecDossier({ userId, eleveId: m.ana, motif: "Essai" }, (tx) => tx.select().from(t.students))).toEqual([]);
  });

  it("ne donne pas de rôle à soi-même", async () => {
    expect(await code(avecEquipe({ userId: m.admin }, (tx) => tx.insert(t.staffRoles).values({ userId: m.admin, role: "finance", grantedBy: m.admin })))).toBe(REFUS);
    expect(await code(avecEquipe({ userId: m.support }, (tx) => tx.insert(t.staffRoles).values({ userId: m.bruno, role: "finance", grantedBy: m.support })))).toBe(REFUS);
  });
});

describe("messages", () => {
  it("restent entre l'enseignant et le parent, sauf signalement", async () => {
    const fil = uuidV7();
    await avecAdulte(parent(m.parentAna), async (tx) => {
      await tx.insert(t.threads).values({ id: fil, classId: m.classeA, teacherId: m.anne, parentId: m.parentAna, studentId: m.ana });
      await tx.insert(t.messages).values({ threadId: fil, senderId: m.parentAna, body: "Bonjour" });
    });
    const lire = (tx: Parameters<Parameters<typeof avecEleve>[1]>[0]) => tx.select({ corps: t.messages.body }).from(t.messages);
    expect(await avecAdulte(prof(m.anne), lire)).toEqual([{ corps: "Bonjour" }]);
    expect(await avecAdulte(prof(m.bruno), lire)).toEqual([]);
    expect(await avecAdulte(parent(m.parentBen), lire)).toEqual([]);
    expect(await avecAdulte(ecole(m.direction), lire)).toEqual([]);
    // Un autre fichier de tests peut signaler son propre fil dans la même base : on ne regarde que celui-ci.
    const lireCeFil = (tx: Parameters<typeof lire>[0]) => tx.select({ corps: t.messages.body }).from(t.messages).where(eq(t.messages.threadId, fil));
    expect(await avecEquipe({ userId: m.support }, lireCeFil)).toEqual([]);
    expect(await code(avecAdulte(parent(m.parentBen), (tx) => tx.insert(t.messages).values({ threadId: fil, senderId: m.parentBen, body: "Intrus" })))).toBe(REFUS);
    // On ne réécrit pas un message reçu.
    expect(await code(avecAdulte(prof(m.anne), (tx) => tx.update(t.messages).set({ body: "Changé" }).where(eq(t.messages.threadId, fil))))).toBe(REFUS);
    await avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.reports).values({ targetKind: "fil", targetId: fil, reason: "Ton déplacé", reportedBy: m.parentAna }));
    expect(await avecEquipe({ userId: m.support }, lireCeFil)).toEqual([{ corps: "Bonjour" }]);
  });

  it("n'ouvrent pas de fil avec le parent d'un autre élève", async () => {
    expect(await code(avecAdulte(prof(m.anne), (tx) => tx.insert(t.threads).values({ classId: m.classeA, teacherId: m.anne, parentId: m.parentBen, studentId: m.ana })))).toBe(REFUS);
  });
});

describe("paiement", () => {
  it("se lit par son titulaire et la finance seulement", async () => {
    const client = uuidV7();
    await p.db.insert(t.billingCustomers).values({ id: client, userId: m.parentAna, billingEmail: m.courriel("a"), province: "QC" });
    const facture = uuidV7();
    await p.db.insert(t.invoices).values({ id: facture, number: `T-${m.marque}`, customerId: client, description: "Famille", subtotalCents: 699, gstCents: 35, qstCents: 70, totalCents: 804, province: "QC", status: "payee", paidAt: new Date() });
    const lire = (tx: Parameters<Parameters<typeof avecEleve>[1]>[0]) => tx.select({ id: t.invoices.id }).from(t.invoices).where(eq(t.invoices.id, facture));
    expect(ids(await avecAdulte(parent(m.parentAna), lire))).toEqual([facture]);
    expect(await avecAdulte(parent(m.parentBen), lire)).toEqual([]);
    expect(await avecAdulte(prof(m.anne), lire)).toEqual([]);
    expect(await avecEleve(m.ana, lire)).toEqual([]);
    expect(ids(await avecEquipe({ userId: m.finance }, lire))).toEqual([facture]);
    expect(await avecEquipe({ userId: m.relecture }, lire)).toEqual([]);
    // Demander un remboursement, oui ; se le donner, non ; deux fois, non.
    const demande = { invoiceId: facture, amountCents: 804, reason: "change_avis" as const, requestedBy: m.parentAna };
    expect(await code(avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.refunds).values({ ...demande, status: "rembourse" })))).toBe(REFUS);
    expect(await code(avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.refunds).values({ ...demande, amountCents: 805 })))).toBe(REFUS);
    expect(await code(avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.refunds).values(demande)))).toBe("accepté");
    expect(await code(avecAdulte(parent(m.parentAna), (tx) => tx.insert(t.refunds).values(demande)))).toBe("23505");
    expect(await avecAdulte(parent(m.parentAna), (tx) => tx.update(t.invoices).set({ status: "remboursee" }).where(eq(t.invoices.id, facture)).returning())).toEqual([]);
  });
});

describe("journaux et accords", () => {
  it("s'ajoutent, sans jamais changer ni disparaître", async () => {
    await avecSysteme("test du journal", async (tx) => {
      await tx.insert(t.auditLog).values({ actorKind: "systeme", action: "essai" });
      await tx.insert(t.authEvents).values({ space: "public", outcome: "echec", reason: "code_faux", userId: m.anne });
    });
    for (const table of [t.auditLog, t.authEvents, t.consents]) {
      for (const qui of [(f: Parameters<typeof avecSysteme>[1]) => avecSysteme("test du journal", f), (f: Parameters<typeof avecSysteme>[1]) => avecEquipe({ userId: m.admin }, f)]) {
        expect(await code(qui((tx) => tx.delete(table)))).toBe(REFUS);
        expect(await code(qui((tx) => tx.update(table).set({ id: uuidV7() })))).toBe(REFUS);
      }
    }
    // Même le rôle de migration est arrêté par la base.
    expect(await code(p.db.update(t.consents).set({ granted: true }))).toBe(REFUS);
    expect(await code(p.db.delete(t.auditLog))).toBe(REFUS);
  });

  it("n'acceptent pas une entrée au nom d'un autre", async () => {
    expect(await code(avecAdulte(prof(m.anne), (tx) => tx.insert(t.auditLog).values({ actorKind: "adulte", actorId: m.bruno, action: "essai" })))).toBe(REFUS);
  });

  it("montrent à chacun ses propres connexions seulement", async () => {
    const vus = await avecAdulte(prof(m.anne), (tx) => tx.select({ u: t.authEvents.userId }).from(t.authEvents));
    expect(vus.length).toBeGreaterThan(0);
    expect(vus.every((x) => x.u === m.anne)).toBe(true);
  });

  it("purgent après 90 jours, par la tâche planifiée seulement", async () => {
    const vieux = uuidV7();
    await p.db.insert(t.authEvents).values({ id: vieux, space: "public", outcome: "echec", reason: "code_faux", createdAt: new Date(Date.now() - 91 * 86_400_000) });
    expect(await code(avecEquipe({ userId: m.admin }, (tx) => tx.execute(sql`select * from app.purger_journaux()`)))).toBe(REFUS);
    await avecSysteme("purge", (tx) => tx.execute(sql`select * from app.purger_journaux()`));
    expect(await p.db.select().from(t.authEvents).where(eq(t.authEvents.id, vieux))).toEqual([]);
    expect((await p.db.select().from(t.authEvents).where(eq(t.authEvents.userId, m.anne))).length).toBeGreaterThan(0);
  });
});

describe("rôle architect_auth", () => {
  it("tient les tables de Better Auth, sans voir un élève", async () => {
    const auth = baseAuth();
    const [s] = await auth.insert(t.sessions).values({ token: uuidV7(), userId: m.anne, expiresAt: new Date(Date.now() + 1000), deviceLabel: "Chrome" }).returning();
    expect(await code(auth.select().from(t.students))).toBe(REFUS);
    expect(await code(auth.select().from(t.auditLog))).toBe(REFUS);
    // L'application voit l'appareil, jamais le jeton.
    const vue = await avecAdulte(prof(m.anne), (tx) => tx.select({ id: t.sessions.id, appareil: t.sessions.deviceLabel }).from(t.sessions));
    expect(vue).toEqual([{ id: s!.id, appareil: "Chrome" }]);
    expect(await code(avecAdulte(prof(m.anne), (tx) => tx.select({ jeton: t.sessions.token }).from(t.sessions)))).toBe(REFUS);
    expect(await avecAdulte(prof(m.bruno), (tx) => tx.delete(t.sessions).where(eq(t.sessions.id, s!.id)).returning({ id: t.sessions.id }))).toEqual([]);
    expect((await avecAdulte(prof(m.anne), (tx) => tx.delete(t.sessions).where(eq(t.sessions.id, s!.id)).returning({ id: t.sessions.id }))).length).toBe(1);
  });
});

describe("tâches du serveur", () => {
  it("n'effacent un élève que s'il est demandé", async () => {
    const eleve = uuidV7();
    await p.db.insert(t.students).values({ id: eleve, firstName: "Tom", grade: 1, origin: "famille" });
    const effacer = () => avecSysteme("effacement", async (tx) => (await tx.execute<{ ok: boolean }>(sql`select app.effacer_eleve(${eleve}::uuid) as ok`)).rows[0]!.ok);
    expect(await effacer()).toBe(false);
    await p.db.update(t.students).set({ eraseBy: new Date() }).where(eq(t.students.id, eleve));
    expect(await effacer()).toBe(true);
    expect(await p.db.select().from(t.students).where(inArray(t.students.id, [eleve]))).toEqual([]);
  });

  it("refusent un défi, une bourse ou une annonce qui casse une règle", async () => {
    const moment = { startsAt: new Date(), endsAt: new Date(Date.now() + 1000) };
    expect(await code(avecSysteme("essai", (tx) => tx.insert(t.tournaments).values({ name: "Bourse", gameId: m.jeu, reward: "bourse", ...moment })))).toBe(REGLE);
    expect(await code(avecSysteme("essai", (tx) => tx.insert(t.announcements).values({ message: "Offre", audiences: ["eleves"], commercial: true, ...moment })))).toBe(REGLE);
  });
});
