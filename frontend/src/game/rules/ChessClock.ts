import type { ChessColor } from '../../types/chess';

export interface ClockSnapshot {
  whiteMs: number;
  blackMs: number;
  active: ChessColor | null;
  flagged: ChessColor | null;
}

/**
 * Two-sided Fischer clock (docs/mechanics/clocks.md). Only the side to move counts down. Time
 * is read from an injectable `now` so the logic is testable without timers.
 */
export class ChessClock {
  private remaining: Record<ChessColor, number>;
  private readonly incrementMs: number;
  private active: ChessColor | null = null;
  private runningSince: number | null = null;
  private flagged: ChessColor | null = null;
  private stopped = false;

  constructor(
    baseMs: number,
    incrementMs: number,
    private readonly now: () => number = () => performance.now()
  ) {
    this.remaining = { white: baseMs, black: baseMs };
    this.incrementMs = incrementMs;
  }

  /** Start (or resume) counting for `side`. */
  public start(side: ChessColor): void {
    if (this.stopped || this.flagged) {
      return;
    }
    this.settle();
    this.active = side;
    this.runningSince = this.now();
  }

  /** Freeze both clocks (pause overlay). `resume` continues the same side. */
  public pause(): void {
    this.settle();
    this.runningSince = null;
  }

  public resume(): void {
    if (this.active && !this.stopped && !this.flagged && this.runningSince === null) {
      this.runningSince = this.now();
    }
  }

  /**
   * A legal ply by `mover` was committed. Returns false if `mover` had already flagged, in which
   * case the ply must not count.
   */
  public press(mover: ChessColor): boolean {
    this.settle();
    if (this.flagged || this.stopped) {
      return false;
    }
    this.remaining[mover] += this.incrementMs;
    const next: ChessColor = mover === 'white' ? 'black' : 'white';
    this.active = next;
    if (this.runningSince !== null) {
      this.runningSince = this.now();
    }
    return true;
  }

  /** Game over by other means. The display keeps the final times. */
  public stop(): void {
    this.settle();
    this.runningSince = null;
    this.stopped = true;
  }

  public snapshot(): ClockSnapshot {
    this.settle();
    return {
      whiteMs: this.remaining.white,
      blackMs: this.remaining.black,
      active: this.stopped ? null : this.active,
      flagged: this.flagged,
    };
  }

  private settle(): void {
    if (this.runningSince === null || !this.active || this.flagged) {
      return;
    }
    const now = this.now();
    this.remaining[this.active] -= now - this.runningSince;
    this.runningSince = now;
    if (this.remaining[this.active] <= 0) {
      this.remaining[this.active] = 0;
      this.flagged = this.active;
      this.runningSince = null;
    }
  }
}

/** `m:ss`, or `ss.d` under 20 seconds so the last moments are readable. */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 20000) {
    return (Math.floor(clamped / 100) / 10).toFixed(1);
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** Result when `flagged` runs out: a loss, unless the opponent cannot possibly mate. */
export function flagResult(
  flagged: ChessColor,
  opponentHasInsufficientMaterial: boolean
): { result: string; reason: string } {
  const name = flagged === 'white' ? 'White' : 'Black';
  if (opponentHasInsufficientMaterial) {
    return { result: '1/2-1/2', reason: `${name} flagged; opponent cannot mate` };
  }
  return { result: flagged === 'white' ? '0-1' : '1-0', reason: `${name} flagged` };
}
