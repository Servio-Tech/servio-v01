// مكوّن واجهة `AddItemDrawer` ضمن مجموعة `menu-control`.
import { FullscreenSwipeableDrawer as SwipeableDrawer } from "../../common/FullscreenOverlays";
import { useState, useEffect, useRef } from "react";
import { useMenu } from "../../../context/MenuContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useTenant } from "../../../context/TenantContext";
import { useBranch } from "../../../context/BranchContext";
import { useStore } from "../../../context/StoreInfoContext";

// MUI COMPONENTS
import { alpha, styled } from "@mui/material/styles";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Autocomplete from "@mui/material/Autocomplete";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import AddIcon from "@mui/icons-material/Add";

// OTHERS
import { v4 as uuidV4 } from "uuid";
import { compressImage } from "../../../utils/compressImage";
import { uploadMenuItemImage } from "../../../utils/menuItemImageStorage";
import { buildMenuItemSavePayload, createMenuItemImageSelection } from "../../../utils/menuItemImageValue";
import FreeAddonItemsDrawer from "./FreeAddonItemsDrawer";
import { normalizeAddonItemIds, normalizeAddonLimit, normalizeAddonOptions } from "../../../utils/menuItemOptions";

const COMMON_ALLERGENS = [
  "حليب / ألبان",
  "مكسرات",
  "فول سوداني",
  "قمح / جلوتين",
  "بيض",
  "صويا",
  "سمك",
  "سمسم",
];

const VisuallyHiddenInput = styled("input")({
  clipPath: "inset(50%)",
  height: 1,
  overflow: "hidden",
  position: "absolute",
  bottom: 0,
  left: 0,
  whiteSpace: "nowrap",
  width: 1,
});

const INITIAL_FORM_STATE = {
  name: "",
  name_en: "",
  price: "",
  category_id: "",
  description: "",
  description_en: "",
  image: "",
  allergens: [],
  recommendation_item_ids: [],
  ingredient_ids: [],
  addon_options: [],
  free_addon_item_ids: [],
  max_addons: 0,
  available: true,
};

