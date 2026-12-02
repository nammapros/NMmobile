import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Share,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  CategoryCardAssets,
  HomeIconAssets,
  ServiceBannerAssets,
  getCategoryImage,
  getServiceListImage,
} from "../assets";
import { formatInr, ServiceCard } from "../components/ServiceCard";
import { ServiceImage } from "../components/ServiceImage";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../state/AppContext";
import { colors, radii, spacing } from "../theme";
import type { Service } from "../types";

export type GroupKey = "service" | "repair" | "install";

export interface ServiceGroup {
  key: GroupKey;
  label: string;
  services: Service[];
}

type DetailRow =
  | { kind: "tabs" }
  | { kind: "header"; group: ServiceGroup }
  | { kind: "service"; service: Service; groupKey: GroupKey };

export function groupKeyOf(service: Service): GroupKey {
  const text = `${service.name} ${service.slug}`.toLowerCase();
  if (/(uninstall|install|mount|fitting|setup)/.test(text)) return "install";
  if (/(repair|gas|refill|inspection|check|diagnos|fix|leak)/.test(text)) return "repair";
  return "service";
}

export function groupServices(
  categorySlug: string | null | undefined,
  services: Service[]
): ServiceGroup[] {
  const slug = (categorySlug || "").toLowerCase();
  const isAc = ["ac", "air-conditioning"].includes(slug);
  const labels: Record<GroupKey, string> = {
    service: "Service",
    repair: isAc ? "Repair & gas refill" : "Repair & Fix",
    install: "Installation & uninstallation",
  };
  return (["service", "repair", "install"] as GroupKey[])
    .map((key) => ({
      key,
      label: labels[key],
      services: services.filter((s) => groupKeyOf(s) === key),
    }))
    .filter((g) => g.services.length > 0);
}

function matchesCategory(s: Service, targetSlug: string): boolean {
  const target = targetSlug.toLowerCase().trim();
  const cat = (s.category || "").toLowerCase().trim();
  const slug = (s.slug || "").toLowerCase().trim();
  if (target === "all") return true;

  if (target === "ac" || target === "air-conditioning") {
    return (
      cat === "ac" ||
      cat === "air-conditioning" ||
      slug === "ac" ||
      slug.startsWith("ac-") ||
      slug.includes("-ac-") ||
      slug.endsWith("-ac") ||
      slug.includes("foam-jet") ||
      slug.includes("general-ac")
    );
  }

  if (target === "appliances" || target === "appliance-services") {
    return [
      "washing-machine",
      "refrigerator",
      "tv",
      "geyser",
      "microwave-oven",
      "dishwasher",
      "chimney",
      "water-purifier",
      "cctv",
    ].some((c) => cat === c || slug.startsWith(c));
  }

  if (target === "cleaning" || target === "deep-cleaning") {
    return [
      "full-house-cleaning",
      "kitchen-cleaning",
      "bathroom-cleaning",
      "cleaning",
    ].some((c) => cat === c || slug.startsWith(c));
  }

  return (
    cat === target ||
    cat.replace(/-/g, "") === target.replace(/-/g, "") ||
    slug === target ||
    slug.startsWith(`${target}-`) ||
    slug.includes(`-${target}-`) ||
    slug.endsWith(`-${target}`)
  );
}

interface CategoryMeta {
  slug: string;
  label: string;
  icon: any;
  banner: any;
  subTitle: string;
}

