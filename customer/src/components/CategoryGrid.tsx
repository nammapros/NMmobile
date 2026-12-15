import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HomeIconAssets } from "../assets";
import { isCategoryLive, liveCategorySlugs } from "../utils/liveCategories";
import { SwipeBackContainer } from "./SwipeBackContainer";
import { useApp } from "../state/AppContext";
import { colors, radii, spacing } from "../theme";

interface CategorySubItem {
  slug: string;
  label: string;
  imageKey: string;
}

interface CategoryTileDef {
  key: string;
  label: string;
  imageKey: string;
  categorySlug?: string;
  subs?: CategorySubItem[];
}

const HOME_TILES: CategoryTileDef[] = [
  {
    key: "cleaning",
    label: "Cleaning & Pest Control",
    imageKey: "deep-cleaning",
    subs: [
      { slug: "full-house-cleaning", label: "Full House Cleaning", imageKey: "full-house-cleaning" },
      { slug: "bathroom-cleaning", label: "Bathroom Cleaning", imageKey: "bathroom-cleaning" },
      { slug: "kitchen-cleaning", label: "Kitchen Cleaning", imageKey: "kitchen-cleaning" },
    ],
  },
  {
    key: "handyman",
    label: "Electrical, Plumbing & Carpentry",
    imageKey: "handyman",
    subs: [
      { slug: "electrician", label: "Electrician", imageKey: "electrician" },
      { slug: "plumber", label: "Plumber", imageKey: "plumber" },
      { slug: "carpenter", label: "Carpenter", imageKey: "carpenter" },
    ],
  },
  {
    key: "appliances",
    label: "Home Appliances",
    imageKey: "appliance-services",
    subs: [
      { slug: "ac", label: "AC", imageKey: "ac" },
      { slug: "washing-machine", label: "Washing Machine", imageKey: "washing-machine" },
      { slug: "geyser", label: "Geyser", imageKey: "geyser" },
      { slug: "refrigerator", label: "Refrigerator", imageKey: "refrigerator" },
      { slug: "tv", label: "TV", imageKey: "tv" },
      { slug: "water-purifier", label: "Water Purifier", imageKey: "water-purifier" },
      { slug: "cctv", label: "CCTV", imageKey: "cctv" },
      { slug: "microwave-oven", label: "Microwave", imageKey: "microwave-oven" },
      { slug: "dishwasher", label: "Dishwasher", imageKey: "dishwasher" },
    ],
  },
  {
    key: "water-tank",
    label: "Water Tank Cleaning",
    imageKey: "water-tank-cleaning",
    categorySlug: "water-tank-cleaning",
  },
  {
    key: "mosquito",
    label: "Mosquito Net",
    imageKey: "mosquito-net",
    categorySlug: "mosquito-net",
  },
  {
    key: "sofa",
    label: "Sofa Repair",
    imageKey: "sofa-repair",
    categorySlug: "sofa",
  },
  // AC, Bathroom and Kitchen Cleaning are reached through the Home Appliances
  // and Cleaning & Pest Control popups, keeping Home to a 2 x 3 grid.
];

