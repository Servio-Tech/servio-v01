import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { CUSTOMER_LOCALES, customerLocaleDirection, normalizeCustomerLocale } from "../utils/customerTranslation";

const LanguageContext = createContext(null);
const GLOBAL_KEY = "servio_language";
const CUSTOMER_LANGUAGE_KEY = "servio_language_customer";
const SCOPE_KEYS = { cashier: "servio_language_cashier", manager: "servio_language_manager" };
const PAGE_METADATA = {
  ar: {
    title: "SERVIO | إدارة العمليات الخدمية",
    description: "SERVIO — منصة تشغيل وإدارة الخدمات والطلبات للمطاعم والمقاهي والمطابخ السحابية وسائر المنشآت الخدمية.",
  },
  en: {
    title: "SERVIO | Hospitality Operations",
    description: "SERVIO connects digital menus, orders, cashier workflows, service calls, and analytics for restaurants and cafes.",
  },
};

const TRANSLATIONS = {
  ar: {
    liveOperations: "LIVE OPERATIONS", currentOrders: "الطلبات الحالية", cashierKitchen: "شاشة الكاشير والمطبخ", totalSales: "إجمالي المبيعات", completedOrders: "الطلبات المكتملة", orderHistory: "سجل الطلبات", orderHistoryHint: "استعرض الطلبات واطبع الفواتير", waiterCalls: "إشعارات نداء الجرسون", pendingCalls: "النداءات المعلقة", noPendingCalls: "لا توجد نداءات معلقة", fulfilled: "تمت التلبية", newOrder: "جديد", preparing: "جاري التحضير", ready: "جاهز للتسليم", unpaidOrders: "طلبات بانتظار السداد", paymentRequired: "لا يمكن طباعة فاتورة الكاشير أو التسليم قبل تسجيل السداد.", markDelivered: "تأكيد السداد والتسليم", logout: "تسجيل الخروج", startPreparing: "بدء التحضير", cancel: "إلغاء", printInvoice: "طباعة الفاتورة", language: "اللغة", today: "اليوم", table: "طاولة", received: "تم الاستلام", unclaimed: "لم يُستلم", managerHeader: "الإدارة", storeFallback: "المتجر", homeTag: "منيو + طلبات + تشغيل + تحليلات", homeSubtitle: "تشغيل أذكى للكافيه", homeLogin: "تسجيل الدخول", homeStart: "ابدأ الآن", homeTitleA: "كل تشغيل", homeTitleB: "في مسار واحد.", homeDescription: "SERVIO منصة تشغيل رقمية للكافيهات والمطاعم. من منيو الطاولة والطلبات، إلى الكاشير ونداءات الخدمة والفروع — كل يومك متصل في تجربة أوضح لفريقك وعميلك.", homeCreate: "أنشئ حساب نشاطك", homeAlready: "لدي حساب بالفعل", manager: "لوحة النظرة العامة", menuControl: "التحكم في المنيو", menuDesign: "تصميم المنيو", qrCodes: "أكواد الطاولات (QR)", feedbacks: "آراء العملاء", settings: "الإعدادات",
  },
  en: {
    liveOperations: "LIVE OPERATIONS", currentOrders: "Current Orders", cashierKitchen: "Cashier & Kitchen", totalSales: "Total Sales", completedOrders: "Completed orders", orderHistory: "Order History", orderHistoryHint: "Review orders and print invoices", waiterCalls: "Waiter Calls", pendingCalls: "Pending calls", noPendingCalls: "No pending calls", fulfilled: "Fulfilled", newOrder: "New", preparing: "Preparing", ready: "Ready", unpaidOrders: "Awaiting payment", paymentRequired: "The cashier invoice and delivery stay locked until payment is recorded.", markDelivered: "Confirm payment and delivery", logout: "Sign out", startPreparing: "Start preparing", cancel: "Cancel", printInvoice: "Print invoice", language: "Language", today: "Today", table: "Table", received: "Received", unclaimed: "Unclaimed", managerHeader: "Administration", storeFallback: "Store", homeTag: "Menu + Orders + Operations + Analytics", homeSubtitle: "Smarter cafe operations", homeLogin: "Sign in", homeStart: "Get started", homeTitleA: "Your entire", homeTitleB: "service flow.", homeDescription: "SERVIO is a digital operations platform for cafes and restaurants. From table menus and orders to cashier workflows, service calls, and branches — everything stays connected in one clearer experience.", homeCreate: "Create your cafe account", homeAlready: "I already have an account", manager: "Overview", menuControl: "Menu control", menuDesign: "Menu design", qrCodes: "Table QR codes", feedbacks: "Customer feedback", settings: "Settings",
  },
};


