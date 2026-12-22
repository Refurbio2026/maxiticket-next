// Kanonická adresa stránky organizátora pre loader (beží aj z prehliadača).
// Samostatný súbor: `subdomena.server.ts` číta súbor na disku a hlavičky
// požiadavky, do klientskeho balíka nesmie.
import { createServerFn } from "@tanstack/react-start";

export const getKanonickaOrganizatora = createServerFn({ method: "GET" })
  .inputValidator((v: unknown) => String(v ?? "").slice(0, 80))
  .handler(async ({ data }) => {
    const { kanonickaOrganizatora } = await import("./subdomena.server");
    return kanonickaOrganizatora(data);
  });
