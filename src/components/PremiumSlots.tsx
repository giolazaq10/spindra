import AstraCascadeStage from "./AstraCascadeStage";
import {
  astraTimeline,
  astraAwards,
  type AstraPhase,
} from "../lib/astraPresentation";
import WorldEnvironment from "./WorldEnvironment";
import WorldStage from "./WorldStage";
import type { WorldEvent } from "../lib/worldDirector";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
import { LockKeyhole } from "lucide-react";
import type { Original } from "@/lib/catalog";
import type { SlotWin } from "@/lib/slotModels";
import type { PremiumFrame } from "@/lib/premiumSlots";
import { vaultCoinPays } from "@/lib/premiumSlots";
import type { Controls } from "./OriginalGame";
import { PremiumBackdrop, PremiumSymbol } from "./PremiumSlotArt";
import SlotConsole from "./SlotConsole";
import { slotThemeVars } from "../lib/slotPresentation";
import SlotWinCelebration from "./SlotWinCelebration";
import { useSlotPlayback } from "./useSlotPlayback";
import { useSlotAudio } from "./useSlotAudio";
import SlotPlaybackControls from "./SlotPlaybackControls";
import SlotAtmosphere from "./SlotAtmosphere";
import CinematicEffects from "./CinematicEffects";
import WorldEmblem from "./WorldEmblem";
export type PremiumResult = {
  grid: number[][];
  wins: SlotWin[];
  rate: number;
  frames?: PremiumFrame[];
  returned_minor: number;
};
export default function PremiumSlots({
  game,
  controls: c,
  serverSpin,
  initialResult,
}: {
  game: Original;
  controls: Controls;
  serverSpin: (stake: number) => Promise<PremiumResult>;
  initialResult?: {
    grid: number[][];
    wins: SlotWin[];
    returned_minor: number;
    frames?: PremiumFrame[];
    stake_minor?: number;
  };
}) {
  const s = game.slot!,
    kind = s.premium!;
  const [worldEvent, setWorldEvent] = useState<WorldEvent>({
    id: 0,
    type: "idle",
    returned: 0,
    stake: c.bet,
  });
  function worldCue(type: WorldEvent["type"], returned = 0, stake = c.bet) {
    setWorldEvent((e) => ({ id: e.id + 1, type, returned, stake }));
  }
  const empty = () =>
    Array.from({ length: s.reels }, (_, x) =>
      Array.from({ length: s.rows }, (_, y) =>
        kind === "vault" ? 0 : (x + y) % 7,
      ),
    );
  const recoveredFrame =
    kind === "cascade"
      ? initialResult?.frames?.[initialResult.frames.length - 1]
      : undefined;
  const [frame, setFrame] = useState<PremiumFrame>(
      recoveredFrame || {
        grid: initialResult?.grid || empty(),
        wins: initialResult?.wins || [],
        rate: 0,
        multiplier: 1,
        remaining: 3,
        label: "Ready to play",
      },
    ),
    [playing, setPlaying] = useState(false),
    [stage, setStage] = useState(
      kind === "cascade" && initialResult
        ? initialResult.frames?.length || 1
        : 0,
    ),
    [returned, setReturned] = useState(initialResult?.returned_minor || 0),
    [spinCount, setSpinCount] = useState(0),
    [paid, setPaid] = useState(kind === "cascade" && !!initialResult),
    [lastStake, setLastStake] = useState(initialResult?.stake_minor || c.bet);
  const [astraPhase, setAstraPhase] = useState<AstraPhase>(
    initialResult ? "settled" : "idle",
  );
  const [astraAward, setAstraAward] = useState(() =>
    initialResult && kind === "cascade"
      ? astraAwards(
          initialResult.frames || [],
          initialResult.stake_minor || c.bet,
          initialResult.returned_minor,
        ).slice(-1)[0] || {
          award: initialResult.returned_minor,
          cumulative: initialResult.returned_minor,
        }
      : { award: 0, cumulative: 0 },
  );
  const [quickVisual, setQuickVisual] = useState(false);
  const locked = useRef(false),
    alive = useRef(true),
    timers = useRef(new Set<ReturnType<typeof setTimeout>>()),
    confirmed = useRef<PremiumResult | null>(null);
  const sound = useSlotAudio(game.slug);
  const [waitingStop, setWaitingStop] = useState(false);
  const stopRequested = useRef(false);
  const roundStake = useRef(c.bet);
  const cabinet = useRef<HTMLDivElement>(null);
  const spinHandler = useRef<(fast: boolean) => Promise<boolean>>(
    async () => false,
  );
  const playback = useSlotPlayback({
    busy: playing || c.busy,
    canStart: c.canStart !== false && c.balance >= c.bet,
    spin: spinHandler,
    root: cabinet,
    unlock: () => sound.audio.unlock(),
  });
  useEffect(() => {
    alive.current = true;
    const scheduled = timers.current;
    return () => {
      alive.current = false;
      scheduled.forEach(clearTimeout);
      scheduled.clear();
    };
  }, []);
  function clear() {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  }
  function after(ms: number, fn: () => void) {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      if (alive.current) fn();
    }, ms);
    timers.current.add(timer);
  }
  function finish(result: PremiumResult) {
    if (!locked.current || !alive.current) return;
    clear();
    if (kind === "cascade") {
      setAstraPhase("settled");
      setStage(result.frames?.length || 1);
      setAstraAward(
        astraAwards(
          result.frames || [],
          roundStake.current,
          result.returned_minor,
        ).slice(-1)[0] || {
          award: result.returned_minor,
          cumulative: result.returned_minor,
        },
      );
    }
    const last = result.frames?.[result.frames.length - 1];
    setFrame(
      last || {
        grid: result.grid,
        wins: result.wins,
        rate: result.rate,
        multiplier: 1,
        label: "Round settled",
      },
    );
    setReturned(result.returned_minor);
    setPaid(true);
    setPlaying(false);
    setWaitingStop(false);
    locked.current = false;
    worldCue("settled", result.returned_minor, roundStake.current);
    c.finish(result.returned_minor);
    playback.completed();
    sound.audio.play(
      result.returned_minor > roundStake.current
        ? "win"
        : result.returned_minor < roundStake.current
          ? "loss"
          : "reel",
      result.returned_minor / roundStake.current,
    );
  }
  async function spin(quick = false) {
    if (locked.current || !c.start()) return false;
    locked.current = true;
    stopRequested.current = false;
    roundStake.current = c.bet;
    worldCue("spin");
    playback.accepted();
    sound.audio.play("spin");
    confirmed.current = null;
    clear();
    flushSync(() => {
      setAstraPhase("charging");
      setAstraAward({ award: 0, cumulative: 0 });
      setQuickVisual(quick);
      setPlaying(true);
      setWaitingStop(false);
      setPaid(false);
      setLastStake(c.bet);
      setStage(0);
      setSpinCount((n) => n + 1);
      setReturned(0);
      setFrame({
        grid: empty(),
        wins: [],
        rate: 0,
        multiplier: 1,
        remaining: 3,
        label: "Reels in motion…",
      });
    });
    const began = performance.now();
    try {
      const result = await serverSpin(c.bet);
      if (!alive.current) return false;
      confirmed.current = result;
      if (stopRequested.current) {
        finish(result);
        return true;
      }
      if (kind === "cascade") {
        const boards = result.frames?.length
          ? result.frames
          : [
              {
                grid: result.grid,
                wins: result.wins,
                rate: result.rate,
                multiplier: 1,
                label: "Crystal drop",
              },
            ];
        const awards = astraAwards(
          boards,
          roundStake.current,
          result.returned_minor,
        );
        const reduced =
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
          false;
        for (const step of astraTimeline(
          boards,
          performance.now() - began,
          quick,
          reduced,
        ))
          after(step.at, () => {
            if (step.phase === "finish") {
              finish(result);
              return;
            }
            setStage(step.index + 1);
            setAstraPhase(step.phase);
            if (step.phase === "drop" || step.phase === "match")
              setFrame(boards[step.index]);
            if (step.phase === "drop") sound.audio.play("reel", step.index);
            if (step.phase === "match") setAstraAward(awards[step.index]);
          });
        return true;
      }
      const frames = result.frames || [],
        elapsed = performance.now() - began;
      frames.forEach((f, i) =>
        after(
          Math.max(
            0,
            (quick ? 70 : 200) +
              i * (quick ? 45 : kind === "vault" ? 160 : 200) -
              elapsed,
          ),
          () => {
            setFrame(f);
            setStage(i + 1);
            sound.audio.play("reel", i);
          },
        ),
      );
      after(
        Math.max(
          0,
          (quick ? 110 : 350) +
            Math.max(0, frames.length - 1) *
              (quick ? 45 : kind === "vault" ? 160 : 200) -
            elapsed,
        ),
        () => finish(result),
      );
      return true;
    } catch (e) {
      if (!alive.current) return false;
      setAstraPhase("idle");
      worldCue("error");
      locked.current = false;
      setPlaying(false);
      setWaitingStop(false);
      c.finish(0);
      c.setMessage(e instanceof Error ? e.message : "Unable to confirm spin");
      playback.completed();
      playback.stop(
        "Stopped: spin could not be confirmed. Recover the pending request before continuing.",
      );
      return false;
    }
  }
  function stopSpin() {
    playback.stop("Repeated spins stopped.");
    if (!locked.current) return;
    stopRequested.current = true;
    if (confirmed.current) finish(confirmed.current);
    else setWaitingStop(true);
  }
  useLayoutEffect(() => {
    spinHandler.current = spin;
  });
  const cells = frame.grid
      .flatMap((col, x) => col.map((symbol, y) => ({ symbol, x, y })))
      .sort((a, b) => a.y - b.y || a.x - b.x),
    lockedCount = cells.filter((cell) => cell.symbol > 0).length;
  return (
    <div
      ref={cabinet}
      className={
        "premium-slot slot-polished has-directed-world scene-" +
        s.scene +
        " premium-" +
        kind +
        (playing ? " premium-playing" : "") +
        (playing && stage === 0 ? " premium-spinning" : "")
      }
      style={slotThemeVars(s.scene) as CSSProperties}
    >
      <PremiumBackdrop kind={kind} />
      <WorldEnvironment scene={s.scene} event={worldEvent} />
      <SlotAtmosphere
        scene={s.scene}
        phase={playing ? "spin" : paid && returned > lastStake ? "win" : "idle"}
      />
      <header className="premium-heading">
        <div>
          <span>
            SIGNATURE SERIES /{" "}
            {kind === "cascade"
              ? "CELESTIAL LAB"
              : kind === "vault"
                ? "LOCKWORKS No. 09"
                : "MIDNIGHT MOTOR CO."}
          </span>
          <h2>{game.name}</h2>
        </div>
        <span className="signature-seal">
          <span className="world-signature-avatar" aria-hidden="true">
            <WorldEmblem scene={s.scene} />
          </span>
          <span>
            {kind === "cascade"
              ? "6 × 5"
              : kind === "vault"
                ? "9 SOCKETS"
                : "3 DRUMS"}
          </span>
        </span>
      </header>
      <div className="premium-feature-bar">
        <b>{s.feature}</b>
        <span>
          {kind === "cascade"
            ? "8+ ANYWHERE"
            : kind === "vault"
              ? "HOLD & RESPIN"
              : "ONE PAYLINE"}
        </span>
      </div>
      <WorldStage scene={s.scene} event={worldEvent}>
        {kind === "cascade" ? (
          <AstraCascadeStage
            frame={frame}
            stage={stage}
            phase={astraPhase}
            playing={playing}
            paid={paid}
            stake={lastStake}
            returned={returned}
            stageAward={astraAward.award}
            banked={astraAward.cumulative}
            round={spinCount}
            quick={quickVisual}
          />
        ) : (
          <div className="signature-stage">
            <div className="signature-cabinet">
              {playing && stage === 0 && <CinematicEffects cue="spin" />}
              {kind === "vault" && (
                <div className="vault-counter">
                  <span>
                    <LockKeyhole size={15} /> {lockedCount} / 9 locked
                  </span>
                  <b>{frame.remaining ?? 3} CHANCES</b>
                  <span>Draw {stage} / 8</span>
                </div>
              )}
              {kind === "nitro" && (
                <div className="nitro-dashboard">
                  <div className="nitro-gauge">
                    <i
                      style={{
                        transform: `rotate(${frame.multiplier === 5 ? 70 : frame.multiplier === 2 ? 15 : -65}deg)`,
                      }}
                    />
                    <b>{frame.multiplier}×</b>
                  </div>
                  <span>WILD GEAR TURBO</span>
                  <small>1× 85% · 2× 10% · 5× 5%</small>
                </div>
              )}
              <div
                className="signature-grid"
                style={
                  {
                    "--premium-cols": s.reels,
                    "--premium-rows": s.rows,
                  } as CSSProperties
                }
                aria-label={
                  kind === "vault"
                    ? "Nine locking coin sockets"
                    : "Three chrome slot drums"
                }
              >
                {cells.map(({ symbol, x, y }) => {
                  const winning = frame.wins.some((w) =>
                    w.cells.some(([a, b]) => a === x && b === y),
                  );
                  return (
                    <div
                      key={
                        x + ":" + y + ":" + (kind === "nitro" ? spinCount : 0)
                      }
                      className={
                        "signature-cell " +
                        (winning ? "signature-hit " : "") +
                        (kind === "vault" && symbol ? "coin-locked " : "") +
                        (kind === "vault" ? "" : "signature-draw")
                      }
                      style={{ "--cell-order": x + y } as CSSProperties}
                    >
                      <PremiumSymbol kind={kind} index={symbol} />
                      {kind === "vault" && symbol > 0 && (
                        <span className="lock-glint" />
                      )}
                    </div>
                  );
                })}
              </div>
              {paid && returned > 0 && (
                <SlotWinCelebration
                  key={spinCount}
                  returned={returned}
                  stake={lastStake}
                  signature
                />
              )}
            </div>
            {kind === "vault" && (
              <aside className="vault-ledger">
                <small>COIN VALUES</small>
                {vaultCoinPays.map((pay, i) => (
                  <span key={i}>
                    <i />
                    {pay / 100}×
                  </span>
                ))}
                <b>Full grid +2×</b>
              </aside>
            )}
          </div>
        )}
      </WorldStage>
      <div className="signature-status" role="status">
        <span>{playing && stage === 0 ? "Reels in motion…" : frame.label}</span>
        <b>
          {kind === "cascade"
            ? "STAGE " + stage + " / 3"
            : kind === "vault"
              ? "LOCK PROGRESS " + lockedCount + "/9"
              : "BOOST " + frame.multiplier + "×"}
        </b>
      </div>
      <SlotConsole
        signature
        controls={{ ...c, busy: c.busy || playing || playback.mode !== "idle" }}
        returned={returned}
        running={playing || playback.mode !== "idle"}
        waiting={waitingStop}
        disabled={
          !(playing || playback.mode !== "idle") &&
          (c.busy || c.canStart === false)
        }
        onPress={
          playing || playback.mode !== "idle" ? stopSpin : playback.manual
        }
      />
      <SlotPlaybackControls
        {...playback}
        busy={playing || c.busy}
        canStart={c.canStart !== false && c.balance >= c.bet}
        stake={c.bet}
        preferences={sound.preferences}
        configure={sound.configure}
      />
    </div>
  );
}
