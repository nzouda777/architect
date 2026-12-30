"use client";

import { presenterAccord, presenterInvitation } from "@/server/actions/cpt";
import { DemandeFermee } from "./DemandeFermee/DemandeFermee";
import { OuvrirJeton } from "./OuvrirJeton";

/** Pages où mènent les courriels d'accord et d'invitation. */
export const OuvrirAccord = () => <OuvrirJeton action={presenterAccord} sansJeton={<DemandeFermee genre="accord" />} rendu={() => <DemandeFermee genre="accord" />} />;
export const OuvrirInvitation = () => <OuvrirJeton action={presenterInvitation} sansJeton={<DemandeFermee genre="invitation" />} rendu={() => <DemandeFermee genre="invitation" />} />;
