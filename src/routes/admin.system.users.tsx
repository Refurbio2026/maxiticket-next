import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Clock, Loader2, Search, UserPlus, ShieldCheck, Store } from "lucide-react";
import {
  listUsers,
  setUserRole,
  zrusDvojfazove,
  createUserWithRole,
  type AdminUserRow,
  type AppRole,
  nastavZamestnanca,
} from "@/lib/users.functions";
import { useAuth } from "@/hooks/use-auth";
import { DetailUctu } from "@/components/admin/DetailUctu";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
} from "@/components/admin/HromadneAkcie";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/system/users")({
  head: () => ({ meta: [{ title: "Používatelia · eticketo.eu Admin" }] }),
  component: Page,
});

const ROLE_LABEL: Record<AppRole, string> = {
  user: "Používateľ",
  organizer: "Organizátor",
  admin: "Admin",
};

const ROLE_CLASS: Record<AppRole, string> = {
  user: "bg-muted text-muted-foreground",
  organizer: "bg-accent/15 text-accent",
  admin: "bg-primary/15 text-primary",
};

const fmtDate = (s: string | null) =>
  s
    ? new Date(s).toLocaleDateString("sk-SK", { day: "numeric", month: "short", year: "numeric" })
    : "—";

const idRiadku = (u: AdminUserRow) => u.id;

