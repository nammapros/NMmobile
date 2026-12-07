import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, isLocalDemoBookingId } from "../api";
import { getServiceImage, ServiceBannerAssets } from "../assets";
import { formatInr } from "../components/ServiceCard";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import {
  cancellationConfirmText,
  DEFAULT_CANCELLATION_TERMS,
  estimateCancellation,
  rupees,
} from "../policy";
import { useApp } from "../state/AppContext";
import { colors, isAndroid, radii, spacing, statusBarHeight } from "../theme";
import type { Booking } from "../types";
import { CancellationPolicyModal } from "./CancellationPolicyModal";

export function BookingsScreen() {
  const {
    activeTab,
    setActiveTab,
    activeTrackingBooking,
    setActiveTrackingBooking,
    setIsHelpModalOpen,
    setIsRatingModalOpen,
    setRatingBooking,
    user,
    setIsAuthOpen,
  } = useApp();

  const [activeSegment, setActiveSegment] = useState<"upcoming" | "completed">("upcoming");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPolicy, setShowPolicy] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // Default simulated bookings matching Screen 17 in Mockup
  const defaultMockBookings: Booking[] = [
    {
      id: "NP100456",
      reference: "NP100456",
      service: "Washing Machine Repair - Inspection",
      package: "Inspection & Diagnosis",
      service_name: "Washing Machine Repair - Inspection",
      package_name: "Inspection & Diagnosis",
      status: "CONFIRMED",
      payment_status: "PAID",
      created_at: "2026-11-18T10:00:00Z",
      scheduled_date: "Wed, 18 Nov 2026",
      scheduled_slot: "2:00 PM - 4:00 PM",
      scheduled_at: "2026-11-18T14:00:00Z",
      price: {
        lines: [{ code: "SERVICE", amount_paise: 19900 }],
        total_paise: 19900,
        currency: "INR",
      },
      slot: {
        start_at: "2026-11-18T14:00:00Z",
        end_at: "2026-11-18T16:00:00Z",
      },
      total_amount_paise: 19900,
      address: {
        locality: "Anna Nagar",
        city: "Chennai",
        postal_code: "600040",
        line_1: "No. 12, 3rd Street, Anna Nagar, Chennai - 600040",
      },
      technician: {
        name: "Ramesh K.",
        display_name: "Ramesh K.",
        phone: "+91 98765 00001",
        status: "ON_THE_WAY",
        rating: 4.9,
      },
    },
    {
      id: "NP100457",
      reference: "NP100457",
      service: "Overhead Water Tank Cleaning",
      package: "Sintex / Overhead Tank Clean",
      service_name: "Overhead Water Tank Cleaning",
      package_name: "Sintex / Overhead Tank Clean",
      status: "CONFIRMED",
      payment_status: "PAID",
      created_at: "2026-11-18T10:30:00Z",
      scheduled_date: "Wed, 18 Nov 2026",
      scheduled_slot: "2:00 PM - 4:00 PM",
      scheduled_at: "2026-11-18T14:00:00Z",
      price: {
        lines: [{ code: "SERVICE", amount_paise: 77900 }],
        total_paise: 77900,
        currency: "INR",
      },
      slot: {
        start_at: "2026-11-18T14:00:00Z",
        end_at: "2026-11-18T16:00:00Z",
      },
      total_amount_paise: 77900,
      address: {
        locality: "Anna Nagar",
        city: "Chennai",
        postal_code: "600040",
        line_1: "No. 12, 3rd Street, Anna Nagar, Chennai - 600040",
      },
      technician: {
        name: "Ramesh K.",
        display_name: "Ramesh K.",
        phone: "+91 98765 00001",
        status: "ON_THE_WAY",
        rating: 4.9,
      },
    },
  ];

  const loadBookings = async () => {
    setLoading(true);
    try {
      const data = await api.bookings();
      if (data && data.results && data.results.length > 0) {
        setBookings(data.results);
      } else {
        setBookings(defaultMockBookings);
      }
    } catch {
      setBookings(defaultMockBookings);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const upcomingBookings = bookings.filter(
    (b) => !["COMPLETED", "CANCELLED"].includes(b.status)
  );
  const completedBookings = bookings.filter((b) =>
    ["COMPLETED", "CANCELLED"].includes(b.status)
  );

  const displayedList =
    activeSegment === "upcoming" ? upcomingBookings : completedBookings;

  const handleBookingCardPress = (booking: Booking) => {
    setActiveTrackingBooking(booking);
  };

  const handleCallTechnician = (phone?: string) => {
    const num = phone || "+919876500001";
    Linking.openURL(`tel:${num}`).catch(() => {
      Alert.alert("Call Technician", `Call ${num}`);
    });
  };

  const handleOpenChat = () => {
    const raw = activeTrackingBooking?.technician?.phone?.replace(/[^0-9]/g, "") || "919876500001";
    const phone = raw.startsWith("91") ? raw : `91${raw}`;
    const name = activeTrackingBooking?.technician?.display_name || "Ramesh";
    const bookingRef = activeTrackingBooking?.id || "NP100456";
    const msg = encodeURIComponent(`Hi ${name}, checking on my NammaPros booking #${bookingRef}.`);
    const waUrl = `whatsapp://send?phone=${phone}&text=${msg}`;
    const webWa = `https://wa.me/${phone}?text=${msg}`;

    Linking.canOpenURL(waUrl)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(waUrl);
        }
        return Linking.openURL(webWa);
      })
      .catch(() => {
        Alert.alert(
          "Direct Message",
          `Chat connected with ${name}: "On my way to your address, reaching in ~15 mins."`
        );
      });
  };

  // Cancellation & Refund Policy: show the exact charge and refund before the customer confirms.
  const handleCancelBooking = async (booking: Booking) => {
    let fresh = booking;
    if (!isLocalDemoBookingId(booking.id)) {
      try {
        fresh = await api.booking(booking.id);
      } catch {
        // Fall back to the copy we already have.
      }
    }
    const terms = fresh.cancellation_terms || DEFAULT_CANCELLATION_TERMS;
    const preview = fresh.cancellation || estimateCancellation(fresh, terms);
    if (!preview.allowed) {
      Alert.alert("Can't cancel in the app", preview.message, [
        { text: "OK", style: "cancel" },
        { text: "Contact support", onPress: () => setIsHelpModalOpen(true) },
      ]);
      return;
    }
    Alert.alert("Cancel this booking?", cancellationConfirmText(preview, terms), [
      { text: "Keep booking", style: "cancel" },
      {
        text: preview.fee_paise > 0 ? `Cancel (${rupees(preview.fee_paise)} charge)` : "Cancel booking",
        style: "destructive",
        onPress: async () => {
          setCancelling(true);
          try {
            const result = await api.cancelBooking(fresh.id, fresh.version ?? 1, preview.fee_paise);
            Alert.alert("Booking cancelled", result?.message || cancellationConfirmText(preview, terms));
            setActiveTrackingBooking(null);
            loadBookings();
          } catch (e) {
            Alert.alert("Couldn't cancel", e instanceof Error ? e.message : "Please try again or contact support.");
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  };

  const handleReschedule = (booking: Booking) => {
    const terms = booking.cancellation_terms || DEFAULT_CANCELLATION_TERMS;
    const message =
      booking.reschedule?.message ||
      `One free reschedule up to ${terms.free_cancellation_hours} hours before your slot, subject to technician availability.`;
    Alert.alert("Reschedule booking", `${message}\n\nOur support team will help you pick a new time.`, [
      { text: "Close", style: "cancel" },
      { text: "Contact support", onPress: () => setIsHelpModalOpen(true) },
    ]);
  };

  const handleOpenRating = (booking: Booking) => {
    setRatingBooking(booking);
    setIsRatingModalOpen(true);
  };

  const getBookingThumb = (name?: string) => {
    return getServiceImage({ name });
  };

  return (
    <SwipeBackContainer onBack={() => setActiveTab("home")} style={styles.container}>
      {/* ========================================================
          SCREEN 17: MY BOOKINGS
          ======================================================== */}
      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Bookings</Text>
      </View>

      {/* Segmented Pill Tabs: Upcoming | Completed */}
      <View style={styles.segmentWrapper}>
        <Pressable
          onPress={() => setActiveSegment("upcoming")}
          style={[
            styles.segmentBtn,
            activeSegment === "upcoming" && styles.segmentBtnActive,
          ]}
        >
          <Text
            style={[
              styles.segmentBtnText,
              activeSegment === "upcoming" && styles.segmentBtnTextActive,
            ]}
          >
            Upcoming
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveSegment("completed")}
          style={[
            styles.segmentBtn,
            activeSegment === "completed" && styles.segmentBtnActive,
          ]}
        >
          <Text
            style={[
              styles.segmentBtnText,
              activeSegment === "completed" && styles.segmentBtnTextActive,
            ]}
          >
            Completed
          </Text>
        </Pressable>
      </View>

      {/* Bookings List */}
      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={loadBookings}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {displayedList.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="calendar-outline" size={48} color={colors.subtle} />
            <Text style={styles.emptyTitle}>
              No {activeSegment} bookings
            </Text>
            <Text style={styles.emptySub}>
              Book trusted home services with upfront pricing and direct slot scheduling.
            </Text>
            <Pressable
              onPress={() => setActiveTab("services")}
              style={styles.bookNewBtn}
            >
              <Text style={styles.bookNewBtnText}>Explore Services</Text>
            </Pressable>
          </View>
        ) : (
          displayedList.map((booking) => {
            const isCompleted = ["COMPLETED", "CANCELLED"].includes(booking.status);
            const statusLabel = isCompleted
              ? booking.status === "CANCELLED" ? "CANCELLED" : "COMPLETED"
              : booking.technician?.status === "ON_THE_WAY" ? "ON THE WAY" : "CONFIRMED";
            const techName = booking.technician?.display_name || booking.technician?.name || "Technician Assigned";
            const slotText = `${booking.scheduled_date || "Wed, 18 Nov 2026"} · ${booking.scheduled_slot || "2:00 PM - 4:00 PM"}`;
            const priceText = formatInr(booking.total_amount_paise ?? booking.price?.total_paise ?? 19900);

            return (
              <Pressable
                key={booking.id}
                onPress={() => handleBookingCardPress(booking)}
                style={({ pressed }) => [styles.bookingCard, pressed && { opacity: 0.75 }]}
                accessibilityRole="button"
                accessibilityLabel={`${booking.service_name || booking.service}, ${statusLabel}`}
              >
                <Image
                  source={getBookingThumb(booking.service_name || booking.service)}
                  style={styles.bookingThumb}
                  resizeMode="cover"
                  fadeDuration={0}
                />
                <View style={styles.bookingCardDetails}>
                  <View style={[styles.statusPill, isCompleted ? styles.statusPillClosed : styles.statusPillOpen]}>
                    <Text style={[styles.statusPillText, isCompleted ? styles.statusPillTextClosed : styles.statusPillTextOpen]}>
                      {statusLabel}
                    </Text>
                  </View>

                  <Text style={styles.bookingServiceTitle} numberOfLines={1}>
                    {booking.service_name || booking.service}
                  </Text>

                  <View style={styles.bookingMetaRow}>
                    <Ionicons name="person-outline" size={13} color={colors.muted} />
                    <Text style={styles.bookingMetaText} numberOfLines={1}>
                      {techName}
                    </Text>
                  </View>

                  <View style={styles.bookingMetaRow}>
                    <Ionicons name="calendar-outline" size={13} color={colors.muted} />
                    <Text style={styles.bookingMetaText} numberOfLines={1}>
                      {slotText}
                    </Text>
                  </View>

                  <View style={styles.bookingCardFooter}>
                    <Text style={styles.bookingPrice}>{priceText}</Text>
                    <View style={styles.trackActionRow}>
                      <Text style={styles.trackActionText}>Track & Details</Text>
                      <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* ========================================================
          SCREEN 18 & 19: LIVE TRACKING & BOOKING DETAILS MODAL
          ======================================================== */}
      {Boolean(activeTrackingBooking) && (
        <Modal
          visible={Boolean(activeTrackingBooking)}
          animationType="slide"
          transparent={false}
          statusBarTranslucent={false}
          onRequestClose={() => setActiveTrackingBooking(null)}
        >
          <SafeAreaView style={styles.trackingSafeArea} edges={["top", "left", "right", "bottom"]}>
            <SwipeBackContainer onBack={() => setActiveTrackingBooking(null)} style={{ flex: 1 }}>
              {/* Modal Header */}
            <View style={styles.trackingHeader}>
              <Pressable
                onPress={() => setActiveTrackingBooking(null)}
                style={styles.trackingHeaderBackBtn}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <Ionicons name="arrow-back" size={24} color={colors.ink} />
              </Pressable>
              <Text style={styles.trackingHeaderTitle}>Booking Details</Text>
              <View style={styles.inProgressPill}>
                <Text style={styles.inProgressPillText}>In Progress</Text>
              </View>
            </View>

            <ScrollView style={styles.trackingScroll} contentContainerStyle={styles.trackingContent}>
              {/* Banner: "Our professional is on the way" */}
              <View style={styles.onTheWayBanner}>
                <Ionicons name="bicycle-outline" size={20} color={colors.primary} />
                <Text style={styles.onTheWayText}>Our professional is on the way</Text>
              </View>

              {/* Service Status Stepper */}
              <View style={styles.statusStepperCard}>
                <View style={styles.stepperStepItem}>
                  <View style={[styles.stepDot, styles.stepDotDone]}>
                    <Ionicons name="checkmark" size={12} color={colors.white} />
                  </View>
                  <Text style={styles.stepLabelDone}>Confirmed</Text>
                </View>
                <View style={[styles.stepLine, styles.stepLineDone]} />
                <View style={styles.stepperStepItem}>
                  <View style={[styles.stepDot, styles.stepDotDone]}>
                    <Ionicons name="checkmark" size={12} color={colors.white} />
                  </View>
                  <Text style={styles.stepLabelDone}>Assigned</Text>
                </View>
                <View style={[styles.stepLine, styles.stepLineActive]} />
                <View style={styles.stepperStepItem}>
                  <View style={[styles.stepDot, styles.stepDotActive]}>
                    <Ionicons name="bicycle" size={13} color={colors.white} />
                  </View>
                  <Text style={styles.stepLabelActive}>On The Way</Text>
                </View>
                <View style={styles.stepLine} />
                <View style={styles.stepperStepItem}>
                  <View style={styles.stepDot}>
                    <Ionicons name="time" size={11} color={colors.muted} />
                  </View>
                  <Text style={styles.stepLabel}>In Progress</Text>
                </View>
              </View>

              {/* Simulated Live Route Map View */}
              <View style={styles.mapSimulationContainer}>
                {/* Background Map Grid & Roads */}
                <View style={styles.mapRoadH1} />
                <View style={styles.mapRoadH2} />
                <View style={styles.mapRoadV1} />
                <View style={styles.mapRoadV2} />

                {/* Simulated SVG-style curved route line */}
                <View style={styles.routeTrack}>
                  <View style={styles.routePinStart}>
                    <Ionicons name="navigate-circle" size={28} color={colors.primary} />
                  </View>
                  <View style={styles.routeDottedLine} />
                  <View style={styles.routePinEnd}>
                    <Ionicons name="home" size={20} color={colors.ink} />
                  </View>
                </View>

                {/* Floating ETA Pill */}
                <View style={styles.etaPill}>
                  <Text style={styles.etaText}>Arriving in ~15 mins</Text>
                </View>
              </View>

              {/* Technician Profile Card matching Screen 18 */}
              <View style={styles.technicianCard}>
                <View style={styles.technicianLeft}>
                  <View style={styles.technicianAvatarCircle}>
                    <Ionicons name="person" size={22} color={colors.primary} />
                  </View>
                  <View>
                    <Text style={styles.technicianName}>
                      {activeTrackingBooking?.technician?.display_name ||
                        activeTrackingBooking?.technician?.name ||
                        "Ramesh K."}
                    </Text>
                    <Text style={styles.technicianRole}>Service Professional</Text>
                  </View>
                </View>

                <View style={styles.technicianActions}>
                  <Pressable
                    onPress={() =>
                      handleCallTechnician(activeTrackingBooking?.technician?.phone)
                    }
                    style={styles.techIconBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Call Professional"
                  >
                    <Ionicons name="call" size={17} color={colors.white} />
                  </Pressable>
                  <Pressable
                    onPress={handleOpenChat}
                    style={[styles.techIconBtn, { backgroundColor: colors.ink }]}
                    accessibilityRole="button"
                    accessibilityLabel="Chat with Professional"
                  >
                    <Ionicons name="chatbubble" size={16} color={colors.white} />
                  </Pressable>
                </View>
              </View>

              {/* Booking Details Section matching Screen 19 */}
              <View style={styles.detailsCard}>
                <View style={styles.detailItemRow}>
                  <Image
                    source={getBookingThumb(
                      activeTrackingBooking?.service_name || activeTrackingBooking?.service
                    )}
                    style={styles.detailItemThumb}
                    resizeMode="cover"
                    fadeDuration={0}
                  />
                  <View style={styles.detailItemTextWrap}>
                    <Text style={styles.detailItemName}>
                      {activeTrackingBooking?.service_name || activeTrackingBooking?.service}
                    </Text>
                    <Text style={styles.detailItemPrice}>
                      {formatInr(
                        activeTrackingBooking?.total_amount_paise ??
                          activeTrackingBooking?.price?.total_paise ??
                          19900
                      )}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                {/* Date & Time */}
                <View style={styles.detailMetaRow}>
                  <Ionicons name="calendar-outline" size={18} color={colors.muted} />
                  <View style={styles.detailMetaTextWrap}>
                    <Text style={styles.detailMetaLabel}>Date &amp; Time</Text>
                    <Text style={styles.detailMetaValue}>
                      {activeTrackingBooking?.scheduled_date || "Wed, 18 Nov 2026"},{" "}
                      {activeTrackingBooking?.scheduled_slot || "2:00 PM - 4:00 PM"}
                    </Text>
                  </View>
                </View>

                {/* Address */}
                <View style={styles.detailMetaRow}>
                  <Ionicons name="location-outline" size={18} color={colors.muted} />
                  <View style={styles.detailMetaTextWrap}>
                    <Text style={styles.detailMetaLabel}>Address</Text>
                    <Text style={styles.detailMetaValue}>
                      {activeTrackingBooking?.address?.line_1 ||
                        "No. 12, 3rd Street, Anna Nagar, Chennai - 600040"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                {/* Cancellation, rescheduling and refunds under the policy this booking was placed with */}
                {activeTrackingBooking && (() => {
                  const b = activeTrackingBooking;
                  const terms = b.cancellation_terms || DEFAULT_CANCELLATION_TERMS;
                  const preview = b.cancellation || estimateCancellation(b, terms);
                  const closed = ["CANCELLED", "COMPLETED", "CLOSED", "EXPIRED"].includes(b.status);
                  return (
                    <View style={styles.policyBox}>
                      <Text style={styles.policyBoxTitle}>Cancellation &amp; refunds</Text>
                      {!closed && <Text style={styles.policyBoxText}>{preview.message}</Text>}
                      {(b.refunds || []).map((r, i) => (
                        <Text key={i} style={styles.policyBoxText}>
                          Refund {rupees(r.amount_paise)}: {r.status.toLowerCase().replace("_", " ")}
                          {r.initiate_by && r.status === "REQUESTED"
                            ? ` (to be initiated by ${new Date(r.initiate_by).toLocaleDateString("en-IN")})`
                            : ""}
                          {r.provider_refund_id ? ` - ref ${r.provider_refund_id}` : ""}
                        </Text>
                      ))}
                      {!closed && (
                        <View style={styles.policyActions}>
                          <Pressable
                            onPress={() => handleReschedule(b)}
                            style={styles.policyBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Reschedule booking"
                          >
                            <Text style={styles.policyBtnText}>Reschedule</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleCancelBooking(b)}
                            disabled={cancelling}
                            style={[styles.policyBtn, styles.policyBtnDanger, cancelling && { opacity: 0.6 }]}
                            accessibilityRole="button"
                            accessibilityLabel="Cancel booking"
                          >
                            <Text style={[styles.policyBtnText, styles.policyBtnDangerText]}>
                              {cancelling ? "Cancelling..." : "Cancel booking"}
                            </Text>
                          </Pressable>
                        </View>
                      )}
                      <Pressable onPress={() => setShowPolicy(true)} accessibilityRole="link">
                        <Text style={styles.policyLink}>Cancellation &amp; Refund Policy</Text>
                      </Pressable>
                    </View>
                  );
                })()}

                <View style={styles.detailDivider} />

                {/* Need Help link */}
                <Pressable
                  onPress={() => setIsHelpModalOpen(true)}
                  style={styles.needHelpBtn}
                >
                  <Ionicons name="help-circle-outline" size={18} color={colors.primary} />
                  <Text style={styles.needHelpBtnText}>Need Help? Contact Support</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                </Pressable>
              </View>

              {/* Rate Service Button */}
              <Pressable
                onPress={() => {
                  if (activeTrackingBooking) {
                    handleOpenRating(activeTrackingBooking);
                  }
                }}
                style={styles.rateServiceBtn}
              >
                <Ionicons name="star" size={16} color={colors.white} />
                <Text style={styles.rateServiceBtnText}>Rate Your Service</Text>
              </Pressable>
            </ScrollView>
          </SwipeBackContainer>
        </SafeAreaView>
        <CancellationPolicyModal
          visible={showPolicy}
          onClose={() => setShowPolicy(false)}
          terms={activeTrackingBooking?.cancellation_terms}
        />
      </Modal>
    )}
  </SwipeBackContainer>
);
}

const styles = StyleSheet.create({
  policyBox: {
    gap: 6,
    paddingVertical: spacing.sm,
  },
  policyBoxTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  policyBoxText: {
    fontSize: 13,
    color: colors.body,
    lineHeight: 18,
  },
  policyActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  policyBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  policyBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  policyBtnDanger: {
    borderColor: colors.danger,
  },
  policyBtnDangerText: {
    color: colors.danger,
  },
  policyLink: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.primary,
    textDecorationLine: "underline",
    marginTop: 2,
  },
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    height: 52,
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
  },
  segmentWrapper: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  segmentBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.canvasWarm,
  },
  segmentBtnActive: {
    backgroundColor: colors.primary,
  },
  segmentBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
  },
  segmentBtnTextActive: {
    color: colors.white,
    fontWeight: "700",
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: 90,
    gap: spacing.md,
  },
  bookingCard: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "#E8E1DB",
    gap: spacing.md,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  bookingThumb: {
    width: 76,
    height: 76,
    borderRadius: radii.md,
    backgroundColor: "#F4EBE3",
  },
  bookingCardDetails: {
    flex: 1,
    gap: 4,
    justifyContent: "center",
  },
  statusPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    marginBottom: 2,
  },
  statusPillOpen: {
    backgroundColor: "#E6F7ED",
  },
  statusPillClosed: {
    backgroundColor: "#FDF2F4",
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  statusPillTextOpen: {
    color: "#1B7F43",
  },
  statusPillTextClosed: {
    color: colors.primary,
  },
  bookingServiceTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.1,
  },
  bookingMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  bookingMetaText: {
    fontSize: 12,
    color: colors.muted,
    flex: 1,
    fontWeight: "500",
  },
  bookingCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  bookingPrice: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
  },
  trackActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  trackActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 60,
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
    maxWidth: 260,
  },
  bookNewBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  bookNewBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },

  // Live Tracking Modal
  trackingSafeArea: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: Platform.OS === "android" ? Math.max(StatusBar.currentHeight || 28, 28) : 0,
  },
  trackingHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    height: 52,
  },
  trackingHeaderBackBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  trackingHeaderTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  inProgressPill: {
    backgroundColor: colors.successBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  inProgressPillText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.success,
  },
  trackingScroll: {
    flex: 1,
  },
  trackingContent: {
    padding: spacing.lg,
    paddingBottom: 40,
    gap: spacing.lg,
  },
  onTheWayBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  onTheWayText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },

  // Status Stepper Card
  statusStepperCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  stepperStepItem: {
    alignItems: "center",
    gap: 4,
    width: 60,
  },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  stepDotDone: {
    backgroundColor: "#16A34A",
  },
  stepDotActive: {
    backgroundColor: colors.primary,
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: colors.borderLight,
    marginBottom: 16,
  },
  stepLineDone: {
    backgroundColor: "#16A34A",
  },
  stepLineActive: {
    backgroundColor: colors.primary,
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: "500",
    color: colors.muted,
    textAlign: "center",
  },
  stepLabelDone: {
    fontSize: 10,
    fontWeight: "700",
    color: "#16A34A",
    textAlign: "center",
  },
  stepLabelActive: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.primary,
    textAlign: "center",
  },

  // Simulated Map Container
  mapSimulationContainer: {
    width: "100%",
    height: 180,
    backgroundColor: "#E2E8F0",
    borderRadius: radii.lg,
    overflow: "hidden",
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  mapRoadH1: {
    position: "absolute",
    top: 50,
    left: 0,
    right: 0,
    height: 14,
    backgroundColor: colors.white,
  },
  mapRoadH2: {
    position: "absolute",
    bottom: 50,
    left: 0,
    right: 0,
    height: 14,
    backgroundColor: colors.white,
  },
  mapRoadV1: {
    position: "absolute",
    left: 70,
    top: 0,
    bottom: 0,
    width: 14,
    backgroundColor: colors.white,
  },
  mapRoadV2: {
    position: "absolute",
    right: 70,
    top: 0,
    bottom: 0,
    width: 14,
    backgroundColor: colors.white,
  },
  routeTrack: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radii.pill,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  routePinStart: {},
  routeDottedLine: {
    width: 70,
    height: 3,
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  routePinEnd: {},
  etaPill: {
    position: "absolute",
    bottom: 10,
    backgroundColor: colors.ink,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  etaText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: "700",
  },

  // Technician Card
  technicianCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  technicianLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  technicianAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  technicianName: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  technicianRole: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  technicianActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  techIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  // Details Card
  detailsCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.md,
  },
  detailItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  detailItemThumb: {
    width: 50,
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.canvasWarm,
  },
  detailItemTextWrap: {
    flex: 1,
  },
  detailItemName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  detailItemPrice: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
    marginTop: 2,
  },
  detailDivider: {
    height: 1,
    backgroundColor: colors.borderLight,
  },
  detailMetaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  detailMetaTextWrap: {
    flex: 1,
  },
  detailMetaLabel: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600",
  },
  detailMetaValue: {
    fontSize: 13,
    color: colors.ink,
    fontWeight: "500",
    marginTop: 2,
    lineHeight: 18,
  },
  needHelpBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
  },
  needHelpBtnText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
    marginLeft: spacing.sm,
  },

  // Rate Service Button
  rateServiceBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  rateServiceBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
});
