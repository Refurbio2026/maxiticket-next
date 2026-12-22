import { useState } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { Bell, ChevronRight, Settings, LogOut, User } from "lucide-react";
import { OknoOdchodu, useMojaDochadzka } from "@/components/admin/DochadzkaOkna";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getOperationsHealth } from "@/lib/health.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import { useI18n } from "@/hooks/use-i18n";

const labels: Record<string, string> = {
  admin: "Admin",
  eticketo: "eticketo.eu",
  billing: "Zostavy / fakturovanie",
  protocols: "Vyúčtovacie protokoly",
  costs: "Náklady organizátorov",
  organizers: "Organizátori",
  payments: "Platby organizátorom",
  tickets: "Vstupenky organizátorov",
  control: "Kontrola zostavy",
  devices: "Zariadenia / čítačky",
  "accounting-bank": "Účtovanie / banka",
  "accounting-report": "Účtovanie / report",
  "accounting-checks": "Účtovanie / kontroly",
  "refund-types": "Typy refundácií",
  balances: "Bilancie",
  events: "Podujatia",
  dates: "Termíny",
  "hall-layouts": "Rozloženia haly",
  venues: "Miesta konania",
  coupons: "Zľavové kupóny",
  sales: "Predaj",
  cancellations: "Storno",
  notes: "Poznámky",
  data: "Dáta",
  categories: "Kategórie podujatí",
  groups: "Skupiny podujatí",
  "price-categories": "Cenové kategórie",
  "discount-categories": "Kategórie zliav",
  discounts: "Zľavy",
  sectors: "Sektor / Loc1",
  rows: "Rad / Loc2",
  sides: "Strana / Side",
  performers: "Účinkujúci",
  content: "Obsah / stránky",
  finance: "Financie",
  stats: "Štatistiky",
  system: "Systém",
  "email-templates": "Emailové šablóny",
  users: "Používatelia",
  reports: "Reporty",
  avf: "AVF Reporty",
};

// Ten istý posledný segment znamená v rôznych sekciách niečo iné. Bez tohto
// hlásili „Platby organizátorom" aj /admin/finance/payments
// a /admin/system/payments.
const labelsPodlaCesty: Record<string, string> = {
  "/admin/finance/payments": "Online platby",
  "/admin/system/payments": "Platobné brány",
  "/admin/system/health": "Prevádzka",
};

export function AdminTopbar() {
  const { t } = useI18n();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const segments = path.split("/").filter(Boolean);
  const { user, signOut } = useAuth();
  const nacitajPrevadzku = useServerFn(getOperationsHealth);
  const prevadzka = useQuery({
    queryKey: ["prevadzka-zvoncek"],
    queryFn: () => nacitajPrevadzku({ data: { hours: 72 } }),
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
    enabled: user?.role === "admin",
  });
  const zavady = prevadzka.data?.zavady ?? [];
  const navigate = useNavigate();

  const initials = (user?.full_name || user?.email || "AD")
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const odhlas = async () => {
    setOknoOdchodu(false);
    await signOut();
    toast.success(t("ui.odhlaseny"));
    navigate({ to: "/login", replace: true });
  };
  // Zamestnanec pri odhlásení vyplní denný súhrn práce (dochádzka).
  const dochadzka = useMojaDochadzka();
  const [oknoOdchodu, setOknoOdchodu] = useState(false);
  const handleLogout = async () => {
    if (dochadzka.data?.zamestnanec) setOknoOdchodu(true);
    else await odhlas();
  };

  return (
    <>
      <OknoOdchodu
        otvorene={oknoOdchodu}
        onOpenChange={setOknoOdchodu}
        poUlozeni={() => void odhlas()}
        bezZaznamu={() => void odhlas()}
      />
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-border/40 bg-background/80 px-4 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60 md:px-6">
        <SidebarTrigger className="-ml-1" />

        <Breadcrumb className="hidden md:block">
          <BreadcrumbList>
            {segments.map((seg, i) => {
              const isLast = i === segments.length - 1;
              const url = "/" + segments.slice(0, i + 1).join("/");
              const label = labelsPodlaCesty[url] ?? labels[seg] ?? seg;
              return (
                <BreadcrumbItem key={url}>
                  {i > 0 && (
                    <BreadcrumbSeparator>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </BreadcrumbSeparator>
                  )}
                  {isLast ? (
                    <BreadcrumbPage className="font-medium">{label}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild>
                      <Link to={url} className="text-muted-foreground hover:text-foreground">
                        {label}
                      </Link>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>

        <div className="ml-auto flex min-w-0 items-center gap-2">
          <ThemeToggle className="h-9 w-9" />

          {/* Upozornenia = skutočné zistenia z Prevádzky. Predtým tu bolo
            natvrdo „7" a vymyslené správy (MeloFest, SCAN-04 offline). */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative h-9 w-9"
                aria-label={t("ui.upozornenia")}
              >
                <Bell className="h-4 w-4" />
                {zavady.length > 0 && (
                  <Badge
                    className={`absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 text-[10px] font-bold ${
                      zavady.some((z) => z.uroven === "chyba")
                        ? "bg-destructive text-destructive-foreground"
                        : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {zavady.length}
                  </Badge>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
              <DropdownMenuLabel>{t("ui.prevadzka")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {zavady.length === 0 ? (
                <div className="px-2 py-3 text-sm text-muted-foreground">
                  {prevadzka.isLoading
                    ? t("ui.nacitavam")
                    : t("ui.vsetko_bezi_bez_zistenych_problemov")}
                </div>
              ) : (
                zavady.slice(0, 6).map((z, i) => (
                  <DropdownMenuItem key={i} asChild className="py-3">
                    <Link to="/admin/system/health" className="flex flex-col items-start gap-1">
                      <div className="flex w-full items-start gap-2">
                        <span
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                            z.uroven === "chyba" ? "bg-destructive" : "bg-primary"
                          }`}
                        />
                        <div className="flex-1 text-sm">
                          {z.nazov}
                          {z.pocet > 0 && ` (${z.pocet})`}
                        </div>
                      </div>
                      <span className="ml-3.5 line-clamp-2 text-xs text-muted-foreground">
                        {z.detail}
                      </span>
                    </Link>
                  </DropdownMenuItem>
                ))
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/admin/system/health">{t("ui.otvorit_prevadzku")}</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex min-w-0 items-center gap-2 rounded-lg border border-border/40 bg-muted/30 px-2 py-1 hover:bg-muted/60 transition">
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-gradient-flame text-primary-foreground text-xs font-bold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden min-w-0 text-left leading-tight md:block">
                  <div className="max-w-[10rem] truncate text-xs font-semibold">
                    {user?.full_name || user?.email || t("ui.admin")}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {user?.role === "admin" ? t("ui.super_admin") : (user?.role ?? "")}
                  </div>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{t("ui.moj_ucet")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/account">
                  <User className="mr-2 h-4 w-4" />
                  {t("ui.profil")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/admin/system/payments">
                  <Settings className="mr-2 h-4 w-4" />
                  {t("ui.nastavenia_systemu")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  handleLogout();
                }}
                className="text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 h-4 w-4" />
                {t("ui.odhlasit_sa")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </>
  );
}
