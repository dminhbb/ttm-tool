import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../domain/config';
import { eggBlockReason, unfreezePet } from '../domain/engine';
import {
  CLASH_GROUP, CLASH_GROUP_LABEL, addBornPet, advanceBirth, hasRoomForPet, isBirthDue, openPairOf, pairBlockReason, partnerOf,
  planBirth, speciesClash, type PairRecord,
} from '../domain/pairing';
import { SPECIES, displayName } from '../domain/species';
import type { Species } from '../domain/types';
import { ctx, makePet, unwrap, withPets } from './helpers';

function pair(over: Partial<PairRecord> = {}): PairRecord {
  return {
    id: '7', status: 'active', requesterId: '1', requesterPetId: '1-pet1', targetId: '2', targetPetId: '2-pet1',
    requestedOn: '2026-12-10', startedOn: '2026-12-11', nextBirthOn: '2026-01-10', birthsCount: 0, endedOn: null, endedBy: null, ...over,
  };
}

describe('Tứ hành xung (owner 2026-12-09)', () => {
  it('splits the 12 animals into the 3 groups Dần-Thân-Tỵ-Hợi, Thìn-Tuất-Sửu-Mùi, Tý-Ngọ-Mão-Dậu', () => {
    const groups = new Map<string, string[]>();
    for (const s of SPECIES) groups.set(CLASH_GROUP[s.id], [...(groups.get(CLASH_GROUP[s.id]) ?? []), s.zodiac]);
    assert.equal(groups.size, 3);
    assert.deepEqual([...(groups.get('dan-than-ty-hoi') ?? [])].sort(), ['Dần', 'Hợi', 'Thân', 'Tỵ']);
    assert.deepEqual([...(groups.get('thin-tuat-suu-mui') ?? [])].sort(), ['Mùi', 'Sửu', 'Thìn', 'Tuất']);
    assert.deepEqual([...(groups.get('ty-ngo-mao-dau') ?? [])].sort(), ['Dậu', 'Mão', 'Ngọ', 'Tý']);
    assert.equal(CLASH_GROUP_LABEL['dan-than-ty-hoi'], 'Dần - Thân - Tỵ - Hợi');
  });

  it('clashes inside a group and never across groups', () => {
    for (const a of SPECIES) {
      for (const b of SPECIES) assert.equal(speciesClash(a.id, b.id), CLASH_GROUP[a.id] === CLASH_GROUP[b.id], `${a.id}/${b.id}`);
    }
    const ok: Array<[Species, Species]> = [['tiger', 'dragon'], ['rat', 'pig'], ['cat', 'goat'], ['snake', 'rooster']];
    for (const [a, b] of ok) assert.equal(speciesClash(a, b), false, `${a}/${b}`);
    const clash: Array<[Species, Species]> = [['tiger', 'monkey'], ['dragon', 'goat'], ['rat', 'cat'], ['snake', 'pig'], ['dog', 'ox']];
    for (const [a, b] of clash) assert.equal(speciesClash(a, b), true, `${a}/${b}`);
  });
});

describe('pairBlockReason', () => {
  const mine = { ownerId: '1', pet: makePet('1-pet1', 1, { species: 'tiger', variant: 'vang' }) };
  const theirs = { ownerId: '2', pet: makePet('2-pet1', 1, { species: 'dragon', variant: 'do' }) };

  it('allows two pets at home from two owners in different groups', () => {
    assert.equal(pairBlockReason(mine, theirs, []), null);
    assert.equal(pairBlockReason({ ...mine, pet: { ...mine.pet, status: 'hungry' } }, theirs, []), null);
  });

  it('refuses the same owner, a pet that is not at home, a pet already in an open pair, and clashing animals', () => {
    assert.ok(pairBlockReason(mine, { ownerId: '1', pet: theirs.pet }, []));
    for (const status of ['frozen', 'away'] as const) {
      assert.ok(pairBlockReason({ ...mine, pet: { ...mine.pet, status } }, theirs, []), `mine ${status}`);
      assert.ok(pairBlockReason(mine, { ...theirs, pet: { ...theirs.pet, status } }, []), `theirs ${status}`);
    }
    for (const status of ['pending', 'active'] as const) {
      const open = [pair({ status, requesterId: '3', requesterPetId: '3-pet1', targetId: '2', targetPetId: '2-pet1' })];
      assert.ok(pairBlockReason(mine, theirs, open), `their pet in a ${status} pair`);
    }
    const ended = [pair({ status: 'ended', requesterId: '1', requesterPetId: '1-pet1' })];
    assert.equal(pairBlockReason(mine, theirs, ended), null, 'an ended pair frees the pets');
    const clash = { ownerId: '2', pet: makePet('2-pet1', 1, { species: 'monkey', variant: 'vang' }) };
    assert.match(pairBlockReason(mine, clash, []) ?? '', /tứ hành xung/);
  });

  it('finds the open pair of a pet from either side', () => {
    const p = pair({ status: 'pending' });
    assert.equal(openPairOf([p], '1', '1-pet1'), p);
    assert.equal(openPairOf([p], '2', '2-pet1'), p);
    assert.equal(openPairOf([p], '1', '2-pet1'), null);
    assert.deepEqual(partnerOf(p, '1'), { userId: '2', petId: '2-pet1' });
    assert.deepEqual(partnerOf(p, '2'), { userId: '1', petId: '1-pet1' });
  });
});

