import type { ImageSourcePropType } from "react-native";
import type { ServiceCategory } from "./types";

export const BrandAssets = {
  wordmark: require("../assets/images/brand/nammapros-wordmark-v2.png"),
  wordmarkDark: require("../assets/images/brand/nammapros-wordmark-dark-v2.png"),
  heroTechnicians: require("../assets/images/brand/hero-technicians-pair.webp"),
  technicianCutout: require("../assets/images/brand/hero-technician-cutout.png"),
  appBanner: require("../assets/images/brand/app-download-banner.webp"),
  trustedExperts: require("../assets/images/brand/home-trusted-experts.webp"),
};

export const HomeIconAssets: Record<string, ImageSourcePropType> = {
  "deep-cleaning": require("../assets/images/thumbnails/service-icons-np/deep_cleaning.png"),
  handyman: require("../assets/images/thumbnails/service-icons-np/electrician_plumber_carpenter.png"),
  "appliance-services": require("../assets/images/thumbnails/service-icons-np/appliances.png"),
  "water-tank-cleaning": require("../assets/images/thumbnails/service-icons-np/tank_cleaning.png"),
  "mosquito-net": require("../assets/images/thumbnails/service-icons-np/mosquito_net.png"),
  "sofa-repair": require("../assets/images/thumbnails/service-icons-np/sofa_cleaning_repair.png"),
  "bathroom-cleaning": require("../assets/images/thumbnails/service-icons-np/bathroom_cleaning.png"),
  "kitchen-cleaning": require("../assets/images/thumbnails/service-icons-np/kitchen_cleaning.png"),
  "full-house-cleaning": require("../assets/images/thumbnails/service-icons-np/full_house_cleaning.png"),
  electrician: require("../assets/images/thumbnails/service-icons-np/electrician.png"),
  plumber: require("../assets/images/thumbnails/service-icons-np/plumber.png"),
  carpenter: require("../assets/images/thumbnails/service-icons-np/carpenter.png"),
  ac: require("../assets/images/home-icons/appliances/ac.png"),
  "washing-machine": require("../assets/images/home-icons/appliances/washing-machine.png"),
  geyser: require("../assets/images/home-icons/appliances/geyser.png"),
  refrigerator: require("../assets/images/home-icons/appliances/refrigerator.png"),
  tv: require("../assets/images/home-icons/appliances/tv.png"),
  "water-purifier": require("../assets/images/home-icons/appliances/water-purifier.png"),
  cctv: require("../assets/images/home-icons/appliances/cctv.png"),
  "microwave-oven": require("../assets/images/home-icons/appliances/microwave-oven.png"),
  dishwasher: require("../assets/images/home-icons/appliances/dishwasher.png"),
};

export const SpotlightAssets = [
  {
    key: "ac",
    title: "AC service",
    subtitle: "Keep your AC cool and efficient",
    image: require("../assets/images/spotlight/ac-service.webp"),
    categorySlug: "ac",
  },
  {
    key: "handyman",
    title: "Handyman",
    subtitle: "Electrician, plumber and carpenter",
    image: require("../assets/images/spotlight/handyman.webp"),
    categorySlug: "electrician",
  },
  {
    key: "bathroom",
    title: "Bathroom cleaning",
    subtitle: "Bring back your bathroom's shine",
    image: require("../assets/images/spotlight/bathroom-cleaning.webp"),
    categorySlug: "bathroom-cleaning",
  },
  {
    key: "washing-machine",
    title: "Washing machine",
    subtitle: "Quick repair & service at home",
    image: require("../assets/images/spotlight/washing-machine.webp"),
    categorySlug: "washing-machine",
  },
  {
    key: "sofa",
    title: "Sofa cleaning",
    subtitle: "Deep sanitized stain removal",
    image: require("../assets/images/spotlight/sofa-cleaning.webp"),
    categorySlug: "sofa",
  },
  {
    key: "kitchen",
    title: "Kitchen cleaning",
    subtitle: "Deep degreasing & surface sanitize",
    image: require("../assets/images/spotlight/kitchen-cleaning.webp"),
    categorySlug: "kitchen-cleaning",
  },
];

