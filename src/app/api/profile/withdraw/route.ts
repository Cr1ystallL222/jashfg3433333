/** POST /api/profile/withdraw — вывод (логика в server/profile-money.ts). */
import "server-only";

import { NextRequest } from "next/server";
import { handleMoney } from "@/server/profile-money";

export async function POST(req: NextRequest): Promise<Response> {
  return handleMoney(req, "withdraw");
}
