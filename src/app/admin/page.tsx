/**
 * /admin — скрытая админ-панель, только для vkostuk773@gmail.com.
 *
 * ЗАЩИТА В 2 СЛОЯ:
 * 1. Клиент (Sidebar/MobileMenu) даже не рисует ссылку левым.
 * 2. Сервер тут: getSessionUser() + isAdminEmail() → notFound() → 404.
 *    Даже если юзер угадает URL или подменит клиент, увидит 404.
 * 3. Любой серверный экшен админки должен ПЕРЕПРОВЕРЯТЬ isAdminEmail()
 *    перед записью — 404-страница не защита данных, а UX.
 *
 * РАЗДЕЛ БЕЗ МИГАНИЯ: ?section= читаем на сервере и отдаём в AdminScreen
 * пропсом — первый кадр сразу правильный (перезагрузка в кастомизации
 * не подсвечивает статистику на долю секунды).
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";
import { db } from "@/server/db";
import { AdminScreen } from "@/widgets/admin/AdminScreen";
import { parseAdminSection } from "@/widgets/admin/section";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  /** Next 15: searchParams асинхронные — всегда await */
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const user = await getSessionUser();
  // P0-2: охрана по роли из БД, а не по строке email из сессии.
  const full = user ? await db.accounts.findById(user.id) : undefined;
  if (!isAdminAccount(full)) notFound();
  const sp = await searchParams;
  const raw = Array.isArray(sp.section) ? sp.section[0] : sp.section;
  const initialSection = parseAdminSection(raw);
  // Suspense — для useSearchParams внутри (?section= переживает перезагрузку)
  return (
    <Suspense>
      <AdminScreen initialSection={initialSection} />
    </Suspense>
  );
}
