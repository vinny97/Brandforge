export type CreativePatternPreferences = {
  blockedPatternIds: string[];
  blockedFamilies: string[];
};

const emptyPreferences: CreativePatternPreferences = {
  blockedPatternIds: [],
  blockedFamilies: [],
};

function asStringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 100);
}

/** Reads the workspace-level creative pattern preference blob. */
export function parseCreativePatternPreferences(
  value: unknown,
): CreativePatternPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { ...emptyPreferences };
  const record = value as Record<string, unknown>;
  return {
    blockedPatternIds: asStringArray(
      record.blockedPatternIds ?? record.blocked_pattern_ids,
    ),
    blockedFamilies: asStringArray(
      record.blockedFamilies ?? record.blocked_families,
    ).map((family) => family.toUpperCase()),
  };
}

export function isPatternBlocked(
  preferences: CreativePatternPreferences,
  input: { patternId: string; family?: string | null },
) {
  if (preferences.blockedPatternIds.includes(input.patternId)) return true;
  if (
    input.family &&
    preferences.blockedFamilies.includes(input.family.toUpperCase())
  )
    return true;
  return false;
}

export function withBlockedPattern(
  preferences: CreativePatternPreferences,
  patternId: string,
): CreativePatternPreferences {
  return {
    ...preferences,
    blockedPatternIds: [
      ...new Set([...preferences.blockedPatternIds, patternId]),
    ].slice(0, 100),
  };
}

export function withoutBlockedPattern(
  preferences: CreativePatternPreferences,
  patternId: string,
): CreativePatternPreferences {
  return {
    ...preferences,
    blockedPatternIds: preferences.blockedPatternIds.filter(
      (id) => id !== patternId,
    ),
  };
}
