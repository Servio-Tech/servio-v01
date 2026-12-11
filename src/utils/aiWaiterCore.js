// Browser-safe, deterministic helpers. Always pass only the current tenant/branch menu.
const MAX_REPLY = 1200;

function normalize(text) {
  return String(text ?? "").normalize("NFKC").toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".").replace(/٬/g, "").replace(/\s+/g, " ").trim();
}

/** A checkout signal only; never creates, submits, or pays for an order. */
function getEnglishFallbackWaiterResponse(text, items, categories = []) {
  const safeItems = (Array.isArray(items) ? items : []).filter((item) => item?.available !== false && item?.id != null && String(item.name || "").trim());
  if (isCheckoutIntent(text)) return result(safeItems.length ? "Please review your cart and confirm from the checkout page. No order or payment was sent from chat." : "Your cart is empty. Choose an item first, then review and confirm it from checkout.", [], true);
  const normalized = normalize(text);
  if (ALLERGY.test(normalized) || INGREDIENT_EXCLUSION.test(normalized)) return result("Your safety comes first. I cannot guarantee allergy-free items. Please confirm ingredients and cross-contact with the restaurant team.");
  if (!safeItems.length) return result("I cannot see available items right now. Refresh the menu or ask the restaurant team.");
  const selected = safeItems.slice(0, 3);
  const labels = selected.map((item) => `${item.name.slice(0, 120)} (${Number(item.price || 0).toLocaleString("en-SA", { maximumFractionDigits: 2 })} SAR)`);
  return result(`I recommend ${labels.join(", ")}. Tell me what you prefer and I can narrow it down.`, selected.map((item) => String(item.id)));
}

const SIMPLE_FALLBACKS = {
  ur: { checkout: "براہ کرم اپنی ٹوکری کا جائزہ لیں اور چیک آؤٹ صفحے سے تصدیق کریں۔ چیٹ سے کوئی آرڈر یا ادائیگی نہیں بھیجی گئی۔", empty: "اس وقت دستیاب اشیاء نظر نہیں آ رہیں۔ مینو تازہ کریں یا عملے سے پوچھیں۔", recommend: "میری تجویز ہے: ", suffix: "۔ اپنی پسند بتائیں تاکہ میں مزید بہتر تجویز دوں۔" },
  fil: { checkout: "Pakisuri ang iyong cart at kumpirmahin sa checkout. Walang order o bayad na ipinadala mula sa chat.", empty: "Walang available na item ngayon. I-refresh ang menu o magtanong sa staff.", recommend: "Inirerekomenda ko: ", suffix: ". Sabihin ang gusto mo para mas mapaliit ko ang mga pagpipilian." },
  id: { checkout: "Silakan periksa keranjang dan konfirmasi melalui halaman checkout. Tidak ada pesanan atau pembayaran yang dikirim dari chat.", empty: "Item yang tersedia belum terlihat. Segarkan menu atau tanyakan kepada staf.", recommend: "Saya menyarankan: ", suffix: ". Beri tahu preferensi Anda agar saya dapat mempersempit pilihan." },
  tr: { checkout: "Sepetinizi kontrol edip ödeme sayfasından onaylayın. Sohbetten sipariş veya ödeme gönderilmedi.", empty: "Şu anda uygun ürünleri göremiyorum. Menüyü yenileyin veya personele sorun.", recommend: "Şunları öneriyorum: ", suffix: ". Tercihinizi söyleyin, seçenekleri daraltayım." },
};

function getSimpleLocalizedFallback(text, items, language) {
  const copy = SIMPLE_FALLBACKS[language];
  const safeItems = (Array.isArray(items) ? items : []).filter((item) => item?.available !== false && item?.id != null && String(item.name || "").trim());
  const normalized = normalize(text);
  const checkout = language === "ur" ? /آرڈر|ادائیگی|چیک آؤٹ/.test(normalized) : language === "fil" ? /\b(?:order|umorder|checkout|bayad)\b/.test(normalized) : language === "id" ? /pesan|bayar|checkout/.test(normalized) : /sipariş|öde|ödeme|checkout/.test(normalized);
  if (checkout) return result(copy.checkout, [], true);
  if (!safeItems.length) return result(copy.empty);
  const labels = safeItems.slice(0, 3).map((item) => `${item.name.slice(0, 120)} (${Number(item.price || 0).toLocaleString("en-SA", { maximumFractionDigits: 2 })} SAR)`);
  return result(`${copy.recommend}${labels.join(", ")}${copy.suffix}`, safeItems.slice(0, 3).map((item) => String(item.id)));
}

