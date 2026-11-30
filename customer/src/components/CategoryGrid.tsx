import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getCategoryImage, HomeIconAssets } from "../assets";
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
      { slug: "chimney", label: "Chimney", imageKey: "appliance-services" },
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
  { key: "ac", label: "AC Service & Repair", imageKey: "ac", categorySlug: "ac" },
  { key: "bathroom", label: "Bathroom Cleaning", imageKey: "bathroom-cleaning", categorySlug: "bathroom-cleaning" },
  { key: "kitchen", label: "Kitchen Cleaning", imageKey: "kitchen-cleaning", categorySlug: "kitchen-cleaning" },
];

export function CategoryGrid() {
  const { catalog, catalogError, loadingCatalog, refreshCatalog, setActiveTab, setSelectedCategorySlug, setSearchQuery } = useApp();
  const [activeSheetTile, setActiveSheetTile] = useState<CategoryTileDef | null>(null);
  const categories = catalog?.categories ?? [];
  const activeCategories = new Map(categories.filter((category) => category.is_active !== false).map((category) => [category.slug, category]));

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

  const subcategories = activeSheetTile?.subs?.filter((sub) => activeCategories.has(sub.slug)) ?? [];
  if (activeSheetTile?.key === "cleaning") {
    for (const category of categories.filter((item) => item.is_active !== false && item.slug.includes("pest"))) {
      subcategories.push({ slug: category.slug, label: category.name, imageKey: "deep-cleaning" });
    }
  }

  return (
    <View style={styles.container}>
      {/* Three columns with backend-backed destinations */}
      <View style={styles.grid}>
        {HOME_TILES.map((tile) => {
          const iconSource = getCategoryImage(
            tile.categorySlug ? activeCategories.get(tile.categorySlug) : undefined,
            "icon",
            HomeIconAssets[tile.imageKey]
          );
          return (
            <Pressable
              key={tile.key}
              onPress={() => handleTilePress(tile)}
              style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
              accessibilityRole="button"
              accessibilityLabel={tile.label}
            >
              <View style={styles.tileImageBox}>
                {iconSource ? (
                  <Image
                    source={iconSource}
                    defaultSource={HomeIconAssets[tile.imageKey]}
                    style={styles.tileImage}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                ) : (
                  <Ionicons name="sparkles" size={28} color={colors.primary} />
                )}
              </View>
              <Text style={styles.tileLabel} numberOfLines={3}>
                {tile.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Sub-Service Modal Sheet matching live site SubSheet */}
      <Modal
        visible={activeSheetTile !== null}
        transparent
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
            style={styles.modalSheet}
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
              contentContainerStyle={styles.subGridContent}
              showsVerticalScrollIndicator={false}
            >
              {loadingCatalog && subcategories.length === 0 && <ActivityIndicator color={colors.primary} />}
              {!loadingCatalog && subcategories.length === 0 && (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>{catalogError || "No services available yet."}</Text>
                  {catalogError && <Pressable onPress={refreshCatalog} accessibilityRole="button"><Text style={styles.retryText}>Try again</Text></Pressable>}
                </View>
              )}
              <View style={styles.subGrid}>
                {subcategories.map((sub) => {
                  const subIconSource = getCategoryImage(activeCategories.get(sub.slug), "icon", HomeIconAssets[sub.imageKey]);
                  return (
                    <Pressable
                      key={sub.label}
                      onPress={() => handleSubSelect(sub.slug)}
                      style={({ pressed }) => [
                        styles.subTile,
                        pressed && styles.subTilePressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={sub.label}
                    >
                      <View style={styles.subTileImageBox}>
                        {subIconSource ? (
                          <Image
                            source={subIconSource}
                            defaultSource={HomeIconAssets[sub.imageKey]}
                            style={styles.subTileImage}
                            resizeMode="contain"
                            fadeDuration={0}
                          />
                        ) : (
                          <Ionicons name="sparkles" size={24} color={colors.primary} />
                        )}
                      </View>
                      <Text style={styles.subTileLabel} numberOfLines={2}>
                        {sub.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </SwipeBackContainer>
        </View>
      </Modal>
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
    rowGap: spacing.lg,
    paddingVertical: spacing.xs,
  },
  tile: {
    width: "31.5%",
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingVertical: spacing.xs,
    paddingHorizontal: 2,
    borderWidth: 0,
  },
  tilePressed: {
    opacity: 0.65,
    transform: [{ scale: 0.95 }],
  },
  tileImageBox: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  tileImage: {
    width: 60,
    height: 60,
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
    textAlign: "center",
    lineHeight: 16,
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
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    maxHeight: "78%",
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
  subGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.md,
  },
  emptyState: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  emptyText: {
    color: colors.muted,
    textAlign: "center",
  },
  retryText: {
    color: colors.primary,
    fontWeight: "700",
  },
  subTile: {
    width: "31.5%",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingVertical: spacing.xs,
  },
  subTilePressed: {
    opacity: 0.65,
    transform: [{ scale: 0.95 }],
  },
  subTileImageBox: {
    width: 60,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
    backgroundColor: "transparent",
  },
  subTileImage: {
    width: 56,
    height: 56,
  },
  subTileLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
    textAlign: "center",
    lineHeight: 16,
  },
});
