/**
 * Страница `/academy` — серверный враппер (SEO-title) + клиентская Академия.
 */
import type { Metadata } from "next";
import { AcademyPage } from "@/widgets/academy/AcademyPage";

export const metadata: Metadata = {
  title: "Академия — OpenSea",
};

export default function AcademyRoute() {
  return <AcademyPage />;
}
