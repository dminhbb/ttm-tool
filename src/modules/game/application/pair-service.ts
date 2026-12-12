/**
 * Use cases of the Christmas pairing (REQ-20261209-01). A pairing touches two players, so every command runs in one
 * store transaction (`GameStore.transact`): pairs and both players change together or not at all. Babies are born
 * lazily and idempotently (BR-10 style): whoever opens the game or the Zoo after a due date runs the births.
 */
import type { GameConfig } from '../domain/config';
import { addDays, type IsoDate } from '../domain/dates';
import { snapshot, upgradeLegacyState } from '../domain/engine';
import { isNoelOpen } from '../domain/noel';
import {
  addBornPet, advanceBirth, hasRoomForPet, isBirthDue, pairBlockReason, partnerOf, planBirth, type PairRecord,
} from '../domain/pairing';
import type { GameEvent, Pet, PlayerState } from '../domain/types';
import type { GamePairCommand, GamePairsResponse, PairSideView, PairView } from '../contract';
import { GameError, cfg, publish, type GameDeps } from './game-support';
import type { GameTx } from './game-store';

/** A pair that was not opened for months still gets its babies one by one, but never more than this per run. */
const MAX_BIRTHS_PER_RUN = 12;

function ended(pair: PairRecord, today: IsoDate, by: string): PairRecord {
  return { ...pair, status: 'ended', endedOn: today, endedBy: by };
}

async function runBirths(
  tx: GameTx, original: PairRecord, today: IsoDate, config: GameConfig, push: (userId: string, event: GameEvent) => void,
): Promise<void> {
  let pair = original;
  const requester = await tx.loadPlayer(pair.requesterId);
  const target = await tx.loadPlayer(pair.targetId);
  if (!requester || !target) {
    await tx.savePair(ended(pair, today, 'system'));
    return;
  }
  const requesterState = upgradeLegacyState(requester.state);
  const targetState = upgradeLegacyState(target.state);
  let born = false;
  for (let i = 0; i < MAX_BIRTHS_PER_RUN && isBirthDue(pair, today); i += 1) {
    const requesterPet = requesterState.pets.find((p) => p.id === pair.requesterPetId);
    const targetPet = targetState.pets.find((p) => p.id === pair.targetPetId);
    if (!requesterPet || !targetPet) {
      pair = ended(pair, today, 'system'); // a pet is gone (it died): nothing left to pair
      break;
    }
    const plan = planBirth(pair, requesterPet, targetPet, {
      requester: hasRoomForPet(requesterState, config),
      target: hasRoomForPet(targetState, config),
    });
    if (plan.recipient === null) {
      push(pair.requesterId, { type: 'pair_birth_skipped', date: today });
      push(pair.targetId, { type: 'pair_birth_skipped', date: today });
    } else {
      const toRequester = plan.recipient === 'requester';
      const baby = addBornPet(toRequester ? requesterState : targetState, plan.species, plan.variant, today);
      born = true;
      push(pair.requesterId, { type: 'pet_born', date: today, pet: snapshot(baby), gifted: !toRequester });
      push(pair.targetId, { type: 'pet_born', date: today, pet: snapshot(baby), gifted: toRequester });
    }
    pair = advanceBirth(pair, config);
  }
  if (born) {
    await tx.savePlayer(pair.requesterId, { ...requester, state: requesterState });
    await tx.savePlayer(pair.targetId, { ...target, state: targetState });
  }
  await tx.savePair(pair);
}

/**
 * Runs what is due: babies of active pairs and the end of pending requests after the event. Returns the open pairs
 * afterwards. It must never break the game, so a failure (for example the table not migrated yet) is logged and the
 * game goes on without pairs.
 */
export async function processDuePairs(deps: GameDeps): Promise<PairRecord[]> {
  try {
    const today = deps.today();
    const config = cfg(deps);
    const lapsed = (p: PairRecord) => p.status === 'pending' && today > config.noel.endOn;
    const open = await deps.store.listOpenPairs();
    if (!open.some((p) => isBirthDue(p, today) || lapsed(p))) return open;
    const events = new Map<string, GameEvent[]>();
    const push = (userId: string, event: GameEvent) => { events.set(userId, [...(events.get(userId) ?? []), event]); };
    await deps.store.transact(async (tx) => {
      for (const pair of await tx.openPairs()) {
        if (lapsed(pair)) await tx.savePair(ended(pair, today, 'system'));
        else if (isBirthDue(pair, today)) await runBirths(tx, pair, today, config, push);
      }
    });
    for (const [userId, list] of events) await publish(deps, userId, list);
    return await deps.store.listOpenPairs();
  } catch (error) {
    console.error('[game] processDuePairs', error);
    return [];
  }
}

function sideView(owner: string, viewer: string, pet: Pet, names: Map<number, string>): PairSideView {
  return {
    userId: Number(owner),
    ownerName: owner === viewer ? 'Bạn' : names.get(Number(owner)) ?? 'Đồng nghiệp',
    petId: pet.id, petName: pet.name, species: pet.species, variant: pet.variant, level: pet.level, mine: owner === viewer,
  };
}

