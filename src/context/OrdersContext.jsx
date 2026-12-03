import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import supabase from "../supabase";
import { useTenant } from "./TenantContext";
import { useBranch } from "./BranchContext";
import { playRealtimeNotification } from "../utils/realtimeNotifications";
import { createRequestGuard } from "../utils/requestGuard";
import { compactOrderItems, parseOrderItems } from "../utils/orderItemPayload";
import { createOrderPaymentSettlementUpdate, createOrderPaymentStatusUpdate } from "../utils/paymentStatus";
import { attachDailyTableOrderNumbers } from "../utils/tableOrderUtils";

const OrdersContext = createContext();

// نطلب الأعمدة التي تحتاجها البطاقات والفواتير والتحليلات فقط، بدل جلب كل أعمدة الجدول.
const ORDER_COLUMNS = "id,items,total_price,table_number,notes,status,is_completed,created_at,completed_at,tenant_id,branch_id,cashier_id,cashier_session_id,payment_status,paid_at,payment_method,cash_amount,card_amount";
const UPDATE_COLUMNS = "id,status,is_completed,completed_at,payment_status,paid_at,payment_method,cash_amount,card_amount";
const RETRY_DELAYS_MS = [250, 650];
const FINISHED_STATUSES = new Set(["served", "unclaimed", "cancelled"]);

const wait = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));

// المهلة و5xx وأخطاء الاتصال مؤقتة غالبًا، بينما أخطاء التحقق والصلاحيات لا يفيد معها التكرار.
const isTransientError = (error) => {
  const status = Number(error?.status);
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  return status >= 500 || ["57014", "53300", "57P01", "08000", "08001", "08003", "08006"].includes(code) || /timeout|timed out|network|fetch failed|temporar/i.test(message);
};

// توحيد التواريخ والعناصر القادمة من REST أو Realtime قبل إدخالها في حالة React.
const formatOrder = (order = {}) => ({
  ...order,
  items: parseOrderItems(order.items),
  created_at: order.created_at ? new Date(order.created_at) : null,
  completed_at: order.completed_at ? new Date(order.completed_at) : null,
  paid_at: order.paid_at ? new Date(order.paid_at) : null,
});

const hasCompleteItems = (order) => (
  Array.isArray(order?.items) &&
  order.items.length > 0 &&
  order.items.every((item) => (
    item && typeof item === "object" &&
    String(item.name || "").trim() &&
    item.quantity != null &&
    item.price != null
  ))
);

// بعض أحداث Realtime لا تحمل إلا الحقول المتغيرة؛ ندمجها كي لا تمحو أصناف الطلب أو تاريخه.
const mergeOrder = (existing, incoming = {}) => {
  const next = formatOrder(incoming);
  if (!existing) return next;

  return formatOrder({
    ...existing,
    ...incoming,
    items: hasCompleteItems(next) ? next.items : existing.items,
    created_at: incoming.created_at ? next.created_at : existing.created_at,
    status: incoming.status || existing.status,
    is_completed: typeof incoming.is_completed === "boolean" ? incoming.is_completed : existing.is_completed,
    completed_at: Object.prototype.hasOwnProperty.call(incoming, "completed_at") ? next.completed_at : existing.completed_at,
    payment_status: Object.prototype.hasOwnProperty.call(incoming, "payment_status") ? next.payment_status : existing.payment_status,
    paid_at: Object.prototype.hasOwnProperty.call(incoming, "paid_at") ? next.paid_at : existing.paid_at,
    payment_method: Object.prototype.hasOwnProperty.call(incoming, "payment_method") ? next.payment_method : existing.payment_method,
    cash_amount: Object.prototype.hasOwnProperty.call(incoming, "cash_amount") ? next.cash_amount : existing.cash_amount,
    card_amount: Object.prototype.hasOwnProperty.call(incoming, "card_amount") ? next.card_amount : existing.card_amount,
  });
};

const getRealtimeOrder = (eventType, payload) => {
  if (eventType === "DELETE") return payload?.old || payload?.old_record || null;
  return payload?.new || payload?.record || null;
};

const attachSequentialOrderNumbers = (orderList) => attachDailyTableOrderNumbers(orderList);