export const ServiceBannerAssets: Record<string, ImageSourcePropType> = {
  ac: require("../assets/images/banners/optimized/ac-service.webp"),
  "air-conditioning": require("../assets/images/banners/optimized/ac-service.webp"),
  "washing-machine": require("../assets/images/banners/optimized/washing-machine.webp"),
  refrigerator: require("../assets/images/banners/optimized/refrigerator.webp"),
  tv: require("../assets/images/banners/optimized/tv-repair.webp"),
  geyser: require("../assets/images/banners/optimized/geyser.webp"),
  "water-purifier": require("../assets/images/banners/optimized/water-purifier.webp"),
  "water-tank-cleaning": require("../assets/images/banners/optimized/water-tank-cleaning.webp"),
  "mosquito-net": require("../assets/images/banners/optimized/mosquito-net.webp"),
  sofa: require("../assets/images/banners/optimized/sofa-repair.webp"),
  "sofa-repair": require("../assets/images/banners/optimized/sofa-repair.webp"),
  cctv: require("../assets/images/banners/optimized/cctv.webp"),
  microwave: require("../assets/images/banners/optimized/microwave.webp"),
  dishwasher: require("../assets/images/banners/optimized/dishwasher.webp"),
  stove: require("../assets/images/banners/optimized/stove.webp"),
  appliances: require("../assets/images/banners/optimized/washing-machine.webp"),
  "appliance-services": require("../assets/images/banners/optimized/washing-machine.webp"),
  cleaning: require("../assets/images/banners/optimized/full-house-cleaning.webp"),
  "deep-cleaning": require("../assets/images/banners/optimized/full-house-cleaning.webp"),
  "full-house-cleaning": require("../assets/images/banners/optimized/full-house-cleaning.webp"),
  "bathroom-cleaning": require("../assets/images/banners/optimized/bathroom-cleaning.webp"),
  "kitchen-cleaning": require("../assets/images/banners/optimized/kitchen-cleaning.webp"),
  electrician: require("../assets/images/banners/optimized/electrician.webp"),
  plumber: require("../assets/images/banners/optimized/plumber.webp"),
  carpenter: require("../assets/images/banners/optimized/carpenter.webp"),
};

export const CategoryCardAssets: Record<string, ImageSourcePropType> = {
  ac: require("../assets/images/banners/optimized/ac-service.webp"),
  appliances: require("../assets/images/banners/optimized/washing-machine.webp"),
  cleaning: require("../assets/images/spotlight/bathroom-cleaning.webp"),
  electrician: require("../assets/images/spotlight/handyman.webp"),
  plumber: require("../assets/images/spotlight/handyman.webp"),
  carpenter: require("../assets/images/spotlight/handyman.webp"),
  "water-tank-cleaning": require("../assets/images/banners/optimized/water-tank-cleaning.webp"),
  sofa: require("../assets/images/banners/optimized/sofa-repair.webp"),
  "mosquito-net": require("../assets/images/banners/optimized/mosquito-net.webp"),
};

