import { Link, useRouterState } from "@tanstack/react-router";
import { Wordmark } from "@/components/site/Wordmark";
import { useAdminSekcie } from "@/hooks/use-admin-sekcie";
import { sekciaCesty, smieDoSekcie } from "@/lib/admin-sekcie";
import {
  LayoutDashboard,
  Wand2,
  Receipt,
  FileText,
  Wallet,
  Users,
  Activity,
  Globe,
  CreditCard,
  Ticket,
  ShieldCheck,
  Scan,
  Landmark,
  ClipboardList,
  CheckSquare,
  RotateCcw,
  Scale,
  CalendarDays,
  CalendarClock,
  LayoutGrid,
  MapPin,
  Tag,
  ShoppingCart,
  Ban,
  Repeat,
  StickyNote,
  Layers,
  FolderTree,
  DollarSign,
  Percent,
  PercentSquare,
  Grid3x3,
  Rows,
  SplitSquareHorizontal,
  Star,
  FileCode,
  BarChart3,
  Mail,
  UserCog,
  FileBarChart,
  Truck,
  TrendingUp,
  Megaphone,
  Handshake,
  KeyRound,
  HelpCircle,
  Banknote,
  History,
  UserPlus,
  UserCheck,
  BookOpen,
  Library,
  Clock,
  FileSignature,
  HardDrive,
  Palette,
  Building2,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useI18n } from "@/hooks/use-i18n";

type Item = {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  /**
   * Stránka funguje, ale ukladá do localStorage prehliadača, nie do databázy.
   * Iný počítač = iné dáta, server o nich nevie.
   */
  local?: boolean;
};
type Group = { label: string; items: Item[] };

/** Bodka za názvom hovorí, či stránka beží na databáze, alebo len v prehliadači. */
function StatusDot({ item }: { item: Item }) {
  const { t } = useI18n();
  return (
    <span
      className={
        item.local
          ? "ml-auto size-1.5 shrink-0 rounded-full border border-amber-500"
          : "ml-auto size-1.5 shrink-0 rounded-full bg-emerald-500"
      }
      title={
        item.local
          ? t("ui.funguje_ale_data_sa_ukladaju_len_do_tohto_pr")
          : t("ui.hotove_bezi_na_databaze")
      }
    />
  );
}