describe('Monthly baby', () => {
  const a = makePet('1-pet1', 1, { species: 'tiger', variant: 'trang' });
  const b = makePet('2-pet1', 1, { species: 'dragon', variant: 'bang' });

  it('is due from the due date on, only for active pairs', () => {
    assert.equal(isBirthDue(pair({ nextBirthOn: '2027-01-10' }), '2027-01-09'), false);
    assert.equal(isBirthDue(pair({ nextBirthOn: '2027-01-10' }), '2027-01-10'), true);
    assert.equal(isBirthDue(pair({ nextBirthOn: '2027-01-10' }), '2027-02-01'), true);
    assert.equal(isBirthDue(pair({ status: 'pending', nextBirthOn: null }), '2027-02-01'), false);
    assert.equal(isBirthDue(pair({ status: 'ended', nextBirthOn: '2027-01-10' }), '2027-02-01'), false);
  });

  it('takes species and variant from one of the two parents, the same every time for the same birth', () => {
    const plan = planBirth(pair(), a, b, { requester: true, target: true });
    assert.deepEqual(planBirth(pair(), a, b, { requester: true, target: true }), plan);
    const parent = plan.parent === 'requester' ? a : b;
    assert.equal(plan.species, parent.species);
    assert.equal(plan.variant, parent.variant);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i += 1) seen.add(planBirth(pair({ id: `p${i}` }), a, b, { requester: true, target: true }).parent);
    assert.equal(seen.size, 2, 'both parents are picked sometimes');
  });

  it('gives the baby to a random owner when both have room, otherwise to the one with room, otherwise to nobody', () => {
    const both = { requester: true, target: true };
    let requesterWins = 0;
    for (let i = 0; i < 2000; i += 1) {
      if (planBirth(pair({ id: `b${i}` }), a, b, both).recipient === 'requester') requesterWins += 1;
    }
    assert.ok(requesterWins > 900 && requesterWins < 1100, `requester got ${requesterWins} of 2000`);
    for (let i = 0; i < 50; i += 1) {
      const p = pair({ id: `r${i}`, birthsCount: i });
      assert.equal(planBirth(p, a, b, { requester: true, target: false }).recipient, 'requester');
      assert.equal(planBirth(p, a, b, { requester: false, target: true }).recipient, 'target');
      assert.equal(planBirth(p, a, b, { requester: false, target: false }).recipient, null);
    }
  });

  it('moves the next due date one interval after the due date and counts the birth', () => {
    const next = advanceBirth(pair({ nextBirthOn: '2027-01-10', birthsCount: 1 }), DEFAULT_CONFIG);
    assert.equal(next.nextBirthOn, '2027-02-09');
    assert.equal(next.birthsCount, 2);
  });

  it('the baby sleeps (frozen, Lv1), keeps the collection limit, leaves the avatar alone and lets an egg start', () => {
    const owner = withPets(makePet('u1-pet1', 1, { level: 3, status: 'frozen' }));
    owner.equippedPetId = 'u1-pet1';
    const baby = addBornPet(owner, 'dragon', 'bang', '2027-01-10');
    assert.equal(baby.status, 'frozen');
    assert.equal(baby.level, 1);
    assert.equal(baby.name, displayName('dragon', 'bang'));
    assert.equal(baby.id, 'u1-pet2');
    assert.equal(owner.hatchedCount, 2);
    assert.equal(owner.equippedPetId, 'u1-pet1');
    assert.equal(eggBlockReason(owner, DEFAULT_CONFIG), null, 'sleeping babies do not count as the pet being raised');
    assert.equal(hasRoomForPet(owner, DEFAULT_CONFIG), true);
    for (let i = 0; i < 3; i += 1) addBornPet(owner, 'rat', 'xam', '2027-01-10');
    assert.equal(owner.pets.length, DEFAULT_CONFIG.maxPets);
    assert.equal(hasRoomForPet(owner, DEFAULT_CONFIG), false);
  });

  it('the owner wakes the baby with the normal "Rã băng" when nothing else is being raised', () => {
    const owner = withPets(makePet('u1-pet1', 1, { level: 5 }));
    const baby = addBornPet(owner, 'cat', 'cam', '2027-01-10');
    const woken = unwrap(unfreezePet(owner, baby.id, '2027-01-11', ctx));
    assert.equal(woken.state.pets.find((p) => p.id === baby.id)?.status, 'healthy');
    const busy = withPets(makePet('u1-pet1', 1, { level: 2 }));
    const second = addBornPet(busy, 'cat', 'cam', '2027-01-10');
    assert.equal(unfreezePet(busy, second.id, '2027-01-11', ctx).ok, false, 'one raised pet at a time');
  });
});