// قاموس النصوص الظاهرة في الهوم والمصادقة وتحليلات المدير؛ فصلناه عن نصوص المنيو حتى لا تتأثر.
const EXTRA_TRANSLATIONS = {
  ar: {
    homeFeature1Title: "منيو رقمي لكل طاولة", homeFeature1Text: "كل طاولة تحصل على رابط وQR خاصين بها، ليطلب العميل مباشرة من المنيو بدون تطبيق.", homeFeature2Title: "الطلبات تصل للفريق فورًا", homeFeature2Text: "تنتقل الطلبات من شاشة العميل إلى الكاشير والفريق بحالة واضحة يمكن متابعتها لحظة بلحظة.", homeFeature3Title: "رؤية أوضح للتشغيل", homeFeature3Text: "اجمع الطلبات والتقييمات ومؤشرات الأداء في مساحة واحدة لتفهم يومك وتتخذ قرارك أسرع.", homeStep1Title: "أنشئ الكافيه", homeStep1Text: "أدخل بيانات نشاطك وحدد اسم الرابط الخاص بالكافيه.", homeStep2Title: "ولّد روابط الطاولات", homeStep2Text: "كل طاولة تحصل على رابطها وQR الخاص بها تلقائيًا.", homeStep3Title: "استقبل الطلبات", homeStep3Text: "العميل يطلب من الطاولة والطلب يظهر في لوحة الكاشير.", homeStep4Title: "تابع الأداء", homeStep4Text: "راجع الطلبات والتقييمات والمؤشرات من لوحة الإدارة.", homeRole1Title: "لصاحب الكافيه", homeRole1Text: "إدارة النشاط والمنيو والطاولات ومتابعة صورة التشغيل من مكان واحد.", homeRole2Title: "للكاشير والفريق", homeRole2Text: "رؤية واضحة للطلبات والحالات ونداءات الخدمة بدون تشتيت بين أدوات متعددة.", homeRole3Title: "للعميل", homeRole3Text: "تجربة طلب بسيطة وسريعة من الطاولة باستخدام رابط أو QR.", homeStepLabel: "الخطوة", homeFeatureBadge1: "QR خاص لكل طاولة", homeFeatureBadge2: "طلبات مباشرة للفريق", homeFeatureBadge3: "واجهة عربية RTL", homeMockNew: "طلب جديد", homeMockReady: "جاهز للتقديم", homeMockCall: "نداء خدمة", homeMockOrders: "طلبات", homeMockService: "خدمة", homeMockAnalytics: "تحليل", homeBenefits1: "هوية ورابط مخصص للكافيه", homeBenefits2: "تدفق واضح للطلبات والحالات", homeBenefits3: "بيانات تساعدك على فهم التشغيل", note: "ملاحظة", waiterHeader: "إشعارات نداء الجرسون", waiterPending: "النداءات المعلقة", waiterEmpty: "لا توجد نداءات معلقة", waiterFulfilled: "تمت التلبية", homeDashboardTitle: "لوحة تشغيل SERVIO", homeDemoLabel: "لوحة التشغيل", homeOrderActivity: "نشاط الطلبات", homeDashboardExample: "نظرة داخل لوحة التشغيل", homeTableLink: "رابط الطاولة", homeViewEyebrow: "SERVIO في صورة واحدة", homeViewTitle: "أدوات مرتبة حول تجربة واحدة", homeViewText: "بدل التنقل بين شاشات وأنظمة متفرقة، يجمع SERVIO رحلة العميل ورحلة الفريق في تدفق واضح من أول QR إلى متابعة الأداء.", homeFlowEyebrow: "تدفق بسيط", homeFlowTitle: "من الإعداد إلى آخر طلب", homeFlowText: "صممنا SERVIO حول يوم تشغيلي واضح: أنشئ نشاطك، اربط الطاولات، استقبل الطلبات، ثم راجع الصورة الكاملة للتشغيل.", homeQrBenefit: "QR منفصل لكل طاولة", homeRolesEyebrow: "مصمم للتجربة كاملة", homeRolesTitle: "كل شخص يعرف دوره", homeCtaTitle: "جاهز تجعل تشغيل مكانك أبسط؟", homeCtaText: "ابدأ بهوية نشاطك، اربط طاولاتك، ودع SERVIO يوحّد المنيو والطلبات والكاشير والتشغيل في مكان واحد.", homeCtaStart: "ابدأ مع SERVIO", homeFooterText: "منصة تشغيل رقمية تربط تجربة العميل بفريقك من الطاولة إلى لوحة الإدارة.", homeOneMinute: "منذ دقيقة", homeTwoMinutes: "منذ دقيقتين", menuSearch: "ابحث عن صنف...", menuCategories: "إدارة التصنيفات والفلاتر", menuAddItem: "إضافة صنف جديد", menuPrice: "ر.س", menuAvailable: "متوفر", menuUnavailable: "غير متوفر", menuEdit: "تعديل", menuDelete: "حذف", menuDialogTitle: "إدارة فلاتر المنيو والتصنيفات", menuEditCategory: "تعديل اسم التصنيف", menuAddCategory: "إضافة تصنيف جديد", menuCategoryExample: "مثال: مشروبات باردة، حلويات...", menuSave: "حفظ", menuAdd: "إضافة", menuCancel: "إلغاء", menuCurrentCategories: "التصنيفات الحالية", menuClose: "إغلاق", menuEditItem: "تعديل الصنف", menuItemName: "اسم الصنف", menuPriceField: "السعر (ر.س)", menuCategory: "القسم / التصنيف", menuChangeImage: "تغيير الصورة", menuChooseImage: "اختر صورة من جهازك", menuImagePreview: "معاينة الصورة", menuTags: "وسوم الاقتراحات والتوافق", menuTagsPlaceholder: "اختر أو اكتب وسم...", menuRecommendations: "يتوافق مع / اقترح معه", menuRecommendationsPlaceholder: "اختر الأصناف المناسبة...", menuRecommendationsHint: "هذه الأصناف ستظهر كاقتراحات عند اختيار هذا الصنف", menuAllergens: "المواد المسببة للحساسية", menuAllergensPlaceholder: "اختر المسببات...", menuDescription: "الوصف", menuSaveChanges: "حفظ التعديلات", menuSaveItem: "حفظ الصنف", menuCloseDrawer: "إغلاق", menuPrint: "طباعة",
    arabicLanguage: "العربية", englishLanguage: "الإنجليزية", openMenu: "فتح القائمة", notFoundTitle: "صفحة غير موجودة", notFoundMessage: "الرابط الذي تحاول الوصول إليه غير صحيح.", unexpectedError: "حدث خطأ غير متوقع", reloadPage: "إعادة تحميل الصفحة", loadingSession: "جاري التحقق من الجلسة...", managerOrdersTodayCount: "عدد الطلبات الكلي اليوم", managerNow: "الآن", taxExample: "مثال: 300000000000003", addressExample: "مثال: الرياض - حي الملقا - طريق الملك فهد", receiptExample: "مثال: شكراً لزيارتكم! نتمنى لكم يوماً سعيداً.", invoiceSimple: "فاتورة مبسطة", receiptThanks: "شكراً لزيارتكم!", close: "إغلاق", managerLogoError: "تعذر ضغط الشعار:", managerSettingsTitle: "الإعدادات", managerSettingsHint: "إدارة بيانات الفرع والمعلومات الشخصية والحسابات", managerStoreTab: "بيانات الفرع / المتجر", managerProfileTab: "الملف الشخصي والحساب", managerCashiersTab: "إدارة الكاشير", managerFeedbackTitle: "آراء وتقييمات العملاء", managerFeedbackTotal: "إجمالي التقييمات المستقبلة", managerHistorySearch: "ابحث برقم الطلب أو رقم الطاولة...", managerStatus: "حالة الطلب", managerAllStatuses: "كل الحالات", managerServed: "تم التسليم", managerUnclaimed: "غير مستلم", managerCancelled: "ملغى", managerDate: "تاريخ الطلبات", managerOrderNumber: "رقم الطلب", managerTable: "الطاولة", managerDateTime: "التاريخ والتوقيت", managerTotal: "المجموع", managerNoMatches: "لا توجد طلبات مطابقة للفلترة الحالية", managerItems: "عناصر الطلب:", managerViewInvoice: "استعراض الفاتورة", managerNotes: "ملاحظات", managerQrTitle: "توليد رموز QR للطاولات", managerQrHint: "حدّد عدد الطاولات لتوليد كود المنيو الخاص بكل طاولة تلقائياً", managerTableCount: "إجمالي عدد الطاولات", managerGenerate: "توليد", managerClearAll: "مسح الكل", managerCreatedTables: "الطاولات المُنشأة", managerPrintAll: "طباعة كل الكروت", managerScanMenu: "امسح الرمز لطلب المنيو", managerPrint: "طباعة", managerCashierTitle: "إدارة الكاشير", managerCashierHint: "لكل كاشير اسم مستخدم ورمز PIN وحساب دخول مستقل. أنشئ حسابًا منفصلًا لكل موظف ولا تشارك بيانات الدخول بينهم.", managerCashierLink: "رابط دخول الكاشير", managerCopied: "تم النسخ", managerCopy: "نسخ", managerAddCashier: "إضافة كاشير جديد", managerFullName: "الاسم بالكامل", managerUsername: "اسم المستخدم", managerUsernameHint: "3 أحرف على الأقل: إنجليزية أو أرقام أو . _ -، بدون مسافات", managerPin: "رمز PIN (4 إلى 6 أرقام)", managerGeneratePin: "توليد رمز تلقائي", managerSaving: "جاري الحفظ...", managerRegisteredCashiers: "الكاشير المسجلون", managerEncryptedPin: "PIN مشفّر", managerNoCashiers: "لا يوجد كاشير مسجل حتى الآن.", managerCashierValidation: "أدخل اسمًا من حرفين على الأقل واسم مستخدم صالحًا ورمز PIN من 4 إلى 6 أرقام", managerDuplicateUsername: "اسم المستخدم مستخدم بالفعل داخل هذا الكافيه", managerCashierCreated: "تم إنشاء الكاشير. اسم المستخدم", managerSave: "حفظ التغييرات", managerLogoTitle: "شعار الكافيه / النشاط", managerLogoHint: "يظهر الشعار في أعلى الفواتير المطبوعة وعلى تطبيق المنيو الرقمي", managerChangeLogo: "تغيير الشعار", managerStoreName: "اسم الكافيه / الفرع", managerSlug: "اسم امتداد الكافيه (Slug)", managerAutoSlug: "يتم توليده تلقائياً من الاسم", managerEditSlug: "تمكين التعديل اليدوي", managerUnlockSlug: "فك القفل لتعديل الرابط يدوياً", managerLockSlug: "قفل الرابط", managerTax: "الرقم الضريبي (VAT)", managerCurrency: "العملة", managerAddress: "العنوان", managerReceiptFooter: "تذييل الفاتورة (رسالة الترحيب)", googleMapsReviewUrl: "رابط تقييم Google Maps", googleMapsReviewHint: "يستخدم العميل هذا الرابط لكتابة تقييم من المنيو.", managerCurrentPassword: "كلمة المرور الحالية", managerNewPassword: "كلمة المرور الجديدة", managerConfirmPassword: "تأكيد كلمة المرور الجديدة", managerPhone: "رقم الجوال", managerManagerOnly: "يمكن للمدير فقط تعديل البيانات الشخصية", managerPasswordMismatch: "كلمتا المرور غير متطابقتين", managerCurrentPasswordRequired: "يرجى إدخال كلمة المرور الحالية للتأكيد", managerSaved: "تم حفظ التغييرات بنجاح", managerPerformance: "مؤشرات الأداء", managerBusiness: "بوابة إدارة الأعمال", managerSalesToday: "إجمالي المبيعات اليوم", managerAov: "متوسط قيمة الطلب (AOV)", managerOrders: "إجمالي الطلبات", managerTopItems: "أعلى 3 أصناف طلباً", managerRecent: "أحدث 3 طلبات اليوم", managerLive: "مباشر (Real-time)", managerComplete: "مكتمل", managerPending: "قيد الانتظار", managerNew: "جديد", managerNoRecent: "لا توجد طلبات حديثة حالياً", managerItemCount: "طلب", managerSalesTrend: "اتجاه المبيعات", managerReport: "متابعة حركة الأرباح والطلبات على مدار التقرير", managerWeekly: "أسبوعي", managerDaily: "يومي", managerSales: "المبيعات (ر.س)", currencySar: "ر.س (ريال سعودي)", currencyAed: "د.إ (درهم إماراتي)", currencyUsd: "$ (دولار أمريكي)", authPlatform: "منظومة إدارة الكافيهات والمطاعم الذكية", authAdmin: "المدير", authCashier: "الكاشير", authAdminLogin: "تسجيل دخول الإدارة", authCashierLogin: "دخول نقطة البيع", email: "البريد الإلكتروني", password: "كلمة المرور", signIn: "دخول النظام", cashierSlug: "Slug الكافيه", cashierSlugHint: "تم تحديد الكافيه من رابط صفحة الكاشير", cashierSlugExample: "يمكن حفظه في رابط خاص مثل /cashier/hanna-cafe", username: "اسم المستخدم", pin: "رمز PIN", verifyLogin: "تأكيد الدخول", resend: "إعادة إرسال رابط التفعيل", noAccount: "ليس لديك حساب؟", createAccount: "إنشاء حساب جديد", registerIntro: "انضم لـ SERVIO وابدأ بإدارة كافيهك بذكاء", createBusiness: "إنشاء حساب نشاط جديد", storeData: "بيانات المتجر / الكافيه", cafeName: "اسم الكافيه أو المتجر", slugName: "اسم الامتداد (Slug)", currency: "العملة الأساسية", taxNumber: "الرقم الضريبي (اختياري)", ownerData: "بيانات مالك الحساب (المدير)", fullName: "الاسم بالكامل", phone: "رقم الهاتف", registerSubmit: "تسجيل الحساب وتفعيل المتجر", haveAccount: "لديك حساب بالفعل؟", verifyEmail: "تحقق من بريدك الإلكتروني", sentActivation: "أرسلنا رابط تفعيل إلى:", activationHelp: "افتح الرسالة واضغط رابط التفعيل، ثم عد إلى صفحة تسجيل الدخول. افحص مجلد الرسائل غير المرغوبة إذا لم تجد الرسالة.", backToLogin: "العودة إلى تسجيل الدخول", resendDone: "تمت إعادة إرسال رابط التفعيل إلى بريدك الإلكتروني.", loading: "جاري المعالجة...", required: "يرجى ملء كافة الحقول الإلزامية", invalidCredentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.", confirmEmail: "يرجى تأكيد بريدك الإلكتروني من الرسالة المرسلة إليك قبل تسجيل الدخول.", genericLoginError: "تعذر تسجيل الدخول.", profileIncomplete: "تم تسجيل الدخول، لكن ملف النشاط غير مكتمل. أعد التسجيل أو تواصل مع الدعم.", emailAlready: "هذا البريد مسجل بالفعل", resendDoneLogin: "تم إرسال رابط تفعيل جديد. افتحه ثم ارجع إلى تسجيل الدخول.", cashierInvalid: "بيانات الكاشير غير صحيحة", pinInvalid: "أدخل اسم المستخدم ورمز PIN صحيح", adminConfirmed: "تم تأكيد بريدك الإلكتروني بنجاح. جاري فتح لوحة الإدارة...", emailConfirmTitle: "تأكيد البريد الإلكتروني", callbackReturn: "يمكنك العودة لتسجيل الدخول وإعادة إرسال رابط التفعيل.", callbackInvalid: "الرابط منتهي أو غير صالح. اطلب رابط تفعيل جديد.", callbackPreparing: "جاري تأكيد البريد الإلكتروني...", callbackReady: "تم تأكيد البريد، لكن تعذر تجهيز ملف النشاط. أعد المحاولة من تسجيل الدخول.",
  },
  en: {
    homeFeature1Title: "A digital menu for every table", homeFeature1Text: "Every table gets its own link and QR code, so guests can open the menu and order without an app.", homeFeature2Title: "Orders reach the team instantly", homeFeature2Text: "Orders move from the guest screen to cashier and team workflows with a clear status everyone can follow.", homeFeature3Title: "A clearer view of operations", homeFeature3Text: "Bring orders, feedback, and performance metrics into one place so you can understand the day faster.", homeStep1Title: "Create your cafe", homeStep1Text: "Enter your business details and choose its cafe link.", homeStep2Title: "Generate table links", homeStep2Text: "Each table automatically gets its own link and QR code.", homeStep3Title: "Receive orders", homeStep3Text: "Guests order from the table and the order appears on the cashier screen.", homeStep4Title: "Track performance", homeStep4Text: "Review orders, feedback, and metrics from the manager dashboard.", homeRole1Title: "For cafe owners", homeRole1Text: "Manage the business, menu, tables, and operations from one place.", homeRole2Title: "For cashiers and teams", homeRole2Text: "See orders, statuses, and service calls clearly without switching between tools.", homeRole3Title: "For guests", homeRole3Text: "A simple, fast ordering experience from the table using a link or QR code.", homeStepLabel: "Step", homeFeatureBadge1: "A QR for every table", homeFeatureBadge2: "Orders reach the team live", homeFeatureBadge3: "Arabic-ready RTL interface", homeMockNew: "New order", homeMockReady: "Ready to serve", homeMockCall: "Service call", homeMockOrders: "Orders", homeMockService: "Service", homeMockAnalytics: "Analytics", homeBenefits1: "A custom cafe identity and link", homeBenefits2: "A clear order and status flow", homeBenefits3: "Data that helps you understand operations", note: "Note", waiterHeader: "Waiter calls", waiterPending: "Pending calls", waiterEmpty: "No pending calls", waiterFulfilled: "Fulfilled", homeDashboardTitle: "SERVIO operations dashboard", homeDemoLabel: "Operations dashboard", homeOrderActivity: "Order activity", homeDashboardExample: "A view inside the operations dashboard", homeTableLink: "Table link", homeViewEyebrow: "SERVIO IN ONE VIEW", homeViewTitle: "Tools organized around one experience", homeViewText: "Instead of switching between disconnected screens and systems, SERVIO connects the guest and team journeys from the first QR scan to performance tracking.", homeFlowEyebrow: "SIMPLE FLOW", homeFlowTitle: "From setup to the last order", homeFlowText: "SERVIO is designed around a clear daily journey: create the business, connect tables, receive orders, and review the full operations picture.", homeQrBenefit: "A separate QR for every table", homeRolesEyebrow: "MADE FOR THE FULL EXPERIENCE", homeRolesTitle: "Everyone knows their role", homeCtaTitle: "Ready to make cafe operations simpler?", homeCtaText: "Set up your cafe identity, connect your tables, and let SERVIO bring menus, orders, cashier workflows, and operations into one place.", homeCtaStart: "Start with SERVIO", homeFooterText: "A digital operations platform connecting the guest experience to your team from table to dashboard.", homeOneMinute: "1 min ago", homeTwoMinutes: "2 min ago", menuSearch: "Search for an item...", menuCategories: "Manage categories and filters", menuAddItem: "Add new item", menuPrice: "SAR", menuAvailable: "Available", menuUnavailable: "Unavailable", menuEdit: "Edit", menuDelete: "Delete", menuDialogTitle: "Manage menu filters and categories", menuEditCategory: "Edit category name", menuAddCategory: "Add new category", menuCategoryExample: "Example: cold drinks, desserts...", menuSave: "Save", menuAdd: "Add", menuCancel: "Cancel", menuCurrentCategories: "Current categories", menuClose: "Close", menuEditItem: "Edit item", menuItemName: "Item name", menuPriceField: "Price (SAR)", menuCategory: "Category", menuChangeImage: "Change image", menuChooseImage: "Choose an image from your device", menuImagePreview: "Image preview", menuTags: "Suggestion and compatibility tags", menuTagsPlaceholder: "Choose or type a tag...", menuRecommendations: "Pairs well with / suggest with", menuRecommendationsPlaceholder: "Choose suitable items...", menuRecommendationsHint: "These items will appear as suggestions when this item is selected", menuAllergens: "Allergens", menuAllergensPlaceholder: "Choose allergens...", menuDescription: "Description", menuSaveChanges: "Save changes", menuSaveItem: "Save item", menuCloseDrawer: "Close", menuPrint: "Print",
    arabicLanguage: "Arabic", englishLanguage: "English", openMenu: "Open menu", notFoundTitle: "Page not found", notFoundMessage: "The link you are trying to open is invalid.", unexpectedError: "Unexpected error", reloadPage: "Reload page", loadingSession: "Checking your session...", managerOrdersTodayCount: "Total orders today", managerNow: "Now", taxExample: "Example: 300000000000003", addressExample: "Example: Riyadh - Al Malqa - King Fahd Road", receiptExample: "Example: Thank you for visiting! Have a great day.", invoiceSimple: "Simplified invoice", receiptThanks: "Thank you for visiting!", close: "Close", managerLogoError: "Could not compress the logo:", managerSettingsTitle: "Settings", managerSettingsHint: "Manage branch details, personal information, and accounts", managerStoreTab: "Store details", managerProfileTab: "Profile and account", managerCashiersTab: "Cashier management", managerFeedbackTitle: "Customer feedback", managerFeedbackTotal: "Total feedback received", managerHistorySearch: "Search by order or table number...", managerStatus: "Order status", managerAllStatuses: "All statuses", managerServed: "Served", managerUnclaimed: "Unclaimed", managerCancelled: "Cancelled", managerDate: "Order date", managerOrderNumber: "Order number", managerTable: "Table", managerDateTime: "Date and time", managerTotal: "Total", managerNoMatches: "No orders match the current filters", managerItems: "Order items:", managerViewInvoice: "View invoice", managerNotes: "Notes", managerQrTitle: "Generate table QR codes", managerQrHint: "Choose the number of tables to generate each table menu code automatically", managerTableCount: "Total tables", managerGenerate: "Generate", managerClearAll: "Clear all", managerCreatedTables: "Created tables", managerPrintAll: "Print all cards", managerScanMenu: "Scan the code to open the menu", managerPrint: "Print", managerCashierTitle: "Cashier management", managerCashierHint: "Each cashier has a separate sign-in account with an individual username and PIN. Create one account per employee and do not share credentials.", managerCashierLink: "Cashier login link", managerCopied: "Copied", managerCopy: "Copy", managerAddCashier: "Add new cashier", managerFullName: "Full name", managerUsername: "Username", managerUsernameHint: "English letters and numbers, no spaces", managerPin: "PIN code (4 to 6 digits)", managerGeneratePin: "Generate PIN", managerSaving: "Saving...", managerRegisteredCashiers: "Registered cashiers", managerEncryptedPin: "Encrypted PIN", managerNoCashiers: "No cashier registered yet.", managerCashierValidation: "Enter a name, username, and a 4 to 6 digit PIN", managerDuplicateUsername: "This username is already used in this cafe", managerCashierCreated: "Cashier created. Username", managerSave: "Save changes", managerLogoTitle: "Cafe / business logo", managerLogoHint: "The logo appears on printed invoices and the digital menu", managerChangeLogo: "Change logo", managerStoreName: "Cafe / branch name", managerSlug: "Cafe slug", managerAutoSlug: "Generated automatically from the name", managerEditSlug: "Enable manual editing", managerUnlockSlug: "Unlock to edit the link", managerLockSlug: "Lock link", managerTax: "Tax number (VAT)", managerCurrency: "Currency", managerAddress: "Address", managerReceiptFooter: "Receipt footer (welcome message)", googleMapsReviewUrl: "Google Maps review link", googleMapsReviewHint: "Guests will use this link to leave a review from the menu.", managerCurrentPassword: "Current password", managerNewPassword: "New password", managerConfirmPassword: "Confirm new password", managerPhone: "Mobile number", managerManagerOnly: "Only the manager can edit personal details", managerPasswordMismatch: "The passwords do not match", managerCurrentPasswordRequired: "Enter the current password to confirm", managerSaved: "Changes saved successfully", managerPerformance: "Performance metrics", managerBusiness: "Business management portal", managerSalesToday: "Total sales today", managerAov: "Average order value (AOV)", managerOrders: "Total orders", managerTopItems: "Top 3 products", managerRecent: "Latest 3 orders today", managerLive: "Live (Real-time)", managerComplete: "Completed", managerPending: "Pending", managerNew: "New", managerNoRecent: "No recent orders", managerItemCount: "orders", managerSalesTrend: "Sales trend", managerReport: "Track revenue and orders throughout the report", managerWeekly: "Weekly", managerDaily: "Daily", managerSales: "Sales (SAR)", currencySar: "SAR (Saudi Riyal)", currencyAed: "AED (UAE Dirham)", currencyUsd: "USD (US Dollar)", authPlatform: "Smart cafe and restaurant operations", authAdmin: "Manager", authCashier: "Cashier", authAdminLogin: "Manager sign in", authCashierLogin: "Point of sale sign in", email: "Email", password: "Password", signIn: "Sign in", cashierSlug: "Cafe slug", cashierSlugHint: "The cafe was selected from the cashier link", cashierSlugExample: "You can save it in a link such as /cashier/hanna-cafe", username: "Username", pin: "PIN code", verifyLogin: "Confirm sign in", resend: "Resend activation link", noAccount: "Don't have an account?", createAccount: "Create an account", registerIntro: "Join SERVIO and run your cafe smarter", createBusiness: "Create a business account", storeData: "Store / cafe details", cafeName: "Cafe or store name", slugName: "Slug name", currency: "Base currency", taxNumber: "Tax number (optional)", ownerData: "Account owner details (manager)", fullName: "Full name", phone: "Phone number", registerSubmit: "Register and activate store", haveAccount: "Already have an account?", verifyEmail: "Verify your email", sentActivation: "We sent an activation link to:", activationHelp: "Open the message and click the activation link, then return to sign in. Check your spam folder if you cannot find it.", backToLogin: "Back to sign in", resendDone: "The activation link was resent to your email.", loading: "Working...", required: "Please complete all required fields", invalidCredentials: "The email or password is incorrect.", confirmEmail: "Please confirm your email from the message before signing in.", genericLoginError: "Unable to sign in.", profileIncomplete: "Signed in, but the business profile is incomplete. Register again or contact support.", emailAlready: "This email is already registered", resendDoneLogin: "A new activation link was sent. Open it and return to sign in.", cashierInvalid: "The cashier details are incorrect", pinInvalid: "Enter a valid username and PIN", adminConfirmed: "Your email was confirmed. Opening the manager dashboard...", emailConfirmTitle: "Email confirmation", callbackReturn: "Return to sign in and request a new activation link.", callbackInvalid: "The link is expired or invalid. Request a new activation link.", callbackPreparing: "Confirming your email...", callbackReady: "Your email was confirmed, but the business profile could not be prepared. Try signing in again.",
  },
};

