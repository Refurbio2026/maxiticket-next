// POST /api/public/tickets/scan
// Body: { token: string, event_id: string, scanner_user_id?: string, scanner_name?: string,
//         device_id?: string, allow_reentry?: boolean }
// Returns ticket info + result: valid | duplicate | invalid | reentry
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyTicket } from "@/lib/qr-token.server";
import { skenujOmVstupenku } from "@/lib/om-scan.server";
import { loadEventInfo } from "@/lib/event-info.server";
import { jePermanentkaPre } from "@/lib/permanentky.server";

type ScanResult = "valid" | "duplicate" | "invalid" | "reentry" | "refunded";

async function logScan(payload: {
  ticket_id: string | null;
  event_id: string | null;
  event_date_id?: string | null;
  direction?: "in" | "out";
  qr_token: string;
  result: ScanResult;
  scanned_by?: string | null;
  scanner_name?: string | null;
  user_agent?: string | null;
}) {
  try {
    await supabaseAdmin.from("ticket_scans").insert(payload);
  } catch (e) {
    console.error("scan log fail", e);
  }
}

export const Route = createFileRoute("/api/public/tickets/scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ua = request.headers.get("user-agent") || "";
        // Telo prichádza zvonku — čítame ho ako neznáme a každé pole si
        // prevedieme sami.
        let body: Record<string, unknown> = {};
        try {
          body = await request.json();
        } catch {
          /* Pokazené JSON telo necháme prejsť ako prázdne — o pár riadkov nižšie ho
           odmietne kontrola tokenu s poriadnou hláškou. */
        }
        const token = String(body?.token || "").trim();
        const eventToken = body?.event_token ? String(body.event_token).trim() : null;
        // Kto skenoval, sa neberie z tela požiadavky (dalo by sa podvrhnúť
        // cudzie id) — len z overeného prihlásenia, ak ho skener posiela.
        let scannedBy: string | null = null;
        const auth = request.headers.get("authorization") || "";
        if (auth.toLowerCase().startsWith("bearer ")) {
          const { data: u } = await supabaseAdmin.auth.getUser(auth.slice(7).trim());
          scannedBy = u.user?.id ?? null;
        }
        const scannerName = body?.scanner_name ? String(body.scanner_name) : null;
        const deviceId = body?.device_id ? String(body.device_id) : null;
        const allowReentry = Boolean(body?.allow_reentry);

        // Zariadenie si poznačíme, že žije. Beží to na pozadí — keby sa zápis
        // nepodaril, sken sa tým nesmie zdržať ani zhodiť.
        if (deviceId) {
          void supabaseAdmin
            .rpc("touch_scanner_device", { p_device_id: deviceId })
            .then(({ error }) => {
              if (error) console.error("touch_scanner_device zlyhalo", error.message);
            });
        }

        // SECURITY: scanning is authorized ONLY by knowledge of the event's
        // scanner_token (the shared scanner secret). We never trust a raw
        // event_id from the body — otherwise anyone could mark tickets used.
        if (!eventToken) {
          return Response.json(
            { ok: false, result: "invalid" as const, message: "Chýba skenovací kód podujatia." },
            { status: 200 },
          );
        }
        const { data: ev } = await supabaseAdmin
          .from("events")
          .select("id, status")
          .eq("scanner_token", eventToken)
          .maybeSingle();
        const eventId: string | null = ev?.id || null;
        if (!eventId) {
          return Response.json(
            { ok: false, result: "invalid" as const, message: "Neplatný kód podujatia" },
            { status: 200 },
          );
        }
        // Zrušené podujatie nemá koho púšťať dnu. Kontrola nemôže stáť len na
        // `refunded_at` vstupenky — pri zrušení bez refundu alebo pri refunde,
        // ktorý neprešiel, vstupenka označená nie je.
        if (ev?.status === "cancelled") {
          return Response.json(
            { ok: false, result: "invalid" as const, message: "Podujatie je zrušené" },
            { status: 200 },
          );
        }

        // Accept legacy plaintext qr_code too (fallback)
        const ticketId = verifyTicket(token);
        const query = supabaseAdmin
          .from("tickets")
          .select(
            "id, event_id, event_date_id, order_id, seat_label, holder_name, seat_id, qr_code, qr_token, scan_count, last_scan_at, used_at, refunded_at, allow_reentry, scanned_by, issued_at, event_dates(status)",
          );
        const { data: ticket } = ticketId
          ? await query.eq("id", ticketId).maybeSingle()
          : await query.eq("qr_code", token).maybeSingle();

        if (!ticket) {
          // Vstupenka zo starého systému. Skúša sa až tu, keď kód nesedí na
          // nič naše: staré vstupenky majú číselný čiarový kód, nie podpísaný
          // `MT2.<uuid>.<hmac>`, takže sa tie dve vetvy nemôžu pomýliť.
          // Hľadá sa výhradne v rámci tohto podujatia a len cez potvrdenú
          // väzbu — podrobnosti v `om-scan.server.ts`.
          if (eventId) {
            try {
              const om = await skenujOmVstupenku({
                token,
                eventId,
                allowReentry,
                scannedBy,
                scannerName,
                userAgent: ua,
              });
              if (om) {
                // Sken starej vstupenky si vedie vlastnú tabuľku
                // (`om_ticket_scans`), lebo `ticket_scans.ticket_id` je uuid
                // našej vstupenky. Do prehľadu prevádzky sa preto zapisuje
                // aj sem, bez `ticket_id`.
                await logScan({
                  ticket_id: null,
                  event_id: eventId,
                  qr_token: token.slice(0, 200),
                  result: om.result,
                  scanned_by: scannedBy,
                  scanner_name: scannerName,
                  user_agent: ua,
                });
                return Response.json(om);
              }
            } catch (e) {
              // Zlyhanie tejto vetvy nesmie zhodiť sken — odpovie sa pôvodnou
              // hláškou o neplatnej vstupenke.
              console.error("om sken zlyhal", e);
            }
          }

          await logScan({
            ticket_id: null,
            event_id: eventId,
            qr_token: token.slice(0, 200),
            result: "invalid",
            scanned_by: scannedBy,
            scanner_name: scannerName,
            user_agent: ua,
          });
          return Response.json({
            ok: false,
            result: "invalid" as const,
            message: "Neplatná vstupenka",
          });
        }

        if (
          eventId &&
          ticket.event_id !== eventId &&
          (await jePermanentkaPre(ticket.event_id, eventId))
        ) {
          // Permanentka zo skupiny podujatí: na každé podujatie jeden vstup.
          let result: "valid" | "duplicate" | "refunded" = "valid";
          if (ticket.refunded_at) result = "refunded";
          else {
            const { count } = await supabaseAdmin
              .from("ticket_scans")
              .select("id", { count: "exact", head: true })
              .eq("ticket_id", ticket.id)
              .eq("event_id", eventId)
              .eq("result", "valid");
            if ((count ?? 0) > 0) result = "duplicate";
          }
          await logScan({
            ticket_id: ticket.id,
            event_id: eventId,
            qr_token: token,
            result,
            scanned_by: scannedBy,
            scanner_name: scannerName,
            user_agent: ua,
          });
          return Response.json({
            ok: result === "valid",
            result,
            message:
              result === "valid"
                ? "Permanentka — platná"
                : result === "refunded"
                  ? "Permanentka bola vrátená — neplatí"
                  : "Permanentka už bola na toto podujatie použitá",
          });
        }

        if (eventId && ticket.event_id !== eventId) {
          await logScan({
            ticket_id: ticket.id,
            event_id: ticket.event_id,
            qr_token: token,
            result: "invalid",
            scanned_by: scannedBy,
            scanner_name: scannerName,
            user_agent: ua,
          });
          return Response.json({
            ok: false,
            result: "invalid" as const,
            message: "Vstupenka patrí inému podujatiu",
          });
        }

        // Zrušený je aj samotný termín, nielen celé podujatie — pri viacdňovom
        // podujatí sa ruší po termínoch.
        if (ticket.event_dates?.status === "cancelled") {
          await logScan({
            ticket_id: ticket.id,
            event_id: ticket.event_id,
            qr_token: token,
            result: "invalid",
            scanned_by: scannedBy,
            scanner_name: scannerName,
            user_agent: ua,
          });
          return Response.json({
            ok: false,
            result: "invalid" as const,
            message: "Termín je zrušený",
          });
        }

        // Refundovaná vstupenka neplatí, aj keď nikdy nebola použitá.
        // Kontrola musí byť pred logikou prvého použitia, inak by sa označila
        // za platnú a pustila by kupujúceho dnu.
        if (ticket.refunded_at) {
          await logScan({
            ticket_id: ticket.id,
            event_id: ticket.event_id,
            qr_token: token,
            result: "refunded",
            scanned_by: scannedBy,
            scanner_name: scannerName,
            user_agent: ua,
          });
          return Response.json({
            ok: false,
            result: "refunded" as const,
            message: "Vstupenka bola refundovaná — neplatí.",
          });
        }

        // Load context (order + event)
        const [orderRes, eventInfo] = await Promise.all([
          supabaseAdmin
            .from("orders")
            .select("id, customer_name, customer_email, total_amount, paid_at, created_at")
            .eq("id", ticket.order_id)
            .maybeSingle(),
          // Skener musí ukázať termín tej vstupenky, nie najbližší termín
          // podujatia — inak sa pri repríze nedá odlíšiť včerajší lístok.
          loadEventInfo(ticket.event_id, ticket.event_date_id),
        ]);

        const canReentry = allowReentry || ticket.allow_reentry;
        const now = new Date().toISOString();

        let result: ScanResult;
        if (!ticket.used_at) {
          // Atomic first-use: only the row whose used_at is STILL null gets
          // updated. If two scanners race the same ticket, exactly one wins.
          const { data: claimed } = await supabaseAdmin
            .from("tickets")
            .update({
              used_at: now,
              scan_count: (ticket.scan_count || 0) + 1,
              last_scan_at: now,
              scanned_by: scannedBy,
            })
            .eq("id", ticket.id)
            .is("used_at", null)
            .select("id");
          if (claimed && claimed.length > 0) {
            result = "valid";
          } else {
            // Lost the race — ticket was used a moment ago on another device.
            result = canReentry ? "reentry" : "duplicate";
            if (result === "reentry") {
              await supabaseAdmin
                .from("tickets")
                .update({
                  scan_count: (ticket.scan_count || 0) + 1,
                  last_scan_at: now,
                  scanned_by: scannedBy,
                })
                .eq("id", ticket.id);
            }
          }
        } else if (canReentry) {
          result = "reentry";
          await supabaseAdmin
            .from("tickets")
            .update({
              scan_count: (ticket.scan_count || 0) + 1,
              last_scan_at: now,
              scanned_by: scannedBy,
            })
            .eq("id", ticket.id);
        } else {
          result = "duplicate";
        }

        await logScan({
          ticket_id: ticket.id,
          event_id: ticket.event_id,
          // Termín a smer, aby webová čítačka rátala do prehľadu „Vstupy naživo“.
          event_date_id: ticket.event_date_id,
          direction: "in",
          qr_token: token,
          result,
          scanned_by: scannedBy,
          scanner_name: scannerName,
          user_agent: ua,
        });

        return Response.json({
          ok: result !== "duplicate",
          result,
          ticket: {
            id: ticket.id,
            seat_label: ticket.seat_label,
            holder_name: ticket.holder_name,
            issued_at: ticket.issued_at,
            used_at: ticket.used_at,
            scan_count: ticket.scan_count,
            last_scan_at: ticket.last_scan_at,
          },
          order: orderRes.data,
          event: eventInfo ? { id: ticket.event_id, ...eventInfo } : null,
        });
      },
    },
  },
});
