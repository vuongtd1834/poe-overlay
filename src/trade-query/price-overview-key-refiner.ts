/**
 * Picks the `price_lookup` category key (consumed by Rust `overview_category_map.rs`).
 * Game data lumps many poe.ninja overviews under a few `craftable.category` values
 * (essences, catalysts, liquids, bones, artifacts are all "Currency"; idols are "SoulCore"),
 * so the sub-overview is derived from the English reference name.
 * Every key returned here MUST exist in the Rust map (asserted by a test).
 */

/**
 * Ordered: first match wins (e.g. "Essence of the Breach" is an Essence, not Breach).
 * Verified against live poe.ninja overviews (see __tests__/fixtures/poe-ninja-overview-names.json):
 * artifacts/coinage/Petition/Runic Splinter/Liquid Verisium have NO overview -> stay "Currency"
 * (lookup finds nothing, no price shown).
 */
const CURRENCY_NAME_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bEssence\b/, "Essence"],
  [/\bLiquid (?!Verisium\b)\w/, "Delirium"],
  [/\b(Collarbone|Jawbone|Rib|Cranium|Vertebrae|Vertebra)\b/, "Abyss"],
  [/\bFlux\b/, "Expedition"],
  [/^(Simulacrum Splinter|Shattered Triskelion)$/, "Fragment"],
  [/^Breach Splinter$|\bCatalyst\b/, "Breach"],
];

/** Category -> base key, before name-based refinement. */
export const BASE_AGGREGATOR_KEYS: Readonly<Record<string, string>> = {
  Currency: "Currency",
  UncutSkillGem: "UncutGem",
  MapFragment: "Fragment",
  PinnacleKey: "Fragment",
  VaultKey: "Fragment",
  Omen: "Omen",
  SoulCore: "SoulCore",
  Breachstone: "Breach",
};

/** Returns the Rust-understood key, or undefined when the category is not aggregator-priced. */
export function aggregatorKeyFor(category: string, refName: string): string | undefined {
  const base = BASE_AGGREGATOR_KEYS[category];
  if (!base) return undefined;
  if (category === "MapFragment") {
    if (/\bLogbook$/.test(refName)) return "Expedition";
    if (/^(An Audience with the King|Head of the King)$/.test(refName)) return "Omen";
  }
  if (category === "Omen") return /\bSaga$/.test(refName) ? "Expedition" : base;
  if (category === "SoulCore") {
    if (/\bGaze$/.test(refName)) return "Abyss";
    if (/\bIdol$/.test(refName)) return "Idol";
    return /\bRune\b/.test(refName) ? "Rune" : base;
  }
  if (category === "Currency") {
    for (const [re, key] of CURRENCY_NAME_RULES) if (re.test(refName)) return key;
  }
  return base;
}
