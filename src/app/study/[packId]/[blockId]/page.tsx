import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPack, listMockPackIds } from "@/lib/coursepack/registry";
import { StudyView } from "@/components/study/StudyView";

export async function generateStaticParams() {
  const out: { packId: string; blockId: string }[] = [];
  for (const id of listMockPackIds()) {
    const pack = await getPack(id);
    for (const b of pack?.blocks ?? []) out.push({ packId: id, blockId: b.id });
  }
  return out;
}

export async function generateMetadata({ params }: { params: Promise<{ packId: string; blockId: string }> }): Promise<Metadata> {
  const { packId, blockId } = await params;
  const pack = await getPack(packId);
  const b = pack?.blocks.find((x) => x.id === blockId);
  return { title: b ? `${b.title} · ${pack?.course.title}` : "לימוד" };
}

export default async function StudyPage({ params }: { params: Promise<{ packId: string; blockId: string }> }) {
  const { packId, blockId } = await params;
  const pack = await getPack(packId);
  const block = pack?.blocks.find((b) => b.id === blockId);
  if (!pack || !block) notFound();
  return <StudyView key={block.id} pack={pack} blockId={block.id} />;
}
