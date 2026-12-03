import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import Constants from "expo-constants";
import { api, CLOUD_RUN_URL_1, CLOUD_RUN_URL_2 } from "../api";
import { IS_DEV_BUILD, LEGAL, SUPPORT } from "../config";
import { displayIndianPhoneNumber } from "../utils/phone";
import { AddressFormModal } from "../components/AddressFormModal";
import { InAppPageModal, type InAppPage } from "../components/InAppPageModal";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import type { Address } from "../types";
import { useApp } from "../state/AppContext";
import { colors, isAndroid, radii, spacing, statusBarHeight } from "../theme";

export function AccountScreen() {
  const {
    goBack,
    user,
    signIn,
    signOut,
    currentApiUrl,
    changeApiUrl,
    selectedCity,
    selectedPincode,
    setIsLocationModalOpen,
    setIsAuthOpen,
    setIsIntroOpen,
    setIsHelpModalOpen,
    setActiveTab,
    savedAddresses,
    replaceSavedAddress,
    refreshAddresses,
    updateProfile,
  } = useApp();

  const [showAddressesModal, setShowAddressesModal] = useState(false);
  const [showBackendModal, setShowBackendModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);

  // Developer ping state
  const [pingLatency, setPingLatency] = useState<number | null>(null);
  const [testingPing, setTestingPing] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState("");

  // In-app web page (privacy policy, terms, …)
  const [webPage, setWebPage] = useState<InAppPage | null>(null);

  // Saved address being edited (null + open = adding a new one)
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const openAddressForm = (addr: Address | null) => {
    setEditingAddress(addr);
    setAddressFormOpen(true);
  };

  // Edit profile
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const openProfileEditor = () => {
    setProfileName(user?.name || "");
    setProfileEmail(user?.email || "");
    setProfileError(null);
    setShowProfileModal(true);
  };

  const handleSaveProfile = async () => {
    const name = profileName.trim();
    const email = profileEmail.trim();
    if (!name) {
      setProfileError("Please enter your name.");
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setProfileError("Please enter a valid email address.");
      return;
    }
    setSavingProfile(true);
    setProfileError(null);
    try {
      await updateProfile({ name, email });
      setShowProfileModal(false);
    } catch (err: any) {
      setProfileError(err?.message || "Could not save your profile. Please try again.");
    } finally {
      setSavingProfile(false);
    }
  };

  /** Account deletion is requested by email to NammaPros support. */
  const handleDeleteAccount = () => {
    const subject = "Account deletion request";
    const body = [
      "Hi NammaPros team,",
      "",
      "Please delete my NammaPros account and the personal data linked to it.",
      "",
      `Registered mobile number: ${user ? displayIndianPhoneNumber(user.phone_e164) : ""}`,
      user?.name ? `Name: ${user.name}` : "",
      "",
      "Thank you.",
    ]
      .filter((line, i, all) => line !== "" || all[i - 1] !== "")
      .join("\n");
    const mailto = `mailto:${SUPPORT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    Alert.alert(
      "Delete your account?",
      `We'll open your email app with a deletion request to ${SUPPORT.email}. Send it from there and our team will delete your account and personal data. Bookings that are in progress or have pending dues must be completed first.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Write email",
          style: "destructive",
          onPress: () => {
            Linking.openURL(mailto).catch(() =>
              Alert.alert(
                "No email app found",
                `Please email ${SUPPORT.email} with the subject "${subject}" and include your registered mobile number.`
              )
            );
          },
        },
      ]
    );
  };

  const handleTestPing = async (url?: string) => {
    setTestingPing(true);
    setPingLatency(null);
    try {
      const res = await api.ping(url || currentApiUrl);
      if (res.success) {
        setPingLatency(res.latencyMs);
      } else {
        Alert.alert("Ping Failed", "Backend responded with an error or timed out.");
      }
    } catch {
      Alert.alert("Network Error", "Could not reach backend URL.");
    } finally {
      setTestingPing(false);
    }
  };

  const handleSwitchBackend = async (url: string) => {
    try {
      await changeApiUrl(url);
      Alert.alert("Backend Switched", `Active API: ${url}`);
      handleTestPing(url);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to switch backend URL.");
    }
  };

  const handleApplyCustomUrl = async () => {
    const trimmed = customUrlInput.trim().replace(/\/+$/, "");
    if (!trimmed.startsWith("http")) {
      Alert.alert("Invalid URL", "Please enter a valid HTTP/HTTPS URL.");
      return;
    }
    await handleSwitchBackend(trimmed);
  };

  const displayName = user ? user.name || "NammaPros customer" : "Welcome";
  const displayPhone = user ? displayIndianPhoneNumber(user.phone_e164) : "Sign in to book and track services";
  const initials = displayName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <SwipeBackContainer onBack={goBack} style={styles.container}>
      {/* ========================================================
          SCREEN 21: PROFILE / MY ACCOUNT
          ======================================================== */}
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Account</Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {/* Profile Card matching Mockup */}
        <View style={styles.profileCard}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitials}>{user ? initials || "NP" : "NP"}</Text>
          </View>
          <View style={styles.profileTextWrap}>
            <Text style={styles.profileName} numberOfLines={1}>{displayName}</Text>
            <Text style={styles.profilePhone}>{displayPhone}</Text>
            {Boolean(user?.email) && (
              <Text style={styles.profilePhone} numberOfLines={1}>{user?.email}</Text>
            )}
          </View>
          {!user ? (
            <Pressable
              onPress={() => setIsAuthOpen(true)}
              style={styles.signInBadgeBtn}
              accessibilityRole="button"
              accessibilityLabel="Sign In"
            >
              <Text style={styles.signInBadgeText}>Sign In</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={openProfileEditor}
              style={styles.editProfileBtn}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
            >
              <Ionicons name="create-outline" size={16} color={colors.primary} />
              <Text style={styles.editProfileText}>Edit</Text>
            </Pressable>
          )}
        </View>


        <Text style={styles.groupSectionHeader}>MY ACCOUNT</Text>
        <View style={styles.menuContainer}>
          {/* Edit profile */}
          {Boolean(user) && (
            <Pressable
              onPress={openProfileEditor}
              style={styles.menuItem}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
            >
              <View style={styles.menuItemLeft}>
                <View style={styles.menuIconCircle}>
                  <Ionicons name="person-outline" size={18} color={colors.primary} />
                </View>
                <Text style={styles.menuItemText}>Edit Profile</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          )}

          {/* 1. My Bookings */}
          <Pressable
            onPress={() => setActiveTab("bookings")}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="My Bookings"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="calendar-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>My Bookings</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          {/* 2. Saved Addresses */}
          <Pressable
            onPress={() => {
              if (user) refreshAddresses();
              setShowAddressesModal(true);
            }}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="Saved Addresses"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="location-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>Saved Addresses</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

        </View>

        {/* Section 2: Support & Assistance */}
        <Text style={styles.groupSectionHeader}>SUPPORT &amp; ASSISTANCE</Text>
        <View style={styles.menuContainer}>
          {/* Email Support */}
          <Pressable
            onPress={() =>
              Linking.openURL(
                `mailto:${SUPPORT.email}?subject=${encodeURIComponent("Help with NammaPros app")}`
              ).catch(() => Alert.alert("No email app found", `Please email us at ${SUPPORT.email}.`))
            }
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel={`Email support at ${SUPPORT.email}`}
          >
            <View style={[styles.menuItemLeft, { flex: 1 }]}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="mail-outline" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuItemText}>Email Support</Text>
                <Text style={styles.menuItemSub} numberOfLines={1}>{SUPPORT.email}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          {/* Help & FAQs */}
          <Pressable
            onPress={() => setIsHelpModalOpen(true)}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="Frequently Asked Questions"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="help-circle-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>Frequently Asked Questions</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        </View>

        {/* Section 3: Legal & Information */}
        <Text style={styles.groupSectionHeader}>LEGAL &amp; INFORMATION</Text>
        <View style={styles.menuContainer}>
          {/* About Namma Pros */}
          <Pressable
            onPress={() => setShowAboutModal(true)}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="About Namma Pros"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>About Namma Pros</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          {/* Privacy Policy */}
          <Pressable
            onPress={() => setWebPage({ title: "Privacy Policy", url: LEGAL.privacyPolicyUrl })}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="Privacy Policy"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>Privacy Policy</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          {/* Terms & Conditions */}
          <Pressable
            onPress={() => setWebPage({ title: "Terms and Conditions", url: LEGAL.termsUrl })}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="Terms and Conditions"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="document-text-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>Terms and Conditions</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          {/* Cancellation & Refund */}
          <Pressable
            onPress={() => setWebPage({ title: "Cancellation & Refund Policy", url: LEGAL.cancellationPolicyUrl })}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="Cancellation and Refund Policy"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="receipt-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>Cancellation &amp; Refund Policy</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>

          {/* Backend & API Settings (developer builds only) */}
          {IS_DEV_BUILD && (
          <Pressable
            onPress={() => setShowBackendModal(true)}
            style={styles.menuItem}
            accessibilityRole="button"
            accessibilityLabel="Backend & API Settings"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIconCircle}>
                <Ionicons name="server-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.menuItemText}>Backend &amp; API Settings</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          )}
        </View>

        {Boolean(user) && (
          <>
            <Text style={styles.groupSectionHeader}>PRIVACY</Text>
            <View style={styles.menuContainer}>
              <Pressable
                onPress={handleDeleteAccount}
                style={styles.menuItem}
                accessibilityRole="button"
                accessibilityLabel="Delete account"
              >
                <View style={styles.menuItemLeft}>
                  <View style={styles.menuIconCircle}>
                    <Ionicons name="trash-outline" size={18} color={colors.primary} />
                  </View>
                  <Text style={styles.menuItemText}>Delete account</Text>
                </View>
                <Ionicons name="mail-outline" size={18} color={colors.muted} />
              </Pressable>
            </View>
          </>
        )}

        {/* Secondary Sign Out Button matching ps-mobile */}
        {Boolean(user) && (
          <Pressable
            onPress={() => {
              Alert.alert("Sign Out", "Are you sure you want to sign out?", [
                { text: "Cancel", style: "cancel" },
                { text: "Sign Out", style: "destructive", onPress: signOut },
              ]);
            }}
            style={styles.signOutFullBtn}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
          >
            <Text style={styles.signOutFullBtnText}>Sign out</Text>
          </Pressable>
        )}

        {/* Brand Version */}
        <View style={styles.versionFooter}>
          <Text style={styles.versionBrand}>namma pros.</Text>
          <Text style={styles.versionText}>Version {Constants.expoConfig?.version ?? ""}</Text>
        </View>
      </ScrollView>

      {/* ========================================================
          MODAL: SAVED ADDRESSES
          ======================================================== */}
      {showAddressesModal && (
        <Modal
          visible={showAddressesModal}
          animationType="slide"
          transparent={false}
          statusBarTranslucent={false}
          onRequestClose={() => setShowAddressesModal(false)}
        >
          <SafeAreaView style={styles.modalSafeArea} edges={["top", "bottom", "left", "right"]}>
            <SwipeBackContainer onBack={() => setShowAddressesModal(false)} style={{ flex: 1 }}>
              <View style={styles.modalHeader}>
                <Pressable
                  onPress={() => setShowAddressesModal(false)}
                  style={styles.modalBackBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <Ionicons name="arrow-back" size={24} color={colors.ink} />
                </Pressable>
                <Text style={styles.modalTitle}>Saved Addresses</Text>
                <View style={{ width: 36 }} />
              </View>
              <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalContent}>
                {savedAddresses.length === 0 && (
                  <Text style={styles.savedAddrLine}>
                    {user ? "No saved addresses yet." : "Sign in to see your saved addresses."}
                  </Text>
                )}
                {savedAddresses.map((addr) => (
                  <View key={addr.id} style={styles.savedAddrCard}>
                    <View style={styles.savedAddrHeader}>
                      <Ionicons
                        name={addr.label === "Work" ? "briefcase" : addr.label === "Other" ? "location" : "home"}
                        size={18}
                        color={colors.primary}
                      />
                      <Text style={styles.savedAddrLabel}>{addr.label || "Address"}</Text>
                      {Boolean(addr.is_default) && (
                        <View style={styles.defaultBadge}>
                          <Text style={styles.defaultBadgeText}>DEFAULT</Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }} />
                      <Pressable
                        onPress={() => openAddressForm(addr)}
                        style={styles.addrEditBtn}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${addr.label || "address"}`}
                      >
                        <Ionicons name="create-outline" size={16} color={colors.primary} />
                        <Text style={styles.addrEditText}>Edit</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.savedAddrLine}>
                      {[addr.line_1 || [addr.house_flat, addr.street].filter(Boolean).join(", "), addr.locality, addr.city, addr.postal_code]
                        .filter(Boolean)
                        .join(", ")}
                    </Text>
                    {Boolean(addr.landmark) && <Text style={styles.savedAddrLine}>Landmark: {addr.landmark}</Text>}
                    {Boolean(addr.contact_name) && (
                      <Text style={styles.savedAddrLine}>
                        {addr.contact_name}
                        {addr.contact_phone ? `, ${displayIndianPhoneNumber(addr.contact_phone)}` : ""}
                      </Text>
                    )}
                  </View>
                ))}
                {Boolean(user) && (
                  <Pressable onPress={() => openAddressForm(null)} style={styles.addAddrBtn} accessibilityRole="button">
                    <Ionicons name="add" size={18} color={colors.primary} />
                    <Text style={styles.addAddrBtnText}>Add new address</Text>
                  </Pressable>
                )}
              </ScrollView>
              <AddressFormModal
                visible={addressFormOpen}
                address={editingAddress}
                onClose={() => setAddressFormOpen(false)}
                onSaved={(saved) => {
                  replaceSavedAddress(saved);
                  setAddressFormOpen(false);
                }}
              />
            </SwipeBackContainer>
          </SafeAreaView>
        </Modal>
      )}

      {/* ========================================================
          MODAL: BACKEND API SETTINGS
          ======================================================== */}
      {IS_DEV_BUILD && showBackendModal && (
        <Modal
          visible={showBackendModal}
          animationType="slide"
          transparent={false}
          statusBarTranslucent={false}
          onRequestClose={() => setShowBackendModal(false)}
        >
          <SafeAreaView style={styles.modalSafeArea} edges={["top", "bottom", "left", "right"]}>
            <SwipeBackContainer onBack={() => setShowBackendModal(false)} style={{ flex: 1 }}>
              <View style={styles.modalHeader}>
                <Pressable
                  onPress={() => setShowBackendModal(false)}
                  style={styles.modalBackBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <Ionicons name="arrow-back" size={24} color={colors.ink} />
                </Pressable>
                <Text style={styles.modalTitle}>Backend &amp; API Settings</Text>
                <View style={{ width: 36 }} />
              </View>
              <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalContent}>
                <View style={styles.backendCard}>
                  <Text style={styles.backendHeading}>Active Backend URL</Text>
                  <Text style={styles.backendUrlText}>{currentApiUrl}</Text>

                  <Pressable
                    onPress={() => handleTestPing()}
                    disabled={testingPing}
                    style={styles.pingBtn}
                  >
                    {testingPing ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <Text style={styles.pingBtnText}>Test Backend Ping</Text>
                    )}
                  </Pressable>

                  {pingLatency !== null && (
                    <Text style={styles.pingResultText}>
                      Latency: {pingLatency} ms (Healthy)
                    </Text>
                  )}
                </View>

                <View style={styles.switchBox}>
                  <Text style={styles.switchBoxTitle}>Switch Deployed Endpoints</Text>
                  <Pressable
                    onPress={() => handleSwitchBackend(CLOUD_RUN_URL_1)}
                    style={styles.switchBtn}
                  >
                    <Text style={styles.switchBtnText}>Cloud Run Production (Active)</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleSwitchBackend(CLOUD_RUN_URL_2)}
                    style={styles.switchBtn}
                  >
                    <Text style={styles.switchBtnText}>Cloud Run Direct</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </SwipeBackContainer>
          </SafeAreaView>
        </Modal>
      )}

      {/* ========================================================
          MODAL: ABOUT
          ======================================================== */}
      {showAboutModal && (
        <Modal
          visible={showAboutModal}
          animationType="slide"
          transparent={false}
          statusBarTranslucent={false}
          onRequestClose={() => setShowAboutModal(false)}
        >
          <SafeAreaView style={styles.modalSafeArea} edges={["top", "bottom", "left", "right"]}>
            <SwipeBackContainer onBack={() => setShowAboutModal(false)} style={{ flex: 1 }}>
              <View style={styles.modalHeader}>
                <Pressable
                  onPress={() => setShowAboutModal(false)}
                  style={styles.modalBackBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <Ionicons name="arrow-back" size={24} color={colors.ink} />
                </Pressable>
                <Text style={styles.modalTitle}>About Namma Pros</Text>
                <View style={{ width: 36 }} />
              </View>
              <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalContent}>
                <Text style={styles.aboutHeading}>NammaPros</Text>
                <Text style={styles.aboutTagline}>Version {Constants.expoConfig?.version ?? ""}</Text>
                {ABOUT_PARAGRAPHS.map((para) => (
                  <Text key={para.slice(0, 24)} style={styles.aboutParagraph}>
                    {para}
                  </Text>
                ))}
              </ScrollView>
            </SwipeBackContainer>
          </SafeAreaView>
        </Modal>
      )}

      {/* ========================================================
          MODAL: EDIT PROFILE
          ======================================================== */}
      {showProfileModal && (
        <Modal
          visible={showProfileModal}
          animationType="slide"
          transparent={false}
          statusBarTranslucent={false}
          onRequestClose={() => setShowProfileModal(false)}
        >
          <SafeAreaView style={styles.modalSafeArea} edges={["top", "bottom", "left", "right"]}>
            <View style={styles.modalHeader}>
              <Pressable
                onPress={() => setShowProfileModal(false)}
                style={styles.modalBackBtn}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <Ionicons name="arrow-back" size={24} color={colors.ink} />
              </Pressable>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <View style={{ width: 36 }} />
            </View>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.profileField}>
                <Text style={styles.profileFieldLabel}>Full name</Text>
                <TextInput
                  value={profileName}
                  onChangeText={setProfileName}
                  placeholder="Your name"
                  placeholderTextColor={colors.subtle}
                  autoComplete="name"
                  autoCapitalize="words"
                  maxLength={120}
                  style={styles.profileInput}
                />
              </View>
              <View style={styles.profileField}>
                <Text style={styles.profileFieldLabel}>Email address</Text>
                <TextInput
                  value={profileEmail}
                  onChangeText={setProfileEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.subtle}
                  autoComplete="email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.profileInput}
                />
              </View>
              <View style={styles.profileField}>
                <Text style={styles.profileFieldLabel}>Mobile number</Text>
                <View style={[styles.profileInput, styles.profileInputLocked]}>
                  <Text style={styles.profileLockedText}>{user ? displayIndianPhoneNumber(user.phone_e164) : ""}</Text>
                  <Ionicons name="lock-closed-outline" size={15} color={colors.muted} />
                </View>
                <Text style={styles.profileHint}>Your mobile number is used to sign in and can&apos;t be changed here.</Text>
              </View>
              {Boolean(profileError) && <Text style={styles.profileErrorText}>{profileError}</Text>}
              <Pressable
                onPress={handleSaveProfile}
                disabled={savingProfile}
                style={[styles.pingBtn, styles.profileSaveBtn, savingProfile && { opacity: 0.6 }]}
                accessibilityRole="button"
              >
                {savingProfile ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Text style={styles.pingBtnText}>Save</Text>
                )}
              </Pressable>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}

      <InAppPageModal page={webPage} onClose={() => setWebPage(null)} />
    </SwipeBackContainer>
  );
}

const ABOUT_PARAGRAPHS = [
  "NammaPros (Namma means \"our\" in Tamil) was launched in December 2026. It is a local home services platform that helps customers book trusted, verified professionals near them. We currently serve Chennai and Coimbatore in Tamil Nadu.",
  "Through the app, you can book services like beauty and grooming, cleaning, plumbing, electrical work, carpentry, appliance repair and painting. Our aim is to make everyday home services simple, transparent and reliable for every family in our community.",
  "Our vision is to empower local service professionals across Tamil Nadu. We want them to earn a steady income, build their reputation and grow their business with dignity. We support our partner professionals with training, easy onboarding, fair pricing, tools and products, digital payments, and customer leads.",
];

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
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 90,
    gap: spacing.lg,
  },

  // Profile Card matching Screen 21
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: spacing.md,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.white,
  },
  profileTextWrap: {
    flex: 1,
  },
  profileName: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  profilePhone: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  signInBadgeBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  signInBadgeText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
  },
  signOutSmallBtn: {
    padding: spacing.sm,
  },
  editProfileBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  editProfileText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.primary,
  },
  profileField: {
    gap: 6,
  },
  profileFieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.inkSecondary,
  },
  profileInput: {
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  profileInputLocked: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.canvasWarm,
  },
  profileLockedText: {
    fontSize: 15,
    color: colors.inkSecondary,
  },
  profileHint: {
    fontSize: 12,
    color: colors.muted,
  },
  profileErrorText: {
    fontSize: 13,
    color: colors.error,
  },
  profileSaveBtn: {
    height: 50,
    justifyContent: "center",
    marginTop: spacing.sm,
  },
  defaultBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: colors.primarySoft,
  },
  defaultBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 0.5,
  },
  addrEditBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  addrEditText: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary,
  },
  addAddrBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 48,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.primary,
  },
  addAddrBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
  },

  // Language Card from ps-mobile
  languageCard: {
    minHeight: 66,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "#E8E1DB",
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
  },
  languageTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  languageHint: {
    marginTop: 2,
    fontSize: 11,
    color: colors.muted,
  },
  languageButtons: {
    flexDirection: "row",
    gap: 6,
  },
  langBtn: {
    minHeight: 34,
    minWidth: 42,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: radii.sm,
    backgroundColor: "#F5F2EF",
    borderWidth: 1,
    borderColor: "#E5DDD5",
  },
  langBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  langBtnText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.ink,
  },
  langBtnTextActive: {
    color: colors.white,
  },

  // Section Group Headers
  groupSectionHeader: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    color: colors.muted,
    marginBottom: -4,
    marginTop: 4,
    paddingHorizontal: 2,
  },

  // Menu List
  menuContainer: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: "#E8E1DB",
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  menuItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  menuIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  menuItemText: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.ink,
  },
  menuItemSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },

  // Secondary Sign Out Button from ps-mobile
  signOutFullBtn: {
    minHeight: 48,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: "#E5DDD5",
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  signOutFullBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },

  versionFooter: {
    alignItems: "center",
    paddingVertical: spacing.lg,
    gap: 4,
  },
  versionBrand: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.ink,
    letterSpacing: -0.3,
  },
  versionText: {
    fontSize: 11,
    color: colors.muted,
  },

  // Modals generic
  modalSafeArea: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingTop: Platform.OS === "android" ? Math.max(StatusBar.currentHeight || 28, 28) : 0,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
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
  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.ink,
  },
  modalScroll: {
    flex: 1,
  },
  modalContent: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  savedAddrCard: {
    backgroundColor: colors.canvasWarm,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  savedAddrHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  savedAddrLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  savedAddrLine: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
    lineHeight: 18,
  },
  paymentMethodCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.canvasWarm,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  paymentMethodTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  paymentMethodSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  backendCard: {
    backgroundColor: colors.canvasWarm,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  backendHeading: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: "600",
  },
  backendUrlText: {
    fontSize: 13,
    color: colors.ink,
    fontWeight: "700",
  },
  pingBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    borderRadius: radii.md,
    alignItems: "center",
    marginTop: spacing.xs,
  },
  pingBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
  pingResultText: {
    fontSize: 12,
    color: colors.success,
    fontWeight: "700",
    marginTop: 4,
  },
  switchBox: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  switchBoxTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  switchBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  switchBtnText: {
    fontSize: 13,
    color: colors.ink,
    fontWeight: "600",
  },
  aboutHeading: {
    fontSize: 24,
    fontWeight: "900",
    color: colors.ink,
  },
  aboutTagline: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.primary,
    marginBottom: spacing.md,
  },
  aboutParagraph: {
    fontSize: 14,
    color: colors.inkSecondary,
    lineHeight: 22,
    marginBottom: spacing.sm,
  },
});