const groups: Group[] = [
  {
    label: "Prehľad",
    items: [{ title: "Dashboard", url: "/admin", icon: LayoutDashboard }],
  },
  {
    label: "Dochádzka",
    items: [{ title: "Dochádzka", url: "/admin/dochadzka", icon: Clock }],
  },
  {
    label: "eticketo.eu",
    items: [
      { title: "Zostavy / fakturovanie", url: "/admin/eticketo/billing", icon: Receipt },
      { title: "Vyúčtovacie protokoly", url: "/admin/eticketo/protocols", icon: FileText },
      { title: "Náklady organizátorov", url: "/admin/eticketo/costs", icon: Wallet },
      { title: "Organizátori", url: "/admin/eticketo/organizers", icon: Users },
      { title: "Subdomény", url: "/admin/eticketo/subdomeny", icon: Globe },
      { title: "Nový organizátor", url: "/admin/eticketo/organizer-new", icon: UserPlus },
      {
        title: "Žiadosti organizátorov",
        url: "/admin/eticketo/organizer-approvals",
        icon: UserCheck,
      },
      { title: "Platby organizátorom", url: "/admin/eticketo/payments", icon: CreditCard },
      { title: "Vstupenky organizátorov", url: "/admin/eticketo/tickets", icon: Ticket },
      { title: "Kontrola zostavy", url: "/admin/eticketo/control", icon: ShieldCheck },
      { title: "Zariadenia / čítačky", url: "/admin/eticketo/devices", icon: Scan },
      { title: "Starý systém", url: "/admin/eticketo/om-predaj", icon: History },
      {
        title: "Účtovanie / výpisy z banky",
        url: "/admin/eticketo/accounting-bank",
        icon: Landmark,
      },
      {
        title: "Nespárované platby",
        url: "/admin/eticketo/bank-unmatched",
        icon: HelpCircle,
      },
      {
        title: "Vrátenia prevodom",
        url: "/admin/eticketo/refund-transfers",
        icon: Banknote,
      },
      {
        title: "Účtovanie / report",
        url: "/admin/eticketo/accounting-report",
        icon: ClipboardList,
      },
      {
        title: "Účtovanie / kontroly",
        url: "/admin/eticketo/accounting-checks",
        icon: CheckSquare,
      },
      {
        title: "Typy refundácií",
        url: "/admin/eticketo/refund-types",
        icon: RotateCcw,
      },
      { title: "Bilancie", url: "/admin/eticketo/balances", icon: Scale },
    ],
  },
  {
    label: "Zmluvy",
    items: [
      { title: "Zmluvy", url: "/admin/zmluvy", icon: FileSignature },
      { title: "Žiadosti o whitelabel", url: "/admin/whitelabel", icon: Palette },
      { title: "Whitelabel tenanti", url: "/admin/whitelabel/tenanti", icon: Building2 },
      { title: "Google Disk", url: "/admin/google-disk", icon: HardDrive },
    ],
  },
  {
    label: "Podujatia",
    items: [
      { title: "Podujatia", url: "/admin/events/events", icon: CalendarDays },
      { title: "Termíny", url: "/admin/events/dates", icon: CalendarClock },
      { title: "Editor hál", url: "/admin/events/venue-layouts", icon: LayoutGrid },
      { title: "Miesta konania", url: "/admin/events/venues", icon: MapPin },
      { title: "Zľavové kupóny", url: "/admin/events/coupons", icon: Tag },
      { title: "Dizajn vstupenky", url: "/admin/events/ticket-design", icon: Palette },
    ],
  },
  {
    label: "Predaj",
    items: [
      { title: "Predaj", url: "/admin/sales/sales", icon: ShoppingCart },
      { title: "Platby", url: "/admin/sales/payments", icon: CreditCard },
      { title: "Zásielky", url: "/admin/sales/posta", icon: Truck },
      { title: "Storno", url: "/admin/sales/cancellations", icon: Ban },
      { title: "Burza", url: "/admin/sales/burza", icon: Repeat },
      { title: "Poznámky", url: "/admin/sales/notes", icon: StickyNote },
    ],
  },
  {
    label: "POS / Pokladňa",
    items: [
      { title: "Pokladne", url: "/admin/pos/cashiers", icon: Users },
      { title: "Predaje", url: "/admin/pos/sales", icon: ShoppingCart },
      { title: "Uzávierky", url: "/admin/pos/closings", icon: ClipboardList },
      { title: "Terminály", url: "/admin/pos/terminals", icon: Scan },
      { title: "ORP / eKasa", url: "/admin/pos/fiscal", icon: Receipt },
    ],
  },
  {
    label: "Dáta",
    items: [
      { title: "Kategórie podujatí", url: "/admin/data/categories", icon: Layers },
      { title: "Skupiny podujatí", url: "/admin/data/groups", icon: FolderTree },
      { title: "Cenové kategórie", url: "/admin/data/price-categories", icon: DollarSign },
      { title: "Účinkujúci", url: "/admin/data/performers", icon: Star },
      { title: "Obsah / stránky", url: "/admin/data/content", icon: FileCode },
    ],
  },
  {
    label: "Financie",
    items: [
      { title: "Online platby", url: "/admin/finance/payments", icon: CreditCard },
      { title: "Štatistiky", url: "/admin/finance/stats", icon: BarChart3 },
    ],
  },
  {
    label: "Marketing",
    items: [
      { title: "Reklamné kampane", url: "/admin/marketing", icon: Megaphone },
      { title: "Marketing podujatí", url: "/admin/events/marketing", icon: Megaphone },
      { title: "Automatizácia", url: "/admin/marketing-automation", icon: Wand2 },
      { title: "Google Analytics", url: "/admin/google-analytics", icon: TrendingUp },
      { title: "Google Ads", url: "/admin/google-ads", icon: TrendingUp },
      { title: "Meta Ads", url: "/admin/meta-ads", icon: Megaphone },
      { title: "Príspevky a Google", url: "/admin/socialne-prispevky", icon: Megaphone },
      { title: "Newsletter", url: "/admin/newsletter", icon: Mail },
      { title: "Partneri predaja", url: "/admin/partneri-predaja", icon: Handshake },
    ],
  },
  {
    label: "Systém",
    items: [
      { title: "Prevádzka", url: "/admin/system/health", icon: Activity },
      { title: "Affiliate partneri", url: "/admin/system/affiliate", icon: Globe },
      { title: "Integrácie", url: "/admin/system/payments", icon: CreditCard },
      { title: "Verejné API", url: "/admin/system/api", icon: KeyRound },
      { title: "Wallet nastavenia", url: "/admin/system/wallet", icon: Wallet },
      { title: "Emailové šablóny", url: "/admin/system/email-templates", icon: Mail },
      { title: "Používatelia", url: "/admin/system/users", icon: UserCog },
    ],
  },
  {
    label: "Reporty",
    items: [{ title: "Reporty predajov", url: "/admin/reports/sales", icon: TrendingUp }],
  },
  {
    label: "Manuály",
    items: [
      { title: "Všetky manuály", url: "/admin/manualy", icon: Library },
      { title: "Manuál pre adminov", url: "/admin/manualy/admin", icon: BookOpen },
      { title: "Manuál pre organizátorov", url: "/admin/manualy/organizator", icon: BookOpen },
    ],
  },
];

