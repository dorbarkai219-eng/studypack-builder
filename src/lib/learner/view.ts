import type { CoursePack } from "@/lib/coursepack/schema";
import { topicMastery } from "@/lib/learner/mastery";
import { buildMountain, type MountainCell } from "@/lib/learner/mountain";
import {
  buildTunnel,
  daysLeft,
  examDateOf,
  feasibility,
  rankActions,
  type Feasibility,
  type NextAction,
  type TunnelStation,
} from "@/lib/learner/plan";
import { computeReadiness, type Readiness } from "@/lib/learner/readiness";
import type { LearnerState, TopicMastery } from "@/lib/learner/types";

/** Everything the Learning Center renders — one pure derivation of the event log. */
export interface LearnerView {
  topics: TopicMastery[];
  readiness: Readiness;
  actions: NextAction[];
  tunnel: TunnelStation[];
  feasibility: Feasibility;
  mountain: MountainCell[];
  examDate: string;
  daysLeft: number;
  synthetic: boolean;
  totalEvents: number;
}

export function computeLearnerView(pack: CoursePack, state: LearnerState, now: number): LearnerView {
  const events = state.events.filter((e) => e.packId === pack.course.id);
  const topics = topicMastery(pack, events, now);
  const ctx = { pack, topics, events, settings: state.settings, now };
  return {
    topics,
    readiness: computeReadiness(topics, events, now),
    actions: rankActions(ctx),
    tunnel: buildTunnel(ctx),
    feasibility: feasibility(ctx),
    mountain: buildMountain(pack, events, now),
    examDate: examDateOf(ctx),
    daysLeft: daysLeft(ctx),
    synthetic: events.some((e) => e.synthetic),
    totalEvents: events.length,
  };
}
