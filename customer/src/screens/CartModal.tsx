import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "../api";
import { getServiceListImage } from "../assets";
import { AddressFormModal } from "../components/AddressFormModal";
import { InAppPageModal, type InAppPage } from "../components/InAppPageModal";
import { RazorpayCheckout, type RazorpayOrder, type RazorpaySuccess } from "../components/RazorpayCheckout";
import { formatInr } from "../components/ServiceCard";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import { LEGAL } from "../config";
import { checkoutSummary } from "../policy";
import { MAX_ITEM_QUANTITY, useApp } from "../state/AppContext";
import { colors, radii, spacing } from "../theme";
import type { Address, Booking, Hold, Quote, Slot } from "../types";
import { displayIndianPhoneNumber } from "../utils/phone";
import { CancellationPolicyModal } from "./CancellationPolicyModal";
import {
  formatSlotDayLong,
  formatSlotTime,
  groupSlotsByDay,
  groupSlotsByDayPart,
  newIdempotencyKey,
  type DayPart,
} from "../utils/checkout";

export type CheckoutStep = "cart" | "slot" | "confirmed";

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message && !err.message.startsWith("Request failed")) return err.message;
  return fallback;
}

const TIME_GAP = 10;

const DAY_PART_ICON: Record<DayPart, React.ComponentProps<typeof Ionicons>["name"]> = {
  Morning: "partly-sunny-outline",
  Afternoon: "sunny-outline",
  Evening: "moon-outline",
};