function getScope(pathname) {
  if (pathname.startsWith("/dashboard")) return "cashier";
  if (pathname.startsWith("/manager")) return "manager";
  if (pathname === "/" || ["/login", "/register", "/auth/callback"].includes(pathname) || pathname.startsWith("/cashier/")) return "public";
  return "menu";
}

function readLanguage(key, fallback = "ar") {
  try {
    const storedLanguage = localStorage.getItem(key);
    return storedLanguage == null ? fallback : storedLanguage === "ar" ? "ar" : "en";
  } catch {
    return fallback;
  }
}

function readCustomerLanguage(search = "") {
  try {
    const urlLanguage = new URLSearchParams(search).get("lang");
    if (urlLanguage) return normalizeCustomerLocale(urlLanguage);
    const saved = localStorage.getItem(CUSTOMER_LANGUAGE_KEY);
    if (saved) return normalizeCustomerLocale(saved);
  } catch {
    // Browser storage is optional.
  }
  return normalizeCustomerLocale(globalThis.navigator?.language, "ar");
}

// رسائل موحدة لإدارة إعدادات الحسابات دون تكرارها داخل المكونات.
const ACCOUNT_SETTINGS_TRANSLATIONS = {
  ar: {
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    managerSensitiveChangeHint: "تغيير البريد أو كلمة المرور يتطلب كلمة المرور الحالية. تحديث الاسم والهاتف لا يتطلبها.",
    managerPasswordTooShort: "يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.",
    managerEmailConfirmation: "تم إرسال رسالة تأكيد إلى البريد الجديد. يكتمل التغيير بعد تأكيده.",
    managerCashierProfileHint: "لكل كاشير حساب دخول مستقل باسم مستخدم ورمز PIN خاصين به ضمن النشاط نفسه.",
    managerCashierDelete: "حذف الحساب",
    managerCashierDeleteConfirm: "هل تريد حذف حساب دخول الكاشير",
    managerCashierDeleted: "تم حذف حساب الدخول. احتفظنا بسجلات الورديات السابقة.",
    managerCashierInactive: "الحساب موقوف ولا يستطيع تسجيل الدخول.",
    managerCashierRetryDelete: "إكمال الحذف",
    managerCashierDeleteFailed: "تم إيقاف الحساب لكن لم يكتمل حذف جلسة الدخول. يمكنك إعادة المحاولة.",
  },
  en: {
    showPassword: "Show password",
    hidePassword: "Hide password",
    managerSensitiveChangeHint: "Changing email or password requires your current password. Name and phone updates do not.",
    managerPasswordTooShort: "The new password must be at least 6 characters.",
    managerEmailConfirmation: "A confirmation email was sent to the new address. The change completes after confirmation.",
    managerCashierProfileHint: "Each cashier has an individual username and PIN account within this same store.",
    managerCashierDelete: "Delete account",
    managerCashierDeleteConfirm: "Delete the sign-in account for cashier",
    managerCashierDeleted: "The sign-in account was deleted. Previous shift records were retained.",
    managerCashierInactive: "This account is disabled and cannot sign in.",
    managerCashierRetryDelete: "Finish deletion",
    managerCashierDeleteFailed: "The account was disabled, but deleting its sign-in session did not finish. You can retry.",
  },
};

