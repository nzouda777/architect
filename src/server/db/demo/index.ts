import { elevesErables, semerPersonnes } from "./personnes";
import { semerContenu } from "./contenu";
import { semerTravail } from "./travail";
import { semerService } from "./service";
import type { BaseDemo } from "./outils";

export { DEMO_MAINTENANT, demoId } from "./outils";

/** Crée le monde des maquettes. À appeler dans une transaction, avec le rôle de migration. Relançable : rien n'est doublé ni écrasé. */
export async function semer(db: BaseDemo): Promise<void> {
  const eleves = elevesErables();
  await semerPersonnes(db, eleves);
  await semerContenu(db);
  await semerTravail(db, eleves);
  await semerService(db, eleves);
}
