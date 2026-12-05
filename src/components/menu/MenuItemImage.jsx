import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import { useLanguage } from "../../context/LanguageContext";
import { isMenuImageLoaded, markMenuImageLoaded } from "../../utils/menuImageCache";

function MenuItemImage({ src, alt, imageLoading = false, imageError = false, loadImage, priority = false, width = "100%", height = 140, borderRadius = 0 }) {
  const { language } = useLanguage();
  const isEnglish = language === "en";
  const containerRef = useRef(null);
  const imageRef = useRef(null);
  const loaderRef = useRef(loadImage);
  loaderRef.current = loadImage;
  const imageSrc = src || "/logo-icon.webp";
  const [loadedSrc, setLoadedSrc] = useState(() => isMenuImageLoaded(imageSrc) ? imageSrc : null);
  const [failedSrc, setFailedSrc] = useState(null);

  useEffect(() => {
    if (imageRef.current?.complete && imageRef.current.naturalWidth > 0) {
      markMenuImageLoaded(imageSrc);
      setLoadedSrc(imageSrc);
    }
  }, [imageSrc]);

  const canLoad = Boolean(loadImage);
  useEffect(() => {
    if (!imageLoading || !canLoad) return undefined;
    if (priority || typeof IntersectionObserver === "undefined") {
      void loaderRef.current?.();
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        void loaderRef.current?.();
      }
    }, { rootMargin: "280px 0px" });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [imageLoading, canLoad, priority]);

  const loaded = loadedSrc === imageSrc || isMenuImageLoaded(imageSrc);
  const showError = (!src && imageError) || failedSrc === imageSrc;
  const showLoading = !showError && ((imageLoading && !src) || !loaded);
  const shouldRenderImage = Boolean(src) || (!imageLoading && !imageError);

  return (
    <Box
      ref={containerRef}
      sx={{
        width,
        height,
        borderRadius,
        overflow: "hidden",
        position: "relative",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        bgcolor: "action.hover",
      }}
      role="img"
      aria-label={alt}
    >
      {shouldRenderImage && !showError && (
        <Box
          component="img"
          ref={imageRef}
          src={imageSrc}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          onLoad={() => { markMenuImageLoaded(imageSrc); setLoadedSrc(imageSrc); setFailedSrc(null); }}
          onError={() => setFailedSrc(imageSrc)}
          sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      )}
      {showLoading && (
        <Box role="status" aria-label={isEnglish ? "Loading image" : "جارٍ تحميل الصورة"} sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", bgcolor: "background.paper" }}>
          <CircularProgress size={24} />
        </Box>
      )}
      {showError && (
        <Typography role="status" variant="caption" sx={{ px: 1, textAlign: "center", color: "text.secondary", fontWeight: 700 }}>
          {isEnglish ? "Image unavailable" : "تعذّر تحميل الصورة"}
        </Typography>
      )}
    </Box>
  );
}

export default MenuItemImage;
