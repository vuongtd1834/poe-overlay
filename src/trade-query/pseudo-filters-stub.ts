/**
 * Pseudo-stat filter hook. OUT OF MVP SCOPE (spec non-goal): EE2
 * `filters/pseudo/index.ts` (total resistances, attributes, anointments) is not
 * ported. Item-property filters (AR/EV/ES, DPS, waystone) ARE ported: see
 * `item-property-filters.ts`. Builders call this
 * hook where EE2 called `filterPseudo`/`filterItemProp`, so a later phase can
 * implement it without touching the callers.
 */
import type { FiltersCreationContext } from "./filter-interfaces";

// TODO(pseudo): port EE2 filters/pseudo/index.ts
export function applyPseudoFilters(_ctx: FiltersCreationContext): void {
  void _ctx; // intentionally empty: `pseudo: []`
}