async function pairsResponse(deps: GameDeps, userId: string, open: PairRecord[]): Promise<GamePairsResponse> {
  const config = cfg(deps);
  const mine = open.filter((p) => p.requesterId === userId || p.targetId === userId);
  const ids = [...new Set(mine.flatMap((p) => [p.requesterId, p.targetId]))];
  const states = ids.length > 0 ? await deps.store.getPlayers(ids) : new Map<string, PlayerState>();
  const names = ids.length > 0 ? await deps.userNames(ids.map(Number)) : new Map<number, string>();
  const pairs: PairView[] = [];
  for (const p of mine) {
    const other = partnerOf(p, userId);
    const myPetId = p.requesterId === userId ? p.requesterPetId : p.targetPetId;
    const myPet = states.get(userId)?.pets.find((x) => x.id === myPetId);
    const theirPet = states.get(other.userId)?.pets.find((x) => x.id === other.petId);
    if (!myPet || !theirPet) continue; // a pet is gone: the pair is closed by the next due run or command
    pairs.push({
      id: p.id,
      status: p.status === 'active' ? 'active' : 'pending',
      role: p.status === 'active' ? 'active' : p.requesterId === userId ? 'outgoing' : 'incoming',
      mine: sideView(userId, userId, myPet, names),
      partner: sideView(other.userId, userId, theirPet, names),
      requestedOn: p.requestedOn, startedOn: p.startedOn, nextBirthOn: p.nextBirthOn, births: p.birthsCount,
    });
  }
  return { open: isNoelOpen(deps.today(), config), pairs };
}

/** GET /api/game/pairs */
export async function listPairs(deps: GameDeps, userId: string): Promise<GamePairsResponse> {
  return pairsResponse(deps, userId, await processDuePairs(deps));
}

function petOf(record: { state: PlayerState } | null, petId: string): Pet | null {
  return record ? upgradeLegacyState(record.state).pets.find((p) => p.id === petId) ?? null : null;
}

/** POST /api/game/pairs. Throws GameError with a Vietnamese message when a rule refuses the command. */
export async function runPairCommand(deps: GameDeps, userId: string, cmd: GamePairCommand): Promise<GamePairsResponse> {
  const config = cfg(deps);
  const today = deps.today();
  await processDuePairs(deps);
  await deps.store.transact(async (tx) => {
    const pairs = await tx.openPairs();
    if (cmd.op === 'request') {
      if (!isNoelOpen(today, config)) throw new GameError('Ghép đôi chỉ mở trong chương trình Noel (10/12 đến hết 25/12).');
      const targetId = String(cmd.targetUserId);
      const mine = await tx.loadPlayer(userId);
      const theirs = await tx.loadPlayer(targetId);
      const myPet = petOf(mine, cmd.petId);
      const theirPet = petOf(theirs, cmd.targetPetId);
      if (!myPet || !theirPet) throw new GameError('Không tìm thấy pet để ghép đôi.');
      const blocked = pairBlockReason({ ownerId: userId, pet: myPet }, { ownerId: targetId, pet: theirPet }, pairs);
      if (blocked) throw new GameError(blocked);
      await tx.savePair({
        id: '', status: 'pending', requesterId: userId, requesterPetId: myPet.id, targetId, targetPetId: theirPet.id,
        requestedOn: today, startedOn: null, nextBirthOn: null, birthsCount: 0, endedOn: null, endedBy: null,
      });
      return;
    }
    const pair = pairs.find((p) => p.id === cmd.pairId);
    if (!pair || (pair.requesterId !== userId && pair.targetId !== userId)) throw new GameError('Không tìm thấy lời mời hoặc cặp đôi này.');
    if (cmd.op === 'end') {
      await tx.savePair(ended(pair, today, userId));
      return;
    }
    if (pair.status !== 'pending' || pair.targetId !== userId) throw new GameError('Lời mời này không còn hiệu lực.');
    if (!isNoelOpen(today, config)) throw new GameError('Chương trình Noel đã kết thúc, không nhận lời mời ghép đôi nữa.');
    const requesterPet = petOf(await tx.loadPlayer(pair.requesterId), pair.requesterPetId);
    const targetPet = petOf(await tx.loadPlayer(pair.targetId), pair.targetPetId);
    if (!requesterPet || !targetPet) throw new GameError('Một trong hai bé không còn nữa nên không ghép đôi được.');
    const blocked = pairBlockReason(
      { ownerId: pair.requesterId, pet: requesterPet }, { ownerId: pair.targetId, pet: targetPet }, pairs.filter((p) => p.id !== pair.id),
    );
    if (blocked) throw new GameError(blocked);
    await tx.savePair({ ...pair, status: 'active', startedOn: today, nextBirthOn: addDays(today, config.noel.birthIntervalDays) });
  });
  return pairsResponse(deps, userId, await deps.store.listOpenPairs());
}
