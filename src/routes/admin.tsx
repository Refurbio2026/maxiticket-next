import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useAdminSekcie } from "@/hooks/use-admin-sekcie";
import { SEKCIE, sekciaCesty, smieDoSekcie } from "@/lib/admin-sekcie";
import { useEffect } from "react";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { Toaster } from "@/components/ui/sonner";
import { useAuth } from "@/hooks/use-auth";
import { DvojfazoveOverenie } from "@/components/admin/DvojfazoveOverenie";
import { OknoPrichodu } from "@/components/admin/DochadzkaOkna";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "eticketo.eu Admin Console" },
      { name: "description", content: "Interný admin systém pre ticketing platformu eticketo.eu." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { t } = useI18n();
  const { user, loading, isAdmin } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!user) navigate({ to: "/login" });
    else if (!isAdmin) navigate({ to: "/account" });
  }, [loading, user, isAdmin, navigate]);

  if (loading || !user || !isAdmin) {
    return (
      <div className="min-h-screen bg-background text-foreground grid place-items-center">
        <div className="text-sm text-muted-foreground">{t("ui.overujem_pristup")}</div>
      </div>
    );
  }

  return (
    <DvojfazoveOverenie>
      <div className="">
        <SidebarProvider
          style={
            { "--sidebar-width": "16rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties
          }
        >
          <div className="flex min-h-screen w-full bg-background text-foreground">
            <AdminSidebar />
            <SidebarInset className="flex min-w-0 flex-1 flex-col">
              <AdminTopbar />
              <main className="flex-1 p-4 md:p-6 lg:p-8">
                <StrazSekcie>
                  <Outlet />
                </StrazSekcie>
              </main>
            </SidebarInset>
          </div>
          <Toaster />
          <OknoPrichodu />
        </SidebarProvider>
      </div>
    </DvojfazoveOverenie>
  );
}

/** Stránka mimo sekcií obmedzeného admina — namiesto chýb zo servera jasná správa. */
function StrazSekcie({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const cesta = useRouterState({ select: (r) => r.location.pathname });
  const { sekcie, nacitane } = useAdminSekcie();
  if (!nacitane) return null;
  const sekcia = sekciaCesty(cesta);
  if (smieDoSekcie(sekcie, sekcia)) return <>{children}</>;
  const povolene = SEKCIE.filter((s) => sekcie?.includes(s.kluc));
  return (
    <div className="mx-auto max-w-lg py-16 text-center space-y-3">
      <h1 className="font-display text-2xl font-bold">{t("ui.sem_nemas_pristup")}</h1>
      <p className="text-muted-foreground">
        {t("ui.tvoj_admin_ucet_ma_opravnenie_len_na_vybrane")}
        {povolene.length ? `: ${povolene.map((s) => s.nazov).join(", ")}` : ""}
        {t("ui.o_dalsie_poziadaj_admina_so_sekciou_system")}
      </p>
      <Link to="/admin/manualy" className="text-primary hover:underline">
        {t("ui.manualy")}
      </Link>
    </div>
  );
}
