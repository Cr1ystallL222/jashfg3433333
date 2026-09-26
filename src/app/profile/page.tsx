/**
 * Страница `/profile` — серверный враппер (SEO-title) + клиентский
 * `ProfilePage` (сессия, данные и тексты — на клиенте).
 */
import type { Metadata } from "next";
import { ProfilePage } from "@/widgets/profile/ProfilePage";

export const metadata: Metadata = {
  title: "Профиль — OpenSea",
};

export default function ProfileRoute() {
  return <ProfilePage />;
}
