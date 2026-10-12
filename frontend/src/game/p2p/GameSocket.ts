import { API_URL } from '../../config.ts';
import type { ClientMessage, ServerMessage } from '../../types/protocol';

export interface GameSocketHandlers {
  onMessage: (message: ServerMessage) => void;
  onClose: () => void;
}

/** Thin transport for `/ws/game/{id}`. The token travels as a query param because browsers
 * cannot set headers on a WebSocket upgrade. */
export class GameSocket {
  private ws: WebSocket;
  private closedByClient = false;

  constructor(gameId: string, token: string, handlers: GameSocketHandlers) {
    const wsUrl = API_URL.replace(/^http/, 'ws');
    this.ws = new WebSocket(
      `${wsUrl}/ws/game/${encodeURIComponent(gameId)}?token=${encodeURIComponent(token)}`
    );
    this.ws.onmessage = (event) => {
      try {
        handlers.onMessage(JSON.parse(event.data as string) as ServerMessage);
      } catch (error) {
        console.error('Bad server message', error);
      }
    };
    this.ws.onclose = () => {
      if (!this.closedByClient) {
        handlers.onClose();
      }
    };
  }

  public sendMove(uci: string): void {
    this.send({ type: 'move', uci });
  }

  public close(): void {
    this.closedByClient = true;
    this.ws.close();
  }

  private send(message: ClientMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }
}