export function getFallbackWaiterResponse(text, items, categories = [], language = "ar") {
  if (language === "en") return getEnglishFallbackWaiterResponse(text, items, categories);
  if (SIMPLE_FALLBACKS[language]) return getSimpleLocalizedFallback(text, items, language);
  return getArabicFallbackWaiterResponse(text, items, categories);
}

export function isCheckoutIntent(text) {
  const value = normalize(text);
  if (/(?:لا|مو|ما|ليس|لسه|للحين)\s+(?:ابي\s+|ابغي\s+|تبغي\s+)?(?:تطلب|اطلب|طلب|تجهز|جهز|تعتمد|اعتمد|اعتماد|ترسل|ارسل|دفع|ادفع)|(?:don't|do not|not ready|cancel)\b|(?:كيف|شلون|كيفيه)\s+(?:اطلب|الطلب|ادفع)|\bhow (?:do i|to) (?:order|pay|checkout)\b/.test(value)) return false;
  return /(?:^|[\s،.!؟])(?:جهز(?:وا)? لي|اطلب(?:وا)? لي|خلاص\s+(?:اعتمد|اعتماد)(?:\s+الطلب)?|اعتمد\s+(?:الطلب|طلبي)|اكد\s+(?:الطلب|طلبي)|ارسل\s+(?:الطلب|طلبي)|ابغ[يى]\s+(?:اخلص|اكمل)\s+الطلب|ابي\s+(?:اخلص|اكمل)\s+الطلب)(?:$|[\s،.!؟])|\b(?:checkout|check out|place (?:my |the )?order|confirm (?:my |the )?order|ready to order|pesan sekarang|konfirmasi pesanan|buat pesanan|umorder na|kumpirmahin ang order|sipariş ver|siparişi onayla|آرڈر بھیجیں|آرڈر کی تصدیق کریں)\b/.test(value);
}

/** Exactly the customer price rule in MenuItemCard; never mutates the source item. */
export function getCustomerItem(item) {
  if (!item || typeof item !== "object") return item;
  const hasPromotion = Boolean(item.promotionName)
    && Number.isFinite(Number(item.promotionPrice))
    && Number(item.promotionPrice) < Number(item.price || 0);
  return hasPromotion ? { ...item, price: Number(item.promotionPrice) } : item;
}

export function getBudgetConstraint(value) {
  const number = "(\\d+(?:\\.\\d+)?)";
  const wordAmounts = { عشر: 10, عشرين: 20, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, تسعين: 90, مئه: 100, ميه: 100 };
  const wordMatch = value.match(/(?:ميزاني(?:تي|ه)|budget(?: of)?)\s*(عشر|عشرين|ثلاثين|اربعين|خمسين|ستين|سبعين|ثمانين|تسعين|مئه|ميه)(?=$|[\s،.!؟])/);
  if (wordMatch) return { amount: wordAmounts[wordMatch[1]], inclusive: true, phrase: wordMatch[0] };
  const inclusive = [
    `(?:اقل من او يساوي|اقل من او تساوي|لا يزيد عن|ما يزيد عن|لا يتجاوز|ما يتجاوز|بحد اقصي|حد اقصي|حتى|حتي|لحد|بحدود|ميزاني(?:تي|ه)|budget(?: of)?|up to|at most|no more than|<=)\\s*${number}`,
    `${number}\\s*(?:ريال|ر\\.?س\\.?|sar)?\\s*(?:او اقل|او اقل من ذلك|or less|or under)`,
    `(?:under|below|less than|اقل من|تحت|دون)\\s*${number}\\s*(?:ريال|ر\\.?س\\.?|sar)?\\s*(?:او اقل|or equal(?: to)?)`,
  ];
  for (const pattern of inclusive) {
    const match = value.match(new RegExp(pattern));
    if (match) return { amount: Number(match[1]), inclusive: true, phrase: match[0] };
  }
  const strict = value.match(new RegExp(`(?:اقل من|تحت|دون|under|below|less than|<)\\s*${number}`));
  if (strict) return { amount: Number(strict[1]), inclusive: false, phrase: strict[0] };
  const currency = value.match(new RegExp(`${number}\\s*(?:ريال|ر\\.?س\\.?|sar)(?=$|[\\s،.!؟])`));
  if (currency) return { amount: Number(currency[1]), inclusive: true, phrase: currency[0] };
  return null;
}

const SPICY = /(?:^|[\s,،;/.-])(?:حار(?:ه)?|سبايسي|شطة|شطه|spicy|chilli|chili|hot spicy)(?:$|[\s,،;/.-])/;
const NOT_SPICY = /(?:غير|مو|مش|بدون|ليس|لا)\s+(?:حار(?:ه)?|سبايسي|شطه)|(?:not|non)[ -]?spicy|(?:no|without)\s+spice|mild/;
const COLD = /بارد(?:ه)?|مثلج(?:ه)?|(?:^|[\s,،;/.-])ايس(?:د)?(?:$|[\s,،;/.-])|\b(?:cold|iced|ice|chilled)\b/;
const DRINK = /مشروب|عصير|عصائر|قهوه|شاي|موهيتو|كولا|مياه|ماء|لاتيه|كابتشينو|اسبريسو|\b(?:drink|beverage|juice|coffee|tea|mojito|cola|water|latte|lemonade|soda)\b/;
const DESSERT = /حلى|حلويات|كيك|تشيز ?كيك|براوني|كوكيز|ايس كريم|آيس كريم|مهلبية|فطيره|حلو|dessert|cake|brownie|cookie|ice ?cream/;
const SWEET = /حلو|حلويات|حلى|تحليه|dessert|sweet|pastr(?:y|ies)|bakery/;
const SAVORY = /مالح|وجبات|وجبه|رئيسي|اطباق|طبق|برجر|بيتزا|ساندوتش|سندوتش|مقبلات|فطاير|معجنات|savory|meal|main|appetizer/;
const ALLERGY = /حساسيه|تحسس|حساسي|\b(?:allerg\w*|celiac|coeliac)\b|خالي(?:ه)? من|بدون (?:مكسرات|جلوتين|غلوتين|حليب|بيض)|\b(?:nut[- ]free|gluten[- ]free|dairy[- ]free)\b/;
const INGREDIENT_EXCLUSION = /بدون\s+(?!(?:حار(?:ه)?|سبايسي|شطه)(?:\s|$))\S+|\bwithout\s+(?!(?:spice|spicy|heat)\b)\w+|\b\w+[- ]free\b/;
const INGREDIENT_QUESTION = /مكونات|يحتوي|يتكون|(?:^|\s)فيه(?:ا)?(?:\s|[؟?]|$)|\b(?:ingredients?|contains?)\b/;
const STOP_WORDS = new Set(normalize("ابغى ابغي ابي اريد عايز احتاج ممكن لو سمحت لي لنا عندكم عندك عندي معي وش ايش شنو تنصح تنصحني تقترح تقترحون تقترح لي رشح رشحلي اقترح اعطني عطيني شيء شي حاجه اكل صنف اصناف وجبه خيارات خيار من المنيو القائمه اليوم متوفر متوفره عند حار حاره سبايسي شطه بارد بارده مثلج مثلجه ايس مشروب مشروبات غير بدون مو مش ليس لا ريال ر س sar budget under below less than up to at most no more or equal i want would like please recommend suggest something some a an the for me food dish dishes menu available drink drinks cold iced spicy hot non not mild او اقل حتى حتي لحد بحدود بحد اقصي حد ما يزيد عن يتجاوز و وابي وابغي وابغى").split(" "));
STOP_WORDS.add("ترشح");
STOP_WORDS.add("ميزانيتي");
STOP_WORDS.add("ميزانيه");
STOP_WORDS.add("اقل");

function isDrinkItem(item, categoryNames) {
  return DRINK.test(normalize(`${item.name} ${item.description || ""} ${categoryNames.get(String(item.category_id)) || ""}`));
}

function isDessertItem(item, categoryNames) {
  return DESSERT.test(normalize(`${item.name} ${item.description || ""} ${categoryNames.get(String(item.category_id)) || ""}`));
}

function isSweetItem(item, categoryNames) {
  const category = categoryNames.get(String(item.category_id)) || "";
  return SWEET.test(category) || DESSERT.test(normalize(`${item.name} ${item.description || ""}`));
}

function isSavoryItem(item, categoryNames) {
  const category = categoryNames.get(String(item.category_id)) || "";
  return SAVORY.test(category) || (!isDrinkItem(item, categoryNames) && !isSweetItem(item, categoryNames));
}

function buildPreferenceBundle(menu, categoryNames, preferences) {
  const selected = [];
  if (preferences.savory) selected.push(menu.find((item) => isSavoryItem(item, categoryNames)));
  if (preferences.sweet) selected.push(menu.find((item) => isSweetItem(item, categoryNames)));
  if (preferences.drink) selected.push(menu.find((item) => isDrinkItem(item, categoryNames)));
  const unique = selected.filter((item, index, list) => item && list.findIndex((candidate) => candidate?.id === item.id) === index);
  return unique.length === selected.filter(Boolean).length && unique.length >= 2 ? unique : null;
}

function buildBudgetBundle(menu, budget, categoryNames) {
  if (!budget || menu.length < 2) return null;
  // Keep the search bounded for large menus while preserving higher-value candidates.
  const candidates = [...menu].sort((a, b) => Number(b.price) - Number(a.price)).slice(0, 60);
  let best = null;
  const fits = (total) => budget.inclusive ? total <= budget.amount : total < budget.amount;
  const consider = (selection) => {
    const total = selection.reduce((sum, item) => sum + Number(item.price), 0);
    if (!fits(total)) return;
    const hasDrink = selection.some((item) => isDrinkItem(item, categoryNames));
    const hasFood = selection.some((item) => !isDrinkItem(item, categoryNames) && !isDessertItem(item, categoryNames));
    const hasDessert = selection.some((item) => isDessertItem(item, categoryNames));
    const complementBonus = (hasDrink && hasFood ? 250 : 0) + (hasDessert && hasFood ? 150 : 0);
    const score = total * 1000 + selection.length * 100 + complementBonus;
    if (!best || score > best.score) best = { items: selection, total, score };
  };
  for (let first = 0; first < candidates.length; first += 1) {
    for (let second = first + 1; second < candidates.length; second += 1) {
      consider([candidates[first], candidates[second]]);
      for (let third = second + 1; third < candidates.length; third += 1) {
        consider([candidates[first], candidates[second], candidates[third]]);
      }
    }
  }
  return best?.items?.length >= 2 ? best : null;
}

function buildSalesBundle(menu, categoryNames) {
  const food = menu.filter((item) => !isDrinkItem(item, categoryNames) && !isDessertItem(item, categoryNames))
    .sort((a, b) => Number(b.price) - Number(a.price))[0];
  const drink = menu.filter((item) => isDrinkItem(item, categoryNames)).sort((a, b) => Number(b.price) - Number(a.price))[0];
  const dessert = menu.filter((item) => isDessertItem(item, categoryNames)).sort((a, b) => Number(b.price) - Number(a.price))[0];
  const selected = [food, drink, dessert].filter(Boolean);
  return selected.length >= 2 ? selected : [...menu].sort((a, b) => Number(b.price) - Number(a.price)).slice(0, 3);
}

function responseVariant(value, count) {
  if (normalize(value).includes("عندي")) return count > 1 ? 1 : 0;
  if (/(?:عشرين|ثلاثين|اربعين|خمسين|ستين|سبعين|ثمانين|تسعين)/.test(normalize(value))) return count > 2 ? 2 : 0;
  const score = [...String(value)].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return count ? score % count : 0;
}

function itemLabel(item) {
  return `${item.name.slice(0, 160)} (${Number(item.price).toLocaleString("ar-SA", { maximumFractionDigits: 2 })} ر.س)`;
}

function budgetSuggestion(value, bundle) {
  const labels = bundle.items.map(itemLabel);
  const first = labels[0];
  const second = labels[1];
  const third = labels[2];
  const total = bundle.total.toLocaleString("ar-SA", { maximumFractionDigits: 2 });
  const options = [
    `بـ${total} ر.س أرشح لك ${first} ومعه ${second}${third ? `، واختمها بـ${third}` : ""}. اختيار مرتب ومشبع، وإذا تفضّل شيء أخف أبدّل لك أحدها.`,
    `خلّها كذا: ${first} مع ${second}${third ? `، و${third} للتحلية` : ""}. الإجمالي ${total} ر.س، ويبقى لك مجال بسيط إذا حبيت تغيّر ذوقك.`,
    `أنسب طلب لميزانيتك: ${first} و${second}${third ? ` و${third}` : ""}، بإجمالي ${total} ر.س. كذا تجمع طبقك مع الإضافة المناسبة بدون ما تتجاوز حدك.`,
    `أشوف ${first} مناسب لك، ومعه ${second}${third ? ` وبعدها ${third}` : ""}. يطلع الحساب ${total} ر.س؛ تبغى أضبطه لك بطابع أخف أو أشبع؟`,
  ];
  return options[responseVariant(value, options.length)];
}

function salesSuggestion(value, bundle) {
  const labels = bundle.map(itemLabel);
  const [first, second, third] = labels;
  const options = [
    `أرشح لك ${first}، ومعه ${second}${third ? ` و${third}` : ""}؛ تركيبة حلوة وتناسب بداية الطلب.`,
    `لو مكانك أبدأ بـ${first} وأضيف ${second}${third ? `، والتحلية ${third}` : ""}. غالبًا بتكون اختيارات موفقة.`,
    `عندي لك اقتراح جاهز: ${first} مع ${second}${third ? `، وإذا تحب الحلى فـ${third}` : ""}.`,
  ];
  return options[responseVariant(value, options.length)];
}

function result(reply, itemIds = [], checkout = false) {
  return { reply: reply.slice(0, MAX_REPLY), item_ids: itemIds.slice(0, 3), checkout, mode: "fallback" };
}

/** Local fallback is stateless and uses only supplied current-menu names/descriptions/categories. */
function getArabicFallbackWaiterResponse(text, items, categories = []) {
  const value = normalize(text);
  const checkout = isCheckoutIntent(text);
  if (ALLERGY.test(value) || INGREDIENT_EXCLUSION.test(value)) {
    return result("سلامتك أهم شيء. ما أقدر أضمن أن أي صنف مناسب للحساسية أو خالٍ من مكونات معيّنة؛ تأكد مع طاقم المطعم عن المكونات والتلوث المتبادل قبل الطلب.", [], checkout);
  }
  if (checkout) {
    return result("أبشر! راجع الأصناف والكميات في السلة وكمل من صفحة إتمام الطلب. ما تم إرسال طلب أو دفع أي مبلغ من المحادثة.", [], true);
  }
  const categoryNames = new Map((Array.isArray(categories) ? categories : [])
    .filter((category) => category && category.id != null)
    .map((category) => [String(category.id), normalize(category.name)]));
  const menu = (Array.isArray(items) ? items : []).filter((item) => item && item.id != null
    && item.available !== false && typeof item.name === "string" && item.name.trim())
    .map(getCustomerItem)
    .filter((item) => item.price !== null && item.price !== "" && Number.isFinite(Number(item.price)) && Number(item.price) >= 0);
  if (!menu.length) return result("هلا والله! ما عندي أصناف متاحة من قائمة هذا الفرع الحين. جرّب تحديث المنيو أو اسأل طاقم المطعم.");
  if (INGREDIENT_QUESTION.test(value)) {
    const queryWords = value.replace(/مكونات|يحتوي|يتكون|فيها|فيه|\b(?:ingredients?|contains?|what|are|the|of|does|have)\b/g, " ")
      .split(/[^\p{L}\p{N}]+/u).map((word) => word.replace(/^ال/, ""))
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word) && !["هل", "هذا", "هذه"].includes(word));
    const selected = queryWords.length ? menu.filter((item) => {
      const title = normalize(`${item.name} ${categoryNames.get(String(item.category_id)) || ""}`);
      return queryWords.every((word) => title.includes(word));
    }).slice(0, 3) : [];
    const known = selected.filter((item) => Array.isArray(item.ingredient_names) && item.ingredient_names.some((name) => typeof name === "string" && name.trim()));
    if (!known.length) {
      const description = selected[0]?.description ? ` الوصف المكتوب: «${String(selected[0].description).slice(0, 400)}».` : "";
      return result(`ما عندي قائمة مكونات معلنة لهذا الصنف.${description} راجع طاقم المطعم؛ ما أقدر أستنتج مكونات غير مذكورة أو أضمن خلو الصنف منها.`);
    }
    const details = known.map((item) => {
      const names = item.ingredient_names.filter((name) => typeof name === "string" && name.trim()).slice(0, 12).map((name) => name.trim().slice(0, 60));
      return `${item.name.slice(0, 100)}: ${names.join("، ")}`;
    }).join("؛ ");
    return result(`هذه مكونات معلنة وليست وصفة كاملة ولا ضماناً للحساسية؛ تأكد مع طاقم المطعم عن المكونات والتلوث المتبادل قبل الطلب. المكونات المعلنة في المنيو: ${details}.`, known.map((item) => String(item.id)));
  }

  const budget = getBudgetConstraint(value);
  const notSpicy = NOT_SPICY.test(value);
  const spicy = !notSpicy && SPICY.test(value);
  const cold = COLD.test(value);
  const drink = DRINK.test(value) || cold;
  const savory = /مالح|وجبه|وجبة|طبق مالح|savory/.test(value);
  const sweet = /حلو|حلى|حلويات|تحليه|تحلية|sweet|dessert/.test(value);
  let search = budget ? value.replace(budget.phrase, " ") : value;
  if (notSpicy) search = search.replace(NOT_SPICY, " ");
  search = search.replace(/\d+(?:\.\d+)?/g, " ");
  const terms = search.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  const greeting = /^(?:هلا(?: والله)?|السلام عليكم|مرحبا|اهلا|hello|hi)[.!؟\s]*$/.test(value);
  const generic = !terms.length || greeting;
  const matches = menu.filter((item) => {
    const searchable = normalize(`${item.name} ${item.description || ""} ${categoryNames.get(String(item.category_id)) || ""}`);
    if (budget && !(budget.inclusive ? Number(item.price) <= budget.amount : Number(item.price) < budget.amount)) return false;
    if (spicy && (!SPICY.test(searchable) || NOT_SPICY.test(searchable))) return false;
    if (notSpicy && !NOT_SPICY.test(searchable)) return false; // Lack of a spicy label is not evidence of mildness.
    if (cold && !COLD.test(searchable)) return false;
    if (drink && !DRINK.test(searchable)) return false;
    return generic || terms.every((term) => searchable.includes(term));
  });
  if (!matches.length) {
    const preferenceBundle = buildPreferenceBundle(menu, categoryNames, { savory, sweet, drink });
    if (preferenceBundle) {
      const labels = preferenceBundle.map(itemLabel);
      const names = labels.length === 3 ? `${labels[0]}، ومعه ${labels[1]} و${labels[2]}` : labels.join(" ومعه ");
      return result(`أبشر، فهمت عليك: هذا اختيار يجمع بين ${names}. إذا تفضّل المالح أكثر أو الحلى أخف أقدر أبدّل لك من نفس الأقسام.`, preferenceBundle.map((item) => String(item.id)));
    }
    return result("ما لقيت صنف متاح في قائمة هذا الفرع يطابق طلبك. جرّب تغيّر الميزانية أو الوصف، ولتفاصيل المكونات اسأل طاقم المطعم.");
  }
  const bundle = budget && generic && !spicy && !notSpicy && !cold && !drink
    ? buildBudgetBundle(menu, budget, categoryNames) : null;
  if (bundle) {
    return result(budgetSuggestion(value, bundle), bundle.items.map((item) => String(item.id)));
  }
  if (generic && !budget && !spicy && !notSpicy && !cold && !drink) {
    const salesBundle = buildSalesBundle(menu, categoryNames);
    const safety = " التفاصيل المعروضة هي المرجع، ولأي مكونات غير مذكورة تأكد من طاقم المطعم.";
    return result(`${salesSuggestion(value, salesBundle)}${safety}`, salesBundle.map((item) => String(item.id)));
  }
  const selected = [...matches].sort((a, b) => budget ? Number(a.price) - Number(b.price) : 0).slice(0, 3);
  const names = selected.map((item) => `${item.name.slice(0, 160)} (${Number(item.price).toLocaleString("ar-SA", { maximumFractionDigits: 2 })} ر.س)`).join("، ");
  return result(`هلا والله! من القائمة المتاحة أقترح عليك: ${names}. اختر اللي يناسبك، والتفاصيل المعروضة هي المرجع؛ لأي مكونات غير مذكورة تأكد مع الطاقم.`, selected.map((item) => String(item.id)));
}
