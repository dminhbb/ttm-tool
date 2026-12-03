import { addDays, type IsoDate } from './dates';
import { rarityOf, trollLine } from './species';
import type { TarotTopic } from './tarot-readings';
import type { BuffType, GameEvent, PetSnapshot } from './types';

export type PublicFeedType = 'hatch' | 'legend';
export type PrivateFeedType =
  | 'egg_spoiled' | 'egg_shielded' | 'pet_hungry' | 'pet_away' | 'pet_returned' | 'pet_dead'
  | 'tarot_ticket' | 'tarot_drawn' | 'buff_expired';
export type FeedType = PublicFeedType | PrivateFeedType;

export const PUBLIC_FEED_TYPES: PublicFeedType[] = ['hatch', 'legend'];

export const FEED_TYPE_LABEL: Record<PublicFeedType, string> = {
  hatch: 'Tin nở trứng',
  legend: 'Tin pet lên Huyền thoại',
};

export interface FeedPayload {
  pet?: PetSnapshot;
  troll?: string | null;
  rarity?: string;
  rottenEggs?: number;
  cardId?: number;
  buff?: BuffType | null;
  topic?: TarotTopic;
  wishId?: number | null;
  reason?: 'second_starvation' | 'not_recalled';
  wasted?: boolean;
}

export interface FeedItem {
  id: string;
  seq: number;
  date: IsoDate;
  type: FeedType;
  actorId: string;
  visibility: 'public' | 'private';
  payload: FeedPayload;
}

export interface FeedPrefs {
  mutedTypes: PublicFeedType[];
  hiddenUserIds: string[];
  lastSeenSeq: number;
}

export const DEFAULT_FEED_PREFS: FeedPrefs = { mutedTypes: [], hiddenUserIds: [], lastSeenSeq: 0 };

type Draft = Omit<FeedItem, 'id' | 'seq' | 'actorId'>;

/** Maps engine events to feed entries. Only hatches and legendary level-ups are public (NT-01, NT-05);
 * everything that could embarrass the owner stays private (NT-06). */
export function eventToFeedDraft(event: GameEvent, maxLevel: number): Draft | null {
  const pub = (type: PublicFeedType, payload: FeedPayload): Draft => ({ date: event.date, type, visibility: 'public', payload });
  const priv = (type: PrivateFeedType, payload: FeedPayload): Draft => ({ date: event.date, type, visibility: 'private', payload });
  switch (event.type) {
    case 'hatch':
      return pub('hatch', { pet: event.pet, troll: trollLine(event.pet.species, event.pet.variant), rarity: rarityOf(event.pet.species) });
    case 'level_up':
      return event.level >= maxLevel ? pub('legend', { pet: event.pet }) : null;
    case 'egg_spoiled':
      return priv('egg_spoiled', { rottenEggs: event.rottenEggs });
    case 'egg_shielded':
      return priv('egg_shielded', {});
    case 'pet_hungry':
      return priv('pet_hungry', { pet: event.pet });
    case 'pet_away':
      return priv('pet_away', { pet: event.pet });
    case 'pet_returned':
      return priv('pet_returned', { pet: event.pet });
    case 'pet_dead':
      return priv('pet_dead', { pet: event.pet, reason: event.reason });
    case 'tarot_ticket':
      return priv('tarot_ticket', { wasted: event.wasted });
    case 'tarot_drawn':
      return priv('tarot_drawn', { cardId: event.cardId, buff: event.reward, topic: event.topic, wishId: event.wishId });
    case 'buff_expired':
      return priv('buff_expired', { buff: event.buff });
    default:
      return null;
  }
}

export function appendEvents(feed: FeedItem[], nextSeq: number, actorId: string, events: GameEvent[], maxLevel: number): { feed: FeedItem[]; nextSeq: number } {
  const out = [...feed];
  let seq = nextSeq;
  for (const event of events) {
    const draft = eventToFeedDraft(event, maxLevel);
    if (!draft) continue;
    out.push({ ...draft, id: `f${seq}`, seq, actorId });
    seq += 1;
  }
  return { feed: out, nextSeq: seq };
}

/** NT-09: drop entries older than the retention window. */
export function pruneFeed(feed: FeedItem[], today: IsoDate, retentionDays: number): FeedItem[] {
  const cutoff = addDays(today, -retentionDays);
  return feed.filter((f) => f.date >= cutoff);
}

/** What `viewerId` may see, newest first. Private entries are only ever shown to their owner. */
export function visibleFeed(feed: FeedItem[], viewerId: string, prefs: FeedPrefs): FeedItem[] {
  return feed
    .filter((f) => {
      if (f.visibility === 'private') return f.actorId === viewerId;
      if (f.actorId === viewerId) return true;
      if (prefs.hiddenUserIds.includes(f.actorId)) return false;
      return !prefs.mutedTypes.includes(f.type as PublicFeedType);
    })
    .sort((a, b) => b.seq - a.seq);
}

/** New entries since the viewer last opened the Feed. The viewer's own public posts do not count. */
export function unreadCount(feed: FeedItem[], viewerId: string, prefs: FeedPrefs): number {
  return visibleFeed(feed, viewerId, prefs).filter(
    (f) => f.seq > prefs.lastSeenSeq && !(f.actorId === viewerId && f.visibility === 'public'),
  ).length;
}
