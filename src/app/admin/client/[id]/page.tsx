/**
 * /admin/client/[id] — управление клиентом (только для админа).
 *
 * Защита та же, что у /admin: не-админ видит 404.
 * id берём из сегментов на сервере и отдаём пропсом (без useParams).
 */
import { notFound } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { isAdminEmail } from "@/server/auth/admin";
import { ClientManage } from "@/widgets/admin/ClientManage";

export const dynamic = "force-dynamic";

export default async function AdminClientPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!isAdminEmail(user?.email)) notFound();
  const { id } = await params;
  return <ClientManage clientId={id} />;
}
