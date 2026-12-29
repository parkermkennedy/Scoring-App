/** Avatar colours. Each keeps white initials legible in both themes. */
const PLAYER_COLORS = ['#C8553D', '#2F7D8C', '#A66A12', '#6B5CA5', '#3E8757', '#B8447A', '#4A6FA5', '#7A6240'];

/**
 * A player's avatar colour. Uses their assigned palette slot when known, and otherwise
 * (a player since removed from the roster) a stable pick derived from their id.
 */
export function playerColor(id: string, slot?: number): string {
  if (slot !== undefined) return PLAYER_COLORS[slot % PLAYER_COLORS.length];
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return PLAYER_COLORS[hash % PLAYER_COLORS.length];
}

/** The first palette slot nobody on the roster is using, cycling once all are taken. */
export function nextPlayerColor(taken: (number | undefined)[]): number {
  for (let slot = 0; slot < PLAYER_COLORS.length; slot++) if (!taken.includes(slot)) return slot;
  return taken.length % PLAYER_COLORS.length;
}
