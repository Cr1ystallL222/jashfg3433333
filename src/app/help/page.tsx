/**
 * Страница `/help` — серверный враппер (SEO-title) + клиентский Help-центр.
 */
import type { Metadata } from "next";
import { HelpPage } from "@/widgets/help/HelpPage";

export const metadata: Metadata = {
  title: "Помощь — OpenSea",
};

export default function HelpRoute() {
  return <HelpPage />;
}