function Page() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { user } = useAuth();
  const fetchUsers = useServerFn(listUsers);
  const changeRole = useServerFn(setUserRole);
  const createUser = useServerFn(createUserWithRole);

  const [search, setSearch] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [role, setRole] = useState<"all" | "zamestnanec" | AppRole>("all");
  /** Filter 2FA nad načítanými účtami (server ho nepozná). */
  const [mfa, setMfa] = useState<"all" | "on" | "off" | "admin_off">("all");
  const [detail, setDetail] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    email: "",
    password: "",
    full_name: "",
    role: "organizer" as AppRole | "zamestnanec",
  });

  const q = useQuery({
    queryKey: ["admin-users", activeSearch, role],
    queryFn: () => fetchUsers({ data: { search: activeSearch || undefined, role } }),
  });

  const roleMutation = useMutation({
    mutationFn: (v: { user_id: string; role: AppRole; enabled: boolean }) =>
      changeRole({ data: v }),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(
        v.enabled
          ? t("ui.rola_x_pridelena", { role: ROLE_LABEL[v.role] })
          : t("ui.rola_x_odobrana", { role: ROLE_LABEL[v.role] }),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmena_roly_zlyhala")),
  });

  const nastavZam = useServerFn(nastavZamestnanca);
  const zamestnanecMut = useMutation({
    mutationFn: (v: { user_id: string; zamestnanec: boolean }) => nastavZam({ data: v }),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(
        v.zamestnanec
          ? t("ui.ucet_je_zamestnanec_admin_s_plnym_pristupom")
          : t("ui.znacka_zamestnanca_zrusena_rola_admin_ostava"),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmena_zlyhala")),
  });

  const zrusMfa = useServerFn(zrusDvojfazove);
  const zrusitMfa = useMutation({
    mutationFn: (user_id: string) => zrusMfa({ data: { user_id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(t("ui.dvojfazove_overenie_zrusene"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zrusenie_zlyhalo")),
  });

  const createMutation = useMutation({
    mutationFn: () => createUser({ data: form }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(t("ui.ucet_vytvoreny"));
      setCreating(false);
      setForm({ email: "", password: "", full_name: "", role: "organizer" });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : t("ui.ucet_sa_nepodarilo_vytvorit")),
  });

  const nacitane = q.data;
  const vsetkyUcty = useMemo(() => nacitane ?? [], [nacitane]);
  const users = useMemo(
    () =>
      vsetkyUcty.filter((u) =>
        mfa === "on"
          ? u.mfa
          : mfa === "off"
            ? !u.mfa
            : mfa === "admin_off"
              ? !u.mfa && u.roles.includes("admin")
              : true,
      ),
    [vsetkyUcty, mfa],
  );
  // Hromadne len export. Role sa prideľujú po jednom — hromadná zmena by
  // mohla omylom odobrať prístup viacerým ľuďom naraz.
  const vyber = useVyber(users, idRiadku);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">{t("ui.pouzivatelia")}</h1>
          <p className="text-muted-foreground mt-1">
            {t("ui.ucty_a_ich_role_rolu_organizatora_aj_admina_")}
          </p>
        </div>
        <Button
          onClick={() => setCreating(true)}
          className="bg-gradient-flame text-primary-foreground shadow-glow"
        >
          <UserPlus className="size-4 mr-2" /> {t("ui.novy_pouzivatel")}
        </Button>
      </div>

      <Card className="p-4 bg-card/60 border-border/50">
        <div className="flex flex-wrap items-center gap-3">
          <form
            className="flex min-w-0 items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setActiveSearch(search);
            }}
          >
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("ui.meno_alebo_e_mail")}
                className="w-full pl-8 sm:w-64"
              />
            </div>
            <Button type="submit" variant="outline">
              {t("ui.hladat")}
            </Button>
          </form>
          <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("ui.vsetky_role")}</SelectItem>
              <SelectItem value="admin">{t("ui.admini")}</SelectItem>
              <SelectItem value="zamestnanec">{t("ui.zamestnanci")}</SelectItem>
              <SelectItem value="organizer">{t("ui.organizatori")}</SelectItem>
              <SelectItem value="user">{t("ui.bez_zvlastnej_roly")}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={mfa} onValueChange={(v) => setMfa(v as typeof mfa)}>
            <SelectTrigger className="w-48" aria-label={t("ui.dvojfazove_overenie")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("ui.2fa_vsetko")}</SelectItem>
              <SelectItem value="on">{t("ui.2fa_zapnute")}</SelectItem>
              <SelectItem value="off">{t("ui.bez_2fa")}</SelectItem>
              <SelectItem value="admin_off">{t("ui.admini_bez_2fa")}</SelectItem>
            </SelectContent>
          </Select>
          <span className="ml-auto text-sm text-muted-foreground">
            {q.isLoading
              ? t("ui.nacitavam")
              : users.length !== vsetkyUcty.length
                ? t("ui.x_z_x_uctov", { length: users.length, length1: vsetkyUcty.length })
                : t("ui.x_uctov", { length: users.length })}
          </span>
        </div>
      </Card>

      <Card className="bg-card/60 border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-8 px-4 py-3">
                  <VyberVsetky vyber={vyber} />
                </th>
                <th className="px-4 py-3 font-medium">{t("ui.pouzivatel")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.role")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.podujatia")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.registrovany")}</th>
                <th className="px-4 py-3 font-medium">{t("ui.naposledy_prihlaseny")}</th>
                <th className="px-4 py-3 font-medium text-right">{t("ui.pridelit_rolu")}</th>
              </tr>
            </thead>
            <tbody>
              {q.isLoading && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    <Loader2 className="mx-auto size-5 animate-spin" />
                  </td>
                </tr>
              )}
              {!q.isLoading && users.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {vsetkyUcty.length > 0
                      ? t("ui.nic_sa_nenaslo")
                      : t("ui.ziadny_ucet_nezodpoveda_filtru")}
                  </td>
                </tr>
              )}
              {users.map((u: AdminUserRow) => (
                <tr key={u.id} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-3">
                    <VyberRiadok vyber={vyber} id={u.id} />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="text-left hover:underline"
                      onClick={() => setDetail(u.id)}
                    >
                      <div className="font-medium">{u.full_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </button>
                    {u.blokovany && (
                      <Badge variant="destructive" className="mt-1 text-[10px]">
                        {t("ui.zablokovany")}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {u.roles.map((r) => (
                        <Badge key={r} className={`${ROLE_CLASS[r]} border-0`}>
                          {ROLE_LABEL[r]}
                        </Badge>
                      ))}
                      {u.zamestnanec && (
                        <Badge className="border-0 bg-sky-500/15 text-sky-700">
                          {t("ui.zamestnanec")}
                        </Badge>
                      )}
                      {u.mfa ? (
                        <Badge
                          variant="outline"
                          className="gap-1 text-[10px]"
                          title={t("ui.dvojfazove_overenie_zapnute")}
                        >
                          {t("ui.2fa")}
                          {u.id !== user?.id && (
                            <button
                              type="button"
                              className="ml-1 text-destructive hover:underline"
                              onClick={() => {
                                if (
                                  confirm(
                                    t("ui.zrusit_dvojfazove_overenie_pre_x_pri_dalsom_", {
                                      email: u.email,
                                    }),
                                  )
                                )
                                  zrusitMfa.mutate(u.id);
                              }}
                            >
                              {t("ui.zrusit_71f7")}
                            </button>
                          )}
                        </Badge>
                      ) : (
                        u.roles.includes("admin") && (
                          <Badge className="border-0 bg-amber-500/15 text-amber-700 text-[10px]">
                            {t("ui.bez_2fa_d6e0")}
                          </Badge>
                        )
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{u.events_count || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{fmtDate(u.created_at)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{fmtDate(u.last_sign_in_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <RoleToggle
                        icon={Store}
                        label={t("ui.organizator_c9f9")}
                        active={u.roles.includes("organizer")}
                        disabled={roleMutation.isPending}
                        onClick={() =>
                          roleMutation.mutate({
                            user_id: u.id,
                            role: "organizer",
                            enabled: !u.roles.includes("organizer"),
                          })
                        }
                      />
                      <RoleToggle
                        icon={Clock}
                        label={t("ui.zamestnanec")}
                        active={u.zamestnanec}
                        disabled={zamestnanecMut.isPending}
                        onClick={() =>
                          zamestnanecMut.mutate({ user_id: u.id, zamestnanec: !u.zamestnanec })
                        }
                      />
                      <RoleToggle
                        icon={ShieldCheck}
                        label={t("ui.admin")}
                        active={u.roles.includes("admin")}
                        // Vlastnú admin rolu si odobrať nedá — server to odmietne,
                        // tak to ani neponúkame.
                        disabled={
                          roleMutation.isPending || (u.id === user?.id && u.roles.includes("admin"))
                        }
                        onClick={() =>
                          roleMutation.mutate({
                            user_id: u.id,
                            role: "admin",
                            enabled: !u.roles.includes("admin"),
                          })
                        }
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <DetailUctu userId={detail} jaSom={user?.id} onClose={() => setDetail(null)} />

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.novy_pouzivatel")}</DialogTitle>
            <DialogDescription>
              {t("ui.ucet_vznikne_rovno_s_potvrdenym_e_mailom_tak")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("ui.meno_a_priezvisko")}</Label>
              <Input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.e_mail")}</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.heslo_aspon_8_znakov")}</Label>
              <Input
                type="text"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("ui.rola")}</Label>
              <Select
                value={form.role}
                onValueChange={(v) => setForm({ ...form, role: v as typeof form.role })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="organizer">{t("ui.organizator_c9f9")}</SelectItem>
                  <SelectItem value="admin">{t("ui.admin")}</SelectItem>
                  <SelectItem value="zamestnanec">
                    {t("ui.zamestnanec_admin_s_plnym_pristupom_dochadzk")}
                  </SelectItem>
                  <SelectItem value="user">{t("ui.bezny_pouzivatel")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(false)}>
              {t("ui.zrusit")}
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={
                createMutation.isPending ||
                !form.email ||
                form.password.length < 8 ||
                !form.full_name
              }
            >
              {createMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
              {t("ui.vytvorit_ucet")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <HromadnaLista
        vyber={vyber}
        nazovRiadku={(u) => u.email}
        export={{
          subor: "pouzivatelia",
          stlpce: [
            { nazov: "Meno", hodnota: (u) => u.full_name },
            { nazov: "E-mail", hodnota: (u) => u.email },
            { nazov: "Role", hodnota: (u) => u.roles.map((r) => ROLE_LABEL[r]).join(", ") },
            { nazov: "Podujatí", hodnota: (u) => u.events_count },
            { nazov: "Registrovaný", hodnota: (u) => u.created_at },
            { nazov: "Naposledy prihlásený", hodnota: (u) => u.last_sign_in_at },
          ],
        }}
      />
    </div>
  );
}

function RoleToggle({
  icon: Icon,
  label,
  active,
  disabled,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useI18n();
  return (
    <Button
      size="sm"
      variant={active ? "default" : "outline"}
      disabled={disabled}
      onClick={onClick}
      title={
        active
          ? t("ui.odobrat_rolu_x", { label: label })
          : t("ui.pridelit_rolu_x", { label: label })
      }
    >
      <Icon className="size-3.5 mr-1.5" />
      {label}
    </Button>
  );
}