export const OrdersProvider = ({ children }) => {
  const { slug, tenantId, isPublic, loading: tenantLoading } = useTenant();
  const { selectedBranchId: branchId, branchSlug } = useBranch();
  const { pathname } = useLocation();
  const isCashierSurface = pathname === "/dashboard" || pathname.startsWith("/cashier/");
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersLoadError, setOrdersLoadError] = useState(null);
  const [newTableOrderAlert, setNewTableOrderAlert] = useState(null);
  const guard = useRef(createRequestGuard()).current;
  const reloadOrdersRef = useRef(null);
  const notifiedRealtimeOrders = useRef(new Set());

  useEffect(() => {
    let active = true;

    // لا نعرض إجماليًا صفريًا قبل انتهاء تهيئة الجلسة والمستأجر.
    if (tenantLoading) {
      setOrders([]);
      setNewTableOrderAlert(null);
      setOrdersLoading(!isPublic);
      setOrdersLoadError(null);
      return () => { active = false; };
    }

    if (isPublic || !tenantId) {
      setOrders([]);
      setNewTableOrderAlert(null);
      setOrdersLoading(false);
      setOrdersLoadError(null);
      reloadOrdersRef.current = null;
      return () => { active = false; };
    }

    if (!branchId) {
      setOrders([]);
      setNewTableOrderAlert(null);
      setOrdersLoading(true);
      setOrdersLoadError(null);
      return () => { active = false; };
    }

    // يبدأ التحميل بعد معرفة المستأجر، لا بطلب REST ينتهي بـ tenant_id=null.
    setOrders([]);
    setNewTableOrderAlert(null);
    setOrdersLoading(true);
    setOrdersLoadError(null);

    // نحتفظ بأحداث وصلت بينما لقطة REST الأولية قيد التنفيذ، حتى لا تعيد نتيجة قديمة حالة الطلب للخلف.
    const realtimeChanges = new Map();
    const pendingPaymentOrderIds = new Set();
    let snapshotPromise = null;
    let successfulSnapshot = false;
    let connectedOnce = false;
    let snapshotStartedBeforeRealtime = false;
    let refreshAfterCurrentSnapshot = false;
    let fallbackTimer = null;

    const loadInitialOrders = () => {
      if (!active) return Promise.resolve();
      if (snapshotPromise) return snapshotPromise;

      snapshotPromise = (async () => {
        if (!successfulSnapshot) setOrdersLoading(true);
        let lastError = null;

        for (let attempt = 0; attempt < RETRY_DELAYS_MS.length + 1; attempt += 1) {
          try {
            const { data, error } = await supabase
              .from("orders")
              .select(ORDER_COLUMNS)
              .eq("tenant_id", tenantId).eq("branch_id", branchId)
              .neq("status", "payment_pending")
              .order("created_at", { ascending: true });

            if (!active) return;
            if (error) {
              lastError = error;
              if (!isTransientError(error) || attempt >= RETRY_DELAYS_MS.length) break;
              await wait(RETRY_DELAYS_MS[attempt]);
              continue;
            }

            // نبني لقطة الخادم ثم نعيد تطبيق ما ورد أثناء الاستعلام؛ هكذا لا يفوز رد أقدم على حدث أحدث.
            const mergedById = new Map((data || []).map((row) => {
              const formatted = formatOrder(row);
              return [formatted.id, formatted];
            }));
            realtimeChanges.forEach((change, orderId) => {
              if (change === null) {
                mergedById.delete(orderId);
              } else {
                mergedById.set(orderId, mergeOrder(mergedById.get(orderId), change));
              }
            });
            realtimeChanges.clear();
            setOrders(attachSequentialOrderNumbers(Array.from(mergedById.values())));
            successfulSnapshot = true;
            lastError = null;
            setOrdersLoadError(null);
            return;
          } catch (requestError) {
            lastError = requestError;
            if (!isTransientError(requestError) || attempt >= RETRY_DELAYS_MS.length) break;
            await wait(RETRY_DELAYS_MS[attempt]);
          }
        }

        if (active && lastError) {
          // لا نمسح الأحداث التي وصلت ولا نخفي الفشل على هيئة مبيعات صفرية.
          console.error("تعذر تحميل الطلبات من Supabase:", lastError);
          setOrdersLoadError(lastError);
        }
      })();

      return snapshotPromise.finally(() => {
        snapshotPromise = null;
        if (active) {
          setOrdersLoading(false);
          if (refreshAfterCurrentSnapshot) {
            refreshAfterCurrentSnapshot = false;
            void loadInitialOrders();
          }
        }
      });
    };

    reloadOrdersRef.current = loadInitialOrders;

    const applyRealtimeOrder = (eventType, payload) => {
      if (!active) return;
      const row = getRealtimeOrder(eventType, payload);
      if (!row?.id) return;
      if (row.tenant_id && row.tenant_id !== tenantId) return;
      if (row.branch_id !== branchId) return;

      if (eventType === "DELETE") {
        pendingPaymentOrderIds.delete(row.id);
        realtimeChanges.set(row.id, null);
        setOrders((current) => current.filter((order) => order.id !== row.id));
        return;
      }

      const incoming = formatOrder(row);
      if (incoming.status === "payment_pending") {
        pendingPaymentOrderIds.add(incoming.id);
        realtimeChanges.set(incoming.id, null);
        setOrders((current) => current.filter((order) => order.id !== incoming.id));
        return;
      }
      if (pendingPaymentOrderIds.has(incoming.id) && !incoming.status) return;
      const wasPendingPayment = pendingPaymentOrderIds.delete(incoming.id);
      const earlierChange = realtimeChanges.get(incoming.id);
      realtimeChanges.set(incoming.id, earlierChange ? mergeOrder(earlierChange, incoming) : incoming);
      setOrders((current) => {
        const existing = current.find((order) => order.id === incoming.id);
        const paymentJustAccepted = (wasPendingPayment && incoming.status === "pending") ||
          (!existing && incoming.status === "pending" && incoming.payment_status === "paid" && incoming.payment_method === "card");
        const merged = mergeOrder(existing, incoming);
        if (!existing) merged.order_number = attachDailyTableOrderNumbers([...current, merged]).find((order) => order.id === merged.id)?.order_number ?? 0;

        if ((eventType === "INSERT" || paymentJustAccepted) && !notifiedRealtimeOrders.current.has(incoming.id) && hasCompleteItems(incoming)) {
          notifiedRealtimeOrders.current.add(incoming.id);
          if (isCashierSurface) playRealtimeNotification("order");
          const tableValue = String(incoming.table_number || "").trim().toLowerCase();
          const isPosOrder = !tableValue || /pos|cashier|takeaway|سفري|محل/.test(tableValue);
          if (!isPosOrder) setNewTableOrderAlert(incoming);
        }

        return existing
          ? current.map((order) => order.id === incoming.id ? merged : order)
          : [merged, ...current];
      });
    };

    // قناة التغيير تظل Postgres Changes لأنها تطبق RLS على المستأجر؛ أحداث broadcast العامة غير مناسبة لبيانات الطلبات.
    const channel = supabase
      .channel(`tenant:${tenantId}:orders`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `tenant_id=eq.${tenantId}` },
        ({ eventType, new: next, old }) => applyRealtimeOrder(eventType, { new: next, old }),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          if (fallbackTimer) window.clearTimeout(fallbackTimer);
          const shouldRefresh = !successfulSnapshot || connectedOnce || snapshotStartedBeforeRealtime;
          connectedOnce = true;
          snapshotStartedBeforeRealtime = false;
          if (shouldRefresh) {
            if (snapshotPromise) refreshAfterCurrentSnapshot = true;
            else void loadInitialOrders();
          }
        } else if (["CHANNEL_ERROR", "TIMED_OUT"].includes(status) && !successfulSnapshot) {
          // حتى لو تعذر الاتصال اللحظي مؤقتًا، تبقى بيانات الشاشة قابلة للتحميل مع إعادة المحاولة.
          void loadInitialOrders();
        }
      });

    // إذا تأخر رد WebSocket نبدأ REST كمسار احتياطي، ثم نزامن مرة أخرى عند نجاح الاشتراك.
    fallbackTimer = window.setTimeout(() => {
      if (!connectedOnce && !successfulSnapshot) {
        snapshotStartedBeforeRealtime = true;
        void loadInitialOrders();
      }
    }, 2000);

    return () => {
      active = false;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      if (reloadOrdersRef.current === loadInitialOrders) reloadOrdersRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [tenantId, branchId, branchSlug, isPublic, tenantLoading, isCashierSurface]);

  const addOrder = (newOrder) => guard("orders:add", async () => {
    const items = compactOrderItems(newOrder.items);
    if (!items.length) return { error: new Error("الطلب لا يحتوي على أصناف") };

    // الإكمال الفوري للبيع المباشر متاح للعامل المسجل فقط؛ لا نسمح لضيف الطاولة بإكمال الطلب.
    if (isPublic && newOrder.completeImmediately) return { error: new Error("غير مصرح") };

    // للضيف ننشئ الطلب عبر RPC محدود بالـ slug، ويعيد رمزًا عشوائيًا لهذا الطلب وحده للتتبع.
    if (isPublic) {
      const { data, error } = await supabase.rpc("create_public_order_with_tracking", {
        p_slug: slug,
        p_items: items,
        p_total_price: Number(newOrder.total_price) || 0,
        p_table_number: String(newOrder.table_number || "غير محدد"),
        p_notes: newOrder.notes ? String(newOrder.notes) : null,
        p_branch_slug: branchSlug,
      });
      return { data, error };
    }

    if (!tenantId) return { error: new Error("لم يكتمل تحميل النشاط بعد") };
    const totalPrice = Number(newOrder.total_price) || 0;
    const paymentStatus = newOrder.payment_status === "paid" ? "paid" : "unpaid";
    let paymentUpdate;
    try {
      paymentUpdate = createOrderPaymentStatusUpdate(
        paymentStatus,
        { payment_status: "unpaid", total_price: totalPrice },
        paymentStatus === "paid" ? {
          method: newOrder.payment_method,
          cashAmount: newOrder.cash_amount,
          cardAmount: newOrder.card_amount,
        } : null,
      );
    } catch (error) {
      return { error };
    }
    const completedAt = newOrder.completeImmediately ? new Date().toISOString() : null;
    const { data, error } = await supabase
      .from("orders")
      .insert([{
        items,
        total_price: totalPrice,
        table_number: String(newOrder.table_number || "غير محدد"),
        notes: newOrder.notes ? String(newOrder.notes) : null,
        tenant_id: tenantId,
        branch_id: branchId,
        cashier_session_id: newOrder.cashier_session_id || null,
        status: completedAt ? "served" : "pending",
        is_completed: Boolean(completedAt),
        completed_at: completedAt,
        ...paymentUpdate,
      }])
      .select(ORDER_COLUMNS)
      .single();

    if (!error && data) {
      const formatted = { ...formatOrder(data), order_number: attachDailyTableOrderNumbers([...orders, data]).find((order) => order.id === data.id)?.order_number ?? 0 };
      setOrders((current) => current.some((order) => order.id === formatted.id)
        ? current.map((order) => order.id === formatted.id ? mergeOrder(order, formatted) : order)
        : [formatted, ...current]);
      return { data: formatted, error: null };
    }
    return { data, error };
  });

  const updateOrder = (orderId, changes = {}) => guard(`orders:edit:${orderId}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const target = orders.find((order) => order.id === orderId);
    if (!target) return { error: new Error("الطلب غير موجود") };
    const items = compactOrderItems(changes.items || target.items);
    if (!items.length) return { error: new Error("الطلب لا يحتوي على أصناف") };
    const totalPrice = Number(changes.total_price ?? target.total_price) || 0;
    const paymentStatus = changes.payment_status || target.payment_status || "unpaid";
    const paymentMethod = changes.payment_method ?? target.payment_method ?? null;
    const cashAmount = changes.cash_amount ?? target.cash_amount ?? null;
    const cardAmount = changes.card_amount ?? target.card_amount ?? null;
    let paymentUpdate;
    try {
      paymentUpdate = paymentStatus === "paid"
        ? createOrderPaymentStatusUpdate("paid", { payment_status: "unpaid", total_price: totalPrice }, {
          method: paymentMethod,
          cashAmount,
          cardAmount,
        })
        : createOrderPaymentStatusUpdate("unpaid", target);
    } catch (error) {
      return { error };
    }
    const payload = {
      items,
      total_price: totalPrice,
      table_number: String(changes.table_number ?? target.table_number ?? "غير محدد"),
      notes: changes.notes ? String(changes.notes) : null,
      ...paymentUpdate,
    };
    const optimistic = formatOrder({ ...target, ...payload });
    setOrders((current) => current.map((order) => order.id === orderId ? optimistic : order));
    const { data, error } = await supabase.from("orders").update(payload)
      .eq("id", orderId).eq("tenant_id", tenantId).eq("branch_id", branchId).select(ORDER_COLUMNS).maybeSingle();
    if (error || !data) {
      setOrders((current) => current.map((order) => order.id === orderId ? target : order));
      return { error: error || new Error("تعذر تحديث الطلب") };
    }
    const formatted = { ...formatOrder(data), order_number: target.order_number };
    setOrders((current) => current.map((order) => order.id === orderId ? mergeOrder(order, formatted) : order));
    return { data: formatted, error: null };
  });

  const updateOrderStatus = (orderId, newStatus) => guard(`orders:update:${orderId}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const target = orders.find((order) => order.id === orderId);
    if (!target) return { error: new Error("الطلب غير موجود") };

    const finished = FINISHED_STATUSES.has(newStatus);
    const completedAt = finished ? target.completed_at || new Date() : null;
    const optimistic = { ...target, status: newStatus, is_completed: finished, completed_at: completedAt };

    // ننقل البطاقة فورًا لتظل حركة الكاشير سلسة، ثم نؤكد العملية من قاعدة البيانات.
    setOrders((current) => current.map((order) => order.id === orderId ? optimistic : order));

    let result = { data: null, error: null };
    for (let attempt = 0; attempt < RETRY_DELAYS_MS.length + 1; attempt += 1) {
      try {
        result = await supabase
          .from("orders")
          .update({
            status: newStatus,
            is_completed: finished,
            completed_at: completedAt?.toISOString() || null,
          })
          .eq("id", orderId)
          .eq("tenant_id", tenantId).eq("branch_id", branchId)
          .select(UPDATE_COLUMNS)
          .maybeSingle();
      } catch (networkError) {
        result = { data: null, error: networkError };
      }

      if (!result.error || !isTransientError(result.error) || attempt >= RETRY_DELAYS_MS.length) break;
      await wait(RETRY_DELAYS_MS[attempt]);
    }

    const finalError = result.error || (!result.data ? new Error("لم يتم تحديث الطلب؛ تحقق من صلاحيات النشاط وحالة الاتصال") : null);
    if (finalError) {
      // لا نتراجع فوق حدث Realtime أحدث وصل من جهاز آخر بعد بدء هذا الطلب.
      setOrders((current) => current.map((order) => {
        if (order.id !== orderId || order !== optimistic) return order;
        return mergeOrder(order, target);
      }));
      return { error: finalError };
    }

    setOrders((current) => current.map((order) => order.id === orderId ? mergeOrder(order, result.data) : order));
    return { data: result.data, error: null };
  });

  const updateOrderPaymentStatus = (orderId, newStatus, paymentDetails = null) => guard(`orders:payment:${orderId}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const target = orders.find((order) => order.id === orderId);
    if (!target) return { error: new Error("الطلب غير موجود") };

    let paymentUpdate;
    try {
      paymentUpdate = newStatus === "paid"
        ? createOrderPaymentSettlementUpdate(target, paymentDetails)
        : createOrderPaymentStatusUpdate(newStatus, target, paymentDetails);
    } catch (error) {
      return { error };
    }
    const optimistic = formatOrder({ ...target, ...paymentUpdate });
    setOrders((current) => current.map((order) => order.id === orderId ? optimistic : order));

    let result = { data: null, error: null };
    for (let attempt = 0; attempt < RETRY_DELAYS_MS.length + 1; attempt += 1) {
      try {
        result = await supabase
          .from("orders")
          .update(paymentUpdate)
          .eq("id", orderId)
          .eq("tenant_id", tenantId).eq("branch_id", target.branch_id || branchId)
          .select("id,status,is_completed,completed_at,payment_status,paid_at,payment_method,cash_amount,card_amount")
          .maybeSingle();
      } catch (networkError) {
        result = { data: null, error: networkError };
      }
      if (!result.error || !isTransientError(result.error) || attempt >= RETRY_DELAYS_MS.length) break;
      await wait(RETRY_DELAYS_MS[attempt]);
    }

    const finalError = result.error || (!result.data ? new Error("لم يتم تحديث حالة الدفع؛ تحقق من الاتصال والصلاحية") : null);
    if (finalError) {
      setOrders((current) => current.map((order) => order.id === orderId && order === optimistic ? mergeOrder(order, target) : order));
      return { error: finalError };
    }
    setOrders((current) => current.map((order) => order.id === orderId ? mergeOrder(order, result.data) : order));
    return { data: result.data, error: null };
  });

  const updateOrderPaymentMethod = (orderId, newMethod) => guard(`orders:payment-method:${orderId}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const target = orders.find((order) => order.id === orderId);
    if (!target) return { error: new Error("الطلب غير موجود") };
    if (target.payment_status !== "paid") return { error: new Error("اختر طريقة الدفع ثم سجل السداد في عملية واحدة") };

    let paymentUpdate;
    try {
      paymentUpdate = createOrderPaymentStatusUpdate("paid", target, { method: newMethod });
    } catch (error) {
      return { error };
    }
    const optimistic = { ...target, ...paymentUpdate };
    setOrders((current) => current.map((order) => order.id === orderId ? optimistic : order));

    let result = { data: null, error: null };
    for (let attempt = 0; attempt < RETRY_DELAYS_MS.length + 1; attempt += 1) {
      try {
        result = await supabase
          .from("orders")
          .update(paymentUpdate)
          .eq("id", orderId)
          .eq("tenant_id", tenantId).eq("branch_id", branchId)
          .select("id,payment_status,paid_at,payment_method,cash_amount,card_amount")
          .maybeSingle();
      } catch (networkError) {
        result = { data: null, error: networkError };
      }
      if (!result.error || !isTransientError(result.error) || attempt >= RETRY_DELAYS_MS.length) break;
      await wait(RETRY_DELAYS_MS[attempt]);
    }

    const finalError = result.error || (!result.data ? new Error("لم يتم تحديث طريقة الدفع؛ تحقق من الاتصال والصلاحية") : null);
    if (finalError) {
      setOrders((current) => current.map((order) => order.id === orderId && order === optimistic ? mergeOrder(order, target) : order));
      return { error: finalError };
    }
    setOrders((current) => current.map((order) => order.id === orderId ? mergeOrder(order, result.data) : order));
    return { data: result.data, error: null };
  });

  const deleteOrder = (orderId) => guard(`orders:delete:${orderId}`, async () => {
    if (isPublic || !tenantId) return { error: new Error("غير مصرح") };
    const target = orders.find((order) => order.id === orderId);
    if (!target) return { error: new Error("الطلب غير موجود") };
    const { error } = await supabase.from("orders").delete().eq("id", orderId).eq("tenant_id", tenantId).eq("branch_id", branchId);
    if (error) return { error };
    setOrders((current) => current.filter((order) => order.id !== orderId));
    return { data: target, error: null };
  });

  const reloadOrders = useCallback(() => reloadOrdersRef.current?.() || Promise.resolve(), []);
  const dismissNewTableOrderAlert = useCallback(() => setNewTableOrderAlert(null), []);

  return (
    <OrdersContext.Provider value={{
      orders,
      ordersLoading,
      ordersLoadError,
      newTableOrderAlert,
      dismissNewTableOrderAlert,
      reloadOrders,
      updateOrderPaymentStatus,
      deleteOrder,
      updateOrderPaymentMethod,
      finishedOrders: orders.filter((order) => (
        order.status !== "cancelled"
        && order.payment_status === "paid"
      )),
      cancelledOrders: orders.filter((order) => order.status === "cancelled"),
      addOrder,
      updateOrder,
      updateOrderStatus,
    }}>
      {children}
    </OrdersContext.Provider>
  );
};

export const useOrders = () => {
  const context = useContext(OrdersContext);
  if (!context) throw new Error("useOrders must be used within OrdersProvider");
  return context;
};
