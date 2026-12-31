import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import * as t from "../schema";
import { MODELES, REGLAGES } from "../socle";
import { ajouter, demoId, hasard, le, stripeDemo, type BaseDemo } from "./outils";
import { c, e, ec, u, type EleveDemo } from "./personnes";

export async function semerService(db: BaseDemo, eleves: EleveDemo[]) {
  // --- Messages
  const fil = (n: string) => demoId(`fil:${n}`);
  await ajouter(db, t.threads, [
    { id: fil("nadia"), classId: c("4e A"), teacherId: u("melanie.gagnon"), parentId: u("nadia"), studentId: e("naomi"), createdAt: le("2026-12-28", "18:40") },
    { id: fil("paul"), classId: c("4e A"), teacherId: u("melanie.gagnon"), parentId: u("paul.bouchard"), studentId: e("liam"), createdAt: le("2026-12-10") },
    { id: fil("classe"), kind: "classe" as const, classId: c("4e A"), teacherId: u("melanie.gagnon"), createdAt: le("2026-09-01") },
  ]);
  await ajouter(db, t.messages, [
    { id: demoId("message:1"), threadId: fil("nadia"), senderId: u("nadia"), body: "Bonjour, Naomi a du mal avec les fractions à la maison. Avez-vous une idée ?", createdAt: le("2026-12-28", "18:40") },
    { id: demoId("message:2"), threadId: fil("nadia"), senderId: u("melanie.gagnon"), body: "Bonjour ! Coupez une pizza en huit et demandez-lui trois huitièmes. Je lui ai aussi donné un jeu.", createdAt: le("2026-12-29", "08:05") },
  ]);
  await ajouter(db, t.announcements, [{ id: demoId("annonce:entretien"), message: "Le 2 janvier, de 2 h à 4 h, Architect fait une pause d'entretien.", audiences: ["enseignants", "parents", "ecoles"], status: "programmee", startsAt: le("2026-12-30", "00:00"), endsAt: le("2027-01-02", "04:00"), createdBy: u("camille.tremblay"), createdAt: le("2026-12-29") }]);

  // --- Support : 5 demandes ouvertes
  const demandes: [string, string | null, string, string, "enseignant" | "parent" | "direction", string, Partial<typeof t.supportTickets.$inferInsert>][] = [
    ["paiement", "julie.b", "Julie Bergeron", "Mon paiement est refusé", "parent", "Bonjour, ma carte est bonne, mais le paiement ne passe pas.", { priority: "urgente", internalNote: "Carte refusée par la banque le 27 décembre. Aucun montant débité.", createdAt: le("2026-12-29", "09:12") }],
    ["carte", "marc.tremblay", "Marc Tremblay", "Un élève a perdu sa carte", "enseignant", "Comment réimprimer une seule carte ?", { createdAt: le("2026-12-29", "08:30") }],
    ["export", "sophie.roy.fleuve", "Sophie Roy", "Export Word sans images", "enseignant", "Les images manquent dans mon fichier Word.", { status: "en_cours", assignedTo: u("olivier.morin"), createdAt: le("2026-12-28", "16:00") }],
    ["demo", null, "Lucie Tran", "Une démonstration pour mon école", "direction", "Pouvez-vous nous montrer la vue de direction ?", { source: "contact", createdAt: le("2026-12-28", "11:00") }],
    ["programme", null, "Omar Diallo", "Le programme de l'Ontario", "enseignant", "Le programme de l'Ontario est-il couvert ?", { source: "contact", createdAt: le("2026-12-27", "11:00") }],
  ];
  await ajouter(db, t.supportTickets, demandes.map(([cle, qui, contactName, subject, contactRole, , plus]) => ({ id: demoId(`demande-aide:${cle}`), userId: qui ? u(qui) : null, contactName, contactEmail: `${qui ?? `visiteur-${cle}`}@exemple.ca`, contactRole, subject, source: "compte" as const, ...plus })));
  await ajouter(db, t.supportMessages, demandes.map(([cle, qui, , , , body, plus]) => ({ id: demoId(`demande-aide-texte:${cle}`), ticketId: demoId(`demande-aide:${cle}`), authorId: qui ? u(qui) : null, body, createdAt: plus.createdAt })));

  // --- Paiement. Montants en cents.
  const cl = (n: string) => demoId(`client:${n}`);
  const ab = (n: string) => demoId(`abonnement:${n}`);
  const li = (n: string) => demoId(`licence:${n}`);
  const fa = (n: string) => demoId(`facture:${n}`);
  const carte = { paymentMethod: "carte" as const, cardBrand: "visa", cardLast4: "4242", cardExpMonth: 12, cardExpYear: 2029 };
  await ajouter(db, t.billingCustomers, [
    { id: cl("nadia"), userId: u("nadia"), billingEmail: "nadia@exemple.ca", province: "QC" as const, postalCode: "H2X 1Y4", stripeCustomerId: stripeDemo("cus", "nadia"), ...carte },
    { id: cl("melanie"), userId: u("melanie.gagnon"), billingEmail: "melanie.gagnon@exemple.ca", province: "QC" as const, stripeCustomerId: stripeDemo("cus", "melanie"), ...carte },
    { id: cl("julie"), userId: u("julie.b"), billingEmail: "julie.b@exemple.ca", province: "QC" as const, ...carte, cardLast4: "0002" },
    { id: cl("marcandre"), userId: u("marcandre.cote"), billingEmail: "marcandre.cote@exemple.ca", province: "ON" as const, ...carte },
    { id: cl("sophie"), userId: u("sophie.roy.fleuve"), billingEmail: "sophie.roy.fleuve@exemple.ca", province: "QC" as const, paymentMethod: "debit" as const },
    { id: cl("erables"), schoolId: ec("erables"), billingEmail: "direction@exemple.ca", province: "QC" as const, paymentMethod: "facture" as const },
    { id: cl("baie"), schoolId: ec("baie"), billingEmail: "baie@exemple.ca", province: "NB" as const, paymentMethod: "facture" as const },
  ]);
  const mois = { interval: "mois" as const, currentPeriodStart: le("2026-12-29", "20:30"), currentPeriodEnd: le("2027-01-29", "20:30") };
  await ajouter(db, t.subscriptions, [
    { id: ab("nadia"), customerId: cl("nadia"), plan: "famille" as const, priceCents: 699, stripeSubscriptionId: stripeDemo("sub", "nadia"), status: "actif" as const, ...mois },
    { id: ab("melanie"), customerId: cl("melanie"), plan: "pro" as const, priceCents: 899, stripeSubscriptionId: stripeDemo("sub", "melanie"), status: "actif" as const, ...mois },
    { id: ab("julie"), customerId: cl("julie"), plan: "famille" as const, priceCents: 699, status: "echec" as const, interval: "mois" as const, currentPeriodStart: le("2026-12-27"), currentPeriodEnd: le("2027-01-27"), graceUntil: le("2027-01-10"), nextRetryAt: le("2027-01-01") },
    { id: ab("marcandre"), customerId: cl("marcandre"), plan: "famille" as const, priceCents: 699, status: "actif" as const, ...mois },
    { id: ab("sophie"), customerId: cl("sophie"), plan: "pro" as const, priceCents: 899, status: "incomplet" as const, interval: "mois" as const },
  ]);
  const licence = (cle: string, ecole: string, seats: number, startsOn: string, endsOn: string, status: "active" | "a_payer" = "active") => ({ id: li(cle), schoolId: ec(ecole), seats, pricePerSeatCents: 500, startsOn, endsOn, status });
  await ajouter(db, t.licences, [
    licence("erables", "erables", 340, "2026-01-16", "2027-01-15"),
    licence("erables-2027", "erables", 340, "2027-01-16", "2028-01-15", "a_payer"),
    licence("fleuve", "fleuve", 512, "2026-01-21", "2027-01-20"),
    licence("boise", "boise", 275, "2026-01-29", "2027-01-28"),
    licence("baie", "baie", 198, "2026-09-02", "2027-09-01"),
  ]);
  const qc = { province: "QC" as const };
  const ecole = { description: "Licence école, 340 élèves à 5 $", subtotalCents: 170_000, gstCents: 8_500, qstCents: 16_958, totalCents: 195_458, ...qc, customerId: cl("erables") };
  const famille = { description: "Abonnement Famille", subtotalCents: 699, periodStart: "2026-12-29", periodEnd: "2027-01-28" };
  const pro = { description: "Abonnement Enseignant Pro", subtotalCents: 899, gstCents: 45, qstCents: 90, totalCents: 1034, ...qc, periodStart: "2026-12-29", periodEnd: "2027-01-28" };
  const paye = { status: "payee" as const, method: "carte" as const, cardLast4: "4242", issuedAt: le("2026-12-29", "20:30"), paidAt: le("2026-12-29", "20:31") };
  await ajouter(db, t.invoices, [
    { id: fa("nadia"), number: "ARC-2026-01482", customerId: cl("nadia"), subscriptionId: ab("nadia"), ...famille, gstCents: 35, qstCents: 70, totalCents: 804, stripeInvoiceId: stripeDemo("in", "nadia"), ...qc, ...paye },
    { id: fa("melanie"), number: "ARC-2026-01481", customerId: cl("melanie"), subscriptionId: ab("melanie"), stripeInvoiceId: stripeDemo("in", "melanie"), ...pro, ...paye },
    { id: fa("marcandre"), number: "ARC-2026-01480", customerId: cl("marcandre"), subscriptionId: ab("marcandre"), ...famille, hstCents: 91, totalCents: 790, province: "ON" as const, ...paye },
    { id: fa("julie"), number: "ARC-2026-01455", customerId: cl("julie"), subscriptionId: ab("julie"), ...famille, periodStart: "2026-12-27", periodEnd: "2027-01-26", gstCents: 35, qstCents: 70, totalCents: 804, ...qc, status: "echec" as const, method: "carte" as const, cardLast4: "0002", issuedAt: le("2026-12-27", "10:00") },
    { id: fa("sophie"), number: "ARC-2026-01479", customerId: cl("sophie"), subscriptionId: ab("sophie"), ...pro, status: "en_attente" as const, method: "debit" as const, issuedAt: le("2026-12-29", "19:00") },
    { id: fa("erables-2026"), number: "ARC-E-0112", licenceId: li("erables"), ...ecole, periodStart: "2026-01-16", periodEnd: "2027-01-15", status: "payee" as const, method: "virement" as const, issuedAt: le("2026-01-15"), dueAt: le("2026-02-14"), paidAt: le("2026-01-15", "15:00") },
    { id: fa("erables-2027"), number: "ARC-E-0148", licenceId: li("erables-2027"), ...ecole, periodStart: "2027-01-16", periodEnd: "2028-01-15", status: "ouverte" as const, issuedAt: le("2026-12-29"), dueAt: le("2027-01-28") },
    { id: fa("baie"), number: "ARC-E-0139", licenceId: li("baie"), customerId: cl("baie"), description: "Licence école, 198 élèves à 5 $", subtotalCents: 99_000, hstCents: 14_850, totalCents: 113_850, province: "NB" as const, periodStart: "2026-09-02", periodEnd: "2027-09-01", status: "payee" as const, method: "virement" as const, issuedAt: le("2026-08-24"), dueAt: le("2026-09-23"), paidAt: le("2026-09-10") },
  ]);
  await ajouter(db, t.stripeEvents, ([["1", "customer.subscription.created", "Abonnement créé", "20:30"], ["2", "payment_intent.succeeded", "Reçu envoyé", "20:31"], ["3", "invoice.paid", "Accès ouvert", "20:31"]] as const).map(([n, type, effect, heure]) => ({ id: `evt_demo_${n}`, type, effect, invoiceId: fa("nadia"), status: "traite" as const, receivedAt: new Date(le("2026-12-29", heure).getTime() + Number(n) * 1000), processedAt: le("2026-12-29", heure) })));
  await ajouter(db, t.quotes, [{ id: demoId("soumission:erables"), schoolName: "École des Érables", schoolId: ec("erables"), ...qc, contactName: "Karim Haddad", contactEmail: "direction@exemple.ca", seats: 340, subtotalCents: 170_000, taxCents: 25_458, totalCents: 195_458, wantsDemo: true, validUntil: le("2027-02-27"), createdAt: le("2026-12-29", "10:00") }]);

  // --- Import de l'école : 340 lignes, 4 à corriger
  const imp = demoId("import:2027");
  await ajouter(db, t.imports, [{ id: imp, schoolId: ec("erables"), createdBy: u("karim.haddad"), fileName: "classes-2027.xlsx", eraseAt: le("2027-01-05"), createdAt: le("2026-12-29", "09:30") }]);
  const problemes: Record<number, Partial<typeof t.importRows.$inferInsert>> = {
    42: { className: "4A", problem: "classe_inconnue" },
    118: { firstName: "Emma", lastInitial: "P.", problem: "doublon", correction: { initiale: "Emma Pe." } },
    203: { firstName: "", problem: "prenom_manquant" },
    277: { teacherName: "M. Inconnu", problem: "enseignant_inconnu" },
  };
  await ajouter(db, t.importRows, eleves.map((x, i) => ({ id: demoId(`import-ligne:${i}`), importId: imp, lineNumber: i + 2, firstName: x.prenom, lastInitial: x.initiale, className: x.classe, ...problemes[i + 2] })));

  // --- Appareils de Mélanie. Jetons au hasard : personne ne peut s'en servir.
  const appareil = (cle: string, deviceLabel: string, updatedAt: Date) => ({ id: demoId(`appareil:${cle}`), userId: u("melanie.gagnon"), token: randomBytes(32).toString("hex"), deviceLabel, region: "Québec", updatedAt, createdAt: updatedAt, expiresAt: le("2027-01-28") });
  await ajouter(db, t.sessions, [appareil("chrome", "Chrome sur Windows", le("2026-12-29", "08:02")), appareil("ipad", "Safari sur iPad", le("2026-12-28", "16:20"))]);

  // --- Connexions des 24 heures avant 23 h : 1 284 réussies, 37 échecs dont 2 blocages et 11 domaines refusés.
  type Essai = typeof t.authEvents.$inferInsert;
  const masque = (l: string, domaine = "exemple.ca") => `${l}•••@${domaine}`;
  const [reseauEcole, reseauAttaque] = [demoId("reseau:198"), demoId("reseau:203")];
  const essai = (n: string, createdAt: Date, plus: Partial<Essai>): Essai => ({ id: demoId(`essai:${n}`), createdAt, space: "enseignant", outcome: "reussi", reason: "reussi", networkHmac: reseauEcole, networkPrefix: "198.51.100.x", country: "CA", region: "QC", city: "Québec", deviceLabel: "Chrome", ...plus });
  const attaque = { networkHmac: reseauAttaque, networkPrefix: "203.0.113.x", city: null, region: null, country: null };
  const refuse = (domaine: string): Partial<Essai> => ({ ...attaque, space: "famille", outcome: "echec", reason: "domaine_refuse", emailMasked: masque("x", domaine), emailDomain: domaine });
  const alea = hasard(7);
  const journee = () => new Date(le("2026-12-28", "23:30").getTime() + Math.floor(alea() * 22.4 * 3_600_000));
  const melanie = { userId: u("melanie.gagnon"), emailMasked: masque("m") };
  await ajouter(db, t.authEvents, [
    essai("1", le("2026-12-29", "22:58"), { emailMasked: masque("m") }),
    essai("2", le("2026-12-29", "22:51"), { ...attaque, space: "famille", outcome: "echec", reason: "jeton_utilise", emailMasked: masque("j"), city: "Lyon", country: "FR" }),
    essai("3", le("2026-12-29", "22:47"), { space: "eleve", outcome: "echec", reason: "image_fausse", subjectLabel: "FORET-28, 3 essais" }),
    essai("4", le("2026-12-29", "22:40"), { space: "admin", outcome: "bloque", reason: "2fa_faux", emailMasked: masque("c"), networkHmac: demoId("reseau:192"), networkPrefix: "192.0.2.x", city: "Montréal" }),
    essai("5", le("2026-12-29", "22:31"), refuse("yopmail.com")),
    // 14 essais sur 9 comptes en 3 minutes, même réseau.
    ...Array.from({ length: 14 }, (_, i) => essai(`rafale${i}`, new Date(le("2026-12-29", "21:10").getTime() + i * 12_000), { ...attaque, outcome: i === 13 ? "bloque" : "echec", reason: i === 13 ? "trop_dessais" : "jeton_expire", emailHmac: demoId(`compte-vise:${i % 9}`), emailMasked: masque("abcdefghi"[i % 9]!) })),
    ...["yopmail.com", "yopmail.com", "yopmail.com", "yopmail.com", "yopmail.com", "mailinator.com", "mailinator.com", "mailinator.com", "mailinator.com", "exemple-jetable.com"].map((x, i) => essai(`jetable${i}`, journee(), refuse(x))),
    // Hier à 23 h 41 : le lien expiré de Mélanie, vu dans CptAppareils.
    essai("melanie-hier", le("2026-12-28", "23:41"), { ...melanie, outcome: "echec", reason: "jeton_expire", deviceLabel: "Firefox", city: "Toronto", region: "ON" }),
    ...Array.from({ length: 8 }, (_, i) => essai(`echec${i}`, journee(), { space: i % 2 ? "eleve" : "famille", outcome: "echec", reason: i % 2 ? "image_fausse" : "jeton_expire", emailMasked: i % 2 ? null : masque("p") })),
    essai("melanie-matin", le("2026-12-29", "08:02"), melanie),
    ...Array.from({ length: 1282 }, (_, i) => essai(`reussi${i}`, journee(), { space: i % 5 ? "eleve" : i % 2 ? "enseignant" : "famille" })),
  ]);
  await ajouter(db, t.securityAlerts, [{ id: demoId("alerte:rafale"), kind: "reseau_plusieurs_comptes", networkHmac: reseauAttaque, networkPrefix: "203.0.113.x", details: { essais: 14, comptes: 9, minutes: 3 }, createdAt: le("2026-12-29", "21:13") }]);
  await ajouter(db, t.emailDomainRules, [
    { domain: "yopmail.com", rule: "refuse" as const, origin: "automatique" as const },
    { domain: "mailinator.com", rule: "refuse" as const, origin: "automatique" as const },
    { domain: "exemple-jetable.com", rule: "refuse" as const, origin: "equipe" as const, addedBy: u("camille.tremblay") },
    { domain: "erables.ca", rule: "autorise" as const, origin: "equipe" as const },
  ]);

  // --- Journal
  const trace = (n: string, qui: string, action: string, reason: string | null, quand: Date, plus: Partial<typeof t.auditLog.$inferInsert> = {}) => ({ id: demoId(`trace:${n}`), createdAt: quand, actorKind: "equipe" as const, actorId: u(qui), action, reason, ...plus });
  const julie = { actorKind: "adulte" as const, targetKind: "compte", targetId: u("julie.b") };
  await ajouter(db, t.auditLog, [
    trace("1", "emilie.nguyen", "jeu_approuve", "Relecture", le("2026-12-27", "16:42")),
    trace("2", "olivier.morin", "dossier_eleve_consulte", "Demande du parent", le("2026-12-27", "15:10"), { targetKind: "eleve", targetId: e("liam") }),
    trace("3", "camille.tremblay", "quota_ia_modifie", "Offre Pro", le("2026-12-27", "11:05"), { before: { quota: 50 }, after: { quota: 60 } }),
    trace("4", "olivier.morin", "compte_supprime", "Demande du parent", le("2026-12-26", "18:30")),
    trace("5", "julie.b", "paiement_refuse", null, le("2026-12-27", "10:00"), julie),
    trace("6", "julie.b", "bilan_ouvert", null, le("2026-12-24", "19:00"), julie),
    trace("7", "julie.b", "temps_de_jeu_modifie", null, le("2026-12-20", "19:00"), julie),
  ]);
  await ajouter(db, t.dataRequests, [
    { id: demoId("donnees:1"), kind: "copie" as const, requestedBy: u("paul.bouchard"), studentId: e("liam"), dueAt: le("2027-01-20"), createdAt: le("2026-12-22") },
    { id: demoId("donnees:2"), kind: "correction" as const, requestedBy: u("marcandre.cote"), studentId: e("enfant-marcandre"), details: "L'initiale est fausse.", dueAt: le("2027-01-25"), createdAt: le("2026-12-27") },
  ]);

  // --- Réglages et état du service
  // Les valeurs viennent du socle. Ici : qui les a réglées et quand, si personne ne l'a fait depuis.
  const regles: [string, string[]][] = [["2026-11-10", Object.keys(REGLAGES)], ["2026-12-01", ["ia.quota_gratuit", "ia.quota_pro"]], ["2026-12-03", ["ia.photos"]]];
  const quand = new Map(regles.flatMap(([jour, cles]) => cles.map((cle) => [cle, jour] as const)));
  for (const [cle, jour] of quand) await db.update(t.platformSettings).set({ updatedBy: u("camille.tremblay"), updatedAt: le(jour) }).where(and(eq(t.platformSettings.key, cle), isNull(t.platformSettings.updatedBy)));
  await ajouter(db, t.serviceChecks, ([
    ["jeux", "Jeux et classes", null, true], ["ia", "Moteur IA", "18 s par jeu", true], ["connexion", "Connexion et courriels", null, true], ["paiements", "Paiements (Stripe)", "4 échecs à vérifier", true], ["exports", "Exports Word et PowerPoint", null, true], ["sauvegarde", "Sauvegarde", "Réussie à 3 h", false],
  ] as const).map(([service, name, detail, estPublic], position) => ({ service, name, detail, public: estPublic, position, status: "en_service" as const, checkedAt: le("2026-12-29", "20:30") })));
  await ajouter(db, t.serviceIncidents, [{ id: demoId("incident:exports"), title: "Exports plus lents", startedAt: le("2026-12-12", "10:00"), resolvedAt: le("2026-12-12", "10:40") }]);

  // --- Chiffres de l'administration, calculés la nuit. Le mois d'avant donne les « +18 % en un mois ».
  const jour = "2026-12-29";
  const mesure = (metric: string, value: number, dimension = "", day = jour) => ({ metric, value, dimension, day });
  const avant = "2026-11-29";
  await ajouter(db, t.metricsDaily, [
    mesure("eleves_actifs_7j", 4820), mesure("eleves_actifs_7j", 4085, "", avant), mesure("enseignants_actifs_7j", 212), mesure("enseignants_actifs_7j", 188, "", avant),
    mesure("ecoles_abonnees", 20), mesure("ecoles_abonnees", 17, "", avant), mesure("revenu_mensuel_cents", 949_000), mesure("revenu_mensuel_cents", 847_300, "", avant),
    mesure("eleves", 6140), mesure("eleves_accord_pourcent", 96), mesure("enseignants", 318), mesure("parents", 2905), mesure("familles_abonnees", 1000), mesure("revenu_familles_cents", 699_000), mesure("revenu_ecoles_cents", 250_000),
    mesure("ecoles_abonnees", 14, "QC"), mesure("classes_ouvertes", 186), mesure("eleves_par_classe", 23), mesure("licences_a_renouveler", 3), mesure("paiements_en_echec", 4),
    mesure("jeux_architect", 640), mesure("jeux_architect_ajoutes_mois", 38), mesure("jeux_enseignants", 1180), mesure("jeux_enseignants_ia_pourcent", 62), mesure("relecture_delai_jours", 1),
    mesure("tournois_participants", 1940), mesure("ia_jeux_mois", 1460), mesure("ia_secondes_par_jeu", 18), mesure("ia_publies_pourcent", 88), mesure("ia_budget_pourcent", 62), mesure("incidents_ouverts_90j", 0),
    ...([["compte_cree", 640], ["classe_creee", 512], ["premier_jeu", 282], ["classe_active_30j", 224], ["abonnement", 61]] as const).map(([k, v]) => mesure("parcours", v, k)),
    ...([["mots", 412, 81, 92], ["quiz", 530, 77, 82], ["paires", 318, 84, 94], ["tri", 264, 79, 88], ["phrase", 190, 68, 86], ["bingo", 106, 72, 87], ["lettres", 148, 83, 93], ["cartes", 94, 88, 91], ["trous", 71, 74, 80], ["frise", 39, 70, 69], ["carte", 22, 76, 77], ["enquete", 14, 69, 61]] as const)
      .flatMap(([m, crees, finies, gardees]) => [mesure("jeux_crees", crees, m), mesure("parties_terminees_pourcent", finies, m), mesure("ia_lignes_gardees_pourcent", gardees, m)]),
  ]);
  // Courbe de l'accueil d'administration : dix points de la maquette, reliés jour par jour. 4 600 parties le 25 décembre.
  const courbe = (mois: string, points: [number, number][]) =>
    points.slice(1).flatMap(([j2, v2], i) => {
      const [j1, v1] = points[i]!;
      return Array.from({ length: j2 - j1 + (i === points.length - 2 ? 1 : 0) }, (_, k) => mesure("parties_jouees", Math.round(v1 + ((v2 - v1) * k) / (j2 - j1)), "", `${mois}-${String(j1 + k).padStart(2, "0")}`));
    });
  await ajouter(db, t.metricsDaily, [
    ...courbe("2026-12", [[1, 2100], [4, 2300], [7, 2600], [10, 2450], [13, 3050], [16, 3200], [19, 3600], [22, 4050], [25, 4600], [27, 4200]]),
    ...courbe("2026-11", [[1, 1500], [4, 1600], [7, 1750], [10, 1650], [13, 2000], [16, 2050], [19, 2250], [22, 2400], [25, 2550], [27, 2500]]),
  ]);
  if (MODELES.length !== 13) throw new Error("Treize jeux attendus");
}
