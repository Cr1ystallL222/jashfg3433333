/**
 * Аватар залогиненного — тот же, что в Settings / Profile.
 *
 * - Если юзер загрузил картинку (avatarImage) — показываем её.
 * - Иначе — детерминированный PixelAvatar по ID аккаунта
 *   (один аккаунт = один рисунок навсегда).
 *
 * Используется в шапке (ПК + мобайл) и шторке MobileMenu,
 * чтобы везде был один и тот же кружок как на скрине.
 */
"use client";

import { PixelAvatar } from "@/shared/ui/PixelAvatar";
import type { SessionUser } from "./useSession";

export function UserAvatar({
  user,
  size = 28,
}: {
  user: Pick<SessionUser, "id" | "login" | "avatarImage">;
  size?: number;
}) {
  if (user.avatarImage) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={user.avatarImage}
        alt={user.login}
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          objectFit: "cover",
          flexShrink: 0,
          display: "block",
        }}
      />
    );
  }
  return <PixelAvatar seed={user.id || user.login} size={size} />;
}
