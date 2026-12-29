import { afterAll, inject } from "vitest";
import { fermerBases } from "@/server/db";

// Les tests passent par le vrai code, donc par architect_app et architect_auth. DATABASE_URL_DIRECT sert à préparer les données.
Object.assign(process.env, inject("adresses"));
afterAll(fermerBases);