// ============================================================================
// STATIC SERVICE ASSETS: Pre-bundled local images for instant 0ms rendering
// Only unbranded artwork: earlier service photos showed another company's
// uniform and logo and must not be shipped.
// ============================================================================
export const StaticServiceAssets: Record<string, ImageSourcePropType> = {
  // AC Specific Services
  "ac-foam-jet": require("../assets/images/services/ac-foam-jet.png"),
  "ac-chemical-wash": require("../assets/images/service-icons/ac.png"),
  "ac-gas-refill": require("../assets/images/services/ac-gas-refill.png"),
  "ac-inspection": require("../assets/images/service-icons/ac.png"),
  "ac-installation": require("../assets/images/service-icons/ac.png"),
  "ac-uninstallation": require("../assets/images/service-icons/ac.png"),
  "ac-service": require("../assets/images/service-icons/ac.png"),
  "foam-jet": require("../assets/images/services/ac-foam-jet.png"),
  "chemical-wash": require("../assets/images/service-icons/ac.png"),
  "gas-refill": require("../assets/images/services/ac-gas-refill.png"),
  "split-ac": require("../assets/images/service-icons/ac.png"),
  "window-ac": require("../assets/images/service-icons/ac.png"),
  ac: require("../assets/images/service-icons/ac.png"),

  // Appliances
  "washing-machine": require("../assets/images/service-icons/washing-machine.png"),
  refrigerator: require("../assets/images/service-icons/refrigerator.png"),
  fridge: require("../assets/images/service-icons/refrigerator.png"),
  geyser: require("../assets/images/service-icons/geyser.png"),
  "water-purifier": require("../assets/images/service-icons/water-purifier.png"),
  ro: require("../assets/images/service-icons/water-purifier.png"),
  tv: require("../assets/images/service-icons/tv.png"),
  microwave: require("../assets/images/service-icons/microwave.png"),
  dishwasher: require("../assets/images/service-icons/dishwasher.png"),
  chimney: require("../assets/images/service-icons/chimney.jpg"),
  cctv: require("../assets/images/service-icons/cctv.png"),

  // Cleaning & Home Maintenance
  "water-tank": require("../assets/images/service-icons/water-tank.png"),
  tank: require("../assets/images/service-icons/water-tank.png"),
  "water-tank-cleaning": require("../assets/images/service-icons/water-tank.png"),
  sofa: require("../assets/images/service-icons/sofa-repair.png"),
  "sofa-repair": require("../assets/images/service-icons/sofa-repair.png"),
  mosquito: require("../assets/images/service-icons/mosquito-net.png"),
  "mosquito-net": require("../assets/images/service-icons/mosquito-net.png"),
  bathroom: require("../assets/images/service-icons-np/bathroom_cleaning.png"),
  kitchen: require("../assets/images/service-icons-np/kitchen_cleaning.png"),
  "deep-cleaning": require("../assets/images/service-icons-np/deep_cleaning.png"),
  "full-house": require("../assets/images/service-icons-np/full_house_cleaning.png"),
  cleaning: require("../assets/images/service-icons-np/deep_cleaning.png"),

  // Handyman
  electrician: require("../assets/images/service-icons-np/electrician.png"),
  plumber: require("../assets/images/service-icons-np/plumber.png"),
  carpenter: require("../assets/images/service-icons-np/carpenter.png"),
};

const imageSourceCache = new Map<string, ImageSourcePropType>();
const categoryImageSourceCache = new Map<string, ImageSourcePropType>();

