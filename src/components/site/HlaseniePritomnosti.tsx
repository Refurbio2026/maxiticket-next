// Anonymné hlásenie prítomnosti pre prehľad „Práve na webe“ v admine.
// Id žije len v pamäti tejto karty — žiadne cookies ani úložisko.
import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { INTERVAL_HLASENIA_MS, nehlasit } from "@/lib/pritomnost/pritomnost";

const ID =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export function HlaseniePritomnosti() {
  const cesta = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (nehlasit(cesta)) return;
    const posli = () => {
      if (document.hidden) return;
      void fetch("/api/public/pritomnost", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: ID, cesta }),
        keepalive: true,
      }).catch(() => undefined);
    };
    posli();
    const t = setInterval(posli, INTERVAL_HLASENIA_MS);
    const naViditelnost = () => {
      if (!document.hidden) posli();
    };
    document.addEventListener("visibilitychange", naViditelnost);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", naViditelnost);
    };
  }, [cesta]);
  return null;
}
