import { createFileRoute } from "@tanstack/react-router";
import { ManualStranka } from "@/components/manualy/ManualStranka";

export const Route = createFileRoute("/admin/manualy/admin")({
  head: () => ({ meta: [{ title: "Manuál pre adminov · eticketo.eu Admin" }] }),
  component: () => <ManualStranka manual="admin" />,
});
