import { createFileRoute } from "@tanstack/react-router";
import { ManualStranka } from "@/components/manualy/ManualStranka";

export const Route = createFileRoute("/organizer/manual")({
  head: () => ({ meta: [{ title: "Manuál pre organizátorov · eticketo.eu" }] }),
  component: () => <ManualStranka manual="organizator" />,
});
