// Sekcie prihláseného admina (`null` = plný prístup). Len pre menu a stráž
// stránok — skutočnú kontrolu robí server (requireSupabaseAuth).
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { mojeAdminSekcie } from "@/lib/users.functions";
import { useAuth } from "@/hooks/use-auth";

export function useAdminSekcie(): { sekcie: string[] | null; nacitane: boolean } {
  const { user, isAdmin } = useAuth();
  const nacitaj = useServerFn(mojeAdminSekcie);
  const q = useQuery({
    queryKey: ["moje-admin-sekcie", user?.id],
    queryFn: () => nacitaj(),
    enabled: !!user && isAdmin,
    staleTime: 60_000,
  });
  return { sekcie: q.data?.sekcie ?? null, nacitane: !q.isLoading };
}
