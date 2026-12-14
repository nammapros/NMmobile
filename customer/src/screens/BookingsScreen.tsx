import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError, isSignInRequired } from "../api";
import { getServiceImage } from "../assets";
import { RazorpayCheckout, type RazorpayOrder, type RazorpaySuccess } from "../components/RazorpayCheckout";
import { formatInr } from "../components/ServiceCard";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import { useApp } from "../state/AppContext";
import { colors, isAndroid, radii, spacing, statusBarHeight } from "../theme";
import type { Booking } from "../types";
import {
  bookingProgressIndex,
  bookingStatusLabel,
  isClosedBooking,
  PROGRESS_STEPS,
  refundStatusLabel,
} from "../utils/bookingStatus";
import { formatSlotDayLong, formatSlotRange } from "../utils/checkout";
import { CancellationPolicyModal } from "./CancellationPolicyModal";
import { appAlert } from "../components/AppDialog";

function slotSummary(b: Booking): string {
  if (!b.slot?.start_at) return "";
  return `${formatSlotDayLong(b.slot.start_at)} · ${formatSlotRange(b.slot.start_at, b.slot.end_at)}`;
}

export function BookingsScreen() {
  const {
    setActiveTab,
    activeTrackingBooking,
    setActiveTrackingBooking,
    setIsHelpModalOpen,
    setIsRatingModalOpen,
    setRatingBooking,
    user,
    setIsAuthOpen,
    bookingsVersion,
    notifyBookingsChanged,
    goBack,
  } = useApp();

  const [activeSegment, setActiveSegment] = useState<"upcoming" | "completed">("upcoming");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paymentOrder, setPaymentOrder] = useState<RazorpayOrder | null>(null);

  const loadBookings = useCallback(async () => {
    if (!user) {
      setBookings([]);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.bookings();
      setBookings(data.results ?? []);
    } catch (err) {
      if (isSignInRequired(err)) return;
      setLoadError(
        err instanceof ApiError && err.message ? err.message : "Could not load your bookings. Pull to retry."
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings, bookingsVersion]);

  // Refresh the open booking so its status is current.
  useEffect(() => {
    if (!activeTrackingBooking?.id || !user) return;
    api
      .booking(activeTrackingBooking.id)
      .then((latest) => setActiveTrackingBooking(latest))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrackingBooking?.id]);

  const upcomingBookings = bookings.filter((b) => !isClosedBooking(b.status));
  const completedBookings = bookings.filter((b) => isClosedBooking(b.status));
  const displayedList = activeSegment === "upcoming" ? upcomingBookings : completedBookings;

  const handleCallTechnician = (phone?: string) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => appAlert("Call professional", phone));
  };

  // Re-read the booking first: the charge depends on how close the slot is.
  const handleCancel = async (booking: Booking) => {
    setCancelling(true);
    let current = booking;
    try {
      current = await api.booking(booking.id);
      setActiveTrackingBooking(current);
    } catch (err) {
      setCancelling(false);
      if (isSignInRequired(err)) return;
      appAlert("Could not check the cancellation terms", "Please check your connection and try again.");
      return;
    }
    setCancelling(false);
    const terms = current.cancellation;
    if (!current.can_cancel) {
      appAlert("Can't cancel in the app", terms?.message ?? "Please contact support.");
      return;
    }
    const fee = terms?.fee_paise ?? 0;
    appAlert(
      "Cancel booking?",
      [`Booking ${current.reference} will be cancelled.`, terms?.message].filter(Boolean).join("\n\n"),
      [
        { text: "Keep booking", style: "cancel" },
        { text: "Cancel booking", style: "destructive", onPress: () => confirmCancel(current, fee) },
      ]
    );
  };

  const confirmCancel = async (booking: Booking, acceptedFeePaise: number) => {
    setCancelling(true);
    try {
      const result = await api.cancelBooking(booking.id, booking.version ?? 1, acceptedFeePaise);
      await reloadDetail(booking.id);
      notifyBookingsChanged();
      appAlert(
        "Booking cancelled",
        (result?.refund_paise ?? 0) > 0
          ? "Booking advance amount will be refunded within 7 business days."
          : `Booking ${booking.reference} has been cancelled.`
      );
    } catch (err) {
      if (isSignInRequired(err)) return;
      appAlert(
        "Could not cancel",
        err instanceof Error && err.message ? err.message : "Please try again or contact support."
      );
    } finally {
      setCancelling(false);
    }
  };

  const reloadDetail = async (bookingId: string) => {
    try {
      const latest = await api.booking(bookingId);
      setActiveTrackingBooking(latest);
      notifyBookingsChanged();
      return latest;
    } catch {
      return null;
    }
  };

  const handlePayNow = async (booking: Booking) => {
    setPaying(true);
    try {
      setPaymentOrder(await api.paymentOrder(booking.id));
    } catch (err) {
      if (isSignInRequired(err)) return;
      appAlert("Payment unavailable", err instanceof Error && err.message ? err.message : "Please try again.");
    } finally {
      setPaying(false);
    }
  };

  const handlePaymentSuccess = async (result: RazorpaySuccess) => {
    const booking = activeTrackingBooking;
    setPaymentOrder(null);
    if (!booking) return;
    setPaying(true);
    await api.verifyPayment(booking.id, result).catch(() => undefined);
    const latest = await reloadDetail(booking.id);
    setPaying(false);
    if (latest?.status === "AWAITING_PAYMENT") {
      appAlert("Confirming payment", "We're confirming your payment. Please don't pay again yet.");
    }
  };

  const openRating = (booking: Booking) => {
    setRatingBooking(booking);
    setIsRatingModalOpen(true);
  };

  const detail = activeTrackingBooking;
  const progress = detail ? bookingProgressIndex(detail.status) : -1;
  const canRate = Boolean(detail?.can_review);

  return (
    <SwipeBackContainer onBack={goBack} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Bookings</Text>
      </View>

      {!user ? (
        <View style={styles.emptyBox}>
          <Ionicons name="person-circle-outline" size={52} color={colors.subtle} />
          <Text style={styles.emptyTitle}>Sign in to see your bookings</Text>
          <Text style={styles.emptySub}>Your upcoming and past NammaPros bookings appear here.</Text>
          <Pressable onPress={() => setIsAuthOpen(true)} style={styles.bookNewBtn}>
            <Text style={styles.bookNewBtnText}>Login / Sign up</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.segmentWrapper}>
            {(["upcoming", "completed"] as const).map((seg) => (
              <Pressable
                key={seg}
                onPress={() => setActiveSegment(seg)}
                style={[styles.segmentBtn, activeSegment === seg && styles.segmentBtnActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.segmentBtnText, activeSegment === seg && styles.segmentBtnTextActive]}>
                  {seg === "upcoming" ? "Upcoming" : "Past"}
                </Text>
              </Pressable>
            ))}
          </View>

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
            {loadError ? (
              <View style={styles.emptyBox}>
                <Ionicons name="cloud-offline-outline" size={48} color={colors.subtle} />
                <Text style={styles.emptyTitle}>Couldn&apos;t load bookings</Text>
                <Text style={styles.emptySub}>{loadError}</Text>
                <Pressable onPress={loadBookings} style={styles.bookNewBtn}>
                  <Text style={styles.bookNewBtnText}>Try again</Text>
                </Pressable>
              </View>
            ) : displayedList.length === 0 && !loading ? (
              <View style={styles.emptyBox}>
                <Ionicons name="calendar-outline" size={48} color={colors.subtle} />
                <Text style={styles.emptyTitle}>
                  {activeSegment === "upcoming" ? "No upcoming bookings" : "No past bookings"}
                </Text>
                <Text style={styles.emptySub}>
                  Book trusted home services with upfront pricing and direct slot scheduling.
                </Text>
                <Pressable onPress={() => setActiveTab("services")} style={styles.bookNewBtn}>
                  <Text style={styles.bookNewBtnText}>Explore Services</Text>
                </Pressable>
              </View>
            ) : (
              displayedList.map((booking) => {
                const closed = isClosedBooking(booking.status);
                const statusLabel = bookingStatusLabel(booking.status).toUpperCase();
                const techName = booking.technician?.name;
                return (
                  <Pressable
                    key={booking.id}
                    onPress={() => setActiveTrackingBooking(booking)}
                    style={({ pressed }) => [styles.bookingCard, pressed && { opacity: 0.75 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${booking.service}, ${statusLabel}`}
                  >
                    <Image
                      source={getServiceImage({ name: booking.service })}
                      style={styles.bookingThumb}
                      resizeMode="cover"
                      fadeDuration={0}
                    />
                    <View style={styles.bookingCardDetails}>
                      <View style={[styles.statusPill, closed ? styles.statusPillClosed : styles.statusPillOpen]}>
                        <Text style={[styles.statusPillText, closed ? styles.statusPillTextClosed : styles.statusPillTextOpen]}>
                          {statusLabel}
                        </Text>
                      </View>
                      <Text style={styles.bookingServiceTitle} numberOfLines={2}>
                        {booking.service}
                      </Text>
                      <View style={styles.bookingMetaRow}>
                        <Ionicons name="person-outline" size={13} color={colors.muted} />
                        <Text style={styles.bookingMetaText} numberOfLines={1}>
                          {techName || (closed ? "—" : "Professional to be assigned")}
                        </Text>
                      </View>
                      <View style={styles.bookingMetaRow}>
                        <Ionicons name="calendar-outline" size={13} color={colors.muted} />
                        <Text style={styles.bookingMetaText} numberOfLines={2}>
                          {slotSummary(booking)}
                        </Text>
                      </View>
                      <View style={styles.bookingCardFooter}>
                        <Text style={styles.bookingPrice}>
                          {booking.price?.total_paise != null ? formatInr(booking.price.total_paise) : ""}
                        </Text>
                        <View style={styles.trackActionRow}>
                          <Text style={styles.trackActionText}>Details</Text>
                          <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                        </View>
                      </View>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </>
      )}

      {/* Booking details */}
      {Boolean(detail) && detail && (
        <Modal
          visible
          animationType="slide"
          transparent={false}
          statusBarTranslucent={false}
          onRequestClose={() => setActiveTrackingBooking(null)}
        >
          <SafeAreaView style={styles.trackingSafeArea} edges={["top", "left", "right", "bottom"]}>
            <SwipeBackContainer onBack={() => setActiveTrackingBooking(null)} style={{ flex: 1 }}>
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
                  <Text style={styles.inProgressPillText}>{bookingStatusLabel(detail.status)}</Text>
                </View>
              </View>

              <ScrollView style={styles.trackingScroll} contentContainerStyle={styles.trackingContent}>
                <Text style={extra.reference}>Booking ID: {detail.reference}</Text>

                {detail.status === "AWAITING_PAYMENT" && (
                  <View style={styles.onTheWayBanner}>
                    <Ionicons name="card-outline" size={20} color={colors.primary} />
                    <Text style={styles.onTheWayText}>
                      {detail.payment_attempt_unresolved
                        ? "We're checking your payment. Please don't pay again yet."
                        : "Payment pending. Pay now to confirm this booking before the slot is released."}
                    </Text>
                  </View>
                )}
                {detail.status === "AWAITING_PAYMENT" && (
                  <Pressable
                    onPress={() =>
                      detail.payment_attempt_unresolved ? reloadDetail(detail.id) : handlePayNow(detail)
                    }
                    disabled={paying}
                    style={[styles.rateServiceBtn, paying && { opacity: 0.6 }]}
                    accessibilityRole="button"
                  >
                    {paying ? (
                      <ActivityIndicator color={colors.white} />
                    ) : (
                      <Text style={styles.rateServiceBtnText}>
                        {detail.payment_attempt_unresolved ? "Check payment status" : "Pay now"}
                      </Text>
                    )}
                  </Pressable>
                )}

                {progress >= 0 && (
                  <View style={styles.statusStepperCard}>
                    {PROGRESS_STEPS.map((label, idx) => {
                      const done = idx < progress || progress === PROGRESS_STEPS.length - 1;
                      const active = idx === progress && !done;
                      return (
                        <React.Fragment key={label}>
                          <View style={styles.stepperStepItem}>
                            {/* Each step owns its half of the connecting line, so labels get the full column width. */}
                            <View style={styles.stepDotRow}>
                              <View
                                style={[
                                  styles.stepLine,
                                  idx === 0 && styles.stepLineHidden,
                                  idx <= progress && styles.stepLineDone,
                                ]}
                              />
                              <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                                <Ionicons
                                  name={done || active ? "checkmark" : "time"}
                                  size={11}
                                  color={done || active ? colors.white : colors.muted}
                                />
                              </View>
                              <View
                                style={[
                                  styles.stepLine,
                                  idx === PROGRESS_STEPS.length - 1 && styles.stepLineHidden,
                                  idx < progress && styles.stepLineDone,
                                ]}
                              />
                            </View>
                            <Text
                              style={done ? styles.stepLabelDone : active ? styles.stepLabelActive : styles.stepLabel}
                              numberOfLines={2}
                            >
                              {label}
                            </Text>
                          </View>
                        </React.Fragment>
                      );
                    })}
                  </View>
                )}

                {Boolean(detail.start_otp_code) && !isClosedBooking(detail.status) && (
                  <View
                    style={extra.otpCard}
                    accessible
                    accessibilityLabel={`Start code ${String(detail.start_otp_code).split("").join(" ")}. Share it with the professional when they arrive.`}
                  >
                    <View style={extra.otpHeader}>
                      <Ionicons name="key-outline" size={18} color={colors.primary} />
                      <Text style={extra.otpLabel}>Start code</Text>
                    </View>
                    <View style={extra.otpDigits}>
                      {String(detail.start_otp_code)
                        .split("")
                        .map((digit, i) => (
                          <View key={i} style={extra.otpDigitBox}>
                            <Text style={extra.otpDigit} allowFontScaling={false}>
                              {digit}
                            </Text>
                          </View>
                        ))}
                    </View>
                    <Text style={extra.otpHint}>Share this code with the professional when they arrive.</Text>
                  </View>
                )}

                {detail.technician ? (
                  <View style={styles.technicianCard}>
                    <View style={styles.technicianLeft}>
                      <View style={styles.technicianAvatarCircle}>
                        <Ionicons name="person" size={22} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.technicianName} numberOfLines={2}>
                          {detail.technician.name}
                        </Text>
                        <Text style={styles.technicianRole}>
                          Service Professional
                          {detail.technician.rating ? ` · ${detail.technician.rating} ★` : ""}
                        </Text>
                      </View>
                    </View>
                    {Boolean(detail.technician.phone) && (
                      <View style={styles.technicianActions}>
                        <Pressable
                          onPress={() => handleCallTechnician(detail.technician?.phone)}
                          style={styles.techIconBtn}
                          accessibilityRole="button"
                          accessibilityLabel="Call professional"
                        >
                          <Ionicons name="call" size={17} color={colors.white} />
                        </Pressable>
                      </View>
                    )}
                  </View>
                ) : !isClosedBooking(detail.status) && detail.status !== "AWAITING_PAYMENT" ? (
                  <View style={styles.onTheWayBanner}>
                    <Ionicons name="time-outline" size={20} color={colors.primary} />
                    <Text style={styles.onTheWayText}>
                      We&apos;ll assign a verified professional and notify you.
                    </Text>
                  </View>
                ) : null}

                <View style={styles.detailsCard}>
                  {(detail.items?.length ? detail.items : [{ service: detail.service, package: detail.package, package_id: "", quantity: 1 }]).map(
                    (item, idx) => (
                      <View key={`${item.package_id}-${idx}`} style={styles.detailItemRow}>
                        <Image
                          source={getServiceImage({ name: item.service })}
                          style={styles.detailItemThumb}
                          resizeMode="cover"
                          fadeDuration={0}
                        />
                        <View style={styles.detailItemTextWrap}>
                          <Text style={styles.detailItemName}>
                            {item.service}
                            {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                          </Text>
                          <Text style={styles.detailMetaLabel}>{item.package}</Text>
                        </View>
                      </View>
                    )
                  )}

                  <View style={styles.detailDivider} />

                  <View style={styles.detailMetaRow}>
                    <Ionicons name="calendar-outline" size={18} color={colors.muted} />
                    <View style={styles.detailMetaTextWrap}>
                      <Text style={styles.detailMetaLabel}>Date &amp; Time</Text>
                      <Text style={styles.detailMetaValue}>{slotSummary(detail)}</Text>
                    </View>
                  </View>

                  <View style={styles.detailMetaRow}>
                    <Ionicons name="location-outline" size={18} color={colors.muted} />
                    <View style={styles.detailMetaTextWrap}>
                      <Text style={styles.detailMetaLabel}>Address</Text>
                      <Text style={styles.detailMetaValue}>{detail.address?.line_1}</Text>
                    </View>
                  </View>

                  {detail.price?.total_paise != null && (
                    <View style={styles.detailMetaRow}>
                      <Ionicons name="receipt-outline" size={18} color={colors.muted} />
                      <View style={styles.detailMetaTextWrap}>
                        <Text style={styles.detailMetaLabel}>Total · {detail.payment_status?.replace(/_/g, " ").toLowerCase()}</Text>
                        <Text style={styles.detailMetaValue}>{formatInr(detail.price.total_paise)}</Text>
                      </View>
                    </View>
                  )}

                  <View style={styles.detailDivider} />

                  <View style={extra.policyBox}>
                    <Text style={styles.detailMetaLabel}>Cancellation &amp; refunds</Text>
                    {Boolean(detail.can_cancel && detail.cancellation) && (
                      <Text style={extra.policyText}>{detail.cancellation?.message}</Text>
                    )}
                    {!isClosedBooking(detail.status) && Boolean(detail.reschedule) && (
                      <Text style={extra.policyText}>
                        Reschedule: {detail.reschedule?.message}
                        {detail.reschedule?.allowed ? " Contact support to change the time." : ""}
                      </Text>
                    )}
                    {(detail.refunds ?? []).map((refund, idx) => (
                      <Text key={idx} style={extra.policyText}>
                        Refund of {formatInr(refund.amount_paise)}: {refundStatusLabel(refund.status)}
                        {refund.provider_refund_id ? ` (ref ${refund.provider_refund_id})` : ""}
                      </Text>
                    ))}
                    <Pressable onPress={() => setShowPolicy(true)} accessibilityRole="button">
                      <Text style={extra.policyLink}>Read full policy</Text>
                    </Pressable>
                  </View>

                  <View style={styles.detailDivider} />

                  <Pressable onPress={() => setIsHelpModalOpen(true)} style={styles.needHelpBtn}>
                    <Ionicons name="help-circle-outline" size={18} color={colors.primary} />
                    <Text style={styles.needHelpBtnText}>Need Help? Contact Support</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </Pressable>
                </View>

                {Boolean(detail.can_cancel) && (
                  <Pressable
                    onPress={() => handleCancel(detail)}
                    disabled={cancelling}
                    style={[extra.cancelBtn, cancelling && { opacity: 0.6 }]}
                    accessibilityRole="button"
                  >
                    {cancelling ? (
                      <ActivityIndicator color={colors.primary} />
                    ) : (
                      <Text style={extra.cancelBtnText}>Cancel booking</Text>
                    )}
                  </Pressable>
                )}

                {canRate && (
                  <Pressable onPress={() => openRating(detail)} style={styles.rateServiceBtn}>
                    <Ionicons name="star" size={16} color={colors.white} />
                    <Text style={styles.rateServiceBtnText}>Rate Your Service</Text>
                  </Pressable>
                )}
              </ScrollView>
            </SwipeBackContainer>
          </SafeAreaView>
          <CancellationPolicyModal
            visible={showPolicy}
            onClose={() => setShowPolicy(false)}
            terms={detail.cancellation_terms}
          />
          <RazorpayCheckout
            visible={Boolean(paymentOrder)}
            order={paymentOrder}
            description={detail.service}
            prefillContact={user?.phone_e164}
            onSuccess={handlePaymentSuccess}
            onDismiss={(failure) => {
              setPaymentOrder(null);
              if (failure) appAlert("Payment not completed", failure);
            }}
          />
        </Modal>
      )}
    </SwipeBackContainer>
  );
}

const extra = StyleSheet.create({
  policyBox: { gap: 6 },
  policyText: { fontSize: 13, lineHeight: 19, color: colors.body },
  policyLink: { fontSize: 13, fontWeight: "700", color: colors.primary, textDecorationLine: "underline" },
  reference: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  cancelBtn: {
    marginTop: spacing.md,
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: { color: colors.primary, fontWeight: "800", fontSize: 15 },
  otpCard: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    gap: 10,
  },
  otpHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  otpLabel: { fontSize: 13, fontWeight: "800", color: colors.primary, letterSpacing: 0.5, textTransform: "uppercase" },
  otpDigits: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  otpDigitBox: {
    width: 44,
    height: 54,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  otpDigit: { fontSize: 28, fontWeight: "900", color: colors.ink },
  otpHint: { fontSize: 13, color: colors.inkSecondary, textAlign: "center", lineHeight: 18 },
});

const styles = StyleSheet.create({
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
    alignItems: "flex-start",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    paddingHorizontal: 2,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  // Steps share the row so all five fit on narrow phones; labels wrap instead of running off.
  stepperStepItem: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 4,
  },
  stepDotRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
  },
  stepLineHidden: {
    opacity: 0,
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
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginRight: spacing.sm,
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
