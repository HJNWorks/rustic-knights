import React from 'react';
import {
  CLOCK_PRESETS,
  PIECE_SETS,
  rgbCss,
  setPrefs,
  THEMES,
  type ClockPresetId,
  type PieceSetId,
  type ThemeId,
} from '../game/appearance';
import { usePrefs } from '../util/usePrefs';

/** Scene, piece and clock preferences. Shared by the Settings dialog and the Pause overlay. */
function AppearanceSettings() {
  const prefs = usePrefs();

  return (
    <div className="appearance-settings">
      <fieldset className="settings-section">
        <legend>Scene</legend>
        {(Object.keys(THEMES) as ThemeId[]).map((id) => {
          const theme = THEMES[id];
          return (
            <label key={id} className={`settings-option ${prefs.theme === id ? 'active' : ''}`}>
              <input
                type="radio"
                name="theme"
                checked={prefs.theme === id}
                onChange={() => setPrefs({ theme: id })}
              />
              <span className="swatch">
                <span style={{ background: rgbCss(theme.lightSquare) }} />
                <span style={{ background: rgbCss(theme.darkSquare) }} />
                <span style={{ background: theme.accent }} />
              </span>
              {theme.label}
            </label>
          );
        })}
      </fieldset>

      <fieldset className="settings-section">
        <legend>Pieces</legend>
        {(Object.keys(PIECE_SETS) as PieceSetId[]).map((id) => {
          const set = PIECE_SETS[id];
          return (
            <label key={id} className={`settings-option ${prefs.pieceSet === id ? 'active' : ''}`}>
              <input
                type="radio"
                name="pieceSet"
                checked={prefs.pieceSet === id}
                onChange={() => setPrefs({ pieceSet: id })}
              />
              <span className="swatch">
                <span style={{ background: set.light }} />
                <span style={{ background: set.dark }} />
              </span>
              {set.label}
            </label>
          );
        })}
      </fieldset>

      <fieldset className="settings-section">
        <legend>Clock</legend>
        <p className="settings-note">
          Used when the next local game starts. Online games are untimed.
        </p>
        {(['untimed', '1+0', '3+2', '10+0', 'custom'] as ClockPresetId[]).map((id) => (
          <label key={id} className={`settings-option ${prefs.clock === id ? 'active' : ''}`}>
            <input
              type="radio"
              name="clock"
              checked={prefs.clock === id}
              onChange={() => setPrefs({ clock: id })}
            />
            {id === 'custom' ? 'Custom' : CLOCK_PRESETS[id].label}
          </label>
        ))}
        {prefs.clock === 'custom' && (
          <div className="settings-row">
            <label>
              Base (s){' '}
              <input
                type="number"
                min={10}
                max={10800}
                value={prefs.customBaseSec}
                onChange={(event) =>
                  setPrefs({
                    customBaseSec: Math.min(10800, Math.max(10, Number(event.target.value) || 10)),
                  })
                }
              />
            </label>
            <label>
              Increment (s){' '}
              <input
                type="number"
                min={0}
                max={60}
                value={prefs.customIncSec}
                onChange={(event) =>
                  setPrefs({
                    customIncSec: Math.min(60, Math.max(0, Number(event.target.value) || 0)),
                  })
                }
              />
            </label>
          </div>
        )}
      </fieldset>

      <label className="settings-option">
        <input
          type="checkbox"
          checked={prefs.showFps}
          onChange={(event) => setPrefs({ showFps: event.target.checked })}
        />
        Show FPS counter
      </label>
    </div>
  );
}

export default AppearanceSettings;
