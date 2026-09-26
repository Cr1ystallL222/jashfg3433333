/**
 * Страница `/support` — серверный враппер (SEO-title) + клиентская форма.
 */
import type { Metadata } from "next";
import { SupportPage } from "@/widgets/help/SupportPage";

export const metadata: Metadata = {
  title: "Поддержка — OpenSea",
};

export default function SupportRoute() {
  return <SupportPage />;
}
