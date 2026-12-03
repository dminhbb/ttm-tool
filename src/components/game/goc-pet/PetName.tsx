'use client';

import * as React from 'react';
import { PencilSimple } from '@phosphor-icons/react';
import type { Pet } from '@/modules/game/contract';
import { useGame } from '../GameProvider';

/** Inline rename (PT-02: max 20 characters, word filter on the server). */
export function PetName({ pet }: { pet: Pet }) {
  const game = useGame();
  const [editing, setEditing] = React.useState(false);
  const [value, setValue] = React.useState(pet.name);
  const [err, setErr] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const error = (await game?.act({ action: 'rename', petId: pet.id, name: value })) ?? null;
    setErr(error);
    if (!error) setEditing(false);
  };

  if (!editing) {
    return (
      <div className="flex items-center justify-center gap-1">
        <h3 className="gp-head truncate text-xl font-bold">{pet.name}</h3>
        <button type="button" onClick={() => { setValue(pet.name); setEditing(true); }} className="rounded p-1 text-[var(--gp-muted)] hover:bg-[var(--gp-soft)]" aria-label={`Đổi tên ${pet.name}`}>
          <PencilSimple className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex gap-1">
        <label htmlFor={`gp-name-${pet.id}`} className="sr-only">Tên pet</label>
        <input id={`gp-name-${pet.id}`} value={value} autoFocus maxLength={30} onChange={(e) => setValue(e.target.value)} className="min-w-0 flex-1 rounded-lg border-2 border-[var(--gp-line)] px-2 py-1 text-sm font-semibold" />
        <button type="submit" className="rounded-lg bg-[var(--gp-accent)] px-2 text-sm font-bold text-white">Lưu</button>
        <button type="button" onClick={() => { setEditing(false); setErr(null); }} className="rounded-lg px-2 text-sm">Huỷ</button>
      </div>
      {err && <p className="text-xs text-status-danger" role="alert">{err}</p>}
    </form>
  );
}
