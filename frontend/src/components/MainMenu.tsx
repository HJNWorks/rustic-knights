import React, { useRef, useState } from 'react';
import { useAuth } from '../util/AuthContext.tsx';
import LoginForm from './LoginForm.tsx';
import RegisterForm from './RegisterForm.tsx';
import AppearanceSettings from './AppearanceSettings.tsx';
import * as Dialog from '@radix-ui/react-dialog';
import type { GameOptions } from '../types/chess';
import { getToken } from '../util/authService.ts';
import { consumeGameParam, createOnlineGame } from '../util/gameService';

interface MainMenuProps {
  onStartGame: (options: GameOptions) => void;
}

type AuthModalState = 'closed' | 'login' | 'register';
type InfoModalState = 'closed' | 'howToPlay' | 'settings' | 'botSkill' | 'online';

const BOT_SKILLS: { label: string; skillLevel: number }[] = [
  { label: 'Easy', skillLevel: 0 },
  { label: 'Normal', skillLevel: 5 },
  { label: 'Hard', skillLevel: 10 },
  { label: 'Strong', skillLevel: 20 },
];

function MainMenu({ onStartGame }: MainMenuProps) {
  const { currentUser, logout, guestLogin, loading, isAuthenticated, isGuest } = useAuth();
  const [authModalState, setAuthModalState] = useState<AuthModalState>('closed');
  const [invitedGameId] = useState<string | null>(() => consumeGameParam());
  const [infoModalState, setInfoModalState] = useState<InfoModalState>(
    invitedGameId ? 'online' : 'closed'
  );
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const joinInputRef = useRef<HTMLInputElement>(null);

  const startGame = (options: GameOptions) => {
    onStartGame(options);
    if (!isAuthenticated) {
      void guestLogin();
    }
  };

  // Online play needs a JWT. Fall back to a guest account so a shared link just works.
  const ensureToken = async (): Promise<string> => {
    if (!getToken()) {
      await guestLogin();
    }
    const token = getToken();
    if (!token) {
      throw new Error('Could not sign in. Is the server running?');
    }
    return token;
  };

  const startOnline = async (gameId?: string) => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const token = await ensureToken();
      const id = gameId ?? (await createOnlineGame(token));
      setInfoModalState('closed');
      onStartGame({ mode: 'online', gameId: id, token });
    } catch (error) {
      setOnlineError(error instanceof Error ? error.message : 'Could not start online game');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLogout = () => {
    logout();
  };

  const renderAuthButtons = () => {
    if (isAuthenticated) {
      return (
        <div className="user-info">
          <span className="username">Hello, {currentUser?.username}</span>
          {isGuest && <span className="guest-badge">Guest</span>}
          <button onClick={handleLogout} className="logout-btn">
            Logout
          </button>
        </div>
      );
    }

    return (
      <div className="auth-buttons">
        <button onClick={() => setAuthModalState('login')} className="auth-btn login-btn">
          Login
        </button>
        <button onClick={() => setAuthModalState('register')} className="auth-btn register-btn">
          Register
        </button>
      </div>
    );
  };

  const AuthModal = () => (
    <Dialog.Root
      open={authModalState !== 'closed'}
      onOpenChange={(open) => !open && setAuthModalState('closed')}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className="modal-content">
          {authModalState === 'login' ? (
            <LoginForm
              onClose={() => setAuthModalState('closed')}
              onShowRegister={() => setAuthModalState('register')}
            />
          ) : (
            <RegisterForm
              onClose={() => setAuthModalState('closed')}
              onShowLogin={() => setAuthModalState('login')}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );

  const InfoModal = () => (
    <Dialog.Root
      open={infoModalState !== 'closed'}
      onOpenChange={(open) => !open && setInfoModalState('closed')}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className="modal-content info-modal">
          {infoModalState === 'howToPlay' && (
            <>
              <Dialog.Title className="info-title">How to Play</Dialog.Title>
              <ul className="info-list">
                <li>Left click a piece, then a highlighted square, to move.</li>
                <li>Right or middle drag orbits the camera. Mouse wheel zooms.</li>
                <li>Pause keeps the board mounted. Resume returns to the same position.</li>
                <li>A pawn that reaches the last rank opens a promotion chooser.</li>
                <li>Play vs Self flips the camera after each ply.</li>
                <li>Play vs Bot keeps the camera on White. The engine does not use the chooser.</li>
                <li>Play Online seats you on your side. The server checks every move.</li>
              </ul>
              <Dialog.Close asChild>
                <button className="secondary-btn">Close</button>
              </Dialog.Close>
            </>
          )}
          {infoModalState === 'settings' && (
            <>
              <Dialog.Title className="info-title">Settings</Dialog.Title>
              <p className="info-copy">
                Stored in this browser only. Changes apply immediately, including in a running game.
                Bot strength is chosen on Play vs Bot.
              </p>
              <AppearanceSettings />
              <h3 className="settings-subtitle">Controls</h3>
              <ul className="info-list">
                <li>Left click: select and move</li>
                <li>Right or middle drag: orbit</li>
                <li>Wheel: zoom</li>
                <li>Pause: overlay without resetting the board</li>
              </ul>
              <Dialog.Close asChild>
                <button className="secondary-btn">Close</button>
              </Dialog.Close>
            </>
          )}
          {infoModalState === 'online' && (
            <>
              <Dialog.Title className="info-title">Play Online</Dialog.Title>
              <p className="info-copy">
                Create a game and send the invite link, or paste a game id. The creator plays White.
                Guests are signed in automatically.
              </p>
              <div className="menu-buttons">
                <button
                  className="primary-btn"
                  disabled={onlineBusy}
                  onClick={() => void startOnline()}
                >
                  Create game
                </button>
                <input
                  ref={joinInputRef}
                  className="join-input"
                  placeholder="Game id"
                  defaultValue={invitedGameId ?? ''}
                  aria-label="Game id"
                />
                <button
                  className="secondary-btn"
                  disabled={onlineBusy}
                  onClick={() => {
                    const id = joinInputRef.current?.value.trim();
                    if (id) {
                      void startOnline(id);
                    }
                  }}
                >
                  Join game
                </button>
                {onlineError && <p className="error-message">{onlineError}</p>}
                <Dialog.Close asChild>
                  <button className="secondary-btn">Cancel</button>
                </Dialog.Close>
              </div>
            </>
          )}
          {infoModalState === 'botSkill' && (
            <>
              <Dialog.Title className="info-title">Play vs Bot</Dialog.Title>
              <p className="info-copy">You play White. Camera stays on the White side.</p>
              <div className="menu-buttons">
                {BOT_SKILLS.map((preset) => (
                  <button
                    key={preset.skillLevel}
                    className="primary-btn"
                    disabled={loading}
                    onClick={() => {
                      setInfoModalState('closed');
                      startGame({ mode: 'bot', skillLevel: preset.skillLevel });
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
                <Dialog.Close asChild>
                  <button className="secondary-btn">Cancel</button>
                </Dialog.Close>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );

  return (
    <div className="main-menu">
      <div className="menu-header">
        <h1 className="game-title">Rustic Knights</h1>
        {renderAuthButtons()}
      </div>

      <div className="menu-buttons">
        <button
          onClick={() => startGame({ mode: 'hotseat' })}
          disabled={loading}
          className="primary-btn"
        >
          {loading ? 'Loading...' : 'Play vs Self'}
        </button>
        <button
          onClick={() => setInfoModalState('botSkill')}
          disabled={loading}
          className="primary-btn"
        >
          Play vs Bot
        </button>
        <button
          onClick={() => setInfoModalState('online')}
          disabled={loading}
          className="primary-btn"
        >
          Play Online
        </button>
        <button className="secondary-btn" onClick={() => setInfoModalState('settings')}>
          Settings
        </button>
        <button className="secondary-btn" onClick={() => setInfoModalState('howToPlay')}>
          How to Play
        </button>
      </div>

      <AuthModal />
      <InfoModal />
    </div>
  );
}

export default MainMenu;
