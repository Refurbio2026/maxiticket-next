// Widget Cloudflare Turnstile („nie som robot") pre prihlásenie a registráciu.
//
// Site key sa pýta zo servera — kým nie je v admine zadaný, `useTurnstile`
// vráti `zapnute: false` a formulár funguje ako predtým. Skript Cloudflare sa
// načíta až na stránke s formulárom; je nutný pre bezpečnosť, nie meranie.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { turnstileNastavenie } from "@/lib/turnstile.functions";

type TurnstileApi = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SKRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let nacitanie: Promise<void> | null = null;

function nacitajSkript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  nacitanie ??= new Promise((ok, chyba) => {
    const s = document.createElement("script");
    s.src = SKRIPT;
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => {
      nacitanie = null;
      chyba(new Error("Turnstile sa nenačítal"));
    };
    document.head.appendChild(s);
  });
  return nacitanie;
}

export function useTurnstile() {
  const q = useQuery({
    queryKey: ["turnstile-nastavenie"],
    queryFn: () => turnstileNastavenie(),
    staleTime: 5 * 60_000,
  });
  return { siteKey: q.data?.siteKey ?? null, zapnute: !!q.data?.siteKey, nacitava: q.isLoading };
}

export function TurnstileWidget({
  siteKey,
  akcia,
  onToken,
  resetKluc,
}: {
  siteKey: string;
  akcia: "login" | "signup";
  onToken: (token: string | null) => void;
  /** Zmena hodnoty widget obnoví (po neúspešnom pokuse je token už použitý). */
  resetKluc?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const [chyba, setChyba] = useState(false);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    let zruseny = false;
    nacitajSkript()
      .then(() => {
        if (zruseny || !el.current || !window.turnstile) return;
        id.current = window.turnstile.render(el.current, {
          sitekey: siteKey,
          action: akcia,
          theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
          language: document.documentElement.lang || "sk",
          callback: (t: string) => onTokenRef.current(t),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => onTokenRef.current(null),
        });
      })
      .catch(() => setChyba(true));
    return () => {
      zruseny = true;
      if (id.current) window.turnstile?.remove(id.current);
      id.current = null;
    };
  }, [siteKey, akcia]);

  useEffect(() => {
    if (resetKluc && id.current) {
      onTokenRef.current(null);
      window.turnstile?.reset(id.current);
    }
  }, [resetKluc]);

  return (
    <div className="flex min-h-[65px] flex-col items-center justify-center">
      <div ref={el} />
      {chyba && (
        <p className="text-xs text-destructive">
          Overenie „nie som robot" sa nenačítalo. Vypni blokovanie obsahu alebo obnov stránku.
        </p>
      )}
    </div>
  );
}
