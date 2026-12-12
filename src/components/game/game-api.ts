import type {
  AvatarView, GameAction, GameDevCommand, GameFeedCommand, GameFeedResponse, GamePairCommand, GamePairsResponse, GameStateResponse,
  GameZooResponse,
} from '@/modules/game/contract';

/** Result of a /api/game call: data, "game is off" (404, 401, 403), or a message to show. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; off: boolean; error: string };

async function call<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    if (res.ok) return { ok: true, data: (await res.json()) as T };
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, off: res.status === 404 || res.status === 401 || res.status === 403, error: body.error ?? 'Không xử lý được yêu cầu.' };
  } catch {
    return { ok: false, off: false, error: 'Mất kết nối tới máy chủ.' };
  }
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const gameApi = {
  state: () => call<GameStateResponse>('/api/game/state'),
  heartbeat: (visible: boolean, active: boolean) => call<GameStateResponse>('/api/game/heartbeat', post({ visible, active })),
  action: (a: GameAction) => call<GameStateResponse>('/api/game/actions', post(a)),
  dev: (c: GameDevCommand) => call<GameStateResponse>('/api/game/dev', post(c)),
  avatars: (ids: number[]) => call<{ avatars: AvatarView[] }>(`/api/game/avatars?ids=${ids.join(',')}`),
  zoo: () => call<GameZooResponse>('/api/game/zoo'),
  pairs: () => call<GamePairsResponse>('/api/game/pairs'),
  pairCommand: (c: GamePairCommand) => call<GamePairsResponse>('/api/game/pairs', post(c)),
  feed: () => call<GameFeedResponse>('/api/game/feed'),
  updateFeed: (c: GameFeedCommand) => call<GameFeedResponse>('/api/game/feed', post(c)),
};
