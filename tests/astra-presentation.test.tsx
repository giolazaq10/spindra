import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { JSDOM } from "jsdom";
import { astraTimeline, astraAwards } from "../src/lib/astraPresentation";
import type { PremiumFrame } from "../src/lib/premiumSlots";
import { originals } from "../src/lib/catalog";
import PremiumSlots, {
  type PremiumResult,
} from "../src/components/PremiumSlots";
import type { Controls } from "../src/components/OriginalGame";
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://fixture.invalid",
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: dom.window.navigator,
});
const { render, screen, fireEvent, act, cleanup } =
  await import("@testing-library/react");
function board(symbol?: number) {
  const options = Array.from({ length: 7 }, (_, i) => i).filter(
    (i) => i !== symbol,
  );
  return Array.from({ length: 6 }, (_, x) =>
    Array.from({ length: 5 }, (_, y) =>
      symbol !== undefined && x * 5 + y < 8
        ? symbol
        : options[(x * 5 + y) % options.length],
    ),
  );
}
const frames: PremiumFrame[] = [0, 2, undefined].map((symbol, i) => ({
  grid: board(symbol),
  wins:
    symbol === undefined
      ? []
      : [
          {
            symbol,
            count: 8,
            rate: (i + 1) * 110,
            cells: Array.from({ length: 8 }, (_, j) => [
              Math.floor(j / 5),
              j % 5,
            ]),
          },
        ],
  rate: symbol === undefined ? 0 : (i + 1) * 110,
  multiplier: i + 1,
  label: "Fixture stage",
}));
const result: PremiumResult = {
  grid: frames[2].grid,
  wins: frames[2].wins,
  rate: 330,
  frames,
  returned_minor: 66,
};
test("Astra timing preserves readable stages after a slow response and fast repeat mode", () => {
  const regular = astraTimeline(frames, 10000);
  assert.equal(regular[0].at, 0);
  assert.ok(
    regular.find((s) => s.phase === "drop" && s.index === 1)!.at >= 1100,
  );
  assert.ok(regular.every((s, i) => !i || s.at >= regular[i - 1].at));
  const fast = astraTimeline(frames, 0, true);
  assert.ok(fast[fast.length - 1].at < 600);
  assert.equal(fast.filter((s) => s.phase === "drop").length, 3);
  const still = astraTimeline(frames, 0, false, true);
  assert.equal(still.length, 2);
  assert.equal(still[0].index, 2);
  assert.equal(still[1].phase, "finish");
});
test("stage returns reconcile with one rounded confirmed round return, including caps", () => {
  const fractional = frames.map((f) => ({ ...f, rate: 7 }));
  assert.deepEqual(
    astraAwards(fractional, 20, 4).map((v) => v.award),
    [1, 1, 2],
  );
  assert.deepEqual(
    astraAwards(frames, 20, 50).map((v) => v.award),
    [22, 28, 0],
  );
  assert.equal(
    astraAwards(frames, 20, 66).reduce((s, v) => s + v.award, 0),
    66,
  );
});
function fixture(
  t: import("node:test").TestContext,
  recovered = false,
  reduced = false,
) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(performance, "now", () => 0);
  Object.assign(window, {
    matchMedia: () => ({
      matches: reduced,
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  const finishes: number[] = [];
  let requests = 0;
  const controls: Controls = {
    bet: recovered ? 50 : 20,
    setBet: () => {},
    stakes: [20, 50],
    balance: 10000,
    busy: false,
    canStart: true,
    start: () => true,
    finish: (v) => finishes.push(v),
    setMessage: () => {},
    message: "",
    rules: false,
    toggleRules: () => {},
    poker: false,
    setLeaveReturn: () => {},
    modeLabel: "USD",
  };
  const game = originals.find((g) => g.slug === "astra-cascade")!;
  const app = render(
    <PremiumSlots
      game={game}
      controls={controls}
      serverSpin={async () => {
        requests++;
        return result;
      }}
      initialResult={recovered ? { ...result, stake_minor: 20 } : undefined}
    />,
  );
  t.after(() => {
    cleanup();
    t.mock.timers.reset();
  });
  return { app, finishes, requests: () => requests };
}
async function tick(t: import("node:test").TestContext, n: number) {
  await act(async () => t.mock.timers.tick(n));
}
async function start() {
  await act(async () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Spin reels", exact: true }),
    ),
  );
}
test("Astra presents each confirmed board and stage award before one final settlement", async (t) => {
  const h = fixture(t);
  await start();
  assert.ok(h.app.container.querySelector(".astra-phase-charging"));
  await tick(t, 360);
  assert.equal(
    screen
      .getByLabelText("Six by five crystal board")
      .getAttribute("data-stage"),
    "1",
  );
  await tick(t, 450);
  assert.ok(h.app.container.querySelector(".astra-phase-match"));
  assert.equal(
    h.app.container.querySelector(".astra-return-strip strong")?.textContent,
    "0.22",
  );
  assert.equal(h.finishes.length, 0);
  await tick(t, 400);
  assert.ok(h.app.container.querySelector(".astra-phase-portal"));
  await tick(t, 270);
  assert.equal(
    screen
      .getByLabelText("Six by five crystal board")
      .getAttribute("data-stage"),
    "2",
  );
  await tick(t, 450);
  assert.equal(
    h.app.container.querySelector(".astra-return-strip strong")?.textContent,
    "0.44",
  );
  await tick(t, 1320);
  assert.deepEqual(h.finishes, [66]);
  assert.equal(h.requests(), 1);
  assert.ok(h.app.container.querySelector(".astra-phase-settled"));
  assert.equal(h.app.container.querySelectorAll(".astra-cell").length, 30);
  await tick(t, 10000);
  assert.deepEqual(h.finishes, [66]);
});
for (const at of [900, 1230, 1800, 3100])
  test(`Stop at ${at}ms reveals the complete confirmed round once`, async (t) => {
    const h = fixture(t);
    await start();
    await tick(t, at);
    fireEvent.click(
      screen.getByRole("button", { name: "Stop spin", exact: true }),
    );
    assert.deepEqual(h.finishes, [66]);
    await tick(t, 10000);
    assert.deepEqual(h.finishes, [66]);
    assert.equal(h.requests(), 1);
    assert.equal(
      screen
        .getByLabelText("Six by five crystal board")
        .getAttribute("data-stage"),
      "3",
    );
  });
test("recovered Astra uses the final board and original stake without replaying settlement", (t) => {
  const h = fixture(t, true);
  assert.equal(
    screen
      .getByLabelText("Six by five crystal board")
      .getAttribute("data-stage"),
    "3",
  );
  assert.equal(h.app.container.querySelectorAll(".slot-win-overlay").length, 0);
  assert.deepEqual(h.finishes, []);
  assert.equal(h.requests(), 0);
  fireEvent.click(screen.getByRole("button", { name: "Highlight Opal" }));
  assert.equal(
    screen
      .getByRole("button", { name: "Highlight Opal" })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.ok(h.app.container.querySelector(".astra-cell-focused"));
  assert.equal(h.requests(), 0);
});
test("reduced-motion Astra shows the final confirmed result without animated stage waits", async (t) => {
  const h = fixture(t, false, true);
  await start();
  await tick(t, 21);
  assert.deepEqual(h.finishes, [66]);
  assert.equal(
    screen
      .getByLabelText("Six by five crystal board")
      .getAttribute("data-stage"),
    "3",
  );
});
test("leaving Astra cancels queued board transitions without inventing a payout", async (t) => {
  const h = fixture(t);
  await start();
  await tick(t, 500);
  h.app.unmount();
  await tick(t, 10000);
  assert.deepEqual(h.finishes, []);
  assert.equal(h.requests(), 1);
});