export function CartModal() {
  const {
    isCartOpen,
    setIsCartOpen,
    cartItems,
    cartTotalPaise,
    updateQuantity,
    clearCart,
    setActiveTab,
    user,
    setIsAuthOpen,
    savedAddresses,
    selectedAddressId,
    setSelectedAddressId,
    addSavedAddress,
    replaceSavedAddress,
    refreshAddresses,
    setActiveTrackingBooking,
    notifyBookingsChanged,
  } = useApp();

  const [currentStep, setCurrentStep] = useState<CheckoutStep>("cart");

  // Slots / hold / quote (all from the backend)
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [hold, setHold] = useState<Hold | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState("");

  // Address picker + add / edit form
  const [showAddressPicker, setShowAddressPicker] = useState(false);
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);

  // Policy pages open inside the app
  const [webPage, setWebPage] = useState<InAppPage | null>(null);
  const [showPolicy, setShowPolicy] = useState(false);

  // Slot picker: the time is chosen first, then held when the customer taps Continue.
  const [pickedSlot, setPickedSlot] = useState<Slot | null>(null);
  const { width: windowWidth } = useWindowDimensions();

  // Confirm + payment
  const idempotencyKey = useRef<string>(newIdempotencyKey());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingBooking, setPendingBooking] = useState<Booking | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<RazorpayOrder | null>(null);
  // Razorpay order already created for the pending booking. The backend won't
  // create a second one while the first is open, so retries reuse this order.
  const [cachedOrder, setCachedOrder] = useState<{ bookingId: string; order: RazorpayOrder; expiresAt: number } | null>(
    null
  );
  const [payNote, setPayNote] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const primary = cartItems[0] ?? null;
  const activeAddress: Address | null =
    savedAddresses.find((a) => a.id === selectedAddressId) ?? savedAddresses[0] ?? null;

  const quoteItems = useMemo(
    () =>
      cartItems.length > 1 || (cartItems[0]?.quantity ?? 1) > 1
        ? cartItems.map((ci) => ({ package_id: ci.pkg.id, quantity: ci.quantity }))
        : undefined,
    [cartItems]
  );
  const cartKey = cartItems.map((i) => `${i.pkg.id}:${i.quantity}`).join("|");

  // Load addresses when the cart opens for a signed-in user.
  useEffect(() => {
    if (isCartOpen && user) refreshAddresses();
  }, [isCartOpen, user, refreshAddresses]);

  // Cart, address or sign-in changed: any held slot / quote is no longer valid.
  const lastQuotedKey = useRef<string>("");
  useEffect(() => {
    if (!hold || !quote) return;
    if (lastQuotedKey.current === cartKey) return;
    if (cartItems.length === 0) {
      resetBooking();
      return;
    }
    const t = setTimeout(() => {
      lastQuotedKey.current = cartKey;
      api
        .quote(hold.id, quoteItems)
        .then(setQuote)
        .catch((err) => setMessage(errorMessage(err, "Could not update the bill. Please pick the slot again.")));
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey]);

  useEffect(() => {
    resetBooking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAddress?.id, user?.id]);

  if (!isCartOpen) return null;

  function resetBooking() {
    if (hold) api.releaseHold(hold.id).catch(() => undefined);
    setHold(null);
    setQuote(null);
    setSelectedSlot(null);
    setPendingBooking(null);
    setCachedOrder(null);
    setPayNote(null);
  }

  function closeCart() {
    setIsCartOpen(false);
    setCurrentStep("cart");
    setMessage(null);
  }

  const handleStepBack = () => {
    if (paymentOrder) return; // Razorpay sheet handles its own back.
    if (showAddressPicker) {
      setShowAddressPicker(false);
      return;
    }
    if (currentStep === "slot") setCurrentStep("cart");
    else closeCart();
  };

  // ---------------------------------------------------------------- addresses
  const openAddressForm = (addr: Address | null) => {
    setEditingAddress(addr);
    setAddressFormOpen(true);
  };

  const handleAddressSaved = (saved: Address) => {
    if (editingAddress) {
      replaceSavedAddress(saved);
      // An edited address may change price / serviceability: drop any held slot.
      if (saved.id === activeAddress?.id) resetBooking();
    } else {
      addSavedAddress(saved);
    }
    setSelectedAddressId(saved.id);
    setAddressFormOpen(false);
    setShowAddressPicker(false);
  };

  // -------------------------------------------------------------------- slots
  const openSlotPicker = async () => {
    if (!primary || !activeAddress) return;
    setCurrentStep("slot");
    setPickedSlot(selectedSlot);
    setSlotsLoading(true);
    setSlotsError(null);
    try {
      const { slots: live } = await api.availableSlots(primary.pkg.id, activeAddress.id);
      const bookable = live.filter((s) => (s.remaining ?? 1) > 0);
      setSlots(bookable);
      const firstDay = groupSlotsByDay(bookable)[0]?.key ?? null;
      setSelectedDayKey((cur) =>
        cur && bookable.some((s) => groupSlotsByDay([s])[0].key === cur) ? cur : firstDay
      );
    } catch (err) {
      setSlots([]);
      setSlotsError(errorMessage(err, "Could not load available times. Please try again."));
    } finally {
      setSlotsLoading(false);
    }
  };

  const holdAndQuote = async (slot: Slot) => {
    if (!primary || !activeAddress) return;
    setPreparing(true);
    setMessage(null);
    try {
      const coverage = await api.serviceability(primary.pkg.id, activeAddress.id);
      if (!coverage.supported) {
        setSlotsError(coverage.reason ?? "This address is outside our service areas for now.");
        return;
      }
      if (hold) await api.releaseHold(hold.id).catch(() => undefined);
      const nextHold = await api.createHold(primary.pkg.id, activeAddress.id, slot.id);
      setHold(nextHold);
      setSelectedSlot(slot);
      lastQuotedKey.current = cartKey;
      setQuote(await api.quote(nextHold.id, quoteItems));
      idempotencyKey.current = newIdempotencyKey();
      setPendingBooking(null);
      setCurrentStep("cart");
    } catch (err) {
      setSelectedSlot(null);
      setSlotsError(errorMessage(err, "That time could not be held. Please pick another."));
    } finally {
      setPreparing(false);
    }
  };

  // -------------------------------------------------------- confirm + payment
  const finishConfirmed = (b: Booking) => {
    setConfirmedBooking(b);
    setCurrentStep("confirmed");
    setPendingBooking(null);
    setPaymentOrder(null);
    setCachedOrder(null);
    setHold(null);
    setQuote(null);
    setSelectedSlot(null);
    clearCart();
    notifyBookingsChanged();
  };

  /** The Razorpay order already opened for this booking, while it is still valid. */
  const reusableOrder = (target: Booking | null): RazorpayOrder | null =>
    target && cachedOrder && cachedOrder.bookingId === target.id && cachedOrder.expiresAt > Date.now()
      ? cachedOrder.order
      : null;

  const openPayment = async (target: Booking) => {
    setPayNote(null);
    const existing = reusableOrder(target);
    if (existing) {
      setPaymentOrder(existing);
      return;
    }
    setIsSubmitting(true);
    try {
      const order = await api.paymentOrder(target.id);
      const expiresAt = order.expires_at ? new Date(order.expires_at).getTime() : Date.now() + 15 * 60000;
      setCachedOrder({ bookingId: target.id, order, expiresAt: Number.isNaN(expiresAt) ? Date.now() + 15 * 60000 : expiresAt });
      setPaymentOrder(order);
    } catch (err) {
      setPayNote(errorMessage(err, "Payment could not open right now. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const refreshPaymentStatus = async (target: Booking) => {
    setIsSubmitting(true);
    try {
      const latest = await api.booking(target.id);
      setPendingBooking(latest);
      if (latest.status !== "AWAITING_PAYMENT") {
        finishConfirmed(latest);
      } else {
        setPayNote(
          latest.payment_attempt_unresolved
            ? "Your payment is still being checked. Please don't pay again yet."
            : "Payment not received yet. You can try again."
        );
      }
    } catch (err) {
      setPayNote(errorMessage(err, "Could not check the payment status."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentSuccess = async (result: RazorpaySuccess) => {
    const target = pendingBooking;
    setPaymentOrder(null);
    if (!target) return;
    setIsSubmitting(true);
    try {
      await api.verifyPayment(target.id, result);
    } catch {
      // The Razorpay webhook will still settle it; fall through to a status check.
    } finally {
      setIsSubmitting(false);
    }
    await refreshPaymentStatus(target);
  };

  const handlePaymentDismiss = (failure?: string) => {
    setPaymentOrder(null);
    setPayNote(
      failure
        ? `${failure} You can try again.`
        : "Payment not completed. Tap the pay button to try again."
    );
  };

  const handleConfirm = async () => {
    if (!hold || !quote) return;
    if (pendingBooking) {
      // Same order can be reopened any time; without it, a started checkout must be checked first.
      if (!reusableOrder(pendingBooking) && pendingBooking.payment_attempt_unresolved) {
        return refreshPaymentStatus(pendingBooking);
      }
      return openPayment(pendingBooking);
    }
    setIsSubmitting(true);
    setMessage(null);
    try {
      let active = quote;
      if (new Date(quote.expires_at).getTime() - Date.now() < 30000) {
        active = await api.quote(hold.id, quoteItems, quote.coupon_code ?? undefined);
        setQuote(active);
      }
      const created = await api.confirmBooking({
        hold_id: hold.id,
        quote_id: active.id,
        accepted_total_paise: active.total_paise,
        problem_description: problem.trim(),
        key: idempotencyKey.current,
      });
      if (created.status === "AWAITING_PAYMENT") {
        setPendingBooking(created);
        notifyBookingsChanged();
        setIsSubmitting(false);
        await openPayment(created);
        return;
      }
      finishConfirmed(created);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 410)) {
        // Price/slot changed or quote expired: the hold is no longer usable.
        resetBooking();
      }
      setMessage(errorMessage(err, "Could not confirm the booking. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  // ------------------------------------------------------------------- render
  const itemEstimatePaise = cartTotalPaise;
  // What the backend will charge online now: nothing for pay-at-visit, the
  // quote's advance when one is set, otherwise the full prepaid total.
  const advancePaise = quote?.advance_paise ?? 0;
  const payNow = !quote
    ? 0
    : quote.payment_policy === "PAY_AT_VISIT"
      ? 0
      : advancePaise > 0 && advancePaise < quote.total_paise
        ? advancePaise
        : quote.total_paise;
  const balanceAfterService = quote ? Math.max(0, quote.total_paise - payNow) : 0;
  const primaryActionLabel = !user
    ? "Login to continue"
    : !activeAddress
      ? "Add address"
      : !quote
        ? "Select slot"
        : pendingBooking
          ? pendingBooking.payment_attempt_unresolved && !reusableOrder(pendingBooking)
            ? "Check payment status"
            : `Pay ${formatInr(payNow)}`
          : payNow > 0
            ? `Confirm & pay ${balanceAfterService > 0 ? "advance " : ""}${formatInr(payNow)}`
            : "Confirm booking";

  const onPrimaryAction = () => {
    if (!user) return setIsAuthOpen(true);
    if (!activeAddress) {
      openAddressForm(null);
      return;
    }
    if (!quote) return void openSlotPicker();
    void handleConfirm();
  };

  const slotDays = groupSlotsByDay(slots);
  const daySlots = slotDays.find((d) => d.key === selectedDayKey)?.slots ?? [];
  const daySlotGroups = groupSlotsByDayPart(daySlots);
  // Three equal time pills per row: screen width minus page padding (2 × md) and two gaps.
  const timePillWidth = Math.floor((windowWidth - spacing.md * 2 - TIME_GAP * 2) / 3);

  return (
    <Modal
      visible={isCartOpen}
      animationType="slide"
      transparent={false}
      statusBarTranslucent={false}
      onRequestClose={handleStepBack}
    >
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right", "bottom"]}>
        <SwipeBackContainer onBack={handleStepBack}>
          {/* ================= SCREEN 1: CART ================= */}
          {currentStep === "cart" && (
            <View style={styles.mainContainer}>
              <View style={styles.header}>
                <Pressable
                  onPress={handleStepBack}
                  style={styles.headerBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <Ionicons name="arrow-back" size={24} color={colors.ink} />
                </Pressable>
                <Text style={styles.headerTitle}>Your cart</Text>
                <View style={{ width: 36 }} />
              </View>

              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
              >
                {Boolean(user) && (
                  <View style={styles.contactRow}>
                    <Ionicons name="call-outline" size={20} color={colors.ink} />
                    <Text style={styles.contactText} numberOfLines={1}>
                      {activeAddress?.contact_name ? `${activeAddress.contact_name}, ` : ""}
                      {displayIndianPhoneNumber(user?.phone_e164)}
                    </Text>
                  </View>
                )}

                <View style={styles.sectionDividerThick} />

                {cartItems.length === 0 ? (
                  <View style={styles.emptyCartBox}>
                    <Ionicons name="cart-outline" size={56} color={colors.subtle} />
                    <Text style={styles.emptyCartTitle}>Your cart is empty</Text>
                    <Text style={styles.emptyCartSub}>
                      Browse verified NammaPros home services and add inspection or repair packages.
                    </Text>
                    <Pressable
                      onPress={() => {
                        closeCart();
                        setActiveTab("services");
                      }}
                      style={styles.browseServicesBtn}
                    >
                      <Text style={styles.browseServicesBtnText}>Browse Services</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.cartItemList}>
                    {cartItems.map((item) => {
                      const unit = item.pkg.price_paise ?? item.service.starting_price_paise ?? null;
                      return (
                        <View key={item.id} style={styles.cartCard}>
                          <Image
                            source={getServiceListImage(item.service)}
                            style={styles.cartItemThumb}
                            resizeMode="cover"
                            fadeDuration={0}
                          />
                          <View style={styles.cartItemDetails}>
                            <Text style={styles.cartItemTitle} numberOfLines={2}>
                              {item.service.name}
                            </Text>
                            {Boolean(item.pkg.name) && (
                              <Text style={styles.cartItemSubTitle}>{item.pkg.name}</Text>
                            )}
                            <Text style={styles.cartItemPrice}>
                              {unit != null && unit > 0 ? formatInr(unit * item.quantity) : "Price on inspection"}
                            </Text>
                          </View>
                          <View style={styles.cartItemStepper}>
                            <Pressable
                              onPress={() => updateQuantity(item.service.id, item.pkg.id, -1)}
                              style={styles.stepperActionBtn}
                              accessibilityRole="button"
                              accessibilityLabel={`One less ${item.service.name}`}
                            >
                              <Ionicons name="remove" size={14} color={colors.primary} />
                            </Pressable>
                            <Text style={styles.stepperCount}>{item.quantity}</Text>
                            <Pressable
                              onPress={() => updateQuantity(item.service.id, item.pkg.id, 1)}
                              disabled={item.quantity >= MAX_ITEM_QUANTITY}
                              style={[styles.stepperActionBtn, item.quantity >= MAX_ITEM_QUANTITY && { opacity: 0.4 }]}
                              accessibilityRole="button"
                              accessibilityLabel={`One more ${item.service.name}`}
                            >
                              <Ionicons name="add" size={14} color={colors.primary} />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {cartItems.length > 0 && (
                  <>
                    {/* Payment summary: real quote from the backend once a slot is held */}
                    <View style={styles.paymentSummarySection}>
                      <Text style={styles.paymentSummaryHeading}>Payment summary</Text>
                      {quote ? (
                        <>
                          {quote.lines.map((line, idx) => (
                            <View key={`${line.code}-${idx}`} style={styles.summaryLineRow}>
                              <Text style={styles.summaryLineLabel}>
                                {line.name || line.code.toLowerCase().replace(/_/g, " ")}
                                {line.quantity && line.quantity > 1 ? ` × ${line.quantity}` : ""}
                              </Text>
                              <Text style={styles.summaryLineValue}>{formatInr(line.amount_paise)}</Text>
                            </View>
                          ))}
                          <View style={styles.summaryDividerThin} />
                          <View style={styles.summaryLineRow}>
                            <Text style={styles.boldTotalLabel}>Total amount</Text>
                            <Text style={styles.boldTotalValue}>{formatInr(quote.total_paise)}</Text>
                          </View>
                          {payNow > 0 && balanceAfterService > 0 ? (
                            <>
                              <View style={styles.summaryLineRow}>
                                <Text style={styles.boldPayableLabel}>Advance (pay now)</Text>
                                <Text style={styles.boldPayableValue}>{formatInr(payNow)}</Text>
                              </View>
                              <View style={styles.summaryLineRow}>
                                <Text style={styles.summaryLineLabel}>Balance after service</Text>
                                <Text style={styles.summaryLineValue}>{formatInr(balanceAfterService)}</Text>
                              </View>
                            </>
                          ) : (
                            <View style={styles.summaryLineRow}>
                              <Text style={styles.boldPayableLabel}>
                                {payNow > 0 ? "Pay now" : "Pay after service"}
                              </Text>
                              <Text style={styles.boldPayableValue}>
                                {formatInr(payNow > 0 ? payNow : quote.total_paise)}
                              </Text>
                            </View>
                          )}
                        </>
                      ) : (
                        <>
                          <View style={styles.summaryLineRow}>
                            <Text style={styles.summaryLineLabel}>Item total (estimate)</Text>
                            <Text style={styles.summaryLineValue}>
                              {itemEstimatePaise > 0 ? formatInr(itemEstimatePaise) : "On inspection"}
                            </Text>
                          </View>
                          <Text style={extra.note}>
                            Your final bill, including any taxes and fees, appears after you pick a slot.
                          </Text>
                        </>
                      )}
                    </View>

                    <View style={styles.sectionDividerThick} />

                    {Boolean(quote) && (
                      <View style={styles.cancellationSection}>
                        <Text style={styles.cancellationHeading}>Describe the problem (optional)</Text>
                        <TextInput
                          placeholder="e.g. AC not cooling, water leaking from indoor unit"
                          placeholderTextColor={colors.subtle}
                          value={problem}
                          onChangeText={setProblem}
                          multiline
                          maxLength={2000}
                          style={[styles.newAddrInput, { minHeight: 64, textAlignVertical: "top" }]}
                        />
                      </View>
                    )}

                    <View style={styles.cancellationSection}>
                      <Text style={styles.cancellationHeading}>Cancellation &amp; refund policy</Text>
                      {quote?.cancellation_terms ? (
                        checkoutSummary(quote.cancellation_terms).map((line) => (
                          <Text key={line} style={styles.cancellationBody}>
                            • {line}
                          </Text>
                        ))
                      ) : (
                        <Text style={styles.cancellationBody}>
                          Choose a slot to see the cancellation terms for this booking before you pay.
                        </Text>
                      )}
                      <Pressable onPress={() => setShowPolicy(true)} accessibilityRole="button">
                        <Text style={styles.readPolicyLink}>Read full policy</Text>
                      </Pressable>
                    </View>
                  </>
                )}

                {Boolean(message) && <Text style={extra.error}>{message}</Text>}
                {Boolean(payNote) && <Text style={extra.error}>{payNote}</Text>}
              </ScrollView>

              {cartItems.length > 0 && (
                <View style={styles.cartBottomBar}>
                  {Boolean(user) && (
                    <Pressable
                      onPress={() => setShowAddressPicker(true)}
                      style={styles.bottomAddressRow}
                      accessibilityRole="button"
                      accessibilityLabel="Change address"
                      disabled={Boolean(pendingBooking)}
                    >
                      <Ionicons name="home-outline" size={18} color={colors.ink} />
                      <Text style={styles.bottomAddressText} numberOfLines={1}>
                        {activeAddress
                          ? `${activeAddress.label || "Home"} - ${activeAddress.line_1 || activeAddress.locality}`
                          : "Add a service address"}
                      </Text>
                      <Ionicons name="pencil-outline" size={16} color={colors.ink} />
                    </Pressable>
                  )}

                  {Boolean(selectedSlot) && (
                    <Pressable
                      onPress={openSlotPicker}
                      style={styles.bottomSlotRow}
                      accessibilityRole="button"
                      accessibilityLabel="Change scheduled time"
                      disabled={Boolean(pendingBooking)}
                    >
                      <Ionicons name="time-outline" size={18} color={colors.ink} />
                      <Text style={styles.bottomSlotText} numberOfLines={1}>
                        {selectedSlot ? `${formatSlotDayLong(selectedSlot.start_at)} - ${formatSlotTime(selectedSlot.start_at)}` : ""}
                      </Text>
                      <Ionicons name="pencil-outline" size={16} color={colors.ink} />
                    </Pressable>
                  )}

                  <Pressable
                    onPress={onPrimaryAction}
                    disabled={isSubmitting || preparing}
                    style={[styles.brandActionBtn, (isSubmitting || preparing) && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel={primaryActionLabel}
                  >
                    <Text style={styles.brandActionBtnText}>{primaryActionLabel}</Text>
                  </Pressable>
                  {Boolean(pendingBooking) && (
                    <Pressable onPress={() => pendingBooking && refreshPaymentStatus(pendingBooking)}>
                      <Text style={[styles.readPolicyLink, { textAlign: "center", marginTop: 6 }]}>
                        Already paid? Check status
                      </Text>
                    </Pressable>
                  )}
                  {Boolean(quote) && (
                    <Text style={styles.legalDisclaimer}>
                      By proceeding, you agree to our{" "}
                      <Text style={extra.link} onPress={() => setWebPage({ title: "Terms and Conditions", url: LEGAL.termsUrl })}>
                        Terms
                      </Text>,{" "}
                      <Text style={extra.link} onPress={() => setWebPage({ title: "Privacy Policy", url: LEGAL.privacyPolicyUrl })}>
                        Privacy Policy
                      </Text> and{" "}
                      <Text
                        style={extra.link}
                        onPress={() => setShowPolicy(true)}
                      >
                        Cancellation &amp; Refund Policy
                      </Text>
                      .
                    </Text>
                  )}
                </View>
              )}

              {/* Address picker */}
              {Boolean(showAddressPicker) && (
                <View style={styles.addressModalBackdrop}>
                  <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowAddressPicker(false)} />
                  <View style={styles.addressModalBox}>
                    <View style={styles.addressModalHeader}>
                      <Text style={styles.addressModalTitle}>Select Address</Text>
                      <Pressable
                        onPress={() => setShowAddressPicker(false)}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                      >
                        <Ionicons name="close" size={22} color={colors.ink} />
                      </Pressable>
                    </View>

                    <ScrollView style={{ maxHeight: 320 }}>
                      {savedAddresses.length === 0 && <Text style={extra.note}>No saved addresses yet.</Text>}
                      {savedAddresses.map((addr) => {
                        const isSelected = activeAddress?.id === addr.id;
                        return (
                          <Pressable
                            key={addr.id}
                            onPress={() => {
                              setSelectedAddressId(addr.id);
                              setShowAddressPicker(false);
                            }}
                            style={[styles.addressChoiceCard, isSelected && styles.addressChoiceCardActive]}
                          >
                            <Ionicons
                              name={isSelected ? "radio-button-on" : "radio-button-off"}
                              size={18}
                              color={isSelected ? colors.primary : colors.muted}
                            />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.addressChoiceLabel}>{addr.label || "Home"}</Text>
                              <Text style={styles.addressChoiceText}>
                                {[addr.line_1, addr.locality, addr.postal_code].filter(Boolean).join(", ")}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() => openAddressForm(addr)}
                              hitSlop={10}
                              style={styles.addressEditBtn}
                              accessibilityRole="button"
                              accessibilityLabel={`Edit ${addr.label || "address"}`}
                            >
                              <Ionicons name="create-outline" size={16} color={colors.primary} />
                              <Text style={styles.addressEditText}>Edit</Text>
                            </Pressable>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                    <Pressable onPress={() => openAddressForm(null)} style={styles.addNewAddrBtn}>
                      <Ionicons name="add" size={18} color={colors.primary} />
                      <Text style={styles.addNewAddrBtnText}>Add New Address</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* ================= SCREEN 2: DATE & TIME ================= */}
          {currentStep === "slot" && (
            <View style={styles.mainContainer}>
              <View style={styles.header}>
                <Pressable
                  onPress={handleStepBack}
                  style={styles.headerBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <Ionicons name="arrow-back" size={24} color={colors.ink} />
                </Pressable>
                <Text style={styles.headerTitleSlot}>Select date &amp; time</Text>
                <View style={{ width: 36 }} />
              </View>

              {slotsLoading ? (
                <View style={styles.slotCenter}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Text style={styles.loadingText}>Finding available times…</Text>
                </View>
              ) : slotsError && slots.length === 0 ? (
                <View style={styles.emptyCartBox}>
                  <Ionicons name="calendar-outline" size={48} color={colors.subtle} />
                  <Text style={styles.emptyCartSub}>{slotsError}</Text>
                  <Pressable onPress={openSlotPicker} style={styles.browseServicesBtn}>
                    <Text style={styles.browseServicesBtnText}>Try again</Text>
                  </Pressable>
                </View>
              ) : slotDays.length === 0 ? (
                <View style={styles.emptyCartBox}>
                  <Ionicons name="calendar-outline" size={48} color={colors.subtle} />
                  <Text style={styles.emptyCartTitle}>No slots available</Text>
                  <Text style={styles.emptyCartSub}>
                    There are no open slots for this address in the next two weeks. Please try a different
                    address or contact support.
                  </Text>
                </View>
              ) : (
                <>
                  <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.slotScrollContent}
                    showsVerticalScrollIndicator={false}
                  >
                    {/* Date */}
                    <Text style={styles.slotSectionTitle}>Date</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.daysRow}
                    >
                      {slotDays.map((day) => {
                        const isDaySelected = selectedDayKey === day.key;
                        return (
                          <Pressable
                            key={day.key}
                            onPress={() => {
                              setSelectedDayKey(day.key);
                              setSlotsError(null);
                            }}
                            style={[styles.dayChip, isDaySelected && styles.dayChipSelected]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isDaySelected }}
                            accessibilityLabel={day.full}
                          >
                            <Text
                              style={[styles.dayChipLabel, isDaySelected && styles.dayChipTextSelected]}
                              numberOfLines={1}
                            >
                              {day.label}
                            </Text>
                            <Text style={[styles.dayChipDate, isDaySelected && styles.dayChipTextSelected]}>
                              {day.date}
                            </Text>
                            <Text style={[styles.dayChipMonth, isDaySelected && styles.dayChipTextSelected]}>
                              {day.month}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    {/* Time, grouped by part of day */}
                    <Text style={[styles.slotSectionTitle, { marginTop: spacing.lg }]}>Time</Text>
                    {daySlotGroups.map((group) => (
                      <View key={group.part} style={styles.dayPartBlock}>
                        <View style={styles.dayPartHeader}>
                          <Ionicons name={DAY_PART_ICON[group.part]} size={16} color={colors.muted} />
                          <Text style={styles.dayPartTitle}>{group.part}</Text>
                        </View>
                        <View style={styles.timeGrid}>
                          {group.slots.map((slot) => {
                            const isActive = pickedSlot?.id === slot.id;
                            const label = formatSlotTime(slot.start_at);
                            return (
                              <Pressable
                                key={slot.id}
                                onPress={() => {
                                  setPickedSlot(slot);
                                  setSlotsError(null);
                                }}
                                disabled={preparing}
                                style={[
                                  styles.timePill,
                                  { width: timePillWidth },
                                  isActive && styles.timePillSelected,
                                ]}
                                accessibilityRole="button"
                                accessibilityState={{ selected: isActive }}
                                accessibilityLabel={label}
                              >
                                <Text style={[styles.timePillText, isActive && styles.timePillTextSelected]}>
                                  {label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ))}
                    {Boolean(slotsError) && <Text style={extra.error}>{slotsError}</Text>}
                  </ScrollView>

                  <View style={styles.slotBottomBar}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.slotSummaryLabel}>
                        {pickedSlot ? formatSlotDayLong(pickedSlot.start_at) : "Pick a time"}
                      </Text>
                      <Text style={styles.slotSummaryValue} numberOfLines={1}>
                        {pickedSlot
                          ? `${formatSlotTime(pickedSlot.start_at)}${
                              pickedSlot.end_at ? ` – ${formatSlotTime(pickedSlot.end_at)}` : ""
                            }`
                          : "No time selected"}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => pickedSlot && holdAndQuote(pickedSlot)}
                      disabled={!pickedSlot || preparing}
                      style={[styles.slotContinueBtn, (!pickedSlot || preparing) && { opacity: 0.5 }]}
                      accessibilityRole="button"
                      accessibilityLabel="Continue"
                    >
                      <Text style={styles.brandActionBtnText}>Continue</Text>
                    </Pressable>
                  </View>
                </>
              )}

              {preparing && (
                <View style={styles.loadingOverlay}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Text style={styles.loadingText}>Reserving your slot…</Text>
                </View>
              )}
            </View>
          )}

          {/* ================= SCREEN 3: CONFIRMED ================= */}
          {currentStep === "confirmed" && confirmedBooking && (
            <View style={styles.mainContainer}>
              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.confirmedContent}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.confirmedCheckCircle}>
                  <Ionicons name="checkmark" size={54} color={colors.white} />
                </View>

                <Text style={styles.confirmedHeading}>Booking Confirmed!</Text>
                <Text style={styles.bookingIdText}>Booking ID: {confirmedBooking.reference}</Text>

                <View style={styles.confirmedDetailsCard}>
                  <Text style={styles.confirmedCardLabel}>Your service is booked for</Text>
                  <Text style={styles.confirmedCardSchedule}>
                    {formatSlotDayLong(confirmedBooking.slot.start_at)}
                  </Text>
                  <Text style={styles.confirmedCardSlot}>
                    {formatSlotTime(confirmedBooking.slot.start_at)} – {formatSlotTime(confirmedBooking.slot.end_at)}
                  </Text>
                  <Text style={styles.confirmedCardAddress}>
                    {confirmedBooking.address?.line_1 || activeAddress?.line_1}
                  </Text>
                  <View style={styles.assignedTechRow}>
                    <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
                    <Text style={styles.assignedTechText}>
                      {confirmedBooking.technician?.name
                        ? `${confirmedBooking.technician.name} has been assigned`
                        : "We'll assign a verified professional and notify you"}
                    </Text>
                  </View>
                </View>

                <View style={styles.confirmedActions}>
                  <Pressable
                    onPress={() => {
                      closeCart();
                      setActiveTrackingBooking(confirmedBooking);
                      setActiveTab("bookings");
                    }}
                    style={styles.brandActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel="View Booking"
                  >
                    <Text style={styles.brandActionBtnText}>View Booking</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      closeCart();
                      setActiveTab("home");
                    }}
                    style={styles.secondaryActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Book Another Service"
                  >
                    <Text style={styles.secondaryActionBtnText}>Book Another Service</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          )}

          {isSubmitting && currentStep === "cart" && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Processing your booking…</Text>
            </View>
          )}
        </SwipeBackContainer>
      </SafeAreaView>

      <AddressFormModal
        visible={addressFormOpen}
        address={editingAddress}
        onClose={() => setAddressFormOpen(false)}
        onSaved={handleAddressSaved}
      />
      <InAppPageModal page={webPage} onClose={() => setWebPage(null)} />
      <CancellationPolicyModal
        visible={showPolicy}
        onClose={() => setShowPolicy(false)}
        terms={quote?.cancellation_terms}
      />

      <RazorpayCheckout
        visible={Boolean(paymentOrder)}
        order={paymentOrder}
        description={pendingBooking?.service || primary?.service.name || "NammaPros booking"}
        prefillContact={user?.phone_e164}
        onSuccess={handlePaymentSuccess}
        onDismiss={handlePaymentDismiss}
      />
    </Modal>
  );
}

const extra = StyleSheet.create({
  note: { fontSize: 12, color: colors.muted, marginTop: 6, lineHeight: 17 },
  error: {
    fontSize: 13,
    color: "#B42318",
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    lineHeight: 18,
  },
  link: { color: colors.primary, fontWeight: "700", textDecorationLine: "underline" },
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: Platform.OS === "android" ? Math.max(StatusBar.currentHeight || 28, 28) : 0,
  },
  mainContainer: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    height: 52,
  },
  headerBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
  },
  headerTitleSlot: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.ink,
    flex: 1,
    textAlign: "left",
    marginLeft: 4,
  },
  headerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F3EDE8",
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },

  // Contact Strip
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    gap: 10,
  },
  contactText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.ink,
    flex: 1,
  },
  contactChangeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  contactChangeText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },
  editContactBox: {
    backgroundColor: "#FDF7F8",
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 8,
  },
  editContactTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  editContactInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    color: colors.ink,
  },
  editContactActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 4,
  },
  editContactCancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editContactCancelText: {
    fontSize: 13,
    color: colors.muted,
  },
  editContactSaveBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  editContactSaveText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.white,
  },

  sectionDividerThick: {
    height: 8,
    backgroundColor: "#F4EFEA",
  },
  sectionDividerThin: {
    height: 1,
    backgroundColor: "#F0EAE4",
  },

  // Cart Items
  cartItemList: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
  },
  cartCard: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 12,
  },
  cartItemThumb: {
    width: 56,
    height: 56,
    borderRadius: radii.md,
    backgroundColor: "#F5F0EB",
    overflow: "hidden",
  },
  cartItemDetails: {
    flex: 1,
  },
  cartItemTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
    lineHeight: 18,
  },
  cartItemSubTitle: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  cartItemPrice: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 4,
  },
  cartItemStepper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAF5F2",
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: "#E6DDD6",
    overflow: "hidden",
  },
  stepperActionBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  stepperCount: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
    paddingHorizontal: 4,
  },

  emptyCartBox: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  emptyCartTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
  },
  emptyCartSub: {
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 18,
  },
  browseServicesBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radii.pill,
    marginTop: spacing.sm,
  },
  browseServicesBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "700",
  },

  // Payment Summary
  paymentSummarySection: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 12,
  },
  paymentSummaryHeading: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
    marginBottom: 4,
  },
  summaryLineRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryLineLabel: {
    fontSize: 14,
    color: "#44403C",
  },
  taxesAndFeeLabel: {
    fontSize: 14,
    color: "#44403C",
    textDecorationLine: "underline",
    textDecorationStyle: "dotted",
  },
  pricePairRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  strikeMrp: {
    fontSize: 13,
    color: colors.subtle,
    textDecorationLine: "line-through",
  },
  summaryLineValue: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.ink,
  },
  summaryDividerThin: {
    height: 1,
    backgroundColor: "#F0EAE4",
    marginVertical: 4,
  },
  boldTotalLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
  },
  boldTotalValue: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  boldPayableLabel: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  boldPayableValue: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.ink,
  },

  // Tip Section
  tipSection: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 10,
  },
  tipHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  tipChipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  tipChip: {
    minWidth: 64,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "#E2D9D2",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    position: "relative",
  },
  tipChipSelected: {
    borderColor: colors.primary,
    backgroundColor: "#FDF5F7",
  },
  tipChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  tipChipTextSelected: {
    color: colors.primary,
    fontWeight: "800",
  },
  popularTipBadge: {
    position: "absolute",
    bottom: -8,
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: "#86EFAC",
  },
  popularTipBadgeText: {
    fontSize: 8.5,
    fontWeight: "800",
    color: "#15803D",
  },
  customTipInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  customTipInput: {
    flex: 1,
    height: 38,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    fontSize: 13,
    backgroundColor: colors.surface,
  },
  applyTipBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    height: 38,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  applyTipBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
  tipDisclaimer: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 4,
  },

  // Cancellation Section
  cancellationSection: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 6,
  },
  cancellationHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  cancellationBody: {
    fontSize: 13,
    color: "#57534E",
    lineHeight: 18,
  },
  readPolicyLink: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
    textDecorationLine: "underline",
    marginTop: 2,
  },

  // Sticky Bottom Bar
  cartBottomBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 4,
  },
  bottomAddressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  bottomAddressText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.ink,
    flex: 1,
  },
  bottomSlotRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  bottomSlotText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.ink,
    flex: 1,
  },
  brandActionBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  brandActionBtnText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
  },
  legalDisclaimer: {
    fontSize: 11,
    color: colors.muted,
    textAlign: "center",
    marginTop: 2,
  },

  // Date & time screen
  slotCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  slotScrollContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: 40,
  },
  slotSectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  daysRow: {
    gap: 10,
    paddingVertical: 2,
  },
  dayChip: {
    width: 66,
    paddingVertical: 10,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: "#E2D9D0",
    backgroundColor: colors.surface,
    alignItems: "center",
    gap: 2,
  },
  dayChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  dayChipLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  dayChipDate: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.ink,
  },
  dayChipMonth: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.muted,
  },
  dayChipTextSelected: {
    color: colors.white,
  },
  dayPartBlock: {
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  dayPartHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  dayPartTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  timeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: TIME_GAP,
  },
  timePill: {
    height: 44,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: "#E2D9D0",
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  timePillSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  timePillText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.ink,
  },
  timePillTextSelected: {
    color: colors.primary,
    fontWeight: "800",
  },
  slotBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  slotSummaryLabel: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: "600",
  },
  slotSummaryValue: {
    fontSize: 15,
    color: colors.ink,
    fontWeight: "800",
    marginTop: 1,
  },
  slotContinueBtn: {
    height: 48,
    paddingHorizontal: 28,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  // Payment Screen Styles (Image 7)
  paymentHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  paymentHeaderTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  paymentHeaderSub: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
    marginTop: 2,
  },
  paymentScrollContent: {
    padding: spacing.md,
    paddingBottom: 60,
    gap: spacing.md,
  },
  paymentGroupHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    marginBottom: 4,
  },
  paymentGroupTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  mostPopularBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  mostPopularBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#15803D",
  },
  paymentGroupTitleStandalone: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 8,
    marginBottom: 4,
  },
  paymentGroupCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: "#EAE3DC",
    overflow: "hidden",
  },
  paymentMethodRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  paymentMethodLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  paymentIconSquare: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: "#F3EDE8",
    alignItems: "center",
    justifyContent: "center",
  },
  paymentMethodName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  cashbackSub: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 2,
    maxWidth: 240,
  },
  paymentMethodDivider: {
    height: 1,
    backgroundColor: "#F2EBE5",
    marginLeft: 58,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 255, 255, 0.8)",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },

  // Address Modal Box
  addressModalBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "flex-end",
  },
  addressModalBox: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    gap: 12,
  },
  addressModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  addressModalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  addressChoiceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: radii.md,
    borderBottomWidth: 1,
    borderBottomColor: "#F4EFEA",
  },
  addressChoiceCardActive: {
    backgroundColor: "#FAF5F2",
  },
  addressChoiceLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  addressChoiceText: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  addressEditBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addressEditText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.primary,
  },
  addNewAddrBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
  },
  addNewAddrBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  newAddrInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    padding: 8,
    fontSize: 13,
  },

  // Confirmed Screen
  confirmedContent: {
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
  },
  confirmedCheckCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xl,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  confirmedHeading: {
    fontSize: 22,
    fontWeight: "900",
    color: colors.ink,
  },
  bookingIdText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
    backgroundColor: "#FDF5F7",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  confirmedDetailsCard: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: "#EAE3DC",
    gap: 4,
    marginTop: spacing.sm,
  },
  confirmedCardLabel: {
    fontSize: 12,
    color: colors.muted,
    textTransform: "uppercase",
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  confirmedCardSchedule: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 2,
  },
  confirmedCardSlot: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },
  confirmedCardAddress: {
    fontSize: 13,
    color: colors.inkSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  assignedTechRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F4EFEA",
  },
  assignedTechText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
    flex: 1,
  },
  confirmedActions: {
    width: "100%",
    gap: 10,
    marginTop: spacing.lg,
  },
  secondaryActionBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "#E2D9D0",
    borderRadius: radii.md,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryActionBtnText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "700",
  },
});
