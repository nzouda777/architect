import type { ReactNode } from "react";
import { Admin } from "@/ecrans/admin/Admin/Admin";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { peutVoir } from "@/ecrans/admin/roles";
import { Textes } from "@/i18n/Textes";
import type { Adulte } from "@/server/acces/identite";
import { cadreAdmin } from "@/server/admin/commun";
import { cadreIA } from "@/server/ia/administration";
import type { Tx } from "@/server/db";
import { CadreMoteur, Onglets } from "./MoteurIA/MoteurIA";

const ONGLETS = [["cours", "AdminIA"], ["modeles", "AdminIATypes"], ["reglages", "AdminIAReglages"]] as const;
/** Une page « Moteur IA » de l'administration : les trois chiffres, les onglets du rôle, puis le contenu. */
export const PageMoteur = ({ qui, actif, lire, contenu }: { qui: Adulte; actif: (typeof ONGLETS)[number][0]; lire: <T>(f: (tx: Tx) => Promise<T>) => Promise<T>; contenu: (tx: Tx) => Promise<ReactNode> }) => (
  <PageAdmin>
      {lire(async (tx) => {
        const [chiffres, enfant] = [await cadreIA(tx, qui), await contenu(tx)];
        return (
          <Admin {...cadreAdmin(qui)} vue="ai" contenu={{ chiffres, rangees: [] }}>
            <Textes lots={["ia", "prof-a", "cpt"]}>
              <CadreMoteur>
                <Onglets actif={actif} visibles={ONGLETS.filter(([, e]) => peutVoir(qui.roles, e)).map(([o]) => o)} />
                {enfant}
              </CadreMoteur>
            </Textes>
          </Admin>
        );
      })}
  </PageAdmin>
);
