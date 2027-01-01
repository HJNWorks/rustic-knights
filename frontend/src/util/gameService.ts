import { API_URL } from '../config.ts';

export const createOnlineGame = async (token: string): Promise<string> => {
  const response = await fetch(`${API_URL}/game/create`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`Could not create game (${response.status})`);
  }
  const data = (await response.json()) as { game_id: string };
  return data.game_id;
};

export const consumeGameParam = (): string | null => {
  const params = new URLSearchParams(window.location.search);
  const gameId = params.get('game');
  if (gameId) {
    params.delete('game');
    const search = params.toString();
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`
    );
  }
  return gameId;
};

export const gameInviteUrl = (gameId: string): string =>
  `${window.location.origin}${window.location.pathname}?game=${encodeURIComponent(gameId)}`;
