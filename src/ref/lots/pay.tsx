import type { Registre } from "../types";

export const pay: Registre = {
  AboGestion: async () => {
    const [{ AboGestion }, f] = await Promise.all([import("@/ecrans/pay/AboGestion/AboGestion"), import("@/fixtures/AboGestion")]);
    return <AboGestion {...f.AboGestion} />;
  },
};
