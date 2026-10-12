import React from 'react';
import { rgbCss, setPrefs, THEMES, type ThemeId } from '../game/appearance';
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

      <fieldset className="settings-section" disabled>
        <legend>Clock</legend>
        <p className="info-copy">Timed games are not active yet. Every game is untimed.</p>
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
