// Client-only appearance preferences: scene theme, piece set, clock preset, debug FPS.
// Persisted in localStorage; never sent to the server. See docs/visual/interface.md.

export type ThemeId = 'rustic-table' | 'wood-hall' | 'marble-court';
export type PieceSetId = 'rustic' | 'wood-staunton' | 'marble-club';
export type ClockPresetId = 'untimed' | '1+0' | '3+2' | '10+0' | 'custom';
export type Rgb = [number, number, number];
export type EnclosureStyle = 'rail' | 'walls' | 'balustrade';

export interface SceneTheme {
  id: ThemeId;
  label: string;
  clear: Rgb;
  lightSquare: Rgb;
  darkSquare: Rgb;
  labelTile: Rgb;
  labelGlyph: string;
  platform: Rgb;
  enclosure: Rgb;
  enclosureStyle: EnclosureStyle;
  tray: Rgb;
  lightIntensity: number;
  lightGround: Rgb;
  /** CSS accent for menu borders, primary buttons and HUD chips. */
  accent: string;
  accentHover: string;
}

export const THEMES: Record<ThemeId, SceneTheme> = {
  'rustic-table': {
    id: 'rustic-table',
    label: 'Rustic table',
    clear: [0.2, 0.2, 0.3],
    lightSquare: [0.8, 0.8, 0.7],
    darkSquare: [0, 0, 0],
    labelTile: [183 / 255, 65 / 255, 14 / 255],
    labelGlyph: '#ffffff',
    platform: [0.22, 0.14, 0.09],
    enclosure: [0.32, 0.2, 0.12],
    enclosureStyle: 'rail',
    tray: [0.3, 0.19, 0.11],
    lightIntensity: 0.7,
    lightGround: [0, 0, 0],
    accent: '#cc5500',
    accentHover: '#e67e22',
  },
  'wood-hall': {
    id: 'wood-hall',
    label: 'Wood hall',
    clear: [0.28, 0.2, 0.14],
    lightSquare: [0.87, 0.74, 0.52],
    darkSquare: [0.36, 0.22, 0.12],
    labelTile: [0.25, 0.15, 0.08],
    labelGlyph: '#f3e6c8',
    platform: [0.33, 0.22, 0.13],
    enclosure: [0.4, 0.27, 0.15],
    enclosureStyle: 'walls',
    tray: [0.45, 0.3, 0.17],
    lightIntensity: 0.8,
    lightGround: [0.15, 0.1, 0.06],
    accent: '#b8730a',
    accentHover: '#d48a1a',
  },
  'marble-court': {
    id: 'marble-court',
    label: 'Marble court',
    clear: [0.45, 0.48, 0.5],
    lightSquare: [0.86, 0.85, 0.82],
    darkSquare: [0.2, 0.27, 0.25],
    labelTile: [0.72, 0.71, 0.68],
    labelGlyph: '#2a2d2e',
    platform: [0.62, 0.62, 0.6],
    enclosure: [0.78, 0.77, 0.74],
    enclosureStyle: 'balustrade',
    tray: [0.55, 0.55, 0.53],
    lightIntensity: 0.85,
    lightGround: [0.2, 0.2, 0.22],
    accent: '#7d8285',
    accentHover: '#9a9fa2',
  },
};

export const PIECE_SETS: Record<
  PieceSetId,
  { id: PieceSetId; label: string; light: string; dark: string }
> = {
  rustic: { id: 'rustic', label: 'Rustic', light: '#e6e6e6', dark: '#333333' },
  'wood-staunton': {
    id: 'wood-staunton',
    label: 'Wood Staunton',
    light: '#e2c58f',
    dark: '#2a1a12',
  },
  'marble-club': { id: 'marble-club', label: 'Marble club', light: '#f0eeea', dark: '#34403b' },
};

export const CLOCK_PRESETS: Record<
  Exclude<ClockPresetId, 'custom'>,
  { label: string; baseSec: number | null; incSec: number }
> = {
  untimed: { label: 'Untimed', baseSec: null, incSec: 0 },
  '1+0': { label: '1+0 Bullet', baseSec: 60, incSec: 0 },
  '3+2': { label: '3+2 Blitz', baseSec: 180, incSec: 2 },
  '10+0': { label: '10+0 Rapid', baseSec: 600, incSec: 0 },
};

export interface AppearancePrefs {
  theme: ThemeId;
  pieceSet: PieceSetId;
  clock: ClockPresetId;
  customBaseSec: number;
  customIncSec: number;
  showFps: boolean;
}

export const STORAGE_KEY = 'rustic-knights-appearance';

export const DEFAULT_PREFS: AppearancePrefs = {
  theme: 'rustic-table',
  pieceSet: 'rustic',
  clock: 'untimed',
  customBaseSec: 300,
  customIncSec: 3,
  showFps: false,
};

const CLOCK_IDS: ClockPresetId[] = ['untimed', '1+0', '3+2', '10+0', 'custom'];

const clampSeconds = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
};

/** Parse a stored blob, falling back field by field on missing or unknown ids. */
export const parsePrefs = (raw: string | null): AppearancePrefs => {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    data = {};
  }
  const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    theme: pick(data.theme, Object.keys(THEMES) as ThemeId[], DEFAULT_PREFS.theme),
    pieceSet: pick(data.pieceSet, Object.keys(PIECE_SETS) as PieceSetId[], DEFAULT_PREFS.pieceSet),
    clock: pick(data.clock, CLOCK_IDS, DEFAULT_PREFS.clock),
    customBaseSec: clampSeconds(data.customBaseSec, DEFAULT_PREFS.customBaseSec, 10, 3 * 3600),
    customIncSec: clampSeconds(data.customIncSec, DEFAULT_PREFS.customIncSec, 0, 60),
    showFps: data.showFps === true,
  };
};

const readStorage = (): string | null => {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

let current: AppearancePrefs = parsePrefs(readStorage());
const listeners = new Set<(prefs: AppearancePrefs) => void>();

export const getPrefs = (): AppearancePrefs => current;

export const setPrefs = (patch: Partial<AppearancePrefs>): void => {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Private mode or blocked storage: keep the in-memory choice for this session.
  }
  applyAccent(current);
  listeners.forEach((listener) => listener(current));
};

export const subscribePrefs = (listener: (prefs: AppearancePrefs) => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Push the theme accent into the CSS custom properties used by menus and the HUD. */
export const applyAccent = (prefs: AppearancePrefs): void => {
  const theme = THEMES[prefs.theme];
  const root = document.documentElement.style;
  root.setProperty('--primary-color', theme.accent);
  root.setProperty('--primary-hover', theme.accentHover);
};

/** `?fps=1` forces the counter on for this load without touching the stored preference. */
export const fpsForcedByQuery = (): boolean =>
  new URLSearchParams(window.location.search).get('fps') === '1';

/** Resolved clock in milliseconds, or null for untimed. */
export const resolveClock = (
  prefs: AppearancePrefs
): { baseMs: number; incrementMs: number } | null => {
  if (prefs.clock === 'custom') {
    return { baseMs: prefs.customBaseSec * 1000, incrementMs: prefs.customIncSec * 1000 };
  }
  const preset = CLOCK_PRESETS[prefs.clock];
  return preset.baseSec === null
    ? null
    : { baseMs: preset.baseSec * 1000, incrementMs: preset.incSec * 1000 };
};

export const rgbCss = ([r, g, b]: Rgb): string =>
  `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