function backendImageUrl(value?: string | null): string | null {
  const image = value?.trim();
  if (!image) return null;
  if (/^https?:\/\//i.test(image)) return image;
  if (image.startsWith("/")) return `https://nammapros.com${image}`;
  return null;
}

export function getCategoryImage(
  category: ServiceCategory | undefined,
  variant: "icon" | "banner",
  fallback: ImageSourcePropType
): ImageSourcePropType {
  const url = variant === "icon"
    ? backendImageUrl(category?.icon_url)
    : backendImageUrl(category?.banner_image) || backendImageUrl(category?.image_url);
  if (!url) return fallback;
  const cached = categoryImageSourceCache.get(url);
  if (cached) return cached;
  const source = { uri: url };
  categoryImageSourceCache.set(url, source);
  return source;
}

export function getServiceImage(
  service?: {
    id?: string;
    slug?: string;
    category?: string;
    name?: string;
    main_image?: string | null;
    cover_image?: string | null;
    list_image?: string | null;
    landing_thumbnail?: string | null;
    banner_image?: string | null;
    image_url?: string | null;
    popup_cover_image?: string | null;
    popup_content_image?: string | null;
  },
  variant: "list" | "popup" = "list"
): ImageSourcePropType {
  if (!service) return ServiceBannerAssets.ac;

  const backendImage = variant === "popup"
    ? service.popup_cover_image || service.banner_image || service.cover_image || service.main_image || service.popup_content_image || service.list_image || service.landing_thumbnail || service.image_url
    : service.list_image || service.landing_thumbnail || service.main_image || service.cover_image || service.banner_image || service.popup_cover_image || service.image_url;

  const rawKey =
    service.id ||
    service.slug ||
    service.popup_cover_image ||
    service.list_image ||
    service.main_image ||
    service.name ||
    "default";
  const cacheKey = `${variant}:${rawKey}:${backendImage || ""}`;

  const cached = imageSourceCache.get(cacheKey);
  if (cached) return cached;

  const resolve = (): ImageSourcePropType => {
    // Prefer the backend's image for this placement; use bundled art when absent.
    const remoteUrl = backendImageUrl(backendImage);
    if (remoteUrl) return { uri: remoteUrl };

    const slug = (service.slug || "").toLowerCase().trim();
    const name = (service.name || "").toLowerCase().trim();
    const cat = (service.category || "").toLowerCase().trim();
    const key = `${slug} ${name} ${cat}`;

    // Exact slug match
    if (slug && StaticServiceAssets[slug]) {
      return StaticServiceAssets[slug];
    }

    // Specific service keywords
    if (key.includes("foam jet") || key.includes("foam-jet")) return StaticServiceAssets["ac-foam-jet"];
    if (key.includes("chemical wash") || key.includes("chemical-wash")) return StaticServiceAssets["ac-chemical-wash"];
    if (key.includes("gas refill") || key.includes("gas-refill")) return StaticServiceAssets["ac-gas-refill"];
    if (key.includes("uninstallation") || key.includes("uninstall")) return StaticServiceAssets["ac-uninstallation"];
    if (key.includes("installation") || key.includes("install") || key.includes("mount")) return StaticServiceAssets["ac-installation"];
    if (key.includes("inspection") || key.includes("diagnos") || key.includes("checkup")) return StaticServiceAssets["ac-inspection"];
    if (key.includes("tank") || key.includes("water tank")) return StaticServiceAssets["water-tank"];
    if (key.includes("sofa")) return StaticServiceAssets["sofa-repair"];
    if (key.includes("mosquito")) return StaticServiceAssets["mosquito-net"];
    if (key.includes("washing machine") || key.includes("washer")) return StaticServiceAssets["washing-machine"];
    if (key.includes("fridge") || key.includes("refrigerator")) return StaticServiceAssets["refrigerator"];
    if (key.includes("geyser") || key.includes("water heater")) return StaticServiceAssets["geyser"];
    if (key.includes("purifier") || key.includes("ro ")) return StaticServiceAssets["water-purifier"];
    if (key.includes("chimney")) return StaticServiceAssets["chimney"];
    if (key.includes("dishwasher")) return StaticServiceAssets["dishwasher"];
    if (key.includes("microwave") || key.includes("oven")) return StaticServiceAssets["microwave"];
    if (key.includes("cctv") || key.includes("camera")) return StaticServiceAssets["cctv"];
    if (key.includes("tv") || key.includes("television")) return StaticServiceAssets["tv"];
    if (key.includes("bathroom")) return StaticServiceAssets["bathroom"];
    if (key.includes("kitchen")) return StaticServiceAssets["kitchen"];
    if (key.includes("full house") || key.includes("home clean")) return StaticServiceAssets["full-house"];
    if (key.includes("clean") || key.includes("pest")) return StaticServiceAssets["cleaning"];
    if (key.includes("electrician") || key.includes("switch") || key.includes("wiring") || key.includes("mcb")) return StaticServiceAssets["electrician"];
    if (key.includes("plumber") || key.includes("tap") || key.includes("pipe") || key.includes("drain")) return StaticServiceAssets["plumber"];
    if (key.includes("carpenter") || key.includes("wood") || key.includes("furniture") || key.includes("drill")) return StaticServiceAssets["carpenter"];
    if (key.includes("ac ") || key.includes("air condition") || slug.startsWith("ac")) return StaticServiceAssets["ac-service"];

    return ServiceBannerAssets.ac;
  };

  const result = resolve();
  imageSourceCache.set(cacheKey, result);
  return result;
}

export function getServiceListImage(service?: any): ImageSourcePropType {
  return getServiceImage(service, "list");
}

export function getServicePopupImage(service?: any): ImageSourcePropType {
  return getServiceImage(service, "popup");
}

export function getBundledServiceImage(service?: any): ImageSourcePropType {
  return getServiceImage({
    slug: service?.slug,
    name: service?.name,
    category: service?.category,
  }, "list");
}