export function LanguageProvider({ children }) {
  const { pathname, search } = useLocation();
  const scope = getScope(pathname);
  const [language, setLanguageState] = useState(() => scope === "menu"
    ? readCustomerLanguage(search)
    : readLanguage(SCOPE_KEYS[scope] || GLOBAL_KEY, readLanguage(GLOBAL_KEY)));

  // عند الانتقال بين الصفحات نحمّل إعداد النطاق المناسب، ونتبع lang في روابط العميل.
  useEffect(() => {
    const scopedKey = SCOPE_KEYS[scope];
    const nextLanguage = scope === "menu"
      ? readCustomerLanguage(search)
      : readLanguage(scopedKey || GLOBAL_KEY, readLanguage(GLOBAL_KEY));
    setLanguageState(nextLanguage);
    document.documentElement.lang = nextLanguage;
  }, [scope, search]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = scope === "menu" ? customerLocaleDirection(language) : (language === "ar" ? "rtl" : "ltr");
    const metadata = PAGE_METADATA[language] || PAGE_METADATA.ar;
    document.title = metadata.title;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.setAttribute("content", metadata.description);
    const openGraphTitle = document.querySelector('meta[property="og:title"]');
    if (openGraphTitle) openGraphTitle.setAttribute("content", metadata.title);
    const openGraphDescription = document.querySelector('meta[property="og:description"]');
    if (openGraphDescription) openGraphDescription.setAttribute("content", metadata.description);
  }, [language, scope]);

  const setLanguage = useCallback((nextLanguage) => {
    const next = scope === "menu" ? normalizeCustomerLocale(nextLanguage) : (nextLanguage === "ar" ? "ar" : "en");
    try {
      if (scope === "menu") {
        localStorage.setItem(CUSTOMER_LANGUAGE_KEY, next);
      } else if (scope === "public") {
        localStorage.setItem(GLOBAL_KEY, next);
        // تغيير الهوم هو الإعداد العام؛ يلغي أي override سابق حتى تتبعه كل الصفحات.
        localStorage.removeItem(SCOPE_KEYS.cashier);
        localStorage.removeItem(SCOPE_KEYS.manager);
      } else {
        localStorage.setItem(SCOPE_KEYS[scope], next);
      }
    } catch (error) {
      console.error("تعذر حفظ اللغة:", error);
    }
    setLanguageState(next);
  }, [scope]);

  const value = useMemo(() => ({
    language,
    scope,
    setLanguage,
    toggleLanguage: () => setLanguage(language === "ar" ? "en" : "ar"),
    t: (key) => (TRANSLATIONS[language] || TRANSLATIONS.en)[key] || (EXTRA_TRANSLATIONS[language] || EXTRA_TRANSLATIONS.en)[key] || (ACCOUNT_SETTINGS_TRANSLATIONS[language] || ACCOUNT_SETTINGS_TRANSLATIONS.en)[key] || key,
    customerLocales: CUSTOMER_LOCALES,
  }), [language, scope, setLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext) || {
  language: "ar",
  scope: "menu",
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key) => key,
  customerLocales: CUSTOMER_LOCALES,
};
