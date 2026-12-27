// API a webhooky organizátora — vlastné kľúče a webhooky.
import { createFileRoute } from "@tanstack/react-router";
import { ApiSprava } from "@/components/api/ApiSprava";

export const Route = createFileRoute("/organizer/api")({ component: () => <ApiSprava /> });
