import { AppWindow, Monitor, Smartphone } from "lucide-react";

export const platforms = [
  { id: "web", icon: AppWindow, projectLabel: "Web development" },
  { id: "mobile", icon: Smartphone, projectLabel: "Android / iOS development" },
  { id: "desktop", icon: Monitor, projectLabel: "Desktop app development" },
] as const;

export type Platform = (typeof platforms)[number]["id"];
