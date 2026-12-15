import Ionicons from "@expo/vector-icons/Ionicons";
import * as Location from "expo-location";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import { api } from "../api";
import { SwipeBackContainer } from "../components/SwipeBackContainer";
import { useApp } from "../state/AppContext";
import { colors, radii, spacing } from "../theme";
import type { LocationSuggestion, ResolvedLocation } from "../types";
import { userMessage } from "../utils/errors";

/** Cities NammaPros serves, for a quick pick without searching. */
const CITY_PICKS = [
  { city: "Chennai", pincode: "600020", subtitle: "Tamil Nadu" },
  // Coimbatore: add back here once its service areas are live in the backend.
];

/** Never shows server or system wording (see utils/errors). */
const errorText = (err: unknown, fallback: string): string => userMessage(err, fallback);

export function LocationModal() {
  const {
    isLocationModalOpen,
    setIsLocationModalOpen,
    selectedCity,
    setSelectedCity,
    setSelectedPincode,
    setSelectedLocation,
    refreshCatalog,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const requestSeq = useRef(0);

  // Reset each time the sheet opens.
  useEffect(() => {
    if (!isLocationModalOpen) return;
    setSearchQuery("");
    setSuggestions([]);
    setMessage(null);
    setResolving(null);
  }, [isLocationModalOpen]);

  // Debounced Google Places autocomplete via the backend.
  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const seq = ++requestSeq.current;
    setSearching(true);
    const t = setTimeout(() => {
      api
        .locationAutocomplete(query, { city: selectedCity })
        .then((res) => {
          if (seq !== requestSeq.current) return;
          setSuggestions(res.suggestions ?? []);
          setMessage(res.suggestions?.length ? null : "No matching places. Try a nearby landmark or PIN code.");
        })
        .catch((err) => {
          if (seq !== requestSeq.current) return;
          setSuggestions([]);
          setMessage(errorText(err, "Location search is unavailable right now. Pick your city below."));
        })
        .finally(() => {
          if (seq === requestSeq.current) setSearching(false);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery, selectedCity]);

  if (!isLocationModalOpen) return null;

  const close = () => setIsLocationModalOpen(false);

  /** Checks we serve the place, then makes it the active location. */
  const applyLocation = async (loc: ResolvedLocation) => {
    if (!/^\d{6}$/.test(loc.postal_code || "")) {
      setMessage("We couldn't find a PIN code for that place. Try searching for a nearby landmark.");
      return;
    }
    const coverage = await api.serviceAreaCheck({
      postal_code: loc.postal_code,
      city: loc.city,
      locality: loc.locality,
    });
    if (!(coverage.supported ?? coverage.is_supported)) {
      setMessage(
        `Sorry, we don't serve ${loc.locality || loc.city || "this area"} yet. NammaPros is currently available in Chennai.`
      );
      return;
    }
    setSelectedCity(coverage.service_area?.city || loc.city || selectedCity);
    setSelectedPincode(loc.postal_code);
    setSelectedLocation(loc);
    close();
    refreshCatalog();
  };

  const handlePickSuggestion = async (s: LocationSuggestion) => {
    setResolving(s.id);
    setMessage(null);
    try {
      await applyLocation(await api.locationGeocode(s.id));
    } catch (err) {
      setMessage(errorText(err, "Couldn't get that address. Please try again."));
    } finally {
      setResolving(null);
    }
  };

  const handleUseCurrentLocation = async () => {
    setResolving("current");
    setMessage(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setMessage(
          perm.canAskAgain
            ? "Location permission is needed to detect your address. You can also search for it above."
            : "Location permission is turned off for NammaPros. Enable it in Settings, or search above."
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await applyLocation(await api.locationReverseGeocode(pos.coords.latitude, pos.coords.longitude));
    } catch (err) {
      setMessage(errorText(err, "Couldn't detect your location. Please search for it instead."));
    } finally {
      setResolving(null);
    }
  };

  const handlePickCity = (pick: (typeof CITY_PICKS)[number]) => {
    setSelectedCity(pick.city);
    setSelectedPincode(pick.pincode);
    setSelectedLocation(null);
    close();
    refreshCatalog();
  };

  const busy = resolving !== null;

  return (
    <Modal visible animationType="slide" transparent={false} statusBarTranslucent={false} onRequestClose={close}>
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right", "bottom"]}>
        <SwipeBackContainer onBack={close}>
          <View style={styles.header}>
            <Pressable onPress={close} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={24} color={colors.ink} />
            </Pressable>
            <Text style={styles.headerTitle}>Select your location</Text>
            <View style={styles.headerPlaceholder} />
          </View>

          <View style={styles.searchSection}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                placeholder="Search area, street, landmark or PIN code…"
                placeholderTextColor={colors.subtle}
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={styles.searchInput}
                autoFocus
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />
              {searching && <ActivityIndicator size="small" color={colors.primary} />}
            </View>
          </View>

          <ScrollView
            style={styles.listContainer}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
          >
            <Pressable
              onPress={handleUseCurrentLocation}
              disabled={busy}
              style={styles.locationItem}
              accessibilityRole="button"
              accessibilityLabel="Use my current location"
            >
              <View style={styles.locationItemLeft}>
                <Ionicons name="locate" size={20} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.locationItemTitle, styles.locationItemTitleSelected]}>
                    Use my current location
                  </Text>
                  <Text style={styles.locationItemSub}>Using GPS</Text>
                </View>
              </View>
              {resolving === "current" && <ActivityIndicator size="small" color={colors.primary} />}
            </Pressable>

            {Boolean(message) && (
              <View style={styles.messageBox}>
                <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
                <Text style={styles.messageText}>{message}</Text>
                {message?.includes("Settings") && (
                  <Pressable onPress={() => Linking.openSettings()}>
                    <Text style={styles.messageLink}>Open Settings</Text>
                  </Pressable>
                )}
              </View>
            )}

            {suggestions.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => handlePickSuggestion(s)}
                disabled={busy}
                style={styles.locationItem}
                accessibilityRole="button"
                accessibilityLabel={s.description}
              >
                <View style={styles.locationItemLeft}>
                  <Ionicons name="location-sharp" size={20} color={colors.muted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.locationItemTitle} numberOfLines={1}>
                      {s.main_text || s.description}
                    </Text>
                    {Boolean(s.secondary_text) && (
                      <Text style={styles.locationItemSub} numberOfLines={1}>
                        {s.secondary_text}
                      </Text>
                    )}
                  </View>
                </View>
                {resolving === s.id && <ActivityIndicator size="small" color={colors.primary} />}
              </Pressable>
            ))}

            {searchQuery.trim().length < 2 && (
              <>
                <Text style={styles.sectionLabel}>CITIES WE SERVE</Text>
                {CITY_PICKS.map((pick) => {
                  const isSelected = pick.city === selectedCity;
                  return (
                    <Pressable
                      key={pick.city}
                      onPress={() => handlePickCity(pick)}
                      disabled={busy}
                      style={[styles.locationItem, isSelected && styles.locationItemSelected]}
                      accessibilityRole="button"
                    >
                      <View style={styles.locationItemLeft}>
                        <Ionicons name="business-outline" size={20} color={isSelected ? colors.primary : colors.muted} />
                        <View>
                          <Text style={[styles.locationItemTitle, isSelected && styles.locationItemTitleSelected]}>
                            {pick.city}
                          </Text>
                          <Text style={styles.locationItemSub}>{pick.subtitle}</Text>
                        </View>
                      </View>
                      {isSelected && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                    </Pressable>
                  );
                })}
              </>
            )}
          </ScrollView>

          <Text style={styles.poweredBy}>Address search powered by Google</Text>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.ink,
  },
  headerPlaceholder: {
    width: 36,
  },
  searchSection: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.canvasWarm,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 46,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
  },
  listContainer: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  locationItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  locationItemSelected: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
  },
  locationItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  locationItemTitle: {
    fontSize: 15,
    fontWeight: "500",
    color: colors.ink,
  },
  locationItemTitleSelected: {
    fontWeight: "700",
    color: colors.primary,
  },
  locationItemSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  bottomBar: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    backgroundColor: colors.surface,
  },
  confirmBtn: {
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
  confirmBtnText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.muted,
    letterSpacing: 0.6,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  messageBox: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  messageText: { flex: 1, fontSize: 13, color: colors.ink, lineHeight: 18 },
  messageLink: { fontSize: 13, fontWeight: "700", color: colors.primary },
  poweredBy: {
    fontSize: 11,
    color: colors.subtle,
    textAlign: "center",
    paddingVertical: spacing.sm,
  },
});
