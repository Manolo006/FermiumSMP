export interface PositionableSlot {
  id: string;
  slotNumber?: number;
  order?: number;
}

/**
 * Sorts CMS items deterministically by `order` (or `slotNumber`), preserving
 * fallback order when positions tie.
 */
export function sortSlotsByPosition<T extends PositionableSlot>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aPos =
      typeof a.order === 'number' && Number.isFinite(a.order)
        ? a.order
        : typeof a.slotNumber === 'number' && Number.isFinite(a.slotNumber)
          ? a.slotNumber
          : Number.MAX_SAFE_INTEGER;
    const bPos =
      typeof b.order === 'number' && Number.isFinite(b.order)
        ? b.order
        : typeof b.slotNumber === 'number' && Number.isFinite(b.slotNumber)
          ? b.slotNumber
          : Number.MAX_SAFE_INTEGER;
    if (aPos !== bPos) return aPos - bPos;

    const aSlot =
      typeof a.slotNumber === 'number' && Number.isFinite(a.slotNumber)
        ? a.slotNumber
        : Number.MAX_SAFE_INTEGER;
    const bSlot =
      typeof b.slotNumber === 'number' && Number.isFinite(b.slotNumber)
        ? b.slotNumber
        : Number.MAX_SAFE_INTEGER;
    if (aSlot !== bSlot) return aSlot - bSlot;

    return a.id.localeCompare(b.id);
  });
}

/**
 * Inserts or moves `targetItem` to 1-based `desiredPosition` (or keeps its current
 * slot when editing without a position change / appends when new) and normalizes
 * sequential integer `slotNumber` & `order` values starting at 1.
 */
export function reorderSlotItems<T extends PositionableSlot>(
  currentList: T[],
  targetItem: T,
  desiredPosition?: number
): T[] {
  const existingIdx = currentList.findIndex((item) => item.id === targetItem.id);
  const without = currentList.filter((item) => item.id !== targetItem.id);

  let insertIdx: number;
  if (typeof desiredPosition === 'number' && Number.isFinite(desiredPosition)) {
    insertIdx = Math.max(0, Math.min(without.length, Math.round(desiredPosition) - 1));
  } else if (existingIdx >= 0) {
    insertIdx = Math.min(existingIdx, without.length);
  } else {
    insertIdx = without.length;
  }

  const next = [...without];
  next.splice(insertIdx, 0, targetItem);

  return next.map((item, idx) => {
    const seq = Math.min(10000, idx + 1);
    return {
      ...item,
      slotNumber: seq,
      order: seq,
    };
  });
}
