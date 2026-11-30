import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api";
import { getServiceListImage } from "../assets";
import { formatInr } from "../components/ServiceCard";
import { RazorpayCheckout } from "../components/RazorpayCheckout";
import type { PaymentResult } from "../components/RazorpayCheckout.native";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import { useApp } from "../state/AppContext";
import { colors, radii, spacing } from "../theme";
import type { Address, Booking, Quote, Slot } from "../types";

export type CheckoutStep = "cart" | "slot" | "payment" | "confirmed";

function getScheduleDays() {
  return Array.from({ length: 3 }, (_, index) => {
    const day = new Date();
    day.setDate(day.getDate() + index + 1);
    const date = String(day.getDate()).padStart(2, "0");
    const isoDate = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${date}`;
    return {
      label: index === 0 ? "Tomorrow" : day.toLocaleDateString("en-IN", { weekday: "short" }),
      date,
      full: day.toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" }),
      isoDate,
    };
  });
}

export function CartModal() {
  const {
    isCartOpen,
    setIsCartOpen,
    cartItems,
    cartTotalPaise,
    updateQuantity,
    removeFromCart,
    clearCart,
    selectedCity,
    selectedPincode,
    setActiveTab,
    user,
    setIsAuthOpen,
    savedAddresses,
    selectedAddressId,
    setSelectedAddressId,
    setActiveTrackingBooking,
  } = useApp();

  const [currentStep, setCurrentStep] = useState<CheckoutStep>("cart");

  // Contact Info State
  const [contactName, setContactName] = useState(user?.name || "");
  const [contactPhone, setContactPhone] = useState(user?.phone_e164 || "");
  const [isEditingContact, setIsEditingContact] = useState(false);

  // Slot Selection State (matching Image 5)
  const [isSlotSelected, setIsSlotSelected] = useState(false);
  const [scheduleDays] = useState(getScheduleDays);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [selectedSlotStr, setSelectedSlotStr] = useState("11:45 AM");
  const [availableSlots, setAvailableSlots] = useState<Slot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [serverAddresses, setServerAddresses] = useState<Address[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [holdId, setHoldId] = useState<string | null>(null);
  const [pendingBooking, setPendingBooking] = useState<Booking | null>(null);
  const [confirmationKey, setConfirmationKey] = useState("");
  const [paymentOrder, setPaymentOrder] = useState<{ order_id: string; key_id: string; amount_paise: number; currency: string } | null>(null);

  // Tip Selection State (matching Image 4 & 6)

  // Address Modal & Submission State
  const [showAddressPicker, setShowAddressPicker] = useState(false);
  const [showAddAddressForm, setShowAddAddressForm] = useState(false);
  const [newAddressText, setNewAddressText] = useState("");
  const [newStreet, setNewStreet] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  useEffect(() => {
    if (user) {
      setContactName(user.name || "Customer");
      setContactPhone(user.phone_e164 || "");
    }
  }, [user]);

  useEffect(() => {
    if (!isCartOpen || !user) return;
    api.bookingAddresses().then((result) => setServerAddresses(result.addresses)).catch(() => setServerAddresses([]));
  }, [isCartOpen, user]);

  useEffect(() => {
    if (!isCartOpen || currentStep !== "slot" || !cartItems[0]) return;
    let active = true;
    setSlotsLoading(true);
    api.publicSlots({ package_id: cartItems[0].pkg.id, postal_code: activeAddress.postal_code || selectedPincode, city: activeAddress.city || selectedCity })
      .then((result) => { if (active) setAvailableSlots(result.slots.filter((slot) => (slot.remaining ?? 1) > 0)); })
      .catch(() => { if (active) setAvailableSlots([]); })
      .finally(() => { if (active) setSlotsLoading(false); });
    return () => { active = false; };
  }, [isCartOpen, currentStep, cartItems[0]?.pkg.id, selectedPincode, selectedCity, selectedAddressId, serverAddresses]);

  if (!isCartOpen) return null;

  const activeAddress =
    serverAddresses.find((a) => a.id === selectedAddressId) || serverAddresses[0] ||
    savedAddresses.find((a) => a.id === selectedAddressId) || savedAddresses[0] || {
      id: "default-addr",
      label: "Home",
      line_1: "10, 2nd Cross Rd, Kallumantapa, Horamavu",
      city: selectedCity || "Bengaluru",
      postal_code: selectedPincode || "560043",
    };

  // Financial Calculations matching reference images
  const itemTotalPaise = cartTotalPaise;
  const totalAmountPaise = quote?.total_paise ?? itemTotalPaise;
  const amountToPayPaise = quote?.advance_paise ?? 0;
  const remainingBalancePaise = quote?.remaining_balance_paise ?? Math.max(0, totalAmountPaise - amountToPayPaise);

  const currentScheduledSummary = `${scheduleDays[selectedDayIdx].full} - ${selectedSlotStr}`;
  const daySlots = availableSlots.filter((slot) =>
    new Date(slot.start_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) === scheduleDays[selectedDayIdx].isoDate
  );
  const formatSlot = (slot: Slot) => new Date(slot.start_at).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true,
  });
  const resetCheckout = () => {
    setQuote(null);
    setHoldId(null);
    setPendingBooking(null);
    setPaymentOrder(null);
    setConfirmationKey("");
    setSelectedSlotId(null);
    setIsSlotSelected(false);
  };

  const handleStepBack = () => {
    if (currentStep === "cart" || currentStep === "confirmed") {
      setIsCartOpen(false);
      setCurrentStep("cart");
      if (currentStep === "confirmed") resetCheckout();
    } else if (currentStep === "slot") {
      setCurrentStep("cart");
    } else if (currentStep === "payment") {
      setCurrentStep("cart");
    }
  };

  const handleSaveContact = () => {
    if (!contactName.trim() || !contactPhone.trim()) {
      Alert.alert("Missing details", "Please enter valid contact name and phone number.");
      return;
    }
    setIsEditingContact(false);
  };

  const handleCreateNewAddress = async () => {
    if (!newAddressText.trim() || !newStreet.trim()) {
      Alert.alert("Missing Address", "Enter your house or flat number and street.");
      return;
    }
    const address: Omit<Address, "id"> = {
      label: "Home",
      contact_name: contactName,
      contact_phone: contactPhone.replace(/\s/g, ""),
      house_flat: newAddressText.trim(),
      street: newStreet.trim(),
      locality: selectedCity,
      city: selectedCity,
      state: "Tamil Nadu",
      postal_code: selectedPincode,
      line_1: `${newAddressText.trim()}, ${newStreet.trim()}`,
      is_default: false,
    };
    if (!user) { setIsAuthOpen(true); return; }
    try {
      const newAddr = await api.bookingCreateAddress(address);
      setServerAddresses((previous) => [newAddr, ...previous]);
      setSelectedAddressId(newAddr.id);
      setShowAddAddressForm(false);
      setShowAddressPicker(false);
      setNewAddressText("");
      setNewStreet("");
    } catch (error) {
      Alert.alert("Could not save address", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const handleProceedFromSlot = () => {
    if (!selectedSlotId) {
      Alert.alert("Select an available time", "Choose one of the available service slots.");
      return;
    }
    setIsSlotSelected(true);
    setCurrentStep("cart");
  };

  const handlePrepareCheckout = async () => {
    if (isSubmitting) return;
    if (pendingBooking) {
      Alert.alert("Booking already started", `Booking ${pendingBooking.reference} is waiting for payment. Complete it or check its status in Bookings.`);
      setCurrentStep("payment");
      return;
    }
    if (!user) { setIsCartOpen(false); setIsAuthOpen(true); return; }
    if (!selectedSlotId || !cartItems.length) { setCurrentStep("slot"); return; }
    if (!serverAddresses.some((address) => address.id === activeAddress.id)) {
      Alert.alert("Add a service address", "Save your address before checkout.");
      setShowAddressPicker(true);
      return;
    }
    setIsSubmitting(true);
    try {
      const hold = await api.createHold(cartItems[0].pkg.id, activeAddress.id, selectedSlotId);
      const items = cartItems.map((item) => ({ package_id: item.pkg.id, quantity: item.quantity }));
      const nextQuote = await api.quote(hold.id, items.length > 1 || items[0].quantity > 1 ? items : undefined);
      setHoldId(hold.id);
      setQuote(nextQuote);
      setConfirmationKey(`mobile-booking-${hold.id}`);
      setCurrentStep("payment");
    } catch (error) {
      Alert.alert("Checkout unavailable", error instanceof Error ? error.message : "Please choose another slot and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProcessPayment = async () => {
    if (!quote || !holdId || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const booking = pendingBooking || await api.confirmBooking({
        hold_id: holdId, quote_id: quote.id, accepted_total_paise: quote.total_paise,
        key: confirmationKey,
      });
      setPendingBooking(booking);
      if (booking.status === "CONFIRMED_UNPAID" && quote.advance_paise === 0) {
        setConfirmedBooking(booking);
        setCurrentStep("confirmed");
        clearCart();
      } else {
        if (pendingBooking) {
          const latest = await api.verifiedBooking(booking.id);
          if (latest.status === "CONFIRMED") {
            setConfirmedBooking(latest);
            setCurrentStep("confirmed");
            clearCart();
            return;
          }
          if (latest.payment_attempt_unresolved) {
            throw new Error("A payment attempt is being checked. Open Bookings to review its status before paying again.");
          }
        }
        const order = await api.paymentOrder(booking.id);
        if (order.amount_paise !== quote.advance_paise || order.currency !== quote.currency) {
          throw new Error("Payment amount changed. Please contact support before paying.");
        }
        setPaymentOrder(order);
      }
    } catch (error) {
      Alert.alert("Payment unavailable", error instanceof Error ? error.message : "Please try again.");
    } finally { setIsSubmitting(false); }
  };

  const handlePaymentSuccess = async (result: PaymentResult) => {
    setPaymentOrder(null);
    if (!pendingBooking) return;
    setIsSubmitting(true);
    try {
      await api.verifyPayment(pendingBooking.id, result);
      const latest = await api.verifiedBooking(pendingBooking.id);
      setPendingBooking(latest);
      if (latest.status === "CONFIRMED") {
        setConfirmedBooking(latest);
        setCurrentStep("confirmed");
        clearCart();
      } else {
        Alert.alert("Payment processing", "Your payment is being verified. Check your booking before trying again.");
      }
    } catch {
      Alert.alert("Payment verification pending", "Check your booking status before trying to pay again.");
    } finally { setIsSubmitting(false); }
  };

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
          {/* ========================================================
              SCREEN 1: YOUR CART (MATCHING IMAGES 4 & 6)
              ======================================================== */}
          {currentStep === "cart" && (
            <View style={styles.mainContainer}>
              {/* Top Navigation Header */}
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
                {/* 1. Contact Info Strip */}
                <View style={styles.contactRow}>
                  <Ionicons name="call-outline" size={20} color={colors.ink} />
                  <Text style={styles.contactText} numberOfLines={1}>
                    {contactName}, {contactPhone}
                  </Text>
                  <Pressable
                    onPress={() => setIsEditingContact(true)}
                    style={styles.contactChangeBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Change contact details"
                  >
                    <Text style={styles.contactChangeText}>Change</Text>
                  </Pressable>
                </View>

                {/* Edit Contact Inline Dialog */}
                {Boolean(isEditingContact) && (
                  <View style={styles.editContactBox}>
                    <Text style={styles.editContactTitle}>Update Contact Details</Text>
                    <TextInput
                      placeholder="Full Name"
                      placeholderTextColor={colors.subtle}
                      value={contactName}
                      onChangeText={setContactName}
                      style={styles.editContactInput}
                    />
                    <TextInput
                      placeholder="Phone Number (+91-...)"
                      placeholderTextColor={colors.subtle}
                      value={contactPhone}
                      onChangeText={setContactPhone}
                      keyboardType="phone-pad"
                      style={styles.editContactInput}
                    />
                    <View style={styles.editContactActions}>
                      <Pressable
                        onPress={() => setIsEditingContact(false)}
                        style={styles.editContactCancelBtn}
                      >
                        <Text style={styles.editContactCancelText}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        onPress={handleSaveContact}
                        style={styles.editContactSaveBtn}
                      >
                        <Text style={styles.editContactSaveText}>Save</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                <View style={styles.sectionDividerThick} />

                {/* 2. Cart Items List */}
                {cartItems.length === 0 ? (
                  <View style={styles.emptyCartBox}>
                    <Ionicons name="cart-outline" size={56} color={colors.subtle} />
                    <Text style={styles.emptyCartTitle}>Your cart is empty</Text>
                    <Text style={styles.emptyCartSub}>
                      Browse verified NammaPros home services and add inspection or repair packages.
                    </Text>
                    <Pressable
                      onPress={() => {
                        setIsCartOpen(false);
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
                      const itemPaise =
                        item.pkg.price_paise ?? item.service.starting_price_paise ?? 126000;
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
                            <Text style={styles.cartItemSubTitle}>
                              {item.pkg.name || "Standard Inspection"}
                            </Text>
                            <Text style={styles.cartItemPrice}>
                              {formatInr(itemPaise)}
                            </Text>
                          </View>
                          <View style={styles.cartItemStepper}>
                            <Pressable
                              onPress={() =>
                                updateQuantity(item.service.id, item.pkg.id, -1)
                              }
                              style={styles.stepperActionBtn}
                            >
                              <Ionicons name="remove" size={14} color={colors.primary} />
                            </Pressable>
                            <Text style={styles.stepperCount}>{item.quantity}</Text>
                            <Pressable
                              onPress={() =>
                                updateQuantity(item.service.id, item.pkg.id, 1)
                              }
                              style={styles.stepperActionBtn}
                            >
                              <Ionicons name="add" size={14} color={colors.primary} />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {/* 3. Payment Summary (matching Image 4 & 6) */}
                <View style={styles.paymentSummarySection}>
                  <Text style={styles.paymentSummaryHeading}>Payment summary</Text>

                  <View style={styles.summaryLineRow}>
                    <Text style={styles.summaryLineLabel}>Item total</Text>
                    <Text style={styles.summaryLineValue}>{formatInr(itemTotalPaise)}</Text>
                  </View>

                  <View style={styles.summaryDividerThin} />

                  <View style={styles.summaryLineRow}>
                    <Text style={styles.boldTotalLabel}>Total amount</Text>
                    <Text style={styles.boldTotalValue}>
                      {formatInr(totalAmountPaise)}
                    </Text>
                  </View>

                  <View style={styles.summaryLineRow}>
                    <Text style={styles.boldPayableLabel}>Advance due now</Text>
                    <Text style={styles.boldPayableValue}>
                      {quote ? formatInr(amountToPayPaise) : "Shown at checkout"}
                    </Text>
                  </View>
                  {quote && <View style={styles.summaryLineRow}>
                    <Text style={styles.summaryLineLabel}>Balance at visit</Text>
                    <Text style={styles.summaryLineValue}>{formatInr(remainingBalancePaise)}</Text>
                  </View>}
                </View>

                <View style={styles.sectionDividerThick} />

                <View style={styles.sectionDividerThick} />

                {/* 5. Cancellation Policy (matching Image 4 & 6) */}
                <View style={styles.cancellationSection}>
                  <Text style={styles.cancellationHeading}>Cancellation policy</Text>
                  <Text style={styles.cancellationBody}>
                    Free cancellations if done more than 12 hrs before the service. A
                    fee will be charged otherwise.
                  </Text>
                  <Pressable
                    onPress={() =>
                      Alert.alert(
                        "NammaPros Cancellation Policy",
                        "• Free cancellation up to 12 hours prior to the slot.\n• Rescheduling is completely free anytime.\n• 100% refund for unfulfilled requests."
                      )
                    }
                  >
                    <Text style={styles.readPolicyLink}>Read full policy</Text>
                  </Pressable>
                </View>
              </ScrollView>

              {/* 6. Sticky Bottom Bar (Image 4 vs Image 6) */}
              <View style={styles.cartBottomBar}>
                {/* Row 1: Address selection */}
                <Pressable
                  onPress={() => setShowAddressPicker(true)}
                  style={styles.bottomAddressRow}
                  accessibilityRole="button"
                  accessibilityLabel="Change address"
                >
                  <Ionicons name="home-outline" size={18} color={colors.ink} />
                  <Text style={styles.bottomAddressText} numberOfLines={1}>
                    {activeAddress.label || "Home"} - {activeAddress.line_1}
                  </Text>
                  <Ionicons name="pencil-outline" size={16} color={colors.ink} />
                </Pressable>

                {/* Row 2: Selected Slot (Only appears after slot is selected, matching Image 6) */}
                {Boolean(isSlotSelected) && (
                  <Pressable
                    onPress={() => setCurrentStep("slot")}
                    style={styles.bottomSlotRow}
                    accessibilityRole="button"
                    accessibilityLabel="Change scheduled time"
                  >
                    <Ionicons name="time-outline" size={18} color={colors.ink} />
                    <Text style={styles.bottomSlotText} numberOfLines={1}>
                      {currentScheduledSummary}
                    </Text>
                    <Ionicons name="pencil-outline" size={16} color={colors.ink} />
                  </Pressable>
                )}

                {/* Row 3: Action Button in NammaPros Burgundy */}
                {!isSlotSelected ? (
                  <Pressable
                    onPress={() => setCurrentStep("slot")}
                    style={styles.brandActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Select slot"
                  >
                    <Text style={styles.brandActionBtnText}>Select slot</Text>
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      onPress={handlePrepareCheckout}
                      style={styles.brandActionBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Proceed to pay"
                    >
                      <Text style={styles.brandActionBtnText}>{isSubmitting ? "Checking price…" : "Review payment"}</Text>
                    </Pressable>
                    <Text style={styles.legalDisclaimer}>
                      By proceeding, you agree to our T&C, Privacy and Cancellation
                      Policy.
                    </Text>
                  </>
                )}
              </View>

              {/* Address Picker Modal */}
              {Boolean(showAddressPicker) && (
                <View style={styles.addressModalBackdrop}>
                  <View style={styles.addressModalBox}>
                    <View style={styles.addressModalHeader}>
                      <Text style={styles.addressModalTitle}>Select Address</Text>
                      <Pressable onPress={() => setShowAddressPicker(false)}>
                        <Ionicons name="close" size={22} color={colors.ink} />
                      </Pressable>
                    </View>

                    <ScrollView style={{ maxHeight: 220 }}>
                      {(user ? serverAddresses : savedAddresses).map((addr) => {
                        const isSelected = activeAddress.id === addr.id;
                        return (
                          <Pressable
                            key={addr.id}
                            onPress={() => {
                              setSelectedAddressId(addr.id);
                              setSelectedSlotId(null);
                              setIsSlotSelected(false);
                              setShowAddressPicker(false);
                            }}
                            style={[
                              styles.addressChoiceCard,
                              isSelected && styles.addressChoiceCardActive,
                            ]}
                          >
                            <Ionicons
                              name={isSelected ? "radio-button-on" : "radio-button-off"}
                              size={18}
                              color={isSelected ? colors.primary : colors.muted}
                            />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.addressChoiceLabel}>
                                {addr.label || "Home"}
                              </Text>
                              <Text style={styles.addressChoiceText}>
                                {addr.line_1}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    {!showAddAddressForm ? (
                      <Pressable
                        onPress={() => setShowAddAddressForm(true)}
                        style={styles.addNewAddrBtn}
                      >
                        <Ionicons name="add" size={18} color={colors.primary} />
                        <Text style={styles.addNewAddrBtnText}>Add New Address</Text>
                      </Pressable>
                    ) : (
                      <View style={{ marginTop: 10, gap: 8 }}>
                        <TextInput
                          placeholder="House or flat number"
                          placeholderTextColor={colors.subtle}
                          value={newAddressText}
                          onChangeText={setNewAddressText}
                          style={styles.newAddrInput}
                        />
                        <TextInput
                          placeholder="Street"
                          placeholderTextColor={colors.subtle}
                          value={newStreet}
                          onChangeText={setNewStreet}
                          style={styles.newAddrInput}
                        />
                        <Pressable
                          onPress={handleCreateNewAddress}
                          style={styles.saveNewAddrBtn}
                        >
                          <Text style={styles.saveNewAddrBtnText}>Save & Select</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* ========================================================
              SCREEN 2: WHEN SHOULD PROFESSIONAL ARRIVE? (MATCHING IMAGE 5)
              ======================================================== */}
          {currentStep === "slot" && (
            <View style={styles.mainContainer}>
              {/* Header with Close (X) circle button on the right */}
              <View style={styles.header}>
                <Pressable
                  onPress={handleStepBack}
                  style={styles.headerBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <Ionicons name="arrow-back" size={24} color={colors.ink} />
                </Pressable>
                <Text style={styles.headerTitleSlot}>
                  When should the professional arrive?
                </Text>
                <Pressable
                  onPress={handleStepBack}
                  style={styles.headerCloseBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Ionicons name="close" size={20} color={colors.ink} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.slotScrollContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Schedule for later */}
                <View
                  style={[
                    styles.arrivalTypeCard,
                    styles.arrivalTypeCardSelected,
                    { flexDirection: "column", alignItems: "stretch" },
                  ]}
                >
                  <View style={styles.scheduleHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.arrivalCardTitle}>Schedule for later</Text>
                      <Text style={styles.arrivalCardSub}>
                        Select your preferred day & time
                      </Text>
                    </View>
                  </View>

                  {/* Upcoming days */}
                  <View style={styles.daysRow}>
                    {scheduleDays.map((dayItem, idx) => {
                      const isDaySelected = selectedDayIdx === idx;
                      return (
                        <Pressable
                          key={dayItem.isoDate}
                          onPress={() => {
                            setSelectedDayIdx(idx);
                            setSelectedSlotId(null);
                          }}
                          style={[
                            styles.dayBox,
                            isDaySelected && styles.dayBoxSelected,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${dayItem.label} ${dayItem.date}`}
                        >
                          <Text
                            style={[
                              styles.dayBoxLabel,
                              isDaySelected && styles.dayBoxLabelSelected,
                            ]}
                          >
                            {dayItem.label}
                          </Text>
                          <Text
                            style={[
                              styles.dayBoxDate,
                              isDaySelected && styles.dayBoxDateSelected,
                            ]}
                          >
                            {dayItem.date}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.dottedDivider} />

                  {/* Start Time Section */}
                  <Text style={styles.startTimeSectionHeading}>
                    Select start time of service
                  </Text>

                  {/* 3-Column Time Slot Grid */}
                  <View style={styles.slotsGrid3Col}>
                    {daySlots.map((slot) => {
                      const isSlotActive = selectedSlotId === slot.id;
                      return (
                        <Pressable
                          key={slot.id}
                          onPress={() => {
                            setSelectedSlotId(slot.id);
                            setSelectedSlotStr(formatSlot(slot));
                          }}
                          style={[
                            styles.slotPill3Col,
                            isSlotActive && styles.slotPill3ColSelected,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={formatSlot(slot)}
                        >
                          <Text
                            style={[
                              styles.slotPill3ColText,
                              isSlotActive && styles.slotPill3ColTextSelected,
                            ]}
                          >
                            {formatSlot(slot)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {slotsLoading && <ActivityIndicator color={colors.primary} />}
                  {!slotsLoading && daySlots.length === 0 && <Text style={styles.arrivalCardSub}>No available slots for this day.</Text>}
                </View>
              </ScrollView>

              {/* Bottom Sticky Button in NammaPros Burgundy */}
              <View style={styles.slotBottomBar}>
                <Pressable
                  onPress={handleProceedFromSlot}
                  style={styles.brandActionBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Proceed to checkout"
                >
                  <Text style={styles.brandActionBtnText}>Proceed to checkout</Text>
                </Pressable>
              </View>
            </View>
          )}

          {currentStep === "payment" && quote && (
            <View style={styles.mainContainer}>
              <View style={styles.paymentHeader}>
                <Pressable onPress={() => setCurrentStep("cart")} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Back">
                  <Ionicons name="arrow-back" size={24} color={colors.ink} />
                </Pressable>
                <Text style={styles.paymentHeaderTitle}>Review payment</Text>
              </View>
              <ScrollView contentContainerStyle={styles.paymentScrollContent}>
                <View style={styles.paymentSummarySection}>
                  <Text style={styles.paymentSummaryHeading}>Backend price</Text>
                  {quote.lines.map((line, index) => <View key={`${line.code}-${index}`} style={styles.summaryLineRow}>
                    <Text style={styles.summaryLineLabel}>{line.name || line.code.replaceAll("_", " ")}</Text>
                    <Text style={styles.summaryLineValue}>{formatInr(line.amount_paise)}</Text>
                  </View>)}
                  <View style={styles.summaryDividerThin} />
                  <View style={styles.summaryLineRow}>
                    <Text style={styles.boldTotalLabel}>Service total</Text>
                    <Text style={styles.boldTotalValue}>{formatInr(quote.total_paise)}</Text>
                  </View>
                  <View style={styles.summaryLineRow}>
                    <Text style={styles.boldPayableLabel}>Advance due now</Text>
                    <Text style={styles.boldPayableValue}>{formatInr(quote.advance_paise || 0)}</Text>
                  </View>
                  <View style={styles.summaryLineRow}>
                    <Text style={styles.summaryLineLabel}>Balance at visit</Text>
                    <Text style={styles.summaryLineValue}>{formatInr(quote.remaining_balance_paise ?? quote.total_paise - (quote.advance_paise || 0))}</Text>
                  </View>
                </View>
                <Text style={styles.cancellationBody}>{currentScheduledSummary}</Text>
                <Text style={styles.cancellationBody}>{activeAddress.line_1}</Text>
                {pendingBooking && <Text style={styles.cancellationBody}>Booking {pendingBooking.reference}: {pendingBooking.status.replaceAll("_", " ")}</Text>}
                <Pressable onPress={handleProcessPayment} disabled={isSubmitting || Boolean(paymentOrder)} style={styles.brandActionBtn} accessibilityRole="button" accessibilityLabel={quote.advance_paise ? "Pay advance" : "Confirm booking"}>
                  <Text style={styles.brandActionBtnText}>{isSubmitting ? "Please wait…" : quote.advance_paise ? `Pay advance ${formatInr(quote.advance_paise)}` : "Confirm booking · Pay at visit"}</Text>
                </Pressable>
                <Text style={styles.legalDisclaimer}>Payment is completed in Razorpay checkout and verified by NammaPros.</Text>
              </ScrollView>
              {paymentOrder && <RazorpayCheckout order={paymentOrder} onSuccess={handlePaymentSuccess} onDismiss={() => setPaymentOrder(null)} />}
              {isSubmitting && <View style={styles.loadingOverlay}><ActivityIndicator size="large" color={colors.primary} /></View>}
            </View>
          )}

          {/* ========================================================
              SCREEN 4: BOOKING CONFIRMED!
              ======================================================== */}
          {currentStep === "confirmed" && (
            <View style={styles.mainContainer}>
              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.confirmedContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Big Burgundy / Green Circle with Checkmark */}
                <View style={styles.confirmedCheckCircle}>
                  <Ionicons name="checkmark" size={54} color={colors.white} />
                </View>

                <Text style={styles.confirmedHeading}>Booking Confirmed!</Text>
                <Text style={styles.bookingIdText}>
                  Booking ID: {confirmedBooking?.reference}
                </Text>

                {/* Details Card */}
                <View style={styles.confirmedDetailsCard}>
                  <Text style={styles.confirmedCardLabel}>
                    Your service is booked for
                  </Text>
                  <Text style={styles.confirmedCardSchedule}>
                    {confirmedBooking?.slot?.start_at ? new Date(confirmedBooking.slot.start_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full" }) : currentScheduledSummary}
                  </Text>
                  <Text style={styles.confirmedCardSlot}>
                    {confirmedBooking?.slot?.start_at ? new Date(confirmedBooking.slot.start_at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : selectedSlotStr}
                  </Text>
                  <Text style={styles.confirmedCardAddress}>
                    {activeAddress.line_1}
                  </Text>

                  <View style={styles.assignedTechRow}>
                    <Ionicons name="card-outline" size={16} color={colors.primary} />
                    <Text style={styles.assignedTechText}>
                      {confirmedBooking?.payment_status === "ADVANCE_PAID" ? `Advance paid ${formatInr(confirmedBooking.price.advance_paise || 0)}` : confirmedBooking?.payment_status === "PAID" ? "Paid in full" : "Pay at visit"}
                    </Text>
                  </View>
                </View>

                {/* Action Buttons */}
                <View style={styles.confirmedActions}>
                  <Pressable
                    onPress={() => {
                      setIsCartOpen(false);
                      setCurrentStep("cart");
                      resetCheckout();
                      if (confirmedBooking) {
                        setActiveTrackingBooking(confirmedBooking);
                      }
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
                      setIsCartOpen(false);
                      setCurrentStep("cart");
                      resetCheckout();
                      setActiveTab("home");
                    }}
                    style={styles.secondaryActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Book Another Service"
                  >
                    <Text style={styles.secondaryActionBtnText}>
                      Book Another Service
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          )}
        </SwipeBackContainer>
      </SafeAreaView>
    </Modal>
  );
}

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
