import { createFileRoute } from "@tanstack/react-router";
import { ManualStranka } from "@/components/manualy/ManualStranka";

// Admin vidí aj manuál, ktorý dostávajú organizátori — aby vedel, čo im radí.
export const Route = createFileRoute("/admin/manualy/organizator")({
  head: () => ({ meta: [{ title: "Manuál pre organizátorov · eticketo.eu Admin" }] }),
  component: () => <ManualStranka manual="organizator" />,
});
