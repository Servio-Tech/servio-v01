import { useEffect, useMemo, useState } from "react";
import supabase from "../supabase";

// Optional additive RPC: a rollout without it still has names/descriptions from
// MenuProvider. Names are declared ingredients, not a complete recipe.
export function useWaiterMenu({ slug, branchSlug, items, enabled }) {
  const key = JSON.stringify([slug, branchSlug]);
  const itemIdsKey = JSON.stringify(items.map((item) => String(item.id)));
  const [state, setState] = useState({ key: null, names: new Map() });
  useEffect(() => {
    if (!enabled || !slug || !branchSlug) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    supabase.rpc("get_public_waiter_menu", { p_slug: slug, p_branch_slug: branchSlug }).abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (error || controller.signal.aborted || !Array.isArray(data)) return;
        const names = new Map(data.map((item) => [String(item.id), Array.isArray(item.ingredient_names)
          ? item.ingredient_names.filter((name) => typeof name === "string").slice(0, 40) : []]));
        setState({ key, names });
      }).catch(() => { /* Description-only fallback remains available. */ })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [slug, branchSlug, key, itemIdsKey, enabled]);

  return useMemo(() => items.map((item) => ({ ...item,
    ingredient_names: state.key === key ? (state.names.get(String(item.id)) || []) : [],
  })), [items, state, key]);
}
