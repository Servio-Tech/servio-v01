import { useCallback, useState, useContext, useMemo, createContext, useEffect, useRef } from "react";
import supabase from "../supabase";
import { useTenant } from "./TenantContext";
import { useLanguage } from "./LanguageContext";
import { useBranch } from "./BranchContext";
import { createRequestGuard } from "../utils/requestGuard";
import { normalizeAddonItemIds, normalizeAddonLimit, normalizeAddonOptions } from "../utils/menuItemOptions";
import { getCustomerMenuItems, withIngredientAvailability } from "../utils/menuAvailability";
import { isCompleteMenuOrder } from "../utils/menuOrder";

import { createMenuImageCache, warmMenuImage } from "../utils/menuImageCache";
import { applyCustomerTranslations, collectCustomerTranslationEntries, requestStoredCustomerTranslations } from "../utils/customerTranslation";

const MenuContext = createContext();
const MENU_ITEM_COLUMNS = "id,created_at,name,price,category_id,description,allergens,available,tenant_id,branch_id,sort_order,recommendation_item_ids,addon_options,free_addon_item_ids,max_addons";

export const MenuProvider = ({ children }) => {
  const { slug, tenantId, isPublic, isTracking, loading: tenantLoading } = useTenant();
  const { language } = useLanguage();
  const { selectedBranchId: branchId, branchSlug, loading: branchLoading } = useBranch();
  const [items, setItems] = useState([]);
  const [categoriesList, setCategoriesList] = useState([]);
  const [addonComplements, setAddonComplements] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [menuItemIngredients, setMenuItemIngredients] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuRefreshing, setMenuRefreshing] = useState(false);
  const [menuError, setMenuError] = useState(null);
  const [menuRealtimeStatus, setMenuRealtimeStatus] = useState("disconnected");
  const guard = useRef(createRequestGuard()).current;
  const reloadRef = useRef(null);
  const itemsRef = useRef(items);
  const scope = JSON.stringify([isPublic ? "public" : "staff", slug, tenantId, branchId, branchSlug]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const dataScopeRef = useRef(null);
  const [dataScope, setDataScope] = useState(null);
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const currentImageCacheRef = useRef(null);
  const imageCache = useMemo(() => createMenuImageCache(async (ids) => {
    const result = isPublic
      ? await supabase.rpc("get_public_menu_item_images", { p_slug: slug, p_branch_slug: branchSlug, p_item_ids: ids })
      : await supabase.from("menu_items").select("id,image").eq("tenant_id", tenantId).eq("branch_id", branchId).in("id", ids);
    if (result.error) throw result.error;
    return result.data || [];
  }, (results) => {
    if (!mountedRef.current || scopeRef.current !== scope || currentImageCacheRef.current !== imageCache) return;
    const byId = new Map(results.map((row) => [String(row.id), row]));
    setItems((current) => current.map((item) => {
      const row = byId.get(String(item.id));
      return row ? { ...item, image: row.image, imageLoading: false, imageError: row.error } : item;
    }));
    results.forEach((row) => { if (!row.error) warmMenuImage(row.image); });
  }), [scope]);
  currentImageCacheRef.current = imageCache;

  useEffect(() => { itemsRef.current = items; }, [items]);

  useEffect(() => {
    let active = true;
    let requestRunning = false;
    let reloadQueued = false;
    let reloadTimer = null;
    let availabilityTimer = null;
    let channel = null;
    const hasLoadedRef = { current: dataScopeRef.current === scope && itemsRef.current.length > 0 };

    // يظل المتصفح على آخر نشاط/جلسة مؤكدة؛ لا نقرأ قائمة فارغة قبل جاهزية tenant.
    setMenuError(null);
    if (tenantLoading || branchLoading) {
      setMenuLoading(true);
      reloadRef.current = null;
      return () => { active = false; };
    }

    // Direct tracking never waits on a catalog. A warm menu survives the trip.
    if (isTracking) {
      setMenuLoading(false);
      setMenuRefreshing(false);
      reloadRef.current = null;
      return () => { active = false; };
    }

    if (isPublic && !slug) {
      setItems([]);
      setCategoriesList([]);
      setAddonComplements([]);
      setIngredients([]);
      setMenuItemIngredients([]);
      setMenuLoading(false);
      setMenuRefreshing(false);
      setMenuError(null);
      reloadRef.current = null;
      return () => { active = false; };
    }

    if (!isPublic && !tenantId) {
      setItems([]);
      setCategoriesList([]);
      setAddonComplements([]);
      setIngredients([]);
      setMenuItemIngredients([]);
      setMenuLoading(false);
      setMenuRefreshing(false);
      setMenuError("لم يتم تحديد النشاط الحالي");
      reloadRef.current = null;
      return () => { active = false; };
    }

    // Reset only for a resolved tenant/branch change, never for a customer tab.
    if (dataScopeRef.current !== scope) {
      dataScopeRef.current = scope;
      setDataScope(scope);
      setItems([]);
      setCategoriesList([]);
      setAddonComplements([]);
      setIngredients([]);
      setMenuItemIngredients([]);
      setSearchQuery("");
      setSelectedCategory("all");
      setMenuLoading(true);
      setMenuRealtimeStatus("disconnected");
    }
    setMenuRefreshing(false);
    setMenuError(null);

    const fetchMenu = async () => {
      if (!active) return;
      if (requestRunning) {
        reloadQueued = true;
        return;
      }
      requestRunning = true;
      if (hasLoadedRef.current) setMenuRefreshing(true);
      else setMenuLoading(true);
      setMenuError(null);

      try {
        let itemsResult;
        let categoriesResult;
        let publicTranslationItems = [];
        let ingredientsResult = null;
        let ingredientLinksResult = null;
        if (isPublic) {
          [itemsResult, categoriesResult] = await Promise.all([
            supabase.rpc("get_public_menu_item_details", { p_slug: slug, p_branch_slug: branchSlug }),
            supabase.rpc("get_public_categories", { p_slug: slug, p_branch_slug: branchSlug }),
          ]);
        } else {
          [itemsResult, categoriesResult, ingredientsResult, ingredientLinksResult] = await Promise.all([
            supabase.from("menu_items").select(MENU_ITEM_COLUMNS).eq("tenant_id", tenantId).eq("branch_id", branchId).order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
            supabase.from("categories").select("*").eq("tenant_id", tenantId).eq("branch_id", branchId).order("created_at", { ascending: true }),
            supabase.from("menu_ingredients").select("id,name,available,tenant_id,branch_id,created_at").eq("tenant_id", tenantId).eq("branch_id", branchId).order("name", { ascending: true }),
            supabase.from("menu_item_ingredients").select("menu_item_id,ingredient_id,is_primary,tenant_id,branch_id").eq("tenant_id", tenantId).eq("branch_id", branchId),
          ]);
        }

        if (!active) return;
        if (itemsResult.error) throw itemsResult.error;
        if (categoriesResult.error) throw categoriesResult.error;
        if (ingredientsResult?.error) throw ingredientsResult.error;
        if (ingredientLinksResult?.error) throw ingredientLinksResult.error;

        let publicPromotions = new Map();
        if (isPublic) {
          try {
            const { data: promotions, error: promotionsError } = await supabase.rpc("get_public_menu_promotions", {
              p_slug: slug,
              p_branch_slug: branchSlug,
            });
            if (promotionsError) throw promotionsError;
            publicPromotions = (promotions || []).reduce((byItem, promotion) => {
              const itemId = String(promotion.menu_item_id);
              if (!byItem.has(itemId)) byItem.set(itemId, promotion);
              return byItem;
            }, new Map());
          } catch (promotionError) {
            // Promotion reads are additive; a transient RPC error must not hide the menu.
            console.warn("تعذر تحميل عروض المنيو:", promotionError?.message || promotionError);
          }
        }

        if (!active) return;
        if (isPublic) {
          // اعرض بيانات الأصناف النصية أولًا؛ الصور تُحمّل في طلب منفصل كي لا تحجب المنيو.
          const publicItems = (itemsResult.data || []).filter((item) => item.available === true);
          publicTranslationItems = publicItems.map((item) => {
            const cached = imageCache.peek(item.id);
            const promotion = publicPromotions.get(String(item.id));
            return {
              ...item,
              ...(promotion ? {
                promotionName: promotion.promotion_name,
                promotionOriginalPrice: Number(promotion.original_price),
                promotionPrice: Number(promotion.sale_price),
              } : {}),
              image: cached?.image ?? null,
              imageLoading: !cached,
              imageError: cached?.error ?? false,
            };
          });
          setItems(publicTranslationItems);
          setIngredients([]);
          setMenuItemIngredients([]);
        } else {
          // لا تجعل صور Base64 الكبيرة تحجب أسماء وأسعار الأصناف عن لوحة المدير.
          // نحتفظ مؤقتًا بصورة الصنف الحالية كي لا تومض البطاقات عند إعادة المزامنة.
          const nextIngredients = ingredientsResult.data || [];
          const nextIngredientLinks = ingredientLinksResult.data || [];
          const nextItems = withIngredientAvailability(itemsResult.data || [], nextIngredients, nextIngredientLinks)
            .map((item) => { const cached = imageCache.peek(item.id); return { ...item, image: cached?.image ?? null, imageLoading: !cached, imageError: cached?.error ?? false }; });
          setIngredients(nextIngredients);
          setMenuItemIngredients(nextIngredientLinks);
          setItems(nextItems);
        }
        const nextCategories = categoriesResult.data || [];
        setCategoriesList(nextCategories);
        if (isPublic && language && publicTranslationItems.length) {
          void requestStoredCustomerTranslations({
            supabaseClient: supabase,
            slug,
            branchSlug,
            locale: language,
            entries: collectCustomerTranslationEntries({ tenantId, branchId, locale: language, items: publicTranslationItems, categories: nextCategories }),
          }).then(({ rows, entries }) => {
            if (!active || !rows.length) return;
            const localized = applyCustomerTranslations({ items: publicTranslationItems, categories: nextCategories, rows, entries, tenantId, branchId, locale: language });
            setItems(localized.items);
            setCategoriesList(localized.categories);
          }).catch(() => {});
        }
        setSelectedCategory((current) => (
          current === "all" || nextCategories.some((category) => category.id === current)
            ? current
            : "all"
        ));
        if (isPublic) {
          setAddonComplements([]);
        } else {
          // المكتبة اختيارية ولا ينبغي أن تعطل عرض/بيع المنيو عند تعذر جدول المكملات.
          void supabase.from("menu_addon_complements").select("id,name,branch_id,created_at").eq("tenant_id", tenantId).eq("branch_id", branchId).order("name", { ascending: true }).then(({ data, error }) => {
            if (!active) return;
            if (error) {
              console.warn("تعذر تحميل مكتبة المكملات:", error.message);
              return;
            }
            setAddonComplements(data || []);
          }).catch((error) => {
            if (active) console.warn("تعذر تحميل مكتبة المكملات:", error?.message || error);
          });
        }
        setMenuError(null);
        hasLoadedRef.current = true;
      } catch (error) {
        if (active) {
          // نُبقي آخر بيانات سليمة ظاهرة عند انقطاع مؤقت بدل أن نمسحها وكأن المنيو فارغ.
          console.error("تعذر تحميل منيو النشاط:", error?.message || error);
          setMenuError(error?.message || "تعذر تحميل بيانات المنيو");
        }
      } finally {
        requestRunning = false;
        if (active) {
          setMenuLoading(false);
          setMenuRefreshing(false);
          if (reloadQueued) {
            reloadQueued = false;
            void fetchMenu();
          }
        }
      }
    };

    const scheduleReload = () => {
      if (!active) return;
      if (reloadTimer) clearTimeout(reloadTimer);
      // تغييرات الصنف والتصنيف قد تصل معًا؛ نجمعها في قراءة واحدة بعد تثبيت الكتابات.
      reloadTimer = setTimeout(() => { void fetchMenu(); }, 140);
    };

    reloadRef.current = fetchMenu;
    void fetchMenu();

    // لو عاد المدير للتبويب أو للشبكة، نحدّث البيانات حتى لو فات حدث أثناء انقطاع الاتصال.
    const handleFocus = () => scheduleReload();
    const handleOnline = () => scheduleReload();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") scheduleReload();
    };
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    // العميل قد يبقي المنيو مفتوحًا أثناء تغيير المخزون؛ حدّث التوفر دوريًا، لكن لا تُحمّل بالخلفية.
    if (isPublic) {
      availabilityTimer = window.setInterval(() => {
        if (document.visibilityState === "visible") scheduleReload();
      }, 30_000);
    }

    // بث خاص بمستأجر واحد يرسل معرف الصف فقط، لا صورة الصنف المخزنة كـBase64.
    if (!isPublic && tenantId) {
      channel = supabase
        .channel(`tenant:${tenantId}:menu_catalog`, { config: { private: true } })
        .on("broadcast", { event: "menu_catalog_changed" }, ({ payload }) => {
          const id = payload?.row_id;
          if (id && payload?.table_name === "menu_items") imageCache.invalidate(id);
          scheduleReload();
        })
        .subscribe((status) => {
          if (!active) return;
          setMenuRealtimeStatus(status === "SUBSCRIBED" ? "connected" : "disconnected");
          if (status === "SUBSCRIBED") scheduleReload();
        });
    }

    return () => {
      active = false;
      if (reloadTimer) clearTimeout(reloadTimer);
      if (availabilityTimer) clearInterval(availabilityTimer);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (reloadRef.current === fetchMenu) reloadRef.current = null;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [scope, imageCache, slug, tenantId, branchId, branchSlug, language, isPublic, isTracking, tenantLoading, branchLoading]);

  // تستدعيها شاشة إدارة المنيو عند فتح تبويبها؛ مزود المنيو يبقى مركبًا في الخلفية.
  const refreshMenu = useCallback(() => {
    setMenuError(null);
    return reloadRef.current?.();
  }, []);

  const loadItemImage = useCallback((itemId) => {
    if (tenantLoading || branchLoading || !branchId || scopeRef.current !== scope || currentImageCacheRef.current !== imageCache) return Promise.resolve();
    return imageCache.load(itemId);
  }, [scope, imageCache, tenantLoading, branchLoading, branchId]);

  const preloadMenuImages = useCallback((itemIds) => {
    if (tenantLoading || branchLoading || dataScopeRef.current !== scope || isTracking) return;
    const ids = Array.isArray(itemIds) ? itemIds : itemsRef.current.map((item) => item.id);
    ids.forEach((id) => { void loadItemImage(id); });
  }, [scope, tenantLoading, branchLoading, isTracking, loadItemImage]);

  useEffect(() => {
    if (isPublic && items.length && !menuLoading) preloadMenuImages(items.map((item) => item.id));
  }, [isPublic, items.length, menuLoading, preloadMenuImages]);

  const linksForItem = (itemId, ingredientIds) => [
    ...menuItemIngredients.filter((link) => String(link.menu_item_id) !== String(itemId)),
    ...ingredientIds.map((ingredientId) => ({
      tenant_id: tenantId,
      branch_id: branchId,
      menu_item_id: itemId,
      ingredient_id: ingredientId,
      is_primary: false,
    })),
  ];

  const persistMenuItem = async (row, ingredientIds, isUpdate) => {
    const { error: writeError } = await supabase.rpc("save_menu_item_with_ingredients", {
      p_item: { ...row, tenant_id: tenantId },
      p_ingredient_ids: ingredientIds,
    });
    if (writeError) return { data: null, error: writeError };
    const { data, error: readError } = await supabase.from("menu_items")
      .select(MENU_ITEM_COLUMNS).eq("id", row.id).eq("tenant_id", tenantId).eq("branch_id", row.branch_id).maybeSingle();
    return { data, error: readError || (!data ? new Error("لم يتم العثور على الصنف داخل الفرع المحدد") : null) };
  };

  const reorderMenuItems = (orderedIds) => guard("menu:reorder-items", async () => {
    if (isPublic || !tenantId || !branchId || !Array.isArray(orderedIds)) return { error: new Error("غير مصرح أو لم يتم تحديد الفرع") };
    const currentIds = items.map((item) => String(item.id));
    const requestedIds = orderedIds.map(String);
    if (!isCompleteMenuOrder(currentIds, requestedIds)) {
      return { error: new Error("قائمة الترتيب لا تطابق أصناف هذا الفرع") };
    }
    const { error } = await supabase.rpc("save_menu_item_order", { p_item_ids: requestedIds, p_branch_id: branchId });
    if (!error) {
      const positions = new Map(requestedIds.map((id, index) => [id, index]));
      setItems((current) => [...current].map((item) => ({ ...item, sort_order: positions.get(String(item.id)) })).sort((a, b) => a.sort_order - b.sort_order));
    }
    return { error };
  });

  const addNewItem = (newItem) => guard("menu:add-item", async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const effectiveBranchId = branchId || newItem.branch_id;
    if (!effectiveBranchId) return { error: new Error("اختر الفرع قبل حفظ الصنف") };
    const addonOptions = normalizeAddonOptions(newItem.addon_options);
    const freeAddonItemIds = normalizeAddonItemIds(newItem.free_addon_item_ids).filter((id) => id !== newItem.id);
    const maxAddons = normalizeAddonLimit(newItem.max_addons, addonOptions.length + freeAddonItemIds.length);
    const ingredientIds = normalizeAddonItemIds(newItem.ingredient_ids);
    const row = {
      id: newItem.id,
      name: newItem.name,
      price: newItem.price,
      category_id: newItem.category_id,
      description: newItem.description,
      image: newItem.image,
      allergens: newItem.allergens,
      available: newItem.available,
      recommendation_item_ids: Array.isArray(newItem.recommendation_item_ids) ? newItem.recommendation_item_ids : [],
      addon_options: addonOptions,
      free_addon_item_ids: freeAddonItemIds,
      max_addons: maxAddons,
      branch_id: effectiveBranchId,
    };
    const { data: persistedItem, error } = await persistMenuItem(row, ingredientIds, false);
    const savedItem = { ...row, ...persistedItem, tenant_id: tenantId,
      branch_id: effectiveBranchId, created_at: new Date().toISOString(), image: newItem.image || null };
    if (!error) {
      if (savedItem.image != null) imageCache.prime(savedItem.id, savedItem.image);
      const nextLinks = linksForItem(savedItem.id, ingredientIds);
      setMenuItemIngredients(nextLinks);
      setItems((prev) => withIngredientAvailability([savedItem, ...prev.filter((item) => item.id !== savedItem.id)], ingredients, nextLinks));
    }
    return { data: savedItem, error };
  });

  const updateItem = (updatedItem) => guard(`menu:update-item:${updatedItem.id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    // إذا تبدل الفرع أثناء فتح النموذج، يبقى فرع الصف المفتوح هو المرجع الصحيح.
    const effectiveBranchId = updatedItem.branch_id || branchId;
    if (!effectiveBranchId) return { error: new Error("اختر الفرع قبل حفظ الصنف") };
    const recommendationIds = Array.isArray(updatedItem.recommendation_item_ids) ? updatedItem.recommendation_item_ids.filter((id) => id && id !== updatedItem.id) : [];
    const addonOptions = normalizeAddonOptions(updatedItem.addon_options);
    const freeAddonItemIds = normalizeAddonItemIds(updatedItem.free_addon_item_ids).filter((id) => id !== updatedItem.id);
    const maxAddons = normalizeAddonLimit(updatedItem.max_addons, addonOptions.length + freeAddonItemIds.length);
    const ingredientIds = normalizeAddonItemIds(updatedItem.ingredient_ids);
    const row = {
      id: updatedItem.id,
      name: updatedItem.name,
      price: updatedItem.price,
      category_id: updatedItem.category_id || "all",
      description: updatedItem.description,
      ...(updatedItem.imageChanged === true ? { image: updatedItem.image } : {}),
      allergens: updatedItem.allergens,
      available: updatedItem.available,
      recommendation_item_ids: recommendationIds,
      addon_options: addonOptions,
      free_addon_item_ids: freeAddonItemIds,
      max_addons: maxAddons,
      branch_id: effectiveBranchId,
    };
    const { data: persistedItem, error } = await persistMenuItem(row, ingredientIds, true);
    const savedItem = { ...updatedItem, ...row, ...persistedItem, tenant_id: tenantId,
      branch_id: effectiveBranchId,
      image: updatedItem.imageChanged === true ? (updatedItem.image || null) : (itemsRef.current.find((item) => item.id === updatedItem.id)?.image ?? updatedItem.image ?? null),
      imageLoading: updatedItem.imageChanged === true ? false : (itemsRef.current.find((item) => item.id === updatedItem.id)?.imageLoading ?? updatedItem.imageLoading),
      imageError: updatedItem.imageChanged === true ? false : (itemsRef.current.find((item) => item.id === updatedItem.id)?.imageError ?? updatedItem.imageError) };
    if (!error) {
      if (updatedItem.imageChanged === true) imageCache.prime(savedItem.id, savedItem.image);
      const nextLinks = linksForItem(savedItem.id, ingredientIds);
      setMenuItemIngredients(nextLinks);
      setItems((prev) => withIngredientAvailability(prev.map((item) => item.id === savedItem.id ? savedItem : item), ingredients, nextLinks));
    }
    return { data: savedItem, error };
  });

  const addIngredient = (rawName) => guard("menu:add-ingredient", async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const name = String(rawName || "").trim().replace(/\s+/g, " ");
    if (!name || name.length > 120) return { error: new Error("أدخل اسم مادة بين 1 و120 حرفًا") };
    const { data, error } = await supabase
      .from("menu_ingredients")
      .insert([{ name, available: true, tenant_id: tenantId, branch_id: branchId }])
      .select("id,name,available,tenant_id,branch_id,created_at")
      .single();
    if (!error && data) setIngredients((current) => [...current, data].sort((a, b) => a.name.localeCompare(b.name)));
    return { data, error };
  });

  const updateIngredient = (ingredient) => guard(`menu:update-ingredient:${ingredient.id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const name = String(ingredient.name || "").trim().replace(/\s+/g, " ");
    if (!name || name.length > 120) return { error: new Error("أدخل اسم مادة بين 1 و120 حرفًا") };
    const { data, error } = await supabase
      .from("menu_ingredients")
      .update({ name })
      .eq("id", ingredient.id)
      .eq("tenant_id", tenantId).eq("branch_id", branchId)
      .select("id,name,available,tenant_id,branch_id,created_at")
      .maybeSingle();
    if (!error && data) {
      const nextIngredients = ingredients.map((entry) => entry.id === data.id ? data : entry).sort((a, b) => a.name.localeCompare(b.name));
      setIngredients(nextIngredients);
      setItems((current) => withIngredientAvailability(current, nextIngredients, menuItemIngredients));
    }
    return { data, error: error || (!data ? new Error("المادة غير موجودة") : null) };
  });

  const setIngredientAvailability = (ingredientId, available) => guard(`menu:ingredient-availability:${ingredientId}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const { error } = await supabase.rpc("set_menu_ingredient_availability", {
      p_ingredient_id: ingredientId,
      p_available: Boolean(available),
      p_branch_id: branchId,
    });
    if (!error) {
      const nextIngredients = ingredients.map((entry) => entry.id === ingredientId ? { ...entry, available: Boolean(available) } : entry);
      setIngredients(nextIngredients);
      setItems((current) => withIngredientAvailability(current, nextIngredients, menuItemIngredients));
    }
    return { error };
  });

  const addAddonComplement = (rawName) => guard("menu:add-complement", async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const name = String(rawName || "").trim().replace(/\s+/g, " ").slice(0, 100);
    if (!name) return { error: new Error("أدخل اسم المكمل") };
    const { data, error } = await supabase.from("menu_addon_complements").insert([{ name, tenant_id: tenantId, branch_id: branchId }]).select("id,name,branch_id,created_at").single();
    if (!error && data) setAddonComplements((current) => [...current.filter((entry) => entry.id !== data.id), data].sort((a, b) => a.name.localeCompare(b.name)));
    return { data, error };
  });

  const deleteAddonComplement = (id) => guard(`menu:delete-complement:${id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const { error } = await supabase.from("menu_addon_complements").delete().eq("id", id).eq("tenant_id", tenantId).eq("branch_id", branchId);
    if (!error) setAddonComplements((current) => current.filter((entry) => entry.id !== id));
    return { error };
  });

  const deleteItem = (id) => guard(`menu:delete-item:${id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const { error } = await supabase.rpc("delete_menu_item", { p_item_id: id, p_branch_id: branchId });
    if (!error) {
      setItems((prev) => prev.filter((item) => item.id !== id));
      setMenuItemIngredients((prev) => prev.filter((link) => String(link.menu_item_id) !== String(id)));
    }
    return { error };
  });

  const toggleAvailable = (id) => guard(`menu:toggle:${id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const item = items.find((entry) => entry.id === id);
    if (!item) return { error: new Error("الصنف غير موجود") };
    const { error } = await supabase.rpc("set_menu_item_availability", {
      p_item_id: id,
      p_available: !item.available,
      p_branch_id: branchId,
    });
    if (!error) setItems((prev) => withIngredientAvailability(prev.map((entry) => entry.id === id ? { ...entry, available: !item.available } : entry), ingredients, menuItemIngredients));
    return { error };
  });

  const addCategory = (newCategory) => guard("menu:add-category", async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const { data, error } = await supabase.from("categories").insert([{ name: newCategory.name, separate_print: Boolean(newCategory.separate_print), split_print: Boolean(newCategory.split_print), tenant_id: tenantId, branch_id: branchId }]).select("*").single();
    if (!error && data) setCategoriesList((prev) => [data, ...prev.filter((entry) => entry.id !== data.id)]);
    return { data, error };
  });

  const updateCategory = (cat) => guard(`menu:update-category:${cat.id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const { data, error } = await supabase.from("categories").update({ name: cat.name, separate_print: Boolean(cat.separate_print), split_print: Boolean(cat.split_print) }).eq("id", cat.id).eq("tenant_id", tenantId).eq("branch_id", branchId).select("*").maybeSingle();
    if (!error && data) setCategoriesList((prev) => prev.map((entry) => entry.id === cat.id ? data : entry));
    return { data, error: error || (!data ? new Error("التصنيف غير موجود") : null) };
  });

  const updateCategoryPrintRoute = (cat) => guard(`menu:print-route:${cat.id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const { data, error } = await supabase.rpc("save_category_print_route", {
      p_category_id: cat.id,
      p_separate_print: Boolean(cat.separate_print),
      p_split_print: Boolean(cat.split_print),
      p_printer_name: String(cat.printer_name || "").trim() || null,
      p_branch_id: branchId,
    });
    if (!error && data) setCategoriesList((prev) => prev.map((entry) => entry.id === cat.id ? data : entry));
    return { data, error: error || (!data ? new Error("التصنيف غير موجود أو لا تملك صلاحية تعديله") : null) };
  });

  const updateCategoryPrintRoutes = (routes) => guard("menu:print-routes", async () => {
    if (isPublic || !tenantId || !Array.isArray(routes)) return { error: new Error("غير مصرح") };
    const payload = routes.map((route) => ({
      category_id: String(route.category_id || route.id || ""),
      separate_print: Boolean(route.separate_print),
      split_print: Boolean(route.split_print),
      printer_name: String(route.printer_name || "").trim() || null,
    }));
    const { data, error } = await supabase.rpc("save_category_print_routes", { p_routes: payload, p_branch_id: branchId });
    if (!error) {
      const routesById = new Map(payload.map((route) => [route.category_id, route]));
      setCategoriesList((current) => current.map((category) => {
        const route = routesById.get(String(category.id));
        return route ? { ...category, separate_print: route.separate_print, split_print: route.split_print, printer_name: route.printer_name } : category;
      }));
    }
    return { data, error };
  });

  const deleteCategory = (id) => guard(`menu:delete-category:${id}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const { error } = await supabase.from("categories").delete().eq("id", id).eq("tenant_id", tenantId).eq("branch_id", branchId);
    if (!error) setCategoriesList((prev) => prev.filter((entry) => entry.id !== id));
    return { error };
  });

  const handleAlignment = (_, newCategory) => { if (newCategory) setSelectedCategory(newCategory); };
  const scopeReady = dataScope === scope && !tenantLoading && !branchLoading;
  const visibleItems = scopeReady ? items : [];
  const filteredMenu = useMemo(() => (scopeReady ? items : []).filter((item) => (selectedCategory === "all" || selectedCategory === item.category_id) && (!searchQuery.trim() || item.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) || item.description?.toLowerCase().includes(searchQuery.trim().toLowerCase()))), [scopeReady, items, selectedCategory, searchQuery]);

  return (
    <MenuContext.Provider value={{ items: visibleItems, filteredMenu, customerMenu: getCustomerMenuItems(filteredMenu), categoriesList: scopeReady ? categoriesList : [], addonComplements: scopeReady ? addonComplements : [], ingredients: scopeReady ? ingredients : [], menuItemIngredients: scopeReady ? menuItemIngredients : [], selectedCategory, searchQuery, setSearchQuery, handleAlignment, reorderMenuItems, addNewItem, updateItem, deleteItem, toggleAvailable, addIngredient, updateIngredient, setIngredientAvailability, addCategory, updateCategory, updateCategoryPrintRoute, updateCategoryPrintRoutes, deleteCategory, addAddonComplement, deleteAddonComplement, menuLoading, menuRefreshing, menuError, menuRealtimeStatus, refreshMenu, loadItemImage, preloadMenuImages }}>
      {children}
    </MenuContext.Provider>
  );
};

export const useMenu = () => useContext(MenuContext);
