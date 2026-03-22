const PLAYER_HALF_WIDTH = 0.4;
const PLAYER_HEIGHT = 2.0;

export function overlapsAny(px, py, pz, boxes) {
  const pMinX = px - PLAYER_HALF_WIDTH;
  const pMaxX = px + PLAYER_HALF_WIDTH;
  const pMinY = py - PLAYER_HEIGHT;
  const pMaxY = py;
  const pMinZ = pz - PLAYER_HALF_WIDTH;
  const pMaxZ = pz + PLAYER_HALF_WIDTH;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (
      pMinX < b.max.x && pMaxX > b.min.x &&
      pMinY < b.max.y && pMaxY > b.min.y &&
      pMinZ < b.max.z && pMaxZ > b.min.z
    ) {
      return true;
    }
  }
  return false;
}

// Find the highest box top the player can land on at this position.
// Returns the Y value to stand at (box.max.y + EYE_HEIGHT), or -1 if none.
// Only counts if the player's feet are above (or barely below) the box top —
// so you can't "land" on something you're walking into from the side.
export function findLandingY(px, py, pz, boxes) {
  const pMinX = px - PLAYER_HALF_WIDTH;
  const pMaxX = px + PLAYER_HALF_WIDTH;
  const pMinZ = pz - PLAYER_HALF_WIDTH;
  const pMaxZ = pz + PLAYER_HALF_WIDTH;
  const feetY = py - PLAYER_HEIGHT;

  let bestY = -1;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    // Check horizontal overlap
    if (pMinX < b.max.x && pMaxX > b.min.x &&
        pMinZ < b.max.z && pMaxZ > b.min.z) {
      // Feet must be above or within 0.5 units of the box top
      // (0.5 gives a small grace window for landing)
      if (feetY >= b.max.y - 0.5 && feetY < b.max.y + 0.5) {
        const landY = b.max.y + PLAYER_HEIGHT;
        if (landY > bestY) bestY = landY;
      }
    }
  }
  return bestY;
}
