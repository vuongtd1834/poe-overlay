/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { AUGMENT_DATA_BY_TRADE_ID, BaseType, ITEM_BY_REF } from "../assets/data";
import { ModifierType, StatCalculated } from "./modifiers";
import { ParsedModifier } from "./advanced-mod-desc";
import { avg } from "./parser-utils";

export function modifiedBfs(
  remaining: number,
  combo: number[],
  available: number[],
): number[] | null {
  if (remaining === 0) return [...combo];
  if (combo.length >= 7 || available.length > 8) return [];

  let best: number[] | null = null;
  for (const augValue of available) {
    if (augValue > remaining) {
      // overflow
      continue;
    }
    combo.push(augValue);
    const result = modifiedBfs(remaining - augValue, combo, available);
    combo.pop();
    if (result) {
      if (!best || result.length < best.length) {
        best = result;
      } else if (result.length === best.length) {
        const resultMax = Math.max(...result.map((v) => result.filter((x) => x === v).length));
        const bestMax = Math.max(...best.map((v) => best!.filter((x) => x === v).length));
        if (resultMax > bestMax) {
          best = result;
        } else if (resultMax === bestMax) {
          const resultSet = new Set(result);
          const bestSet = new Set(best);
          if (resultSet.size < bestSet.size) {
            // use one with more duplicates
            best = result;
          }
        }
      }
    }
  }
  return best?.toSorted((a, b) => b - a) ?? null;
}

export function determineAugments(mod: ParsedModifier, statCalcs: StatCalculated[]): BaseType[] {
  if (mod.info.type !== ModifierType.Augment) return [];
  const augmentAppliedValue = statCalcs
    .map((s) => s.sources[0].contributes?.value)
    .filter((v) => v !== undefined);

  // const augmentTradeId = statCalcs[0].stat.trade.ids[ModifierType.Augment][0];
  // const possibleAugments = AUGMENT_DATA_BY_TRADE_ID[augmentTradeId];

  const allTradeIds = statCalcs.map((c) => c.stat.trade.ids[ModifierType.Augment][0]);
  const allPossibleAugments = allTradeIds
    .map((id) => AUGMENT_DATA_BY_TRADE_ID[id])
    .filter((v) => v !== undefined);

  const augmentRefSets = allPossibleAugments.map(
    (augGroup) => new Set(augGroup.map((a) => a.refName)),
  );

  const morePossibleAugments = augmentRefSets.reduce((acc, set) => {
    return new Set([...set].filter((ref) => acc.has(ref)));
  }, augmentRefSets[0]);

  // intersect all possible augments
  const possibleAugments = allPossibleAugments
    .map((augGroup) => augGroup.filter((aug) => morePossibleAugments.has(aug.refName)))
    .find((f) => f.length);

  if (!possibleAugments) return [];

  // something like "Raven-Touched"
  if (!augmentAppliedValue || !augmentAppliedValue.length) {
    const singleAugment = possibleAugments[0];
    return [ITEM_BY_REF("ITEM", singleAugment.refName)![0]];
  }

  if (augmentAppliedValue.length > 1) {
    const likelyAugment = possibleAugments.find(
      (aug) =>
        new Set(aug.values.filter((v) => augmentAppliedValue.includes(v))).size ===
        augmentAppliedValue.length,
    );
    if (!likelyAugment) return [];
    return [ITEM_BY_REF("ITEM", likelyAugment.refName)![0]];
  }

  // // Calculate how many of this augment are in the item
  const availableAugmentValues = possibleAugments
    .map((augment) => {
      if (augment.values.length === 1) return augment.values[0];

      // stats like "# to # added Lightning Damage"
      if ((augment.baseStat.match(/#/g) || []).length > 1) {
        const sum = augment.values.reduce((a, b) => a + b, 0);
        return sum / augment.values.length || 0;
      }

      // everything else
      return augment.values[0];
    })
    .toSorted((a, b) => b - a);

  // BFS to find all combinations with minimum count
  const likelyValues = modifiedBfs(augmentAppliedValue[0], [], availableAugmentValues) ?? [];

  return likelyValues.map((v) => {
    const augment = possibleAugments.find(
      (aug) => aug.values.some((augVal) => augVal === v) || avg(aug.values) === v,
    )!;
    return ITEM_BY_REF("ITEM", augment.refName)![0];
  });
}
