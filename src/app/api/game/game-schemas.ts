import { z } from 'zod';

/**
 * Request bodies of /api/game/* (REQ-20261201-01). Every schema is `.strict()`: an extra field such as a date,
 * a timestamp or a minute count from the browser is rejected (400), so the game only runs on the server clock.
 */
export const HeartbeatBody = z.object({ visible: z.boolean(), active: z.boolean() }).strict();

const PetId = z.string().min(1).max(80);

export const ActionBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('startEgg') }).strict(),
  z.object({ action: z.literal('restartEgg') }).strict(),
  z.object({ action: z.literal('feed'), petId: PetId }).strict(),
  z.object({ action: z.literal('rename'), petId: PetId, name: z.string().max(60) }).strict(),
  z.object({ action: z.literal('equip'), petId: PetId }).strict(),
  z.object({ action: z.literal('useOriginalAvatar'), value: z.boolean() }).strict(),
  z.object({ action: z.literal('drawTarot'), position: z.number().int().min(0).max(21), topic: z.enum(['love', 'career', 'money', 'health']) }).strict(),
  z.object({ action: z.literal('useMeat'), petId: PetId }).strict(),
  z.object({ action: z.literal('dismissIntro') }).strict(),
]);
