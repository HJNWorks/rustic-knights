import React, { useEffect, useRef, useState } from 'react';
import * as BABYLON from '@babylonjs/core';
import { createGameScene, GameScene, GameState } from '../game/elements/GameScene';
import type { GameOptions, Position, PromotionRole } from '../types/chess';
import { consumeFenParam } from '../util/fenQuery';
import { gameInviteUrl } from '../util/gameService';
import { usePrefs } from '../util/usePrefs';
import { fpsForcedByQuery } from '../game/appearance';
import { formatClock } from '../game/rules/ChessClock';

interface GameViewProps {
  onPause: () => void;
  onMainMenu: () => void;
  paused?: boolean;
  gameOptions: GameOptions;
}

function GameView({ onPause, onMainMenu, paused = false, gameOptions }: GameViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameSceneRef = useRef<GameScene | null>(null);
  const [fps, setFps] = useState<number>(0);
  const prefs = usePrefs();
  const [fpsForced] = useState(fpsForcedByQuery);
  const showFps = prefs.showFps || fpsForced;
  const [gameState, setGameState] = useState<GameState>({
    currentTurn: 'white',
    turnCount: 1,
    timeElapsed: 0,
    whiteScore: 0,
    blackScore: 0,
    botThinking: false,
  });
  const [promotion, setPromotion] = useState<{ from: Position; to: Position } | null>(null);
  const [gameOver, setGameOver] = useState<{ result: string; reason?: string } | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const fen = consumeFenParam();
    const engine = new BABYLON.Engine(canvasRef.current, true);
    const scene = createGameScene(
      engine,
      canvasRef.current,
      {
        onGameStateUpdate: (newState) =>
          setGameState((prevState) => ({
            ...prevState,
            ...newState,
            timeElapsed: prevState.timeElapsed,
          })),
        onPromotionNeeded: (from, to) => setPromotion({ from, to }),
        onGameOver: (result, reason) => setGameOver({ result, reason }),
      },
      fen,
      gameOptions
    );
    gameSceneRef.current = scene.metadata.gameSceneInstance as GameScene;

    const timer = window.setInterval(() => {
      setGameState((prevState) => ({
        ...prevState,
        timeElapsed: prevState.timeElapsed + 1,
      }));
    }, 1000);

    const fpsInterval = window.setInterval(() => {
      setFps(engine.getFps());
    }, 500);

    engine.runRenderLoop(() => {
      scene.render();
    });

    const handleResize = () => {
      engine.resize();
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.clearInterval(timer);
      window.clearInterval(fpsInterval);
      gameSceneRef.current?.dispose();
      gameSceneRef.current = null;
      engine.dispose();
    };
  }, [gameOptions]);

  useEffect(() => {
    gameSceneRef.current?.setPaused(paused);
  }, [paused]);

  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const choosePromotion = (role: PromotionRole) => {
    gameSceneRef.current?.completePromotion(role);
    setPromotion(null);
  };

  const outcomeLabel = (result: string): string => {
    if (result === '1-0') return 'White wins';
    if (result === '0-1') return 'Black wins';
    return 'Draw';
  };

  return (
    <div className="game-view">
      <div className="game-ui">
        <div className="hud-chips">
          <span className={`chip turn-chip ${gameState.currentTurn}`}>
            {gameState.currentTurn === 'white' ? 'White' : 'Black'} to move
          </span>
          <span className="chip chip-secondary">Move {gameState.turnCount}</span>
          {gameState.clock ? (
            (['white', 'black'] as const).map((side) => {
              const ms = side === 'white' ? gameState.clock!.whiteMs : gameState.clock!.blackMs;
              const active = gameState.clock!.active === side;
              const classes = [
                'chip',
                'clock-chip',
                'side-clock',
                side,
                active ? 'active' : '',
                active && ms < 10000 ? 'low' : '',
              ].join(' ');
              return (
                <span key={side} className={classes} title={`${side} clock`}>
                  {side === 'white' ? 'White' : 'Black'} {formatClock(ms)}
                </span>
              );
            })
          ) : (
            <span className="chip clock-chip" title="Elapsed time">
              Elapsed {formatTime(gameState.timeElapsed)}
            </span>
          )}
          <span className="chip chip-secondary">
            White {gameState.whiteScore} · Black {gameState.blackScore}
          </span>
          {gameState.botThinking && <span className="chip bot-thinking">Bot thinking</span>}
          {gameState.onlineStatus && (
            <span className="chip online-status">{gameState.onlineStatus}</span>
          )}
        </div>
        <div className="controls">
          {showFps && (
            <span className="chip chip-secondary fps-counter">FPS {Math.round(fps)}</span>
          )}
          {gameOptions.mode === 'online' && gameOptions.gameId && (
            <button
              className="secondary-btn invite-button"
              title={gameInviteUrl(gameOptions.gameId)}
              onClick={() =>
                void navigator.clipboard?.writeText(gameInviteUrl(gameOptions.gameId!))
              }
            >
              Copy invite link
            </button>
          )}
          <button className="pause-button" onClick={onPause}>
            Pause
          </button>
        </div>
      </div>
      <canvas ref={canvasRef} id="renderCanvas" />
      {promotion && (
        <div className="overlay-layer">
          <div className="game-overlay">
            <h2>Promote pawn</h2>
            <div className="menu-buttons">
              <button className="primary-btn" onClick={() => choosePromotion('queen')}>
                Queen
              </button>
              <button className="secondary-btn" onClick={() => choosePromotion('rook')}>
                Rook
              </button>
              <button className="secondary-btn" onClick={() => choosePromotion('bishop')}>
                Bishop
              </button>
              <button className="secondary-btn" onClick={() => choosePromotion('knight')}>
                Knight
              </button>
            </div>
          </div>
        </div>
      )}
      {gameOver && (
        <div className="overlay-layer">
          <div className="game-overlay">
            <h2>Game over</h2>
            <p>
              {outcomeLabel(gameOver.result)} ({gameOver.result})
            </p>
            {gameOver.reason && <p className="game-over-reason">{gameOver.reason}</p>}
            <button className="primary-btn" onClick={onMainMenu}>
              Main Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default GameView;
