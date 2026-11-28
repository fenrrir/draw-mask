import { del, get, keys, set } from 'idb-keyval';
import type { MoldeSpec } from './draw/molde';

export interface Drawing {
  id: string;
  /** canvas de desenho, transparente fora dos traços */
  png: Blob;
  /** miniatura (molde + desenho) para a galeria */
  thumb: Blob;
  molde: MoldeSpec;
  createdAt: number;
  updatedAt: number;
}

const PREFIX = 'drawing:';

export async function saveDrawing(d: Drawing): Promise<void> {
  await set(PREFIX + d.id, d);
}

export async function listDrawings(): Promise<Drawing[]> {
  const all = await keys();
  const ids = all.filter((k): k is string => typeof k === 'string' && k.startsWith(PREFIX));
  const items = await Promise.all(ids.map((k) => get<Drawing>(k)));
  return items
    .filter((d): d is Drawing => d !== undefined)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteDrawing(id: string): Promise<void> {
  await del(PREFIX + id);
}
