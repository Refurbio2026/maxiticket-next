import { createFileRoute } from "@tanstack/react-router";
import { SprievodcaPodujatia } from "@/components/events/SprievodcaPodujatia";

export const Route = createFileRoute("/organizer/events/sprievodca")({
  component: SprievodcaPodujatia,
});
