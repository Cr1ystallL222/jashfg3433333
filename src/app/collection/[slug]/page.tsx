/**
 * Страница коллекции `/collection/[slug]` — тонкий серверный враппер:
 * грузит данные + отдаёт SEO-metadata, а разметку рисует клиентский
 * `CollectionDetail` (там подписи из словарей).
 *
 * Неизвестный slug → `notFound()` (страница 404).
 */
import { notFound } from "next/navigation";
import { CollectionDetail } from "@/widgets/CollectionDetail";
import { getCollectionServer } from "@/server/opensea";
import { mockNfts } from "@/entities/nft/mocks";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCollectionServer(slug);
  return { title: c ? `${c.name} — OpenSea` : "Коллекция не найдена — OpenSea" };
}

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const collection = await getCollectionServer(slug);
  if (!collection) notFound();

  const nfts = mockNfts(collection.slug, 12);
  return <CollectionDetail collection={collection} nfts={nfts} />;
}
