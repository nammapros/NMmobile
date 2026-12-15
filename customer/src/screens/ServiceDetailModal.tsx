import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../api";
import { BrandAssets } from "../assets";
import { formatInr } from "../components/ServiceCard";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import { useApp } from "../state/AppContext";
import { colors, isAndroid, radii, spacing, statusBarHeight } from "../theme";
import type { Package, Service, ServiceReview, ServiceReviewPage } from "../types";
import { appAlert } from "../components/AppDialog";
import { SUPPORT } from "../config";

function cleanHtmlText(html?: string): string[] {
  if (!html) return [];
  const cleaned = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/<[^>]+>/g, "");

  return cleaned
    .split("\n\n")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export function ServiceDetailModal() {
  const {
    detailService,
    setDetailService,
    cartItems,
    addToCart,
    updateQuantity,
    setIsCartOpen,
    selectedPincode,
    setIsHelpModalOpen,
  } = useApp();

  const [liveService, setLiveService] = useState<Service | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [selectedPkgIndex, setSelectedPkgIndex] = useState(0);
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);
  const [reviewPage, setReviewPage] = useState<ServiceReviewPage | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // Newest 10 customer reviews for this service, straight from the backend.
  useEffect(() => {
    const key = detailService?.id || detailService?.slug;
    setReviewPage(null);
    if (!key) return;
    let active = true;
    setReviewsLoading(true);
    api
      .serviceReviews(key, 10)
      .then((res) => active && setReviewPage(res))
      .catch(() => active && setReviewPage(null))
      .finally(() => active && setReviewsLoading(false));
    return () => {
      active = false;
    };
  }, [detailService?.id, detailService?.slug]);
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0);

  useEffect(() => {
    if (!detailService?.slug) {
      setLiveService(null);
      setSelectedPkgIndex(0);
      setExpandedFaqIndex(null);
      return;
    }
    let active = true;
    setLoadingLive(true);
    api
      .serviceDetail(detailService.slug, selectedPincode)
      .then((res) => {
        if (active && res) {
          setLiveService(res);
        }
      })
      .catch(() => {
        // Retain initial service data
      })
      .finally(() => {
        if (active) setLoadingLive(false);
      });
    return () => {
      active = false;
    };
  }, [detailService?.slug, selectedPincode]);

  if (!detailService) return null;

  const currentService = liveService || detailService;

  // Only real backend packages can be booked; never invent one.
  const packages: Package[] =
    currentService.packages && currentService.packages.length > 0 ? currentService.packages : [];

  const activePkg: Package | null = packages[selectedPkgIndex] ?? packages[0] ?? null;
  const pricePaise = activePkg?.price_paise ?? currentService.starting_price_paise ?? null;
  // MRP and discount only when the backend provides them.
  const mrpPaise = activePkg?.mrp_paise ?? currentService.starting_mrp_paise ?? null;
  const hasRealDiscount = pricePaise != null && mrpPaise != null && mrpPaise > pricePaise;
  const discountPercent = hasRealDiscount
    ? activePkg?.discount_percent ??
      currentService.starting_discount_percent ??
      Math.round(((mrpPaise! - pricePaise!) / mrpPaise!) * 100)
    : null;
  const ratingAvg =
    reviewPage?.average_rating ?? currentService.average_rating ?? currentService.rating_avg ?? null;
  const reviewCount = reviewPage?.review_count ?? currentService.review_count ?? 0;
  const reviews = reviewPage?.results ?? [];

  const cartItem = activePkg
    ? cartItems.find((item) => item.service.id === detailService.id && item.pkg.id === activePkg.id)
    : undefined;
  const inCartCount = cartItem?.quantity ?? 0;

  const handleAddToCart = () => {
    if (activePkg) addToCart(detailService, activePkg, 1);
  };

  const handleIncrease = () => {
    if (activePkg) updateQuantity(detailService.id, activePkg.id, 1);
  };

  const handleDecrease = () => {
    if (activePkg) updateQuantity(detailService.id, activePkg.id, -1);
  };

  const normalizeList = (val?: string[] | string): string[] => {
    if (!val) return [];
    if (Array.isArray(val)) return val.filter(Boolean).map(String);
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
      } catch {
        // fallback
      }
      return val.split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length > 0);
    }
    return [];
  };

  const rawPkgInc = normalizeList(activePkg?.inclusions);
  const rawSvcInc = normalizeList(currentService.inclusions);
  const displayInclusions: string[] =
    rawPkgInc.length > 0
      ? rawPkgInc
      : rawSvcInc;

  const rawPkgExc = normalizeList(activePkg?.exclusions);
  const rawSvcExc = normalizeList(currentService.exclusions);
  const displayExclusions: string[] =
    rawPkgExc.length > 0
      ? rawPkgExc
      : rawSvcExc;

  // FAQs from live backend
  const faqs = currentService.faqs && currentService.faqs.length > 0 ? currentService.faqs : [];

  // Clean description paragraphs
  const descriptionParagraphs = cleanHtmlText(
    currentService.description || currentService.full_description || currentService.summary
  );

  /** Lets customers flag an abusive or unrelated review; the support team reviews it. */
  const reportReview = (r: ServiceReview) => {
    const subject = "Report a customer review";
    const body = [
      "Hi NammaPros team,",
      "",
      "I'd like to report this review:",
      `Service: ${currentService.name}`,
      `Review ID: ${r.id}`,
      `Reviewer: ${r.customer_name || "Customer"}`,
      r.comment ? `Review: "${r.comment.slice(0, 300)}"` : "",
      "",
      "Reason:",
    ]
      .filter((line, i, all) => line !== "" || all[i - 1] !== "")
      .join("\n");
    appAlert(
      "Report this review?",
      `We'll open your email app with a report to ${SUPPORT.email}. Add a short reason and send it, and our team will review it.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Write email",
          onPress: () => {
            Linking.openURL(
              `mailto:${SUPPORT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
            ).catch(() => appAlert("No email app found", `Please email ${SUPPORT.email} with the review details.`));
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={Boolean(detailService)}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      onRequestClose={() => setDetailService(null)}
    >
      <SafeAreaView style={[styles.safeArea, { paddingTop: topInset + spacing.sm }]} edges={["left", "right", "bottom"]}>
        <StatusBar barStyle="dark-content" />

        <SwipeBackContainer onBack={() => setDetailService(null)} style={styles.swipeContainer}>
          {/* Top Header Bar safely below notification bar */}
          <View style={styles.modalTopBar}>
            <Pressable
              onPress={() => setDetailService(null)}
              style={styles.modalBackBtn}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={22} color={colors.ink} />
            </Pressable>

            <Text style={styles.modalTopTitle} numberOfLines={1}>
              {currentService.name}
            </Text>

            <Pressable
              onPress={() => setDetailService(null)}
              style={styles.modalCloseBtn}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {/* Top Hero Photo Container */}
            <View style={styles.heroImageContainer}>
              {/* Same bundled banner for every service; backend popup banners are not used in the app. */}
              <Image
                source={BrandAssets.servicePopup}
                style={styles.heroImage}
                resizeMode="cover"
                fadeDuration={0}
                accessibilityLabel="Our trusted service partners: affordable pricing, same-day service, expert professionals"
              />

              {loadingLive && (
                <View style={styles.loadingBadge}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.loadingText}>Updating live details…</Text>
                </View>
              )}
            </View>

          {/* Service Title & Pricing Section */}
          <View style={styles.contentBody}>
            {/* Category Name & Rating Pill */}
            <View style={styles.metaRow}>
              {Boolean(currentService.category_name || currentService.category) && (
                <View style={styles.categoryBadge}>
                  <Text style={styles.categoryBadgeText}>
                    {currentService.category_name || currentService.category}
                  </Text>
                </View>
              )}

              {ratingAvg != null && reviewCount > 0 && (
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={13} color={colors.gold} />
                  <Text style={styles.ratingText}>{Number(ratingAvg).toFixed(1)}</Text>
                  <Text style={styles.reviewCount}>
                    ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
                  </Text>
                </View>
              )}
            </View>

            {/* Service Name */}
            <Text style={styles.serviceTitle}>{currentService.name}</Text>

            {/* Price Row with MRP strikethrough & discount */}
            <View style={styles.priceRow}>
              <Text style={styles.servicePrice}>
                {pricePaise != null ? formatInr(pricePaise) : "Price on inspection"}
              </Text>
              {hasRealDiscount && (
                <Text style={styles.mrpPrice}>{formatInr(mrpPaise)}</Text>
              )}
              {Boolean(discountPercent && discountPercent > 0) && (
                <View style={styles.discountBadge}>
                  <Text style={styles.discountBadgeText}>{discountPercent}% OFF</Text>
                </View>
              )}
            </View>

            {/* Badges Row: Duration & Pricing Model */}
            <View style={styles.tagsRow}>
              {Boolean(activePkg?.duration_minutes) && (
                <View style={styles.tagItem}>
                  <Ionicons name="time-outline" size={14} color={colors.primary} />
                  <Text style={styles.tagText}>{activePkg?.duration_minutes} mins</Text>
                </View>
              )}
              {Boolean(activePkg?.pricing_model) && (
                <View style={styles.tagItem}>
                  <Ionicons name="pricetag-outline" size={14} color={colors.inkSecondary} />
                  <Text style={styles.tagText}>
                    {activePkg?.pricing_model === "INSPECTION_BASED"
                      ? "Inspection Based"
                      : "Standard Pricing"}
                  </Text>
                </View>
              )}
            </View>

            {/* Important Notes / Price Note Banner (if available in backend) */}
            {Boolean(currentService.important_notes || currentService.price_note) && (
              <View style={styles.noteCallout}>
                <Ionicons name="information-circle" size={18} color={colors.primary} />
                <Text style={styles.noteText}>
                  {currentService.important_notes || currentService.price_note}
                </Text>
              </View>
            )}

            {/* Multiple Packages Selector (if available) */}
            {Boolean(packages.length > 1) && (
              <View style={styles.packagesSection}>
                <Text style={styles.sectionHeaderTitle}>Select Package</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pkgScroll}
                >
                  {packages.map((pkg, idx) => {
                    const isSelected = selectedPkgIndex === idx;
                    const pkgPaise = pkg.price_paise ?? null;
                    return (
                      <Pressable
                        key={pkg.id || idx}
                        onPress={() => setSelectedPkgIndex(idx)}
                        style={[styles.pkgCard, isSelected && styles.pkgCardActive]}
                      >
                        <Text style={[styles.pkgName, isSelected && styles.pkgNameActive]}>
                          {pkg.name}
                        </Text>
                        <Text style={[styles.pkgPrice, isSelected && styles.pkgPriceActive]}>
                          {pkgPaise != null ? formatInr(pkgPaise) : "On inspection"}
                        </Text>
                        {Boolean(pkg.duration_minutes) && (
                          <Text style={styles.pkgDuration}>⏱ {pkg.duration_minutes} mins</Text>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Inclusions Card (What is included) — only real backend content */}
            {displayInclusions.length > 0 && (
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Ionicons name="checkmark-done-circle" size={20} color="#16A34A" />
                <Text style={styles.sectionCardTitle}>What is Included</Text>
              </View>
              <View style={styles.bulletsList}>
                {displayInclusions.map((item, idx) => (
                  <View key={idx} style={styles.bulletRow}>
                    <View style={styles.checkIconWrapper}>
                      <Ionicons name="checkmark" size={13} color="#16A34A" />
                    </View>
                    <Text style={styles.bulletText}>{item}</Text>
                  </View>
                ))}
              </View>
            </View>
            )}

            {/* Exclusions Card (What is not included) */}
            {Boolean(displayExclusions.length > 0) && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="alert-circle-outline" size={20} color={colors.muted} />
                  <Text style={styles.sectionCardTitle}>What is Excluded</Text>
                </View>
                <View style={styles.bulletsList}>
                  {displayExclusions.map((item, idx) => (
                    <View key={idx} style={styles.bulletRow}>
                      <View style={styles.crossIconWrapper}>
                        <Ionicons name="close" size={13} color="#DC2626" />
                      </View>
                      <Text style={styles.bulletTextMuted}>{item}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Overview / Detailed Description */}
            {Boolean(descriptionParagraphs.length > 0) && (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionCardTitle}>Service Overview &amp; Process</Text>
                <View style={styles.descriptionParagraphsWrap}>
                  {descriptionParagraphs.map((para, idx) => (
                    <Text key={idx} style={styles.descriptionText}>
                      {para}
                    </Text>
                  ))}
                </View>
              </View>
            )}

            {/* Live FAQs Accordion (if backend has FAQs) */}
            {Boolean(faqs.length > 0) && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="help-circle-outline" size={20} color={colors.primary} />
                  <Text style={styles.sectionCardTitle}>Frequently Asked Questions</Text>
                </View>
                <View style={styles.faqList}>
                  {faqs.map((faq, idx) => {
                    const isExpanded = expandedFaqIndex === idx;
                    return (
                      <View key={idx} style={styles.faqItem}>
                        <Pressable
                          onPress={() => setExpandedFaqIndex(isExpanded ? null : idx)}
                          style={styles.faqQuestionRow}
                        >
                          <Text style={styles.faqQuestionText}>{faq.question}</Text>
                          <Ionicons
                            name={isExpanded ? "chevron-up" : "chevron-down"}
                            size={18}
                            color={colors.muted}
                          />
                        </Pressable>
                        {isExpanded && (
                          <View style={styles.faqAnswerBox}>
                            <Text style={styles.faqAnswerText}>{faq.answer}</Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Customer reviews (newest 10 from the backend) */}
            {(reviewsLoading || reviews.length > 0) && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="star" size={18} color={colors.gold} />
                  <Text style={styles.sectionCardTitle}>
                    Customer Reviews
                    {ratingAvg != null && reviewCount > 0
                      ? ` · ${Number(ratingAvg).toFixed(1)} (${reviewCount})`
                      : ""}
                  </Text>
                </View>
                {reviewsLoading && reviews.length === 0 ? (
                  <ActivityIndicator color={colors.primary} style={{ paddingVertical: spacing.md }} />
                ) : (
                  reviews.map((r, idx) => (
                    <View key={r.id} style={[reviewStyles.item, idx > 0 && reviewStyles.divider]}>
                      <View style={reviewStyles.headRow}>
                        <View style={reviewStyles.avatar}>
                          <Text style={reviewStyles.avatarText}>
                            {(r.customer_name || "C").trim().charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={reviewStyles.name} numberOfLines={1}>
                            {r.customer_name || "Customer"}
                          </Text>
                          <Text style={reviewStyles.meta} numberOfLines={1}>
                            {[r.area, formatReviewDate(r.created_at)].filter(Boolean).join(" · ")}
                          </Text>
                        </View>
                        <View style={reviewStyles.ratingPill}>
                          <Ionicons name="star" size={11} color={colors.white} />
                          <Text style={reviewStyles.ratingPillText}>{r.rating}</Text>
                        </View>
                      </View>
                      {Boolean(r.comment) && <Text style={reviewStyles.comment}>{r.comment}</Text>}
                      {Boolean(r.tags && r.tags.length > 0) && (
                        <View style={reviewStyles.tagsRow}>
                          {(r.tags ?? []).slice(0, 4).map((t) => (
                            <Text key={t} style={reviewStyles.tag}>{t}</Text>
                          ))}
                        </View>
                      )}
                      <Pressable
                        onPress={() => reportReview(r)}
                        hitSlop={8}
                        style={reviewStyles.reportBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Report review by ${r.customer_name || "customer"}`}
                      >
                        <Ionicons name="flag-outline" size={12} color={colors.muted} />
                        <Text style={reviewStyles.reportText}>Report</Text>
                      </Pressable>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* Trust & Guarantee Callout */}
            <View style={styles.guaranteeCallout}>
              <View style={styles.guaranteeIconCircle}>
                <Ionicons name="shield-checkmark" size={24} color={colors.primary} />
              </View>
              <View style={styles.guaranteeTextWrapper}>
                <Text style={styles.guaranteeHeading}>30-Day Rework Guarantee</Text>
                <Text style={styles.guaranteeSub}>
                  Complete peace of mind. Free revisit and rework if any issue persists within 30 days.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Bottom Fixed Action Bar */}
        <View style={styles.bottomBar}>
          {!activePkg ? (
            <Pressable
              onPress={() => {
                setDetailService(null);
                setIsHelpModalOpen(true);
              }}
              style={styles.addToCartBtn}
              accessibilityRole="button"
              accessibilityLabel="Contact support to book"
            >
              <Text style={styles.addToCartText}>Contact support to book</Text>
            </Pressable>
          ) : inCartCount === 0 ? (
            <Pressable
              onPress={handleAddToCart}
              style={styles.addToCartBtn}
              accessibilityRole="button"
              accessibilityLabel="Add to Cart"
            >
              <Text style={styles.addToCartText}>
                Add to Cart{pricePaise != null ? ` • ${formatInr(pricePaise)}` : ""}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.stepperRow}>
              <Pressable onPress={handleDecrease} style={styles.stepBtn}>
                <Ionicons name="remove" size={18} color={colors.white} />
              </Pressable>
              <Text style={styles.stepCountText}>{inCartCount} in Cart</Text>
              <Pressable onPress={handleIncrease} style={styles.stepBtn}>
                <Ionicons name="add" size={18} color={colors.white} />
              </Pressable>
              <Pressable
                onPress={() => {
                  setDetailService(null);
                  setIsCartOpen(true);
                }}
                style={styles.viewCartPill}
              >
                <Text style={styles.viewCartPillText}>View Cart</Text>
              </Pressable>
            </View>
          )}
        </View>
        </SwipeBackContainer>
      </SafeAreaView>
    </Modal>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

const reviewStyles = StyleSheet.create({
  reportBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 2 },
  reportText: { fontSize: 12, color: colors.muted, fontWeight: "600" },
  item: { paddingVertical: spacing.md, gap: 6 },
  divider: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  headRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primary, fontWeight: "800", fontSize: 14 },
  name: { fontSize: 14, fontWeight: "700", color: colors.ink },
  meta: { fontSize: 12, color: colors.muted, marginTop: 1 },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#16A34A",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ratingPillText: { color: colors.white, fontWeight: "800", fontSize: 12 },
  comment: { fontSize: 13.5, color: colors.inkSecondary, lineHeight: 19 },
  tagsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: {
    fontSize: 11,
    color: colors.primary,
    backgroundColor: colors.primaryLight,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: "hidden",
  },
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  swipeContainer: {
    flex: 1,
  },
  modalTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    height: 52,
  },
  modalBackBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTopTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.ink,
    flex: 1,
    textAlign: "center",
    paddingHorizontal: spacing.sm,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 90,
  },
  heroImageContainer: {
    width: "100%",
    aspectRatio: 2, // banner artwork is 1200 x 600
    backgroundColor: colors.white,
    position: "relative",
    overflow: "hidden",
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  floatingCloseBtn: {
    position: "absolute",
    top: 12,
    right: spacing.md,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
    zIndex: 10,
  },
  loadingBadge: {
    position: "absolute",
    bottom: spacing.md,
    left: spacing.lg,
    backgroundColor: "rgba(255,255,255,0.92)",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primary,
  },
  contentBody: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  categoryBadgeText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  reviewCount: {
    fontSize: 12,
    color: colors.muted,
  },
  serviceTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
    lineHeight: 28,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.md,
  },
  servicePrice: {
    fontSize: 26,
    fontWeight: "900",
    color: colors.primary,
  },
  mrpPrice: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.muted,
    textDecorationLine: "line-through",
  },
  discountBadge: {
    backgroundColor: "#DC2626",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  discountBadgeText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: "800",
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  tagItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.canvasWarm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  tagText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
  noteCallout: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    backgroundColor: colors.goldBg,
    borderColor: "#EAB308",
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    color: colors.ink,
    lineHeight: 18,
    fontWeight: "500",
  },
  packagesSection: {
    gap: spacing.sm,
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  pkgScroll: {
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  pkgCard: {
    minWidth: 140,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: 4,
  },
  pkgCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  pkgName: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  pkgNameActive: {
    color: colors.primary,
  },
  pkgPrice: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.ink,
  },
  pkgPriceActive: {
    color: colors.primary,
  },
  pkgDuration: {
    fontSize: 11,
    color: colors.muted,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sectionCardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  bulletsList: {
    gap: spacing.md,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  checkIconWrapper: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  crossIconWrapper: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  bulletText: {
    fontSize: 13,
    color: colors.ink,
    lineHeight: 19,
    fontWeight: "500",
    flex: 1,
  },
  bulletTextMuted: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 19,
    flex: 1,
  },
  descriptionParagraphsWrap: {
    gap: spacing.sm,
  },
  descriptionText: {
    fontSize: 13,
    color: colors.inkSecondary,
    lineHeight: 20,
  },
  faqList: {
    gap: spacing.sm,
  },
  faqItem: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    paddingBottom: spacing.sm,
  },
  faqQuestionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
  },
  faqQuestionText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
    flex: 1,
    paddingRight: spacing.sm,
  },
  faqAnswerBox: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  faqAnswerText: {
    fontSize: 12,
    color: colors.inkSecondary,
    lineHeight: 18,
  },
  guaranteeCallout: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    padding: spacing.lg,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: "#F4D2CE",
  },
  guaranteeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  guaranteeTextWrapper: {
    flex: 1,
  },
  guaranteeHeading: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
  },
  guaranteeSub: {
    fontSize: 12,
    color: colors.inkSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  bottomBar: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    backgroundColor: colors.surface,
  },
  addToCartBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  addToCartText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.primary,
    borderRadius: 26,
    height: 52,
    paddingHorizontal: spacing.sm,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  stepCountText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
  viewCartPill: {
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: 16,
  },
  viewCartPillText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "800",
  },
});
