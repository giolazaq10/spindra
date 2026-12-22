import type { PremiumFrame } from "./premiumSlots";
export type AstraPhase =
  "idle" | "charging" | "drop" | "match" | "portal" | "settled";
export type AstraStep = {
  at: number;
  index: number;
  phase: AstraPhase | "finish";
};
/** Presentation timing only. Each board is the complete confirmed board from the server. */
export function astraTimeline(
  frames: PremiumFrame[],
  elapsed: number,
  quick = false,
  reduced = false,
): AstraStep[] {
  if (!frames.length) return [{ at: 0, index: 0, phase: "finish" }];
  if (reduced)
    return [
      { at: 0, index: frames.length - 1, phase: "match" },
      { at: 20, index: frames.length - 1, phase: "finish" },
    ];
  const start = Math.max(0, (quick ? 100 : 360) - Math.max(0, elapsed)),
    interval = quick ? 140 : 1120;
  const steps: AstraStep[] = [];
  frames.forEach((frame, index) => {
    const at = start + index * interval;
    steps.push(
      { at, index, phase: "drop" },
      { at: at + (quick ? 70 : 450), index, phase: "match" },
    );
    if (index < frames.length - 1)
      steps.push({ at: at + (quick ? 100 : 850), index, phase: "portal" });
    else
      steps.push({
        at: at + (quick ? 110 : frame.wins.length ? 940 : 650),
        index,
        phase: "finish",
      });
  });
  return steps;
}
export function astraAwards(
  frames: PremiumFrame[],
  stake: number,
  returned: number,
) {
  let rate = 0,
    previous = 0;
  return frames.map((frame) => {
    rate += frame.rate;
    const cumulative = Math.min(returned, Math.floor((stake * rate) / 100));
    const award = Math.max(0, cumulative - previous);
    previous = cumulative;
    return { award, cumulative };
  });
}
export const crystalNames = [
  "Opal",
  "Aqua",
  "Amethyst",
  "Citrine",
  "Ruby",
  "Emerald",
  "Nova",
];
export const crystalColors = [
  "#e7edff",
  "#65e8ff",
  "#b393ff",
  "#ffcf72",
  "#ff7f9a",
  "#71ebbc",
  "#e9a4ff",
];
