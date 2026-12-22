import { useState, type CSSProperties } from "react";
import type { PremiumFrame } from "../lib/premiumSlots";
import {
  crystalNames,
  crystalColors,
  type AstraPhase,
} from "../lib/astraPresentation";
import { PremiumSymbol } from "./PremiumSlotArt";
import { credits } from "../lib/money";
import SlotWinCelebration from "./SlotWinCelebration";
export default function AstraCascadeStage({
  frame,
  stage,
  phase,
  playing,
  paid,
  stake,
  returned,
  stageAward,
  banked,
  round,
  quick,
}: {
  frame: PremiumFrame;
  stage: number;
  phase: AstraPhase;
  playing: boolean;
  paid: boolean;
  stake: number;
  returned: number;
  stageAward: number;
  banked: number;
  round: number;
  quick: boolean;
}) {
  const [selection, setSelection] = useState<{
    round: number;
    symbol: number;
  } | null>(null);
  const selected = selection?.round === round ? selection.symbol : null;
  const counts = Array.from(
    { length: 7 },
    (_, symbol) => frame.grid.flat().filter((s) => s === symbol).length,
  );
  const matching = phase === "match" || phase === "settled";
  const focus = selected ?? (matching ? frame.wins[0]?.symbol : null);
  const current = Math.max(1, stage);
  const status =
    phase === "charging"
      ? "Opening the crystal portal…"
      : phase === "drop"
        ? "Crystals arriving"
        : phase === "portal"
          ? "Winning board · next portal opening"
          : phase === "match"
            ? frame.wins.length
              ? "Matching crystals found"
              : "No qualifying group"
            : phase === "settled"
              ? "Round complete"
              : "Find 8 matching crystals anywhere";
  return (
    <section
      className={
        "astra-experience astra-phase-" +
        phase +
        (playing ? " astra-active" : "") +
        (quick ? " astra-quick" : "")
      }
      aria-label="Astra Cascade portal stages"
    >
      <div className="astra-journey" aria-label="Stage multipliers">
        {[1, 2, 3].map((m) => (
          <div
            key={m}
            className={
              "astra-journey-stop" +
              (stage >= m ? " reached" : "") +
              (current === m ? " current" : "")
            }
          >
            <span className="astra-portal-emblem" aria-hidden="true">
              <i />
              <i />
            </span>
            <div>
              <small>STAGE {m}</small>
              <b>{m}×</b>
            </div>
          </div>
        ))}
      </div>
      <div className="astra-brief">
        <span>
          <b>6 × 5</b> CRYSTAL FIELD
        </span>
        <span>
          <b>8+</b> MATCH ANYWHERE
        </span>
      </div>
      <div className="astra-vault">
        <div className="astra-starfield" aria-hidden="true" />
        <div className="astra-board-aura" aria-hidden="true" />
        <div
          className="signature-grid astra-grid"
          aria-label="Six by five crystal board"
          data-stage={stage}
          style={{ "--premium-cols": 6, "--premium-rows": 5 } as CSSProperties}
        >
          {Array.from({ length: 30 }, (_, i) => {
            const x = i % 6,
              y = Math.floor(i / 6),
              symbol = frame.grid[x]?.[y] ?? 0;
            const hit =
              matching &&
              frame.wins.some((w) =>
                w.cells.some(([a, b]) => a === x && b === y),
              );
            const focused = focus === symbol;
            return (
              <div
                key={`${round}:${stage}:${x}:${y}`}
                className={
                  "signature-cell astra-cell" +
                  (hit ? " astra-cell-hit" : "") +
                  (focused ? " astra-cell-focused" : "") +
                  (focus !== null && focus !== undefined && !focused
                    ? " astra-cell-muted"
                    : "")
                }
                data-symbol={symbol}
                data-column={x}
                data-row={y}
                style={
                  {
                    "--crystal-color": crystalColors[symbol],
                    "--crystal-delay": `${(x * 7 + y * 16) * (quick ? 0.15 : 1)}ms`,
                  } as CSSProperties
                }
              >
                <div className="astra-crystal-object">
                  <PremiumSymbol kind="cascade" index={symbol} />
                </div>
                {hit && <i className="astra-crystal-ring" aria-hidden="true" />}
              </div>
            );
          })}
        </div>
        <div className="astra-portal-transition" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        {paid && round > 0 && returned > 0 && (
          <SlotWinCelebration
            key={round}
            returned={returned}
            stake={stake}
            signature
          />
        )}
      </div>
      <div className="astra-stage-readout" role="status">
        <span>{status}</span>
        <b>{stage ? `STAGE ${stage} / 3` : "READY"}</b>
      </div>
      <div className="astra-return-strip">
        <div>
          <small>STAGE RETURN · USD</small>
          <strong>{credits(matching ? stageAward : 0)}</strong>
        </div>
        <div>
          <small>{paid ? "ROUND RETURN" : "CONFIRMED SO FAR"} · USD</small>
          <strong>{credits(paid ? returned : banked)}</strong>
        </div>
      </div>
      <div
        className="astra-crystal-guide"
        aria-label="Crystal counts and highlighting"
      >
        {crystalNames.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-label={`Highlight ${name}`}
            aria-pressed={selected === i}
            disabled={playing}
            onClick={() =>
              setSelection((old) =>
                old?.round === round && old.symbol === i
                  ? null
                  : { round, symbol: i },
              )
            }
            style={{ "--crystal-color": crystalColors[i] } as CSSProperties}
          >
            <span className="astra-guide-icon">
              <PremiumSymbol kind="cascade" index={i} />
            </span>
            <span>
              {name}
              <b>
                {counts[i]}
                <small>/8</small>
              </b>
            </span>
          </button>
        ))}
      </div>
      <p className="astra-mechanic-note">
        A qualifying group opens a fresh board. Awards increase from 1× to 2× to
        3×. Three stages maximum.
      </p>
    </section>
  );
}
