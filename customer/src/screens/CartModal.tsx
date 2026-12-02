import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  Linking,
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
import * as Location from "expo-location";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "../api";
import { getServiceListImage } from "../assets";
import { RazorpayCheckout, type RazorpayOrder, type RazorpaySuccess } from "../components/RazorpayCheckout";
import { formatInr } from "../components/ServiceCard";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import { LEGAL } from "../config";
import { MAX_ITEM_QUANTITY, useApp } from "../state/AppContext";
import { colors, radii, spacing } from "../theme";
import type { Address, Booking, Hold, Quote, ResolvedLocation, Slot } from "../types";
import { displayIndianPhoneNumber } from "../utils/phone";
import { groupSlotsByDay, formatSlotTime, formatSlotDayLong, newIdempotencyKey } from "../utils/checkout";

export type CheckoutStep = "cart" | "slot" | "confirmed";

/** Cities NammaPros serves; both are in Tamil Nadu. */
const STATE_FOR_CITY: Record<string, string> = { Chennai: "Tamil Nadu", Coimbatore: "Tamil Nadu" };

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message && !err.message.startsWith("Request failed")) return err.message;
  return fallback;
}

export function CartModal() {
  const {
    isCartOpen,
    setIsCartOpen,
    cartItems,
    cartTotalPaise,
    updateQuantity,
    clearCart,
    selectedCity,
    selectedPincode,
    setActiveTab,
    user,
    setIsAuthOpen,
    savedAddresses,
    selectedAddressId,
    setSelectedAddressId,
    addSavedAddress,
    refreshAddresses,
    setActiveTrackingBooking,
    notifyBookingsChanged,
    selectedLocation,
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

  // Address picker / form
  const [showAddressPicker, setShowAddressPicker] = useState(false);
  const [showAddAddressForm, setShowAddAddressForm] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addrName, setAddrName] = useState("");
  const [addrHouse, setAddrHouse] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrLocality, setAddrLocality] = useState("");
  const [addrLandmark, setAddrLandmark] = useState("");
  const [addrPincode, setAddrPincode] = useState("");
  // Address detected from GPS in this form (coordinates are saved with the address).
  const [gpsLocation, setGpsLocation] = useState<ResolvedLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);

  // Keyboard: the address panel moves to the top so its fields stay visible.
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvt, (e) => setKeyboardHeight(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const keyboardOpen = keyboardHeight > 0;
  // Space for the form between the panel header and the keyboard.
  const addressFormMaxHeight = keyboardOpen
    ? Math.max(160, windowHeight - keyboardHeight - insets.top - 140)
    : 420;

  // Confirm + payment
  const idempotencyKey = useRef<string>(newIdempotencyKey());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingBooking, setPendingBooking] = useState<Booking | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<RazorpayOrder | null>(null);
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
      setShowAddAddressForm(false);
      return;
    }
    if (currentStep === "slot") setCurrentStep("cart");
    else closeCart();
  };

  // ---------------------------------------------------------------- addresses
  const openAddAddress = () => {
    setAddrName(user?.name || "");
    // Pre-fill from the place picked in location search (Google Maps via backend).
    const loc = selectedLocation;
    setAddrHouse(loc?.house_flat || "");
    setAddrStreet(loc?.street || "");
    setAddrLocality(loc?.locality || "");
    setAddrPincode(loc?.postal_code || selectedPincode || "");
    setGpsLocation(null);
    setLocateError(null);
    setShowAddAddressForm(true);
  };

  /** Fills the form from the phone's GPS via the backend's Google Maps reverse geocoding. */
  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setLocateError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setLocateError("Allow location access to fill your address automatically, or type it below.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const loc = await api.locationReverseGeocode(pos.coords.latitude, pos.coords.longitude);
      setGpsLocation({
        ...loc,
        latitude: loc.latitude ?? pos.coords.latitude,
        longitude: loc.longitude ?? pos.coords.longitude,
      });
      if (loc.house_flat) setAddrHouse(loc.house_flat);
      if (loc.street) setAddrStreet(loc.street);
      if (loc.locality) setAddrLocality(loc.locality);
      if (loc.postal_code) setAddrPincode(loc.postal_code);
      if (loc.city && loc.city.toLowerCase() !== selectedCity.toLowerCase()) {
        setLocateError(`This location is in ${loc.city}. NammaPros serves Chennai and Coimbatore.`);
      }
    } catch (err) {
      setLocateError(errorMessage(err, "Couldn't detect your location. Please type your address."));
    } finally {
      setLocating(false);
    }
  };

  const handleCreateNewAddress = async () => {
    const pin = addrPincode.trim();
    if (!addrName.trim() || !addrHouse.trim() || !addrStreet.trim() || !addrLocality.trim()) {
      Alert.alert("Missing details", "Please fill in name, house/flat, street and area.");
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      Alert.alert("Invalid PIN code", "Please enter a 6-digit PIN code.");
      return;
    }
    setSavingAddress(true);
    try {
      const created = await api.createAddress({
        label: "Home",
        contact_name: addrName.trim(),
        contact_phone: user?.phone_e164 || "",
        house_flat: addrHouse.trim(),
        street: addrStreet.trim(),
        locality: addrLocality.trim(),
        city: selectedCity,
        state: STATE_FOR_CITY[selectedCity] ?? "Tamil Nadu",
        postal_code: pin,
        ...(addrLandmark.trim() ? { landmark: addrLandmark.trim() } : {}),
        // Map coordinates help dispatch, but only when the PIN still matches the searched place.
        ...(gpsLocation?.latitude != null && gpsLocation.postal_code === pin
          ? { latitude: gpsLocation.latitude, longitude: gpsLocation.longitude }
          : selectedLocation?.latitude != null && selectedLocation.postal_code === pin
            ? { latitude: selectedLocation.latitude, longitude: selectedLocation.longitude }
            : {}),
        is_default: savedAddresses.length === 0,
      });
      addSavedAddress(created);
      setShowAddAddressForm(false);
      setShowAddressPicker(false);
      setAddrHouse("");
      setAddrStreet("");
      setAddrLocality("");
      setAddrLandmark("");
    } catch (err) {
      Alert.alert("Could not save address", errorMessage(err, "Please check the details and try again."));
    } finally {
      setSavingAddress(false);
    }
  };

  // -------------------------------------------------------------------- slots
  const openSlotPicker = async () => {
    if (!primary || !activeAddress) return;
    setCurrentStep("slot");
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
    setHold(null);
    setQuote(null);
    setSelectedSlot(null);
    clearCart();
    notifyBookingsChanged();
  };

  const openPayment = async (target: Booking) => {
    setIsSubmitting(true);
    setPayNote(null);
    try {
      const order = await api.paymentOrder(target.id);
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
    setPayNote(failure ?? "Payment window closed. Check the status before trying again.");
  };

  const handleConfirm = async () => {
    if (!hold || !quote) return;
    if (pendingBooking) {
      if (pendingBooking.payment_attempt_unresolved) return refreshPaymentStatus(pendingBooking);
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
          ? pendingBooking.payment_attempt_unresolved
            ? "Check payment status"
            : `Retry payment ${formatInr(payNow)}`
          : payNow > 0
            ? `Confirm & pay ${balanceAfterService > 0 ? "advance " : ""}${formatInr(payNow)}`
            : "Confirm booking";

  const onPrimaryAction = () => {
    if (!user) return setIsAuthOpen(true);
    if (!activeAddress) {
      setShowAddressPicker(true);
      openAddAddress();
      return;
    }
    if (!quote) return void openSlotPicker();
    void handleConfirm();
  };

  const slotDays = groupSlotsByDay(slots);
  const daySlots = slotDays.find((d) => d.key === selectedDayKey)?.slots ?? [];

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
                      <Text style={styles.cancellationHeading}>Cancellation policy</Text>
                      <Text style={styles.cancellationBody}>
                        Cancellation and rescheduling terms depend on the service and are shown on your booking.
                      </Text>
                      <Pressable onPress={() => Linking.openURL(LEGAL.cancellationPolicyUrl)}>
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
                  {Boolean(pendingBooking) && !pendingBooking?.payment_attempt_unresolved && (
                    <Pressable onPress={() => pendingBooking && refreshPaymentStatus(pendingBooking)}>
                      <Text style={[styles.readPolicyLink, { textAlign: "center", marginTop: 6 }]}>
                        Already paid? Check status
                      </Text>
                    </Pressable>
                  )}
                  {Boolean(quote) && (
                    <Text style={styles.legalDisclaimer}>
                      By proceeding, you agree to our{" "}
                      <Text style={extra.link} onPress={() => Linking.openURL(LEGAL.termsUrl)}>Terms</Text>,{" "}
                      <Text style={extra.link} onPress={() => Linking.openURL(LEGAL.privacyPolicyUrl)}>Privacy Policy</Text> and{" "}
                      <Text style={extra.link} onPress={() => Linking.openURL(LEGAL.cancellationPolicyUrl)}>
                        Cancellation Policy
                      </Text>
                      .
                    </Text>
                  )}
                </View>
              )}

              {/* Address picker */}
              {Boolean(showAddressPicker) && (
                <View
                  style={[
                    styles.addressModalBackdrop,
                    keyboardOpen && { justifyContent: "flex-start", paddingTop: insets.top + spacing.md },
                  ]}
                >
                  <View style={[styles.addressModalBox, keyboardOpen && styles.addressModalBoxTop]}>
                    <View style={styles.addressModalHeader}>
                      <Text style={styles.addressModalTitle}>
                        {showAddAddressForm ? "Add address" : "Select Address"}
                      </Text>
                      <Pressable
                        onPress={() => {
                          setShowAddressPicker(false);
                          setShowAddAddressForm(false);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                      >
                        <Ionicons name="close" size={22} color={colors.ink} />
                      </Pressable>
                    </View>

                    {!showAddAddressForm ? (
                      <>
                        <ScrollView style={{ maxHeight: 220 }}>
                          {savedAddresses.length === 0 && (
                            <Text style={extra.note}>No saved addresses yet.</Text>
                          )}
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
                                  <Text style={styles.addressChoiceText}>{addr.line_1}</Text>
                                </View>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                        <Pressable onPress={openAddAddress} style={styles.addNewAddrBtn}>
                          <Ionicons name="add" size={18} color={colors.primary} />
                          <Text style={styles.addNewAddrBtnText}>Add New Address</Text>
                        </Pressable>
                      </>
                    ) : (
                      <ScrollView style={{ maxHeight: addressFormMaxHeight }} keyboardShouldPersistTaps="handled">
                        <View style={{ marginTop: 10, gap: 8 }}>
                          <Pressable
                            onPress={handleUseCurrentLocation}
                            disabled={locating}
                            style={[styles.useLocationBtn, locating && { opacity: 0.6 }]}
                            accessibilityRole="button"
                            accessibilityLabel="Use my current location"
                          >
                            {locating ? (
                              <ActivityIndicator size="small" color={colors.primary} />
                            ) : (
                              <Ionicons name="locate" size={18} color={colors.primary} />
                            )}
                            <Text style={styles.useLocationText}>
                              {locating ? "Detecting your address…" : "Use my current location"}
                            </Text>
                          </Pressable>
                          {Boolean(locateError) && <Text style={extra.note}>{locateError}</Text>}
                          <TextInput placeholder="Contact name" placeholderTextColor={colors.subtle} value={addrName} onChangeText={setAddrName} style={styles.newAddrInput} autoComplete="name" />
                          <TextInput placeholder="House / Flat no." placeholderTextColor={colors.subtle} value={addrHouse} onChangeText={setAddrHouse} style={styles.newAddrInput} />
                          <TextInput placeholder="Street" placeholderTextColor={colors.subtle} value={addrStreet} onChangeText={setAddrStreet} style={styles.newAddrInput} />
                          <TextInput placeholder="Area / Locality" placeholderTextColor={colors.subtle} value={addrLocality} onChangeText={setAddrLocality} style={styles.newAddrInput} />
                          <TextInput placeholder="Landmark (optional)" placeholderTextColor={colors.subtle} value={addrLandmark} onChangeText={setAddrLandmark} style={styles.newAddrInput} />
                          <TextInput placeholder="PIN code" placeholderTextColor={colors.subtle} value={addrPincode} onChangeText={(t) => setAddrPincode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" style={styles.newAddrInput} />
                          <Text style={extra.note}>City: {selectedCity}</Text>
                          <Pressable
                            onPress={handleCreateNewAddress}
                            disabled={savingAddress}
                            style={[styles.saveNewAddrBtn, savingAddress && { opacity: 0.6 }]}
                          >
                            {savingAddress ? (
                              <ActivityIndicator color={colors.white} />
                            ) : (
                              <Text style={styles.saveNewAddrBtnText}>Save & Select</Text>
                            )}
                          </Pressable>
                        </View>
                      </ScrollView>
                    )}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* ================= SCREEN 2: SLOT ================= */}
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
                <Text style={styles.headerTitleSlot}>When should the professional arrive?</Text>
                <View style={{ width: 36 }} />
              </View>

              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.slotScrollContent}
                showsVerticalScrollIndicator={false}
              >
                {slotsLoading ? (
                  <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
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
                  <View style={[styles.arrivalTypeCard, styles.arrivalTypeCardSelected, { flexDirection: "column", alignItems: "stretch" }]}>
                    <Text style={styles.arrivalCardTitle}>Select your preferred day & time</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.daysRow}>
                      {slotDays.map((day) => {
                        const isDaySelected = selectedDayKey === day.key;
                        return (
                          <Pressable
                            key={day.key}
                            onPress={() => setSelectedDayKey(day.key)}
                            style={[styles.dayBox, isDaySelected && styles.dayBoxSelected]}
                            accessibilityRole="button"
                            accessibilityLabel={day.full}
                          >
                            <Text style={[styles.dayBoxLabel, isDaySelected && styles.dayBoxLabelSelected]}>
                              {day.label}
                            </Text>
                            <Text style={[styles.dayBoxDate, isDaySelected && styles.dayBoxDateSelected]}>
                              {day.date}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    <View style={styles.dottedDivider} />
                    <Text style={styles.startTimeSectionHeading}>Select start time of service</Text>

                    <View style={styles.slotsGrid3Col}>
                      {daySlots.map((slot) => {
                        const isActive = selectedSlot?.id === slot.id;
                        const label = formatSlotTime(slot.start_at);
                        return (
                          <Pressable
                            key={slot.id}
                            onPress={() => holdAndQuote(slot)}
                            disabled={preparing}
                            style={[styles.slotPill3Col, isActive && styles.slotPill3ColSelected]}
                            accessibilityRole="button"
                            accessibilityLabel={label}
                          >
                            <Text style={[styles.slotPill3ColText, isActive && styles.slotPill3ColTextSelected]}>
                              {label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {Boolean(slotsError) && <Text style={extra.error}>{slotsError}</Text>}
                  </View>
                )}
              </ScrollView>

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

  // Slot Screen Styles (Image 5)
  slotScrollContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: 40,
  },
  arrivalTypeCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1.5,
    borderColor: "#E5DDD5",
    gap: 12,
  },
  arrivalTypeCardSelected: {
    borderColor: colors.primary,
  },
  arrivalCardLeft: {
    gap: 4,
    flex: 1,
  },
  instantBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  instantBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#15803D",
  },
  arrivalCardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  arrivalCardSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  radioOutline: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#A8A29E",
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  scheduleHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  daysRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  dayBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: "#E2D9D0",
    alignItems: "center",
    paddingVertical: 12,
    gap: 4,
  },
  dayBoxSelected: {
    borderColor: colors.primary,
    backgroundColor: "#FDF5F7",
  },
  dayBoxLabel: {
    fontSize: 13,
    color: "#57534E",
    fontWeight: "600",
  },
  dayBoxLabelSelected: {
    color: colors.primary,
    fontWeight: "800",
  },
  dayBoxDate: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  dayBoxDateSelected: {
    color: colors.primary,
  },
  dottedDivider: {
    height: 1,
    borderWidth: 0.8,
    borderColor: "#E5DDD5",
    borderStyle: "dashed",
    marginVertical: 14,
  },
  startTimeSectionHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    marginBottom: 10,
  },
  slotsGrid3Col: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  slotPill3Col: {
    width: "31%",
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: "#E2D9D0",
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  slotPill3ColSelected: {
    borderColor: colors.primary,
    backgroundColor: "#FDF5F7",
  },
  slotPill3ColText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.ink,
  },
  slotPill3ColTextSelected: {
    color: colors.primary,
    fontWeight: "800",
  },
  slotBottomBar: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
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
  addressModalBoxTop: {
    marginHorizontal: spacing.sm,
    borderRadius: radii.xl,
  },
  useLocationBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  useLocationText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 14,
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
    paddingVertical: 10,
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
  saveNewAddrBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingVertical: 8,
    alignItems: "center",
  },
  saveNewAddrBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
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
