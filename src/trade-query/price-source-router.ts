/**
 * Price source routing (spec D5/D8): decides aggregator (poe.ninja via Rust
 * `price_lookup`) vs official trade2 search. Pure TS; Rust owns the
 * category -> poe.ninja overview mapping, this only supplies a category key.
 *
 *  - currency (incl. essences, catalysts, liquids, bones, artifacts), uncut gems, soul cores,
 *    runes, idols, omens, fragments, breachstones -> aggregator (see price-overview-key-refiner)
 *  - skill/support/meta gems                                -> aggregator
 *  - unique, no rolled stats                                -> aggregator
 *  - unique with rolled (variable) mods                     -> both
 *  - rare / magic / normal bases / waystone / jewel / other -> trade
 */
import { GEM } from "../parser/meta";
import { ItemRarity, type ParsedItem } from "../parser/parsed-item";
import { aggregatorKeyFor } from "./price-overview-key-refiner";

export type PriceSource = "aggregator" | "trade" | "both";

export interface PriceRoute {
  source: PriceSource;
  /** Key for `price_lookup(league, category, name)`; Rust maps it to an overview. */
  categoryKey: string;
  /** Item name to look up in the overview (refName, always English). */
  lookupName: string;
}

function hasRolledStats(item: ParsedItem): boolean {
  return item.statsByType.some((calc) =>
    calc.sources.some((s) => s.contributes && s.contributes.min !== s.contributes.max),
  );
}

export function routePriceSource(item: ParsedItem): PriceRoute {
  const category = (item.info.craftable?.category as string | undefined) ?? item.category ?? "";
  const route = (source: PriceSource, categoryKey = category): PriceRoute => ({
    source,
    categoryKey,
    lookupName: item.info.refName,
  });

  if (item.category && GEM.has(item.category)) return route("aggregator", "Gem");

  if (item.rarity === ItemRarity.Unique && !item.isUnidentified) {
    return route(hasRolledStats(item) ? "both" : "aggregator", "Unique");
  }

  // stackable/fixed-value goods carry no rarity (currency) or Normal rarity
  const fixedValueRarity = !item.rarity || item.rarity === ItemRarity.Normal;
  const key = aggregatorKeyFor(category, item.info.refName);
  if (fixedValueRarity && key) return route("aggregator", key);

  return route("trade");
}
