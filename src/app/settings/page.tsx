/**
 * `/settings?section=` — настройки аккаунта.
 *
 * Серверный враппер: сам виджет клиентский (query через useSearchParams),
 * поэтому Suspense-граница обязательна (требование Next 15).
 */
import { Suspense } from "react";
import { SettingsPage } from "@/widgets/settings/SettingsPage";

export default function SettingsRoute() {
  return (
    <Suspense>
      <SettingsPage />
    </Suspense>
  );
}
