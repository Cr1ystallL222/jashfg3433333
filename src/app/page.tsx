/**
 * Главная `/` — новая витрина как в оригинале.
 *
 * Данные стримятся: скелетон виден МГНОВЕННО (первый байт не ждёт API),
 * живые коллекции/токены подливаются Suspense-границей по готовности
 * (см. server/cache.ts: тёплый кеш — сразу, холодный — скелетон + фон).
 * SEO: контент всё равно в HTML, просто чуть позже.
 */
import { Suspense } from "react";
import { HomeScreen } from "@/widgets/home/HomeScreen";
import { HomeSkeleton } from "@/widgets/home/HomeSkeleton";
import { listCollectionsServer, getHeroCollections } from "@/server/opensea";
import { listTokensServer } from "@/server/tokens";

async function HomeData() {
  const [collections, tokens, heroSlides] = await Promise.all([
    listCollectionsServer({ limit: 50 }),
    listTokensServer(8),
    getHeroCollections(),
  ]);
  return <HomeScreen collections={collections} tokens={tokens} heroSlides={heroSlides} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeData />
    </Suspense>
  );
}
