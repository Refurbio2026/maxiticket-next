// Dokumentácia verejného API — v portáli organizátora, v admine aj na verejnej
// stránke /api-dokumentacia.
import { Card } from "@/components/ui/card";

export function ApiDokumentacia({ base }: { base: string }) {
  return (
    <Card className="space-y-4 p-5 text-sm">
      <p>
        Každá požiadavka posiela hlavičku <code>Authorization: Bearer et_live_…</code>. Limit je 600
        požiadaviek za hodinu na kľúč. Odpovede sú JSON v tvare <code>{"{ data: … }"}</code>, chyby{" "}
        <code>{'{ error: "…" }'}</code>.
      </p>
      <table className="w-full text-left text-xs">
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-1 pr-3 font-medium">Endpoint</th>
            <th className="py-1 font-medium">Čo vráti</th>
          </tr>
        </thead>
        <tbody className="align-top">
          <tr>
            <td className="py-1 pr-3">
              <code>GET /api/public/v1/events</code>
            </td>
            <td className="py-1">Vaše podujatia s termínmi, menou a odkazom na predaj</td>
          </tr>
          <tr>
            <td className="py-1 pr-3">
              <code>GET /api/public/v1/events/&lt;id&gt;/sales</code>
            </td>
            <td className="py-1">Súčty predaja: vstupenky, objednávky, tržba, priebeh po dňoch</td>
          </tr>
          <tr>
            <td className="py-1 pr-3">
              <code>GET /api/public/v1/events/&lt;id&gt;/orders?since=&lt;ISO&gt;</code>
            </td>
            <td className="py-1">
              Zaplatené objednávky (id, termín, kanál, suma, počet vstupeniek), bez osobných údajov
            </td>
          </tr>
        </tbody>
      </table>
      <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">{`curl -H "Authorization: Bearer et_live_…" ${base}/api/public/v1/events`}</pre>
      <p>
        <strong>Overenie webhooku:</strong> hlavička{" "}
        <code>X-Eticketo-Signature: t=&lt;unix&gt;,v1=&lt;hex&gt;</code>. Vypočítajte HMAC-SHA256 z
        reťazca <code>&lt;t&gt;.&lt;telo požiadavky&gt;</code> s tajomstvom webhooku a porovnajte s{" "}
        <code>v1</code>. Odmietnite správu staršiu ako 5 minút.
      </p>
      <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">{`{
  "type": "order.paid",
  "created": "2027-01-15T18:02:11.000Z",
  "data": { "order_id": "…", "event_id": "…", "event_date_id": "…",
        "channel": "web", "total_amount": 24, "currency": "EUR",
        "tickets": 2, "paid_at": "2027-01-15T18:02:09.000Z" }
}`}</pre>
    </Card>
  );
}
