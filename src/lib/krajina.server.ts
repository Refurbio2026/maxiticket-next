// Krajiny katalógu pre doménu, na ktorej beží požiadavka (ET-160).
// Host z hlavičky Host — nginx ju nastavuje na skutočnú doménu ($host).
import { getRequest } from "@tanstack/react-start/server";
import { krajinyPreHost } from "./krajina";

export function krajinyZPoziadavky(): readonly string[] | null {
  try {
    return krajinyPreHost(getRequest()?.headers?.get("host"));
  } catch {
    // Mimo požiadavky (cron, skript) — správaj sa ako eticketo.eu.
    return krajinyPreHost(null);
  }
}
