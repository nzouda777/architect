import "server-only";
import { and, inArray } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { ContactVue, MessagesVue } from "@/ecrans/prof-b/PrfMessages/PrfMessages";
import { momentMessage } from "@/i18n/echeance";
import { initiales } from "@/i18n/initiales";
import { messages } from "@/messages";
import { t, type Tx } from "@/server/db";
import { lireConversations, lireMessages, type MessageLu } from "@/server/messages";
import { lireMotsClasse } from "@/server/messages/classe";
import { nomEleve, type MaClasse, type Qui } from "@/server/prof-a/commun";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "prof-b.PrfMessages" });
/** « 4e A » : 4A. */
const sigle = (classe: string) => (/^(\d)\S*\s+(\p{L})/u.exec(classe)?.slice(1).join("") ?? initiales(classe)).toUpperCase();

/**
 * Tout ce que la page montre. `avec` est un rang dans un ordre qui ne bouge pas : ni nom, ni identifiant de personne dans l'adresse.
 * `eleve` vient de la fiche : on ouvre la conversation de son parent.
 */
export async function lireMessagerie(tx: Tx, qui: Qui, classes: readonly MaClasse[], voulu: { avec?: string; eleve?: string }, maintenant: Date): Promise<MessagesVue> {
  const conversations = await lireConversations(tx, "enseignant", qui.userId);
  const ids = [...new Set(conversations.map((c) => c.eleve))];
  const noms = new Map(ids.length ? (await tx.select({ id: t.students.id, prenom: t.students.firstName, initiale: t.students.lastInitial }).from(t.students).where(inArray(t.students.id, ids))).map((e) => [e.id, nomEleve(e)]) : []);
  const g = t.guardianships;
  const liens = new Map(ids.length ? (await tx.select({ parent: g.userId, eleve: g.studentId, lien: g.relation }).from(g).where(and(inArray(g.studentId, ids), inArray(g.userId, [...new Set(conversations.map((c) => c.parent))])))).map((l) => [`${l.parent}${l.eleve}`, l.lien]) : []);
  const stables = [...conversations].sort((a, b) => `${a.eleve}${a.classe}${a.parent}`.localeCompare(`${b.eleve}${b.classe}${b.parent}`));
  const contact = (c: (typeof conversations)[number]): ContactVue => {
    const eleve = noms.get(c.eleve) ?? c.prenom;
    return {
      cle: String(stables.indexOf(c) + 1),
      nom: c.avec || texte("ancien"),
      sigle: initiales(c.avec),
      detail: eleve ? texte("parentDe", { lien: liens.get(`${c.parent}${c.eleve}`) ?? "autre", voyelle: /^[aeiouyàâéèêëîïôûœæ]/i.test(eleve) ? "oui" : "non", nom: eleve }) : "",
      nouveau: c.nonLus > 0,
    };
  };
  const familles = (classe: string) => new Set(conversations.filter((c) => c.classe === classe && c.ouverte).map((c) => c.eleve)).size;
  const parClasse = classes.map((c, i): ContactVue => ({ cle: `c${i + 1}`, nom: texte("tous", { classe: c.nom }), sigle: sigle(c.nom), detail: texte("familles", { n: familles(c.id) }), nouveau: false }));
  const vue = (l: MessageLu[]) => l.map((m) => ({ id: m.id, deMoi: m.deMoi, texte: m.texte, quand: momentMessage(m.le, maintenant) }));

  const ecrites = conversations.filter((c) => c.id);
  const deLEleve = voulu.eleve ? conversations.find((c) => c.eleve === voulu.eleve && c.ouverte) : undefined;
  const sansParent = Boolean(voulu.eleve) && !deLEleve;
  const c = deLEleve ?? conversations.find((x) => contact(x).cle === voulu.avec) ?? (voulu.avec || sansParent ? undefined : ecrites[0]);
  const rang = c || sansParent ? -1 : parClasse.findIndex((x) => x.cle === voulu.avec);
  const classe = classes[rang];
  return {
    // Une conversation sans aucun message n'apparaît que si elle est ouverte ; les autres sont dans « Écrire un message ».
    conversations: [...conversations.filter((x) => x.id || x === c).map(contact), ...parClasse],
    contacts: [...conversations.filter((x) => x.ouverte).map(contact).sort((a, b) => a.detail.localeCompare(b.detail, "fr")), ...parClasse],
    ouverte: c
      ? { ...contact(c), prive: { fil: c.id, eleve: c.eleve, classe: c.classe, parent: c.parent }, active: c.ouverte, messages: vue(await lireMessages(tx, c, qui.userId)) }
      : classe
        ? { ...parClasse[rang]!, classe: classe.id, active: familles(classe.id) > 0, messages: vue(await lireMotsClasse(tx, classe.id, qui.userId)) }
        : null,
    reel: { sansParent },
  };
}

/** Les parents à prévenir d'un mot à la classe. */
export const parentsDe = async (tx: Tx, qui: Qui, classe: string): Promise<string[]> => [...new Set((await lireConversations(tx, "enseignant", qui.userId)).filter((c) => c.classe === classe && c.ouverte).map((c) => c.parent))];
