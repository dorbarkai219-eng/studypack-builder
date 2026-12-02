import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPack, listMockPackIds } from "@/lib/coursepack/registry";
import { UniverseView } from "@/components/universe/UniverseView";

export const metadata: Metadata = { title: "עולם הידע" };

export function generateStaticParams() {
  return listMockPackIds().map((id) => ({ packId: id }));
}

export default async function UniversePage({ params }: { params: Promise<{ packId: string }> }) {
  const { packId } = await params;
  const pack = await getPack(packId);
  if (!pack) notFound();
  return <UniverseView pack={pack} />;
}