export function CategoryGrid() {
  const { width: screenWidth } = useWindowDimensions();
  const compact = screenWidth < 360;
  const { activeTab, catalog, setActiveTab, setSelectedCategorySlug, setSearchQuery, homeSheetRequest, openHomeSheet } =
    useApp();
  const [activeSheetTile, setActiveSheetTile] = useState<CategoryTileDef | null>(null);
  const isApplianceSheet = activeSheetTile?.key === "appliances";

  // Another part of Home (e.g. a Spotlight banner) asked for a popup to open.
  useEffect(() => {
    if (!homeSheetRequest) return;
    const tile = HOME_TILES.find((t) => t.key === homeSheetRequest && t.subs);
    if (tile) setActiveSheetTile(tile);
    openHomeSheet(null);
  }, [homeSheetRequest, openHomeSheet]);
  // The sheet is drawn edge-to-edge, so keep its content above the system
  // navigation / gesture bar (otherwise the last row hides behind it).
  const insets = useSafeAreaInsets();
  const sheetBottomPadding = Math.max(insets.bottom, spacing.md) + spacing.md;
  const categories = catalog?.categories ?? [];

  useEffect(() => {
    if (activeTab !== "home") setActiveSheetTile(null);
  }, [activeTab]);

  const navigateToCategory = (slug: string) => {
    setSelectedCategorySlug(slug);
    setSearchQuery("");
    setActiveTab("services");
  };

  const handleTilePress = (tile: CategoryTileDef) => {
    if (tile.subs && tile.subs.length > 0) {
      setActiveSheetTile(tile);
      return;
    }
    if (tile.categorySlug) {
      navigateToCategory(tile.categorySlug);
    }
  };

  const handleSubSelect = (slug: string) => {
    setActiveSheetTile(null);
    navigateToCategory(slug);
  };

  // Render the known choices immediately. Catalog data enriches their images and
  // adds new categories, but a slow request must not leave the sheet empty.
  // Choices whose category is switched off in admin (no live services) are left out.
  const live = liveCategorySlugs(catalog);
  const subcategories = (activeSheetTile?.subs ?? []).filter((sub) => isCategoryLive(live, sub.slug));
  if (activeSheetTile?.key === "cleaning") {
    for (const category of categories.filter((item) => item.is_active !== false && item.slug.includes("pest"))) {
      subcategories.push({ slug: category.slug, label: category.name, imageKey: "deep-cleaning" });
    }
  }

  return (
    <View style={styles.container}>
      {/* Bundled icons appear immediately while backend data loads. */}
      <View style={styles.grid}>
        {HOME_TILES.filter((tile) =>
          tile.subs ? tile.subs.some((sub) => isCategoryLive(live, sub.slug)) : isCategoryLive(live, tile.categorySlug)
        ).map((tile) => {
          const iconSource = HomeIconAssets[tile.imageKey];
          return (
            <Pressable
              key={tile.key}
              onPress={() => handleTilePress(tile)}
              style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
              accessibilityRole="button"
              accessibilityLabel={tile.label}
              accessibilityHint={tile.subs ? "Opens service choices" : "Opens services"}
            >
              <View style={styles.tileImageBox}>
                {iconSource ? (
                  <Image
                    source={iconSource}
                    style={styles.tileImage}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                ) : (
                  <Ionicons name="sparkles" size={28} color={colors.primary} />
                )}
              </View>
              <Text style={[styles.tileLabel, compact && styles.compactLabel]} numberOfLines={3}>
                {tile.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Sub-Service Modal Sheet matching live site SubSheet */}
      {activeTab === "home" && activeSheetTile !== null && <Modal
        visible
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="slide"
        onRequestClose={() => setActiveSheetTile(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setActiveSheetTile(null)}
          />
          <SwipeBackContainer
            onBack={() => setActiveSheetTile(null)}
            style={[
              styles.modalSheet,
              isApplianceSheet && styles.applianceModalSheet,
              { paddingBottom: sheetBottomPadding },
            ]}
          >
            <View style={styles.sheetHandle} />

            {/* Sheet Title */}
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{activeSheetTile?.label}</Text>
              <Pressable
                onPress={() => setActiveSheetTile(null)}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={20} color={colors.ink} />
              </Pressable>
            </View>

            {/* Sub-grid of items */}
            <ScrollView
              contentContainerStyle={[styles.subGridContent, isApplianceSheet && styles.applianceSubGridContent]}
              bounces={false}
              showsVerticalScrollIndicator={false}
            >
              <View style={[styles.subGrid, isApplianceSheet && styles.applianceSubGrid]}>
                {subcategories.map((sub) => {
                  const subIconSource = HomeIconAssets[sub.imageKey];
                  return (
                    <Pressable
                      key={sub.label}
                      onPress={() => handleSubSelect(sub.slug)}
                      style={({ pressed }) => [
                        styles.subTile,
                        isApplianceSheet && styles.applianceSubTile,
                        pressed && styles.subTilePressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={sub.label}
                    >
                      <View style={[styles.subTileImageBox, isApplianceSheet && styles.applianceSubTileImageBox]}>
                        {subIconSource ? (
                          <Image
                            source={subIconSource}
                            style={styles.subTileImage}
                            resizeMode="contain"
                            fadeDuration={0}
                          />
                        ) : (
                          <Ionicons name="sparkles" size={24} color={colors.primary} />
                        )}
                      </View>
                      <Text style={[styles.subTileLabel, compact && styles.compactLabel, isApplianceSheet && styles.applianceSubTileLabel]} numberOfLines={3}>
                        {sub.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </SwipeBackContainer>
        </View>
      </Modal>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: spacing.sm,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.xl,
    paddingVertical: spacing.xs,
  },
  tile: {
    width: "31.5%",
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingHorizontal: 2,
    borderWidth: 0,
  },
  tilePressed: {
    opacity: 0.65,
    transform: [{ scale: 0.95 }],
  },
  // Icons sit directly on the page: no box, border or background.
  tileImageBox: {
    width: "62%",
    maxWidth: 76,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  tileImage: {
    width: "100%",
    height: "100%",
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
    textAlign: "center",
    lineHeight: 16,
    minHeight: 48,
  },
  compactLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(28, 25, 23, 0.48)",
  },
  modalBackdrop: {
    flex: 1,
  },
  modalSheet: {
    // Size to content, capped by maxHeight; the list scrolls if it still doesn't fit.
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    maxHeight: "78%",
  },
  // Taller sheet with roomier spacing: 9 appliances in a 3 x 3 grid.
  applianceModalSheet: {
    paddingHorizontal: spacing.lg,
    minHeight: "58%",
    maxHeight: "90%",
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: "center",
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3EFEC",
    alignItems: "center",
    justifyContent: "center",
  },
  subGridContent: {
    paddingVertical: spacing.sm,
  },
  applianceSubGridContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  // Left-aligned so a partly filled last row doesn't spread to the edges.
  subGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    rowGap: spacing.md,
    marginHorizontal: -4,
  },
  applianceSubGrid: {
    rowGap: spacing.xxl,
  },
  subTile: {
    width: "33.333%",
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  applianceSubTile: {
    width: "33.333%",
    paddingHorizontal: spacing.sm,
  },
  subTilePressed: {
    opacity: 0.65,
    transform: [{ scale: 0.95 }],
  },
  // Popup choice icons match the Home grid: icon only, no box or border.
  subTileImageBox: {
    width: "62%",
    maxWidth: 68,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  applianceSubTileImageBox: {
    width: "58%",
    maxWidth: 62,
    marginBottom: spacing.sm,
  },
  subTileImage: {
    width: "100%",
    height: "100%",
  },
  subTileLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
    textAlign: "center",
    lineHeight: 16,
  },
  applianceSubTileLabel: {
    fontSize: 12,
    lineHeight: 15,
  },
});