const ALL_CATEGORIES: CategoryMeta[] = [
  {
    slug: "ac",
    label: "AC Service & Repair",
    icon: HomeIconAssets.ac,
    banner: ServiceBannerAssets.ac,
    subTitle: "Cooling, foam jet & repair",
  },
  {
    slug: "appliances",
    label: "Appliance Services",
    icon: HomeIconAssets["appliance-services"],
    banner: ServiceBannerAssets.appliances,
    subTitle: "Washing machine, fridge, geyser",
  },
  {
    slug: "cleaning",
    label: "Deep Cleaning",
    icon: HomeIconAssets["deep-cleaning"],
    banner: ServiceBannerAssets.cleaning,
    subTitle: "Bathroom, kitchen, full home",
  },
  {
    slug: "electrician",
    label: "Electrician",
    icon: HomeIconAssets.electrician,
    banner: ServiceBannerAssets.electrician,
    subTitle: "Wiring, switches, fuse & fan",
  },
  {
    slug: "plumber",
    label: "Plumber",
    icon: HomeIconAssets.plumber,
    banner: ServiceBannerAssets.plumber,
    subTitle: "Pipes, leakage, taps & drains",
  },
  {
    slug: "carpenter",
    label: "Carpenter",
    icon: HomeIconAssets.carpenter,
    banner: ServiceBannerAssets.carpenter,
    subTitle: "Furniture, doors, locks & drilling",
  },
  {
    slug: "water-tank-cleaning",
    label: "Water Tank Cleaning",
    icon: HomeIconAssets["water-tank-cleaning"],
    banner: ServiceBannerAssets["water-tank-cleaning"],
    subTitle: "Sludge removal & UV sanitize",
  },
  {
    slug: "sofa",
    label: "Sofa Repair",
    icon: HomeIconAssets["sofa-repair"],
    banner: ServiceBannerAssets.sofa,
    subTitle: "Upholstery, cushion & polish",
  },
  {
    slug: "mosquito-net",
    label: "Mosquito Net",
    icon: HomeIconAssets["mosquito-net"],
    banner: ServiceBannerAssets["mosquito-net"],
    subTitle: "Windows, doors & balconies",
  },
];

const TRENDING_SEARCHES = [
  { label: "Foam Jet AC", query: "foam jet", icon: "snow-outline" },
  { label: "Water Tank Clean", query: "tank", icon: "water-outline" },
  { label: "Washing Machine", query: "washing machine", icon: "refresh-outline" },
  { label: "Switchboard & MCB", query: "electrician", icon: "flash-outline" },
  { label: "Tap & Pipe Leak", query: "plumber", icon: "construct-outline" },
  { label: "Sofa Deep Clean", query: "sofa", icon: "color-wand-outline" },
  { label: "Mosquito Net Fit", query: "mosquito", icon: "grid-outline" },
  { label: "Full House Clean", query: "cleaning", icon: "sparkles-outline" },
];