function AddItemDrawer({ open, onClose, itemToEdit = null }) {
  const { addNewItem, updateItem, categoriesList = [], items = [], ingredients = [], addonComplements = [] } = useMenu();
  const { language, t } = useLanguage();
  const { tenantId } = useTenant();
  const { selectedBranchId } = useBranch();
  const { storeInfo } = useStore();
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [freeAddonDrawerOpen, setFreeAddonDrawerOpen] = useState(false);
  const [imageProcessing, setImageProcessing] = useState(false);
  const [imageUploadStatus, setImageUploadStatus] = useState("idle");
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const imageUploadRef = useRef(null);
  const editSessionRef = useRef(0);
  const saveOperationRef = useRef(null);
  const itemIdRef = useRef(null);

  useEffect(() => {
    if (!open) setFreeAddonDrawerOpen(false);
  }, [open]);

  useEffect(() => {
    itemIdRef.current = itemToEdit?.id || uuidV4();
    editSessionRef.current += 1;
    saveOperationRef.current = null;
    imageUploadRef.current = null;
    setSaving(false);
    setImageProcessing(false);
    setImageUploadStatus("idle");
    setSubmitError("");
    if (itemToEdit) {
      setFormData({
        name: itemToEdit.name || "",
        name_en: itemToEdit.name_en || "",
        price: itemToEdit.price ?? "",
        category_id: itemToEdit.category_id || "",
        description: itemToEdit.description || "",
        description_en: itemToEdit.description_en || "",
        image: itemToEdit.image || "",
        allergens: itemToEdit.allergens || [],
        recommendation_item_ids: itemToEdit.recommendation_item_ids || [],
        ingredient_ids: itemToEdit.ingredient_ids || [],
        addon_options: normalizeAddonOptions(itemToEdit.addon_options),
        free_addon_item_ids: normalizeAddonItemIds(itemToEdit.free_addon_item_ids),
        max_addons: normalizeAddonLimit(itemToEdit.max_addons, normalizeAddonOptions(itemToEdit.addon_options).length + normalizeAddonItemIds(itemToEdit.free_addon_item_ids).length),
        available: itemToEdit.available ?? true,
      });
    } else {
      setFormData(INITIAL_FORM_STATE);
    }
  }, [itemToEdit, open]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const updateAddonOptions = (values) => {
    const addonOptions = normalizeAddonOptions(values);
    setFormData((prev) => {
      const currentCount = prev.addon_options.length + prev.free_addon_item_ids.length;
      const nextCount = addonOptions.length + prev.free_addon_item_ids.length;
      const currentLimit = normalizeAddonLimit(prev.max_addons, currentCount);
      return {
        ...prev,
        addon_options: addonOptions,
        max_addons: currentCount === 0 && nextCount > 0 ? 1 : Math.min(currentLimit, nextCount),
      };
    });
  };

  const updateFreeAddonItems = (ids) => {
    const freeAddonItemIds = normalizeAddonItemIds(ids).filter((id) => id !== itemToEdit?.id);
    setFormData((prev) => {
      const currentCount = prev.addon_options.length + prev.free_addon_item_ids.length;
      const nextCount = prev.addon_options.length + freeAddonItemIds.length;
      const currentLimit = normalizeAddonLimit(prev.max_addons, currentCount);
      return {
        ...prev,
        free_addon_item_ids: freeAddonItemIds,
        max_addons: currentCount === 0 && nextCount > 0 ? 1 : Math.min(currentLimit, nextCount),
      };
    });
  };

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || saveOperationRef.current) return;
    setSubmitError("");
    setImageProcessing(true);
    setImageUploadStatus("idle");
    const selection = createMenuItemImageSelection(file, {
      prepareImage: (pickedFile) => compressImage(pickedFile, { maxWidth: 768, maxHeight: 768, quality: 0.68, maxBytes: 140 * 1024 }),
      uploadImage: (image) => uploadMenuItemImage(image, {
        tenantId,
        branchId: itemToEdit?.branch_id || selectedBranchId,
        itemId: itemIdRef.current || itemToEdit?.id || uuidV4(),
      }),
      isCurrent: () => imageUploadRef.current === selection,
      onPrepared: (image) => {
        setFormData((prev) => ({ ...prev, image }));
        setImageProcessing(false);
        setImageUploadStatus("uploading");
      },
    });
    // Assign immediately, before compression/upload completes or Save runs.
    imageUploadRef.current = selection;
    const result = await selection.promise;
    if (imageUploadRef.current === selection) {
      setImageProcessing(false);
      setImageUploadStatus(result.error ? "error" : "uploaded");
      if (result.error) {
        setSubmitError(result.error?.message || (language === "ar" ? "تعذر رفع الصورة؛ أعد المحاولة عند الحفظ." : "Could not upload the image; retry when saving."));
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || formData.price === "" || formData.price == null) return;
    if (saveOperationRef.current) return;
    const operation = {};
    const session = editSessionRef.current;
    const selection = imageUploadRef.current;
    saveOperationRef.current = operation;
    setSubmitError("");
    setSaving(true);

    const itemId = itemIdRef.current || itemToEdit?.id || uuidV4();
    itemIdRef.current = itemId;
    try {
      const payload = await buildMenuItemSavePayload({ itemToEdit, selection, fields: {
        id: itemId,
        name: formData.name,
        name_en: formData.name_en,
        price: parseFloat(formData.price),
        category_id: formData.category_id || (categoriesList[0]?.id ?? "all"),
        description: formData.description,
        description_en: formData.description_en,
        image: formData.image,
        allergens: formData.allergens,
        recommendation_item_ids: formData.recommendation_item_ids,
        ingredient_ids: formData.ingredient_ids,
        addon_options: normalizeAddonOptions(formData.addon_options),
        free_addon_item_ids: normalizeAddonItemIds(formData.free_addon_item_ids).filter((id) => id !== itemToEdit?.id),
        max_addons: normalizeAddonLimit(
          formData.max_addons,
          normalizeAddonOptions(formData.addon_options).length + normalizeAddonItemIds(formData.free_addon_item_ids).filter((id) => id !== itemToEdit?.id).length,
        ),
        available: formData.available,
      } });
      if (session !== editSessionRef.current || selection !== imageUploadRef.current) return;

      const result = itemToEdit
        ? await updateItem(payload)
        : await addNewItem(payload);
      if (session !== editSessionRef.current) return;
      if (result?.error) {
        setSubmitError(result.error.message || "تعذر حفظ الصنف");
        return;
      }
      onClose();
    } catch (error) {
      console.error("تعذر حفظ صورة أو بيانات الصنف:", error?.message || error);
      if (session === editSessionRef.current) {
        setSubmitError(error?.message || (language === "ar" ? "تعذر رفع الصورة إلى التخزين" : "Could not upload the image"));
      }
    } finally {
      if (saveOperationRef.current === operation) {
        saveOperationRef.current = null;
        setSaving(false);
      }
    }
  };

  const addonChoiceCount = formData.addon_options.length + formData.free_addon_item_ids.length;
  const addonLimitOptions = Math.min(addonChoiceCount, 20);

  return (
    <>
    <SwipeableDrawer
      anchor={language === "ar" ? "right" : "left"}
      open={open}
      onClose={onClose}
      onOpen={() => {}}
      sx={{
        "& .MuiDrawer-paper": {
          width: { xs: "100%", sm: 400 },
          p: 3,
          boxSizing: "border-box",
        },
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 3,
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 700 }}>
          {itemToEdit ? t("menuEditItem") : t("menuAddItem")}
        </Typography>
        <IconButton onClick={onClose} aria-label={t("menuCloseDrawer")}>
          <CloseIcon />
        </IconButton>
      </Box>

      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: "flex", flexDirection: "column", gap: 2 }}
      >
        {submitError && <Alert severity="error">{submitError}</Alert>}
        <TextField
          label={t("menuItemName")}
          name="name"
          value={formData.name}
          onChange={handleChange}
          size="small"
          fullWidth
          required
        />

        <TextField
          label={language === "ar" ? "اسم الصنف بالإنجليزية (اختياري)" : "English item name (optional)"}
          name="name_en"
          value={formData.name_en}
          onChange={handleChange}
          size="small"
          fullWidth
          inputProps={{ dir: "ltr" }}
          helperText={language === "ar" ? "يظهر للعميل عند اختيار اللغة الإنجليزية، ويعود للعربية إذا تُرك فارغًا." : "Shown to guests in English; Arabic is used automatically when this is blank."}
        />

        <TextField
          label={`${language === "ar" ? "السعر" : "Price"}${storeInfo?.currency ? ` (${storeInfo.currency})` : ""}`}
          name="price"
          type="number"

          value={formData.price}
          onChange={handleChange}
          size="small"
          fullWidth
          required
          helperText={language === "ar" ? "يمكن إدخال السعر بالكسور حتى منزلتين عشريتين، مثل 12.50." : "Enter fractional prices to two decimal places, for example 12.50."}
         slotProps={{ htmlInput: { min: 0, step: "0.01" } }}/>

        <TextField
          select
          label={t("menuCategory")}
          name="category_id"
          value={formData.category_id}
          onChange={handleChange}
          size="small"
          fullWidth
          required
        >
          {categoriesList.map((cat) => (
            <MenuItem key={cat.id} value={cat.id}>
              {cat.name}
            </MenuItem>
          ))}
        </TextField>

        <Autocomplete
          multiple
          options={ingredients}
          getOptionLabel={(option) => option?.name || ""}
          isOptionEqualToValue={(option, value) => String(option.id) === String(value.id)}
          value={ingredients.filter((ingredient) => formData.ingredient_ids.includes(ingredient.id))}
          onChange={(_, selectedIngredients) => {
            setFormData((prev) => ({ ...prev, ingredient_ids: selectedIngredients.map((ingredient) => ingredient.id) }));
          }}
          renderTags={(value, getTagProps) => value.map((option, index) => {
            const { key, ...tagProps } = getTagProps({ index });
            return <Chip key={key} label={option.name} size="small" color="primary" variant="outlined" {...tagProps} />;
          })}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              label={language === "ar" ? "المكونات المستهلكة" : "Ingredients used"}
              placeholder={language === "ar" ? "اختر المواد المستخدمة في الصنف" : "Select ingredients used in this item"}
              helperText={language === "ar"
                ? (ingredients.length ? "عند تسجيل نفاد أي مادة مختارة، يتوقف الصنف تلقائيًا عن الطلب والبيع." : "أضف المواد أولًا من تبويب إدارة المخزون، ثم اربطها بهذا الصنف.")
                : (ingredients.length ? "Marking any selected ingredient out of stock automatically stops this item from being ordered or sold." : "Add ingredients from the Inventory tab first, then link them to this item.")}
            />
          )}
          fullWidth
        />

        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          <Button
            component="label"
            variant={formData.image ? "outlined" : "contained"}
            color={formData.image ? "success" : "primary"}
            startIcon={<CloudUploadIcon />}
            fullWidth
          >
            {imageProcessing
              ? (language === "ar" ? "جارٍ تجهيز الصورة…" : "Preparing image…")
              : imageUploadStatus === "uploading"
                ? (language === "ar" ? "جارٍ رفع الصورة بالخلفية…" : "Uploading image in background…")
              : formData.image ? t("menuChangeImage") : t("menuChooseImage")}
            <VisuallyHiddenInput
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              disabled={imageProcessing || saving}
            />
          </Button>

          {imageUploadStatus === "uploading" && (
            <Typography variant="caption" color="text.secondary">
              {language === "ar" ? "يتم رفع الصورة الآن؛ يمكنك متابعة تعبئة بيانات الصنف." : "Uploading now; you can continue filling in the item details."}
            </Typography>
          )}

          {formData.image && (
            <Box
              component="img"
              src={formData.image}
              alt={t("menuImagePreview")}
              sx={{
                width: "100%",
                height: 120,
                objectFit: "cover",
                borderRadius: 1.5,
                mt: 0.5,
              }}
            />
          )}
        </Box>

        <Autocomplete
          multiple
          options={items.filter((item) => item.id !== itemToEdit?.id && (item.isAvailableForSale !== false || formData.recommendation_item_ids.includes(item.id)))}
          getOptionLabel={(option) => option?.name || ""}
          value={items.filter((item) => formData.recommendation_item_ids.includes(item.id))}
          onChange={(_, newValue) => {
            setFormData((prev) => ({
              ...prev,
              recommendation_item_ids: newValue.map((item) => item.id),
            }));
          }}
          renderTags={(value, getTagProps) =>
            value.map((option, index) => {
              const { key, ...tagProps } = getTagProps({ index });
              return (
                <Chip
                  key={key}
                  label={option.name}
                  size="small"
                  color="primary"
                  variant="outlined"
                  {...tagProps}
                />
              );
            })
          }
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              label={t("menuRecommendations")}
              placeholder={t("menuRecommendationsPlaceholder")}
              helperText={t("menuRecommendationsHint")}
            />
          )}
          fullWidth
        />

        <Box sx={{ p: 1.5, borderRadius: 2.5, border: "1px solid", borderColor: "divider", bgcolor: (theme) => alpha(theme.palette.primary.main, .055), display: "flex", flexDirection: "column", gap: 1.25 }}>
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 900 }}>
              {language === "ar" ? "مكملات الصنف ضمن السعر" : "Item complements included in price"}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {language === "ar" ? "حدد المكملات المتاحة لهذا الصنف والحد الأقصى لاختيارات العميل." : "Choose this item’s complements and the customer’s maximum selections."}
            </Typography>
          </Box>

          <Autocomplete
            multiple
            freeSolo
            options={addonComplements.map((complement) => complement.name)}
            value={formData.addon_options}
            onChange={(_, newValue) => updateAddonOptions(newValue)}
            renderTags={(value, getTagProps) => value.map((option, index) => {
              const { key, ...tagProps } = getTagProps({ index });
              return <Chip key={key} label={option} size="small" color="primary" variant="outlined" {...tagProps} />;
            })}
            renderInput={(params) => (
              <TextField
                {...params}
                size="small"
                label={language === "ar" ? "مكملات باسم" : "Named complements"}
                placeholder={language === "ar" ? "اكتب اسم المكمل واضغط Enter" : "Type a complement and press Enter"}
                helperText={language === "ar" ? "اختر مكملًا محفوظًا أو اكتب اسمًا جديدًا؛ سيظهر ضمن هذا الصنف فقط." : "Choose a saved complement or type a new name; it appears on this item only."}
              />
            )}
            fullWidth
          />

          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => setFreeAddonDrawerOpen(true)}
            sx={{ alignSelf: "flex-start", borderRadius: 2, fontWeight: 800, textAlign: "start", width: "100%" }}
          >
            {language === "ar"
              ? `اختيار مكملات من أصناف المنيو (${formData.free_addon_item_ids.length})`
              : `Choose menu item complements (${formData.free_addon_item_ids.length})`}
          </Button>

          <TextField
            select
            size="small"
            fullWidth
            disabled={addonChoiceCount === 0}
            label={language === "ar" ? "الحد الأقصى للمكملات لكل وحدة" : "Maximum complements per item"}
            value={String(normalizeAddonLimit(formData.max_addons, addonChoiceCount))}
            onChange={(event) => setFormData((previous) => ({ ...previous, max_addons: event.target.value }))}
            helperText={language === "ar" ? "يُطبّق الحد على اختيارات العميل لكل وحدة من هذا الصنف." : "This limit applies to customer selections for each unit of this item."}
          >
            {Array.from({ length: addonLimitOptions + 1 }, (_, limit) => (
              <MenuItem key={limit} value={String(limit)}>
                {language === "ar" ? `${limit} إضافات` : `${limit} add-ons`}
              </MenuItem>
            ))}
          </TextField>
        </Box>

        <Autocomplete
          multiple
          options={COMMON_ALLERGENS}
          value={formData.allergens}
          onChange={(_, newValue) => {
            setFormData((prev) => ({ ...prev, allergens: newValue }));
          }}
          renderTags={(value, getTagProps) =>
            value.map((option, index) => {
              const { key, ...tagProps } = getTagProps({ index });
              return (
                <Chip key={key} label={option} size="small" {...tagProps} />
              );
            })
          }
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              label={t("menuAllergens")}
              placeholder={t("menuAllergensPlaceholder")}
            />
          )}
          fullWidth
        />

        <TextField
          label={t("menuDescription")}
          name="description"
          value={formData.description}
          onChange={handleChange}
          multiline
          rows={3}
          size="small"
          fullWidth
        />

        <TextField
          label={language === "ar" ? "الوصف بالإنجليزية (اختياري)" : "English description (optional)"}
          name="description_en"
          value={formData.description_en}
          onChange={handleChange}
          multiline
          rows={3}
          size="small"
          fullWidth
          inputProps={{ dir: "ltr" }}
        />

        <Box sx={{ display: "flex", gap: 1.5, mt: 2 }}>
          <Button
            type="submit"
            variant="contained"
            disabled={saving || imageProcessing}
            fullWidth
            sx={{ bgcolor: "primary.main", fontWeight: 700 }}
          >
{saving ? (language === "ar" ? "جارٍ رفع الصورة وحفظ الصنف…" : "Uploading image and saving…") : (itemToEdit ? t("menuSaveChanges") : t("menuSaveItem"))}
          </Button>
          <Button
            variant="outlined"
            color="inherit"
            fullWidth
            onClick={onClose}
          >{t("menuCancel")}</Button>
        </Box>
      </Box>
    </SwipeableDrawer>
    <FreeAddonItemsDrawer
      open={freeAddonDrawerOpen}
      onClose={() => setFreeAddonDrawerOpen(false)}
      items={items}
      selectedIds={formData.free_addon_item_ids}
      excludeId={itemToEdit?.id}
      language={language}
      onSave={updateFreeAddonItems}
    />
    </>
  );
}

export default AddItemDrawer;
