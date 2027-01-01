// WebSocket messages for `/ws/game/{id}`. Mirrors `backend/src/models/protocol.rs`.
import type { ChessColor } from './chess';

export type OnlineStatus = 'Waiting' | 'InProgress' | 'Completed';

export interface MoveMessage {
  type: 'move';
  uci: string;
}

export type ClientMessage = MoveMessage;

export interface StateMessage {
  type: 'state';
  game_id: string;
  fen: string;
  moves: string[];
  status: OnlineStatus;
  result: string | null;
  color: ChessColor | null;
  white_connected: boolean;
  black_connected: boolean;
}

export interface MoveBroadcast {
  type: 'move';
  uci: string;
  fen: string;
  result: string | null;
}

export interface ErrorMessage {
  type: 'error';
  message: string;
  fen: string;
}

export type ServerMessage = StateMessage | MoveBroadcast | ErrorMessage;
