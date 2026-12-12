# Góc Pet Noel: quà đăng nhập, ghép đôi và pet con

**Requirement:** REQ-20261209-01  
**Owner decisions:** 2026-12-09  
**Status:** Đã phân tích

## Scope and acceptance

1. Noel 2026 runs 2026-12-10 through 2026-12-25 inclusive, using the Vietnam server date.
2. Noel login progress is independent from Tarot progress, starts on 2026-12-10, and counts the same working days as Tarot. Weekends and configured holidays pause the streak; a missed working day breaks it. Every three working-day logins grants one Noel draw ticket. At most one unused ticket may be held; if another cycle completes while a ticket is held, the new ticket is wasted and the streak resets, matching Tarot.
3. (Changed 2026-12-09, REQ-20261209-03: the first login inside the event gives one gift ticket; the streak is 2 working days; the roll is 32% "Chúc bạn may mắn lần sau" (no prize), 32% hat, 32% scarf, 4% sleigh; login `dunglq1` gets the sleigh on its 2nd draw, not shown in the game.) A ticket can be drawn during the event. The server makes one weighted roll: scarf 47%, hat 50%, reindeer sleigh 3%. Do not reroll duplicates. After seeing the result, the owner can attach it to any living pet that does not already have that same item. If every living pet already has it, the prize is skipped. Item copies of each type are therefore capped at the number of living pets. Items expire at the start of 2026-12-26 Vietnam time and are removed on the next state mutation/read.
4. Pairing is available during the Noel event, between pets owned by different users. Both owners must consent. Only living pets currently at home (healthy or hungry) may be paired. A pet can be in only one pending request or active pair at a time. Pets in the same Tứ hành xung group cannot pair. Either owner can end an active pair; it remains active until then.
5. Paired pets are rendered together in the zoo, holding hands and moving together. If either pet owns an unexpired reindeer sleigh, both ride in it; this does not transfer or duplicate the sleigh.
6. After each 30 continuous calendar days in an active pair, create one pet directly. Its species and variant are inherited from one parent, selected at random. If both owners have fewer than five living pets, select the recipient owner at random; if only one has space, assign the child to that owner; if both have five, skip that birth. The relationship remains active and the next birth is due 30 days later.
7. (Owner decision 2026-12-09) The child is created at Lv1 in the existing `frozen` status, shown as "Ngủ đông 💤" while it is still Lv1 and has never been raised. This keeps the rule of one raised pet at a time: the child does not eat, starve, level up or walk, does not block starting an egg, and counts toward the five-pet collection. The owner wakes it with the existing "Rã băng" action, which already requires that no other pet is being raised and no egg is incubating. The child does not change the owner's avatar. Because only pets at home can be paired, a hibernating child must be woken before it can join a new pair.

8. (Owner decision 2026-12-09) While the event is open, Sở thú has a Christmas theme: night sky over snowy ground, falling snow, pine trees, blinking string lights, gifts and a snowman. The theme is shown only from 2026-12-10 to 2026-12-25 (Vietnam server date) and the normal lawn returns afterwards. With "reduce motion" the snow and the blinking are switched off. Paired pets walk hand in hand; a pair with a sleigh sits on one long sleigh with a reindeer.

## Design choices

- Keep each owner's Noel streak, ticket, pending rolled result, and accessory ownership in the existing JSONB `game_player_states.state`; this preserves the game's pure per-player state model and supports old records through optional fields.
- Store cross-owner pair requests and active pair relationships in normalized database tables. Pair changes require atomic validation and writes across both player states and relationship rows. Add equivalent serialized in-memory behavior for local tests.
- Run monthly births lazily and idempotently when zoo/pairing data is read or changed. Lock the pair and both player-state rows before checking capacity and adding a child. Advance the pair's next-birth date even when both collections are full so a skipped birth is not generated late.
- Use a deterministic server-side RNG seed based on owner/ticket or pair/birth cycle, consistent with existing game draws. No client-supplied date, odds, owner, or species is trusted.
- Show Noel draw and pet-selection controls in the existing Tarot area; show pairing requests, active pairs, and the shared walk in Sở thú. Keep the existing four tabs.

## Decisions made while building (owner may change)

- A prize waits for the owner to pick the pet; a second draw is blocked until it is worn. A draw needs at least 1 pet (the ticket is kept otherwise).
- A pair whose pet dies is ended by the system on its next due run. Pending requests lapse after 25/12.
- Birth processing runs when someone opens the game state, a heartbeat, the Zoo or the pairs list. A failure there (for example the table is not migrated yet) is logged and the game continues without pairs.
- Missed months are caught up one baby per month, at most 12 per run.
- Item art is drawn inside the pet SVG with class names only; colours are `--gp-noel-*` variables in `game.css`.

## Out of scope

- Pet trading, shared custody, removing items before expiry, or pairings between pets owned by the same user.
- A child egg/incubation flow, duplicate-item rerolls, or a breeding cooldown after cancellation.
- Changes to existing Tarot rules, normal egg hatch odds, or the game permission model.

## Key risks and mitigations

- **Duplicate/competing pairing requests:** unique pet membership and transaction locks ensure a pet cannot be paired twice; validate both parties on acceptance.
- **Concurrent monthly birth or repeat API call:** lock the pair row, persist `next_birth_on` in the same transaction as child state, and test idempotency.
- **Timezone or client clock manipulation:** use `today()` from the server's Vietnam date only; strict request schemas reject date/odds fields.
- **Concurrent award draw:** mutate the owner's state transactionally and seed each ticket once.
- **Schema rollout:** migration needs a down migration. Do not apply it to UAT databases without owner authorization; record pending schema validation if no safe local DB is available.

## Acceptance test map

- Noel streak start/end, workday pause/break, pending-ticket cap and event boundary: `src/modules/game/__tests__/noel.test.ts`.
- Exact odds, deterministic draw, duplicate skip/alternate pet, and expiry: `noel.test.ts` and `game-service-noel.test.ts`.
- Compatibility groups, two-party consent, one-pair-per-pet, either-party unlink, sleigh sharing: `pairing.test.ts` and `game-service-pairing.test.ts`.
- Thirty-day birth, parent inheritance, recipient selection by capacity, full-collection skip, and idempotency: `pairing.test.ts` and `game-service-pairing.test.ts`.
- Request schema and identity enforcement: `src/app/api/game/__tests__/game-schemas.test.ts` plus route tests.
- Client interaction: manual local smoke test in Tarot and Sở thú; no database/UAT writes without approval.
