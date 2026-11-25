/**
 * trade2 search request body shape (subset used by this app).
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * trade/pathofexile-trade.ts `TradeRequest`. See NOTICE.
 */
export interface FilterBoolean {
  option?: "true" | "false";
}
export interface FilterRange {
  min?: number;
  max?: number;
}

export interface TradeStatFilter {
  id: string;
  value?: { min?: number; max?: number; option?: number | string };
  disabled?: boolean;
}

export interface TradeStatGroup {
  type: "and" | "if" | "count" | "not";
  value?: FilterRange;
  filters: TradeStatFilter[];
  disabled?: boolean;
}

export interface TradeQuery {
  query: {
    status: { option: "available" | "securable" | "online" | "any" };
    name?: string | { discriminator: string; option: string };
    type?: string | { discriminator: string; option: string };
    stats: TradeStatGroup[];
    filters: {
      type_filters?: {
        filters: {
          rarity?: { option?: string };
          category?: { option?: string };
          ilvl?: FilterRange;
          quality?: FilterRange;
        };
      };
      equipment_filters?: {
        filters: {
          rune_sockets?: FilterRange;
          // item properties (see trade-query-property-filters.ts)
          ar?: FilterRange;
          ev?: FilterRange;
          es?: FilterRange;
          ward?: FilterRange;
          block?: FilterRange;
          dps?: FilterRange;
          pdps?: FilterRange;
          edps?: FilterRange;
          crit?: FilterRange;
          aps?: FilterRange;
          spirit?: FilterRange;
          reload_time?: FilterRange;
        };
      };
      req_filters?: { filters: { lvl?: FilterRange } };
      map_filters?: {
        filters: {
          map_tier?: FilterRange;
          map_revives?: FilterRange;
          map_packsize?: FilterRange;
          map_magic_monsters?: FilterRange;
          map_rare_monsters?: FilterRange;
          map_bonus?: FilterRange;
          map_iir?: FilterRange;
          map_gold?: FilterRange;
          ultimatum_hint?: { option?: "Victorious" | "Cowardly" | "Deadly" };
        };
      };
      misc_filters?: {
        filters: {
          area_level?: FilterRange;
          corrupted?: FilterBoolean;
          gem_level?: FilterRange;
          gem_sockets?: FilterRange;
          identified?: FilterBoolean;
          mirrored?: FilterBoolean;
          sanctified?: FilterBoolean;
          unidentified_tier?: FilterRange;
          fractured_item?: FilterBoolean;
        };
      };
      trade_filters?: {
        filters: {
          collapse?: FilterBoolean;
          indexed?: { option?: string };
          price?: { option?: string };
        };
      };
    };
  };
  sort: { price: "asc" };
}
