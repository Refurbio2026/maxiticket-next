// Tlačidlo „Sledovať" na stránke organizátora: e-mail, keď pridá nové podujatie.
// Prihlásenie potvrdzuje odkaz v e-maile (double opt-in).
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sledovatOrganizatora } from "@/lib/sledovanie/sledovanie.functions";

export function SledovatOrganizatora({ organizerId, meno }: { organizerId: string; meno: string }) {
  const sleduj = useServerFn(sledovatOrganizatora);
  const [otvorene, setOtvorene] = useState(false);
  const [email, setEmail] = useState("");
  const [hotovo, setHotovo] = useState(false);
  const [pracujem, setPracujem] = useState(false);

  if (hotovo) {
    return (
      <p className="text-sm text-muted-foreground">
        Skontrolujte e-mail a potvrďte sledovanie. Potom vám dáme vedieť o každom novom podujatí.
      </p>
    );
  }
  if (!otvorene) {
    return (
      <Button variant="outline" onClick={() => setOtvorene(true)}>
        <Bell className="mr-1.5 size-4" /> Sledovať
      </Button>
    );
  }
  const odosli = async () => {
    setPracujem(true);
    try {
      const r = await sleduj({ data: { organizer_id: organizerId, email } });
      if (r.ok) setHotovo(true);
      else toast.error(r.chyba ?? "Nepodarilo sa.");
    } catch {
      toast.error("Zadajte platný e-mail.");
    } finally {
      setPracujem(false);
    }
  };
  return (
    <form
      className="flex w-full max-w-md flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void odosli();
      }}
    >
      <label className="text-sm" htmlFor="sled-email">
        Pošleme vám e-mail, keď {meno} pridá nové podujatie.
      </label>
      <div className="flex gap-2">
        <Input
          id="sled-email"
          type="email"
          required
          placeholder="vas@email.sk"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button type="submit" disabled={pracujem || !/\S+@\S+\.\S+/.test(email)}>
          Sledovať
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Odhlásiť sa dá jedným klikom v každom e-maile.
      </p>
    </form>
  );
}