export function ServicesScreen() {
  const insets = useSafeAreaInsets();
  const {
    catalog,
    catalogError,
    loadingCatalog,
    refreshCatalog,
    selectedCategorySlug,
    setSelectedCategorySlug,
    searchQuery,
    setSearchQuery,
    setActiveTab,
    setDetailService,
    cartItemCount,
    cartTotalPaise,
    setIsCartOpen,
    activeTab,
    goBack,
  } = useApp();

  const [isSearchActive, setIsSearchActive] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
  const [menuOpen, setMenuOpen] = useState(false);

  const scrollRef = useRef<any>(null);
  const onGroupsVisible = useRef(({ viewableItems }: { viewableItems: { item: DetailRow }[] }) => {
    const row = viewableItems.find(({ item }) => item.kind !== "tabs")?.item;
    if (row?.kind === "header") setActiveGroupKey(row.group.key);
    if (row?.kind === "service") setActiveGroupKey(row.groupKey);
  });
  const [activeGroupKey, setActiveGroupKey] = useState<string>("service");

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(localSearch);
    }, 120);
    return () => clearTimeout(handler);
  }, [localSearch]);

  useEffect(() => {
    setLocalSearch(searchQuery);
    setDebouncedQuery(searchQuery);
  }, [searchQuery]);

  const services = catalog?.services ?? [];

  // Active Category Meta
  const categoryFallback = ALL_CATEGORIES.find(
    (c) => c.slug === selectedCategorySlug
  );
  const backendCategory = catalog?.categories.find((category) => category.slug === selectedCategorySlug);
  const currentCategory = backendCategory
    ? {
        slug: backendCategory.slug,
        label: backendCategory.name,
        icon: getCategoryImage(backendCategory, "icon", categoryFallback?.icon ?? HomeIconAssets["appliance-services"]),
        banner: getCategoryImage(backendCategory, "banner", categoryFallback?.banner ?? ServiceBannerAssets.appliances),
        subTitle: backendCategory.short_description ?? backendCategory.description ?? categoryFallback?.subTitle ?? "",
      }
    : categoryFallback;

  // Filtered Services for the selected category
  const filteredServices = useMemo(() => {
    let list = services.filter((s) => s.is_active !== false);

    if (selectedCategorySlug && selectedCategorySlug !== "all") {
      list = list.filter((s) => matchesCategory(s, selectedCategorySlug));
    }

    const query = debouncedQuery.trim().toLowerCase();
    if (query) {
      list = list.filter(
        (s) =>
          s.name?.toLowerCase().includes(query) ||
          s.summary?.toLowerCase().includes(query) ||
          s.description?.toLowerCase().includes(query) ||
          s.category_name?.toLowerCase().includes(query)
      );
    }

    return list;
  }, [services, selectedCategorySlug, debouncedQuery]);

  const generalCategoryService = useMemo(() => {
    if (!selectedCategorySlug) return undefined;
    const categoryServices = services.filter(
      (service) => service.is_active !== false && matchesCategory(service, selectedCategorySlug)
    );
    return (
      categoryServices.find(
        (service) => groupKeyOf(service) === "service" && /\b(general|basic|standard)\b/i.test(service.name)
      ) ??
      categoryServices.find((service) => groupKeyOf(service) === "service") ??
      categoryServices[0]
    );
  }, [services, selectedCategorySlug]);

  const generalCategoryImage = getServiceListImage(
    generalCategoryService ?? { slug: selectedCategorySlug }
  );

  // Grouped Services (Service, Repair & gas refill, Installation & uninstallation)
  const groups = useMemo(() => {
    return groupServices(selectedCategorySlug, filteredServices);
  }, [selectedCategorySlug, filteredServices]);

  // No separate text-tab row: the "What service do you need?" tiles jump to sections.
  const detailRows = useMemo<DetailRow[]>(() => [
    ...groups.flatMap((group): DetailRow[] => [
      { kind: "header", group },
      ...group.services.map((service): DetailRow => ({ kind: "service", service, groupKey: group.key })),
    ]),
  ], [groups]);

  // Reset the list position on category switch
  useEffect(() => {
    if (groups.length > 0) {
      setActiveGroupKey(groups[0].key);
    }
    scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [selectedCategorySlug]);

  const handleSelectCategory = (catSlug: string) => {
    setSelectedCategorySlug(catSlug);
    setSearchQuery("");
    setLocalSearch("");
  };

  const handleShare = () => {
    const name = selectedCategorySlug && currentCategory ? currentCategory.label : "home services";
    Share.share({
      message: `Book ${name} with NammaPros: https://nammapros.com/services`,
    }).catch(() => undefined);
  };

  const handleBack = () => {
    if (isSearchActive || localSearch.length > 0) {
      setIsSearchActive(false);
      setLocalSearch("");
      setSearchQuery("");
    } else {
      goBack();
    }
  };

  // While searching, the Android back gesture clears the search first.
  const searching = activeTab === "services" && (isSearchActive || localSearch.length > 0);
  useEffect(() => {
    if (!searching) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setIsSearchActive(false);
      setLocalSearch("");
      setSearchQuery("");
      return true;
    });
    return () => sub.remove();
  }, [searching, setSearchQuery]);

  const handleScrollToGroup = (key: GroupKey) => {
    const groupIndex = detailRows.findIndex((row) => row.kind === "header" && row.group.key === key);
    if (groupIndex < 0) return;
    setActiveGroupKey(key);
    scrollRef.current?.scrollToIndex({
      index: groupIndex,
      viewOffset: 0,
      animated: true,
    });
  };

  return (
    <SwipeBackContainer onBack={handleBack} style={styles.container}>
      {/* ========================================================
          SCREEN HEADER
          ======================================================== */}
      <View style={styles.header}>
        <Pressable
          onPress={handleBack}
          style={styles.headerBtn}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {selectedCategorySlug && currentCategory
            ? currentCategory.label
            : "All Services"}
        </Text>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setIsSearchActive((prev) => !prev)}
            style={styles.headerCircleBtn}
            accessibilityRole="button"
            accessibilityLabel="Search"
          >
            <Ionicons name={isSearchActive ? "close" : "search"} size={20} color={colors.ink} />
          </Pressable>
          <Pressable
            onPress={handleShare}
            style={styles.headerCircleBtn}
            accessibilityRole="button"
            accessibilityLabel="Share"
          >
            <Ionicons name="share-social-outline" size={20} color={colors.ink} />
          </Pressable>
        </View>
      </View>

      {/* Expandable Search Input */}
      {Boolean(isSearchActive || localSearch.length > 0) && (
        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={17} color={colors.muted} />
            <TextInput
              placeholder="Search services (e.g. Foam jet, inspection)…"
              placeholderTextColor={colors.subtle}
              value={localSearch}
              onChangeText={setLocalSearch}
              style={styles.searchInput}
              autoFocus
            />
            {Boolean(localSearch.length > 0) && (
              <Pressable
                onPress={() => {
                  setLocalSearch("");
                  setSearchQuery("");
                }}
              >
                <Ionicons name="close-circle" size={17} color={colors.muted} />
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* ========================================================
          MODE A: TRENDING SEARCHES & SUGGESTIONS (when search bar is focused)
          ======================================================== */}
      {Boolean(isSearchActive && !debouncedQuery) ? (
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.suggestionsScrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Trending Searches Section */}
          <View style={styles.suggestionsSection}>
            <View style={styles.suggestionSectionHeader}>
              <Ionicons name="flame" size={18} color={colors.primary} />
              <Text style={styles.suggestionSectionTitle}>Trending Searches</Text>
            </View>
            <View style={styles.trendingChipsWrap}>
              {TRENDING_SEARCHES.map((item, idx) => (
                <Pressable
                  key={idx}
                  onPress={() => {
                    setLocalSearch(item.query);
                    setSearchQuery(item.query);
                  }}
                  style={styles.trendingChip}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                >
                  <Ionicons name={item.icon as any} size={14} color={colors.primary} />
                  <Text style={styles.trendingChipText}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Quick Categories Section */}
          <View style={styles.suggestionsSection}>
            <Text style={styles.suggestionSectionTitle}>Browse Popular Categories</Text>
            <View style={styles.suggestedCategoriesGrid}>
              {ALL_CATEGORIES.slice(0, 6).map((cat) => (
                <Pressable
                  key={cat.slug}
                  onPress={() => {
                    handleSelectCategory(cat.slug);
                    setIsSearchActive(false);
                  }}
                  style={styles.suggestedCategoryItem}
                  accessibilityRole="button"
                  accessibilityLabel={cat.label}
                >
                  <Image
                    source={cat.icon}
                    style={styles.suggestedCategoryImg}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                  <Text style={styles.suggestedCategoryText}>{cat.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      ) : Boolean(debouncedQuery) ? (
        /* ========================================================
           MODE SEARCH RESULTS: Flat matching results with spacing
           ======================================================== */
        <FlatList
          showsVerticalScrollIndicator={false}
          style={styles.content}
          contentContainerStyle={styles.serviceListContent}
          data={filteredServices}
          keyExtractor={(service) => String(service.id)}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          renderItem={({ item }) => <ServiceCard service={item} />}
          ListHeaderComponent={<View style={styles.searchSummaryBar}>
            <Text style={styles.searchSummaryText}>
              Found {filteredServices.length} {filteredServices.length === 1 ? "service" : "services"} for &ldquo;{debouncedQuery}&rdquo;
            </Text>
            <Pressable
              onPress={() => {
                setLocalSearch("");
                setSearchQuery("");
                setIsSearchActive(false);
              }}
            >
              <Text style={styles.searchClearBtnText}>Clear</Text>
            </Pressable>
          </View>}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={40} color={colors.subtle} />
              <Text style={styles.emptyTitle}>
                No services found for &ldquo;{debouncedQuery}&rdquo;
              </Text>
              <Text style={styles.emptySub}>
                Try checking the spelling or browse these popular suggestions:
              </Text>
              <View style={styles.emptySuggestionsWrap}>
                {TRENDING_SEARCHES.slice(0, 4).map((s, idx) => (
                  <Pressable
                    key={idx}
                    onPress={() => {
                      setLocalSearch(s.query);
                      setSearchQuery(s.query);
                    }}
                    style={styles.emptySuggestionChip}
                  >
                    <Text style={styles.emptySuggestionText}>{s.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          }
        />
      ) : !selectedCategorySlug ? (
        /* ========================================================
           MODE B: ALL CATEGORIES GRID
           ======================================================== */
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.categoryGridContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sectionHeading}>Browse by Category</Text>
          <View style={styles.categoryGrid}>
            {ALL_CATEGORIES.map((cat) => (
              <Pressable
                key={cat.slug}
                onPress={() => handleSelectCategory(cat.slug)}
                style={({ pressed }) => [
                  styles.categoryIconTile,
                  pressed && styles.categoryIconTilePressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={cat.label}
              >
                <View style={styles.categoryIconBox}>
                  <Image
                    source={cat.icon}
                    style={styles.categoryIconImg}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                </View>
                <Text style={styles.categoryIconTitle} numberOfLines={2}>
                  {cat.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      ) : (
        /* ========================================================
           MODE C: CATEGORY DETAIL WITH 3 STICKY TABS & SCROLL-TO
           ======================================================== */
        <FlatList
          ref={scrollRef}
          data={detailRows}
          keyExtractor={(item) => item.kind === "tabs" ? "group-tabs" : item.kind === "header" ? `header-${item.group.key}` : `service-${item.service.id}`}
          stickyHeaderIndices={undefined}
          showsVerticalScrollIndicator={false}
          style={styles.content}
          contentContainerStyle={styles.serviceListContent}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          onViewableItemsChanged={onGroupsVisible.current}
          onScrollToIndexFailed={(info) => {
            scrollRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: false,
            });
            setTimeout(() => {
              scrollRef.current?.scrollToIndex({ index: info.index, viewOffset: 54, animated: true });
            }, 150);
          }}
          ListHeaderComponent={
            <>
          {/* Index 0: Hero Banner + Quick Category Switcher */}
          <View style={styles.categoryHeroWrapper}>
            {Boolean(currentCategory) && (
              <View style={styles.categoryHeroBanner}>
                <Image
                  source={ServiceBannerAssets[selectedCategorySlug ?? ""] ?? currentCategory?.banner ?? generalCategoryImage}
                  style={styles.categoryHeroImg}
                  resizeMode="cover"
                  fadeDuration={0}
                />
              </View>
            )}

            {/* What service do you need? sub-tiles row (from ps-mobile) */}
            {groups.length > 1 && (
              <View style={styles.needsSection}>
                <Text style={styles.needsTitle}>What service do you need?</Text>
                <View style={styles.needsTilesRow}>
                  {groups.map((group) => {
                    const leadService = group.services[0];
                    const tileService = group.key === "service" ? generalCategoryService ?? leadService : leadService;
                    return (
                      <Pressable
                        key={group.key}
                        onPress={() => handleScrollToGroup(group.key)}
                        style={({ pressed }) => [
                          styles.needsTile,
                          pressed && { opacity: 0.7 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={group.label}
                      >
                        <View style={styles.needsTileArt}>
                          {tileService ? (
                            <ServiceImage service={tileService} style={styles.needsTileImg} />
                          ) : (
                            <Image source={currentCategory?.icon} style={styles.needsTileImg} resizeMode="cover" />
                          )}
                        </View>
                        <Text numberOfLines={2} style={styles.needsTileText}>
                          {group.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>

            </>
          }
          renderItem={({ item: row }) =>
            row.kind === "tabs" ? (
              <>
          {/* Index 1: Sticky 3 Sub-category Group Tabs (Service / Repair / Installation) */}
          {groups.length > 1 ? (
            <View style={styles.stickyTabsBar}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.groupTabsScroll}
              >
                {groups.map((g) => {
                  const isActive = activeGroupKey === g.key;
                  return (
                    <Pressable
                      key={g.key}
                      onPress={() => handleScrollToGroup(g.key)}
                      style={[
                        styles.groupTabPill,
                        isActive && styles.groupTabPillActive,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${g.label}, ${g.services.length} services`}
                    >
                      <Text
                        style={[
                          styles.groupTabText,
                          isActive && styles.groupTabTextActive,
                        ]}
                      >
                        {g.label}
                      </Text>
                      <View
                        style={[
                          styles.groupTabCount,
                          isActive && styles.groupTabCountActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.groupTabCountNum,
                            isActive && styles.groupTabCountNumActive,
                          ]}
                        >
                          {g.services.length}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : (
            <View style={styles.emptyPlaceholder} />
          )}

              </>
            ) : row.kind === "header" ? (
              <View style={styles.groupSection}>
                <View style={styles.groupHeaderRow}>
                  <Text style={styles.groupHeaderTitle}>{row.group.label}</Text>
                  <View style={styles.groupCountBadge}>
                    <Text style={styles.groupCountText}>
                      {row.group.services.length} {row.group.services.length === 1 ? "service" : "services"}
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.serviceRow}>
                <ServiceCard service={row.service} />
              </View>
            )
          }
          ListFooterComponent={groups.length === 0 ? (
            loadingCatalog ? (
              <ActivityIndicator size="large" color={colors.primary} style={{ marginVertical: 32 }} />
            ) : (
              <View style={styles.emptyBox}>
                <Ionicons name="search-outline" size={40} color={colors.subtle} />
                <Text style={styles.emptyTitle}>{catalogError ? "Could not load services" : "No services available"}</Text>
                <Text style={styles.emptySub}>
                  {catalogError || "Check out other categories or contact our support team."}
                </Text>
                {catalogError && <Pressable onPress={refreshCatalog} accessibilityRole="button"><Text style={styles.searchClearBtnText}>Try again</Text></Pressable>}
              </View>
            )
          ) : undefined}
        />
      )}

      {/* ========================================================
          FLOATING MENU BUTTON & STICKY CART BAR (FROM PS-MOBILE)
          ======================================================== */}
      {Boolean(selectedCategorySlug && !debouncedQuery && !isSearchActive) && (
        <View style={styles.floatingBottomWrap} pointerEvents="box-none">
          {groups.length > 1 && (
            <Pressable
              onPress={() => setMenuOpen(true)}
              style={[styles.floatingMenuPill, cartItemCount > 0 && styles.floatingMenuPillAboveBar]}
              accessibilityRole="button"
              accessibilityLabel="Open section menu"
            >
              <Ionicons name="menu" size={20} color={colors.white} />
              <Text style={styles.floatingMenuPillText}>Menu</Text>
            </Pressable>
          )}
          {cartItemCount > 0 && (
            <View style={styles.bottomCartBar}>
              <View style={styles.cartInfo}>
                <Text style={styles.cartCountText}>
                  {cartItemCount === 1 ? "1 item added" : `${cartItemCount} items added`}
                </Text>
                {cartTotalPaise > 0 && <Text style={styles.cartPriceText}>{formatInr(cartTotalPaise)}</Text>}
              </View>
              <Pressable
                onPress={() => setIsCartOpen(true)}
                style={styles.viewCartButton}
                accessibilityRole="button"
                accessibilityLabel="View cart"
              >
                <Text style={styles.viewCartButtonText}>View cart</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Bottom Sheet Menu Modal (matching ps-mobile BottomSheet) */}
      <Modal
        visible={menuOpen}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <View style={[styles.sheetPanel, { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.md }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Choose a section</Text>
              <Pressable onPress={() => setMenuOpen(false)} hitSlop={12}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.sheetGrid}>
              {groups.map((group) => {
                const leadService = group.services[0];
                const tileService = group.key === "service" ? generalCategoryService ?? leadService : leadService;
                return (
                  <Pressable
                    key={group.key}
                    onPress={() => {
                      setMenuOpen(false);
                      handleScrollToGroup(group.key);
                    }}
                    style={({ pressed }) => [
                      styles.sheetTile,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={styles.sheetTileArt}>
                      {tileService ? (
                        <ServiceImage service={tileService} style={styles.sheetTileImg} />
                      ) : (
                        <Image source={currentCategory?.icon} style={styles.sheetTileImg} resizeMode="cover" />
                      )}
                    </View>
                    <Text numberOfLines={2} style={styles.sheetTileText}>
                      {group.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </SwipeBackContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    minHeight: 64,
  },
  headerActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  headerCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  floatingMenuPillAboveBar: {
    marginBottom: spacing.md,
  },
  headerBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: "700",
    color: colors.ink,
  },
  searchContainer: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.canvasWarm,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 40,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.ink,
  },
  content: {
    flex: 1,
  },

  // Category Grid
  categoryGridContent: {
    padding: spacing.lg,
    paddingBottom: 90,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
    marginBottom: spacing.md,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.xl,
    paddingTop: spacing.xs,
  },
  categoryIconTile: {
    width: "31.5%",
    alignItems: "center",
    justifyContent: "flex-start",
    backgroundColor: "transparent",
    borderWidth: 0,
    paddingVertical: spacing.xs,
    paddingHorizontal: 2,
  },
  categoryIconTilePressed: {
    opacity: 0.65,
    transform: [{ scale: 0.95 }],
  },
  categoryIconBox: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
    backgroundColor: "transparent",
  },
  categoryIconImg: {
    width: 56,
    height: 56,
    aspectRatio: 1,
  },
  categoryIconTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.ink,
    textAlign: "center",
    lineHeight: 16,
  },

  // Category Hero
  serviceListContent: {
    paddingBottom: 190, // clears the floating Menu pill + cart bar
  },
  categoryHeroWrapper: {
    backgroundColor: colors.canvas,
  },
  categoryHeroBanner: {
    width: "100%",
    aspectRatio: 16 / 7,
    position: "relative",
    overflow: "hidden",
    backgroundColor: colors.primaryDark,
  },
  categoryHeroImg: {
    width: "100%",
    height: "100%",
  },
  bannerOverlay: {
    position: "absolute",
    bottom: spacing.md,
    left: spacing.lg,
    right: spacing.lg,
  },
  bannerOverlayTitle: {
    color: colors.white,
    fontSize: 20,
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  bannerOverlaySub: {
    color: colors.primaryLight,
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },
  // Sticky 3 Category Group Tabs
  stickyTabsBar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: "#EAE3DC",
    paddingVertical: 10,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 3,
  },
  groupTabsScroll: {
    paddingHorizontal: spacing.md,
    gap: 8,
  },
  groupTabPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: "#F5F2EF",
    borderWidth: 1,
    borderColor: "#E5DDD5",
  },
  groupTabPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  groupTabText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.ink,
  },
  groupTabTextActive: {
    color: colors.white,
    fontWeight: "800",
  },
  groupTabCount: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: "#E7DFD7",
  },
  groupTabCountActive: {
    backgroundColor: "rgba(255, 255, 255, 0.25)",
  },
  groupTabCountNum: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6A5D54",
  },
  groupTabCountNumActive: {
    color: colors.white,
  },
  emptyPlaceholder: {
    height: 0,
  },

  // Grouped Service Sections
  groupSection: {
    paddingTop: spacing.md,
  },
  groupHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    marginBottom: spacing.xs,
  },
  groupHeaderTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  groupCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: "#F3EDE8",
  },
  groupCountText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#78716C",
  },
  serviceRow: {
    paddingBottom: 6,
  },

  emptyBox: {
    alignItems: "center",
    paddingVertical: 40,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.ink,
  },
  emptySub: {
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    maxWidth: 240,
  },

  // Search Suggestions & Trending Styles
  suggestionsScrollContent: {
    padding: spacing.lg,
    paddingBottom: 60,
    gap: spacing.xl,
  },
  suggestionsSection: {
    gap: spacing.md,
  },
  suggestionSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  suggestionSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  trendingChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  trendingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderLight,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  trendingChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
  suggestedCategoriesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  suggestedCategoryItem: {
    width: "30%",
    backgroundColor: "transparent",
    padding: spacing.xs,
    alignItems: "center",
    borderWidth: 0,
    gap: 4,
  },
  suggestedCategoryImg: {
    width: 48,
    height: 48,
  },
  suggestedCategoryText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.ink,
    textAlign: "center",
  },
  searchSummaryBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: "#FDF7F8",
    borderBottomWidth: 1,
    borderBottomColor: "#F5E6EA",
  },
  searchSummaryText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.primary,
    flex: 1,
  },
  searchClearBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  emptySuggestionsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  emptySuggestionChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  emptySuggestionText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primary,
  },

  // Needs section ("What service do you need?") from ps-mobile
  needsSection: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  needsTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.2,
  },
  needsTilesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.md,
    marginHorizontal: -4,
  },
  needsTile: {
    width: "33.33%",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 4,
  },
  needsTileArt: {
    width: "58%",
    aspectRatio: 1,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#EADFD6",
  },
  needsTileImg: {
    width: "100%",
    height: "100%",
  },
  needsTileText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.ink,
    textAlign: "center",
    lineHeight: 15,
  },

  // Floating Menu and Cart Bar from ps-mobile
  floatingBottomWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
  },
  floatingMenuPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
    marginBottom: Platform.OS === "ios" ? 24 : 16,
    borderRadius: radii.pill,
    backgroundColor: colors.ink,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  floatingMenuPillText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  bottomCartBar: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: spacing.md,
  },
  menuPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.ink,
  },
  menuPillText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
  },
  cartInfo: {
    flex: 1,
    paddingLeft: 4,
  },
  cartPriceText: {
    fontSize: 13,
    fontWeight: "500",
    color: colors.muted,
    marginTop: 2,
  },
  cartCountText: {
    fontSize: 16,
    color: colors.ink,
    fontWeight: "600",
  },
  viewCartButton: {
    minWidth: 160,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
  },
  viewCartButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },

  // Bottom Sheet Modal from ps-mobile
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheetPanel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: spacing.lg,
    paddingBottom: Platform.OS === "ios" ? 40 : 28,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: spacing.xs,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
  },
  sheetGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.md,
    marginHorizontal: -4,
  },
  sheetTile: {
    width: "33.33%",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 4,
  },
  sheetTileArt: {
    width: "66%",
    aspectRatio: 1,
    borderRadius: radii.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "#EADFD6",
  },
  sheetTileImg: {
    width: "100%",
    height: "100%",
  },
  sheetTileText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.ink,
    textAlign: "center",
  },
});
