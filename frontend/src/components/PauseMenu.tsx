import React from 'react';
import AppearanceSettings from './AppearanceSettings.tsx';

interface PauseMenuProps {
  onResume: () => void;
  onMainMenu: () => void;
}

function PauseMenu({ onResume, onMainMenu }: PauseMenuProps) {
  return (
    <div className="pause-menu">
      <div className="menu-header">
        <h1 className="game-title">Game Paused</h1>
      </div>

      <div className="menu-buttons">
        <button onClick={onResume} className="primary-btn">
          Resume
        </button>
        <button onClick={onMainMenu} className="secondary-btn">
          Main Menu
        </button>
      </div>
      <AppearanceSettings />
    </div>
  );
}

export default PauseMenu;
