// Briques communes du schéma. Pas de `server-only` ici : drizzle-kit et les scripts lisent ces fichiers hors de Next.
// Le reste du code passe par `@/server/db`, qui est marqué.
import { getTableName, sql, type SQL } from "drizzle-orm";
import { check, index, smallint, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

/** Identifiant UUID v7, créé par la base si l'application n'en donne pas. */
export const identifiant = () => uuid("id").primaryKey().default(sql`app.uuid_v7()`);

export const moment = (nom: string) => timestamp(nom, { withTimezone: true, mode: "date" });
export const creeLe = () => moment("created_at").notNull().defaultNow();
export const majLe = () =>
  moment("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const choix = <const V extends readonly [string, ...string[]]>(nom: string, valeurs: V) => text(nom, { enum: valeurs });

const nomDe = (colonne: AnyPgColumn) => `${getTableName(colonne.table)}_${colonne.name}`;

/** CHECK : la valeur est dans la liste. À poser sur chaque colonne `choix`. */
export const parmi = (colonne: AnyPgColumn, valeurs: readonly string[]) =>
  check(`${nomDe(colonne)}_ck`, sql`${colonne} in (${sql.raw(valeurs.map((v) => `'${v.replaceAll("'", "''")}'`).join(", "))})`);

export const regle = (nom: string, condition: SQL) => check(nom, condition);

/** CHECK : texte non vide et de longueur limitée. */
export const longueur = (colonne: AnyPgColumn, max: number, min = 1) =>
  check(`${nomDe(colonne)}_len`, sql`char_length(${colonne}) between ${sql.raw(String(min))} and ${sql.raw(String(max))}`);

/** Un index par colonne citée. Obligatoire pour chaque clé étrangère : un test parcourt le catalogue. */
export const indexe = (...colonnes: AnyPgColumn[]) => colonnes.map((c) => index(`${nomDe(c)}_idx`).on(c));

export const ANNEES = [1, 2, 3, 4, 5, 6] as const;
export const annee = (nom = "grade") => smallint(nom);
export const anneeValide = (colonne: AnyPgColumn) => check(`${nomDe(colonne)}_ck`, sql`${colonne} between 1 and 6`);

export const PROVINCES = ["QC", "ON", "NB", "AB", "BC", "MB", "NL", "NS", "NT", "NU", "PE", "SK", "YT"] as const;
export const MATIERES = ["francais", "mathematique", "sciences", "univers_social", "anglais", "logique"] as const;
