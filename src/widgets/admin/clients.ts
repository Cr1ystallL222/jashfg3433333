/**
 * Тип клиента в админке — shared между списком (AdminScreen) и страницей
 * управления (ClientManage). Поля note/pinned отдаёт только admin-API.
 */

export interface AdminClient {
  id: string;
  login: string;
  email: string | null;
  createdAt: string;
  clientCode: string;
  note?: string;
  pinned?: boolean;
  /** Заблокирован админом (вход запрещён) */
  banned?: boolean;
  /** Баланс в центах (для карточки управления) */
  balanceCents?: number;
  /** Сделки и объём из леджера (вид trade) */
  trades?: number;
  volumeCents?: number;
  /** Личные лимиты в центах, 0 — без лимита */
  minDepositCents?: number;
  minWithdrawCents?: number;
}