export function AdminSidebar() {
  const { t } = useI18n();
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const currentPath = useRouterState({ select: (r) => r.location.pathname });

  // Skrývajú sa len sekcie, na ktoré obmedzený admin nemá oprávnenie
  // (admin-sekcie.ts). Stav je vidieť na bodke za názvom: plná = beží na
  // databáze, dutá = ukladá len do prehliadača.
  const { sekcie } = useAdminSekcie();
  const visibleGroups = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => smieDoSekcie(sekcie, sekciaCesty(i.url))) }))
    .filter((g) => g.items.length > 0);
  // Svieti len položka s najdlhšou zhodou — inak by /admin/marketing svietilo
  // aj na /admin/marketing-automation a zoznam manuálov aj na jednom manuáli.
  const aktivnaUrl =
    currentPath === "/admin"
      ? "/admin"
      : groups
          .flatMap((g) => g.items.map((i) => i.url))
          .filter((u) => u !== "/admin" && currentPath.startsWith(u))
          .sort((a, b) => b.length - a.length)[0];
  const all = groups.flatMap((g) => g.items);
  const localCount = all.filter((i) => i.local).length;
  const liveCount = all.length - localCount;

  return (
    <Sidebar collapsible="icon" className="border-r border-border/40">
      <SidebarHeader className="border-b border-border/40 px-4 py-4">
        <Link to="/admin" className="flex items-center gap-2.5">
          {collapsed ? (
            <img
              src="/brand/eticketo-ikona.svg"
              alt={t("ui.eticketo_eu_eb57")}
              width={512}
              height={512}
              className="h-9 w-9 shrink-0"
            />
          ) : (
            <div className="flex flex-col gap-1 leading-tight">
              <Wordmark className="h-7" />
              <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                {t("ui.admin_console")}
              </span>
            </div>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2 py-2">
        {visibleGroups.map((group) => (
          <SidebarGroup key={group.label}>
            {!collapsed && (
              <SidebarGroupLabel className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                {t(group.label)}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = item.url === aktivnaUrl;
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        className="data-[active=true]:bg-primary/15 data-[active=true]:text-primary data-[active=true]:font-semibold hover:bg-muted/60"
                      >
                        <Link to={item.url} className="flex items-center gap-2.5">
                          <item.icon className="h-4 w-4 shrink-0" />
                          {!collapsed && (
                            <>
                              <span className="truncate text-sm">{t(item.title)}</span>
                              <StatusDot item={item} />
                            </>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {!collapsed && (
        <SidebarFooter className="border-t border-border/40 px-3 py-3">
          <div className="space-y-1.5 px-2 text-[11px] leading-snug text-muted-foreground">
            <div className="flex items-center gap-2">
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>
                <span className="font-semibold text-foreground">{liveCount}</span>{" "}
                {t("ui.hotovych_bezia_na_databaze")}
              </span>
            </div>
            {localCount > 0 && (
              <div className="flex items-center gap-2">
                <span className="size-1.5 shrink-0 rounded-full border border-amber-500" />
                <span>
                  <span className="font-semibold text-foreground">{localCount}</span>{" "}
                  {t("ui.len_v_prehliadaci_data_sa_neukladaju_na_serv")}
                </span>
              </div>
            )}
          </div>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}
