/**
 * Pairing of two pets owned by different players (REQ-20261209-01, owner decisions 2026-12-09). Pure rules only: the
 * request / accept / end commands and the monthly baby are run by `application/pair-service.ts`, which needs both
 * owners' states in one transaction.
 *
 *  - The two owners must agree (request, then accept) while the Christmas event is open.
 *  - Pets of the same "tứ hành xung" group never pair.
 *  - A pet is in at most one open pair (pending request or active pair).
 *  - An active pair lasts until one of the owners ends it. Every `birthIntervalDays` days together it gives one baby.
 */
import type { GameConfig } from './config';
import { addDays, type IsoDate } from './dates';
import { isHome } from './engine';
import { createRng } from './rng';
import { displayName } from './species';
import type { Pet, PlayerState, Species, Variant } from './types';

export type ClashGroup = 'dan-than-ty-hoi' | 'thin-tuat-suu-mui' | 'ty-ngo-mao-dau';

/** The three "tứ hành xung" groups: animals of one group clash with each other. */
export const CLASH_GROUP: Record<Species, ClashGroup> = {
  tiger: 'dan-than-ty-hoi', monkey: 'dan-than-ty-hoi', snake: 'dan-than-ty-hoi', pig: 'dan-than-ty-hoi',
  dragon: 'thin-tuat-suu-mui', dog: 'thin-tuat-suu-mui', ox: 'thin-tuat-suu-mui', goat: 'thin-tuat-suu-mui',
  rat: 'ty-ngo-mao-dau', horse: 'ty-ngo-mao-dau', cat: 'ty-ngo-mao-dau', rooster: 'ty-ngo-mao-dau',
};

export const CLASH_GROUP_LABEL: Record<ClashGroup, string> = {
  'dan-than-ty-hoi': 'Dần - Thân - Tỵ - Hợi',
  'thin-tuat-suu-mui': 'Thìn - Tuất - Sửu - Mùi',
  'ty-ngo-mao-dau': 'Tý - Ngọ - Mão - Dậu',
};

export function speciesClash(a: Species, b: Species): boolean {
  return CLASH_GROUP[a] === CLASH_GROUP[b];
}

export type PairStatus = 'pending' | 'active' | 'ended';

/** One row of `game_pet_pairs`. `requester` sent the request, `target` accepted it. */
export interface PairRecord {
  id: string;
  status: PairStatus;
  requesterId: string;
  requesterPetId: string;
  targetId: string;
  targetPetId: string;
  requestedOn: IsoDate;
  startedOn: IsoDate | null;
  /** Date the next baby is due (active pairs only). */
  nextBirthOn: IsoDate | null;
  /** Babies (or skipped births) already handled. */
  birthsCount: number;
  endedOn: IsoDate | null;
  /** User id of the owner who ended it, or 'system'. */
  endedBy: string | null;
}

export function isOpenPair(pair: Pick<PairRecord, 'status'>): boolean {
  return pair.status !== 'ended';
}

/** The open pair a pet is in, if any. */
export function openPairOf(pairs: readonly PairRecord[], userId: string, petId: string): PairRecord | null {
  return pairs.find((p) => isOpenPair(p)
    && ((p.requesterId === userId && p.requesterPetId === petId) || (p.targetId === userId && p.targetPetId === petId))) ?? null;
}

export function partnerOf(pair: PairRecord, userId: string): { userId: string; petId: string } {
  return pair.requesterId === userId
    ? { userId: pair.targetId, petId: pair.targetPetId }
    : { userId: pair.requesterId, petId: pair.requesterPetId };
}

export interface PairCandidate {
  ownerId: string;
  pet: Pet;
}

/** Why two pets cannot be paired now (request or accept), or null when they can. */
export function pairBlockReason(a: PairCandidate, b: PairCandidate, openPairs: readonly PairRecord[]): string | null {
  if (a.ownerId === b.ownerId) return 'Chỉ ghép đôi được pet của hai người khác nhau.';
  for (const side of [a, b]) {
    if (!isHome(side.pet)) return `Bé ${side.pet.name} cần đang ở nhà (không đóng băng, không bỏ nhà) mới ghép đôi được.`;
    if (openPairOf(openPairs, side.ownerId, side.pet.id)) return `Bé ${side.pet.name} đang có lời mời hoặc đang ghép đôi với bé khác.`;
  }
  if (speciesClash(a.pet.species, b.pet.species)) {
    return `Hai bé thuộc nhóm tứ hành xung (${CLASH_GROUP_LABEL[CLASH_GROUP[a.pet.species]]}) nên không ghép đôi được.`;
  }
  return null;
}

export function isBirthDue(pair: PairRecord, today: IsoDate): boolean {
  return pair.status === 'active' && pair.nextBirthOn !== null && pair.nextBirthOn <= today;
}

export interface BirthPlan {
  /** Whose collection gets the baby; null when both collections are full. */
  recipient: 'requester' | 'target' | null;
  /** Which parent the baby takes its species and variant from. */
  parent: 'requester' | 'target';
  species: Species;
  variant: Variant;
}

/**
 * Decides one baby. Seeded by the pair and the birth number, so a repeated run of the same birth gives the same
 * result. A full collection (maxPets) never receives the baby; when both have room the owner is picked at random.
 */
export function planBirth(
  pair: Pick<PairRecord, 'id' | 'birthsCount'>,
  requesterPet: Pet,
  targetPet: Pet,
  room: { requester: boolean; target: boolean },
): BirthPlan {
  const rng = createRng(`${pair.id}|birth|${pair.birthsCount}`);
  const parent = rng() < 0.5 ? 'requester' : 'target';
  const luck = rng();
  const recipient = room.requester && room.target ? (luck < 0.5 ? 'requester' : 'target')
    : room.requester ? 'requester' : room.target ? 'target' : null;
  const source = parent === 'requester' ? requesterPet : targetPet;
  return { recipient, parent, species: source.species, variant: source.variant };
}

export function hasRoomForPet(state: Pick<PlayerState, 'pets'>, config: GameConfig): boolean {
  return state.pets.length < config.maxPets;
}

/** Adds the baby to `state` (the caller owns it): Lv1, asleep in the "frozen" status so it does not break the
 * one-raised-pet rule. The owner wakes it with the normal "Rã băng" action. Does not change the avatar. */
export function addBornPet(state: PlayerState, species: Species, variant: Variant, date: IsoDate): Pet {
  state.hatchedCount += 1;
  const pet: Pet = {
    id: `${state.userId}-pet${state.hatchedCount}`,
    seq: state.hatchedCount,
    species,
    variant,
    name: displayName(species, variant),
    level: 1,
    streakDays: 0,
    status: 'frozen',
    hasRunAway: false,
    away: null,
    foodDate: null,
    lastFedDate: null,
    hatchedOn: date,
    diedOn: null,
    workdaysOwned: 0,
  };
  state.pets.push(pet);
  return pet;
}

/** The pair after one birth: next baby is due one interval later, counted from the due date (not from today). */
export function advanceBirth(pair: PairRecord, config: GameConfig): PairRecord {
  const due = pair.nextBirthOn ?? pair.startedOn ?? pair.requestedOn;
  return { ...pair, birthsCount: pair.birthsCount + 1, nextBirthOn: addDays(due, config.noel.birthIntervalDays) };
}
