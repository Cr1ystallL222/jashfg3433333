/**
 * /admin/client/[id] — управление клиентом (только для админа).
 *
 * Защита та же, что у /admin: не-админ видит 404.
 * id берём из сегментов на сервере и отдаём пропсом (без useParams).
 */
import { notFound } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";
import { db } from "@/server/db";
import { ClientManage } from "@/widgets/admin/ClientManage";

export const dynamic = "force-dynamic";

export default async function AdminClientPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  const full = user ? await db.accounts.findById(user.id) : undefined;
  if (!isAdminAccount(full)) notFound();
  const { id } = await params;
  return <ClientManage clientId={id} />;
}
