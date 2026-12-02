import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPack, listMockPackIds } from "@/lib/coursepack/registry";
import { ExamArena } from "@/components/arena/ExamArena";

export const metadata: Metadata = { title: "חדר המבחנים" };

export function generateStaticParams() {
  return listMockPackIds().map((id) => ({ packId: id }));
}

export default async function ArenaPage({ params }: { params: Promise<{ packId: string }> }) {
  const { packId } = await params;
  const pack = await getPack(packId);
  if (!pack) notFound();
  return <ExamArena pack={pack} />;
}
