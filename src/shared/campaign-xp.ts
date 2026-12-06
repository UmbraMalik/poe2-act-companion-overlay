/** Campaign level-gap model (GuyThatDies / PoE2 Wiki). Not an endgame XP calculator. */
export function getCampaignXpGap(characterLevel: number | null, areaLevel: number | null | undefined) {
  if (characterLevel == null || areaLevel == null ||
      !Number.isInteger(characterLevel) || !Number.isInteger(areaLevel) ||
      characterLevel < 1 || characterLevel > 65 || areaLevel < 1 || areaLevel > 65) {
    return null;
  }
  const threshold = 3 + Math.floor(characterLevel / 16);
  const difference = areaLevel - characterLevel;
  return {
    threshold,
    difference,
    excess: Math.max(0, Math.abs(difference) - threshold),
    minimumAreaLevel: Math.max(1, characterLevel - threshold),
    maximumAreaLevel: characterLevel + threshold
  };
}
