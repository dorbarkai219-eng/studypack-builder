import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPack, listMockPackIds } from "@/lib/coursepack/registry";
import { LearnCenter } from "@/components/learn/LearnCenter";

export const metadata: Metadata = { title: "מרכז הלמידה" };

export function generateStaticParams() {
  return listMockPackIds().map((id) => ({ packId: id }));
}

export default async function LearnPage({ params }: { params: Promise<{ packId: string }> }) {
  const { packId } = await params;
  const pack = await getPack(packId);
  if (!pack) notFound();
  return <LearnCenter pack={pack} />;
}
