import Ionicons from "@expo/vector-icons/Ionicons";
import * as Location from "expo-location";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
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
import { api, isSignInRequired } from "../api";
import { useApp } from "../state/AppContext";
import { colors, radii, spacing } from "../theme";
import type { Address, LocationSuggestion, ResolvedLocation } from "../types";
import { userMessage } from "../utils/errors";

const LABELS = ["Home", "Work", "Other"];

/** Never shows server or system wording (see utils/errors). */
const errorText = (err: unknown, fallback: string): string => userMessage(err, fallback);

interface Props {
  visible: boolean;
  /** Address to edit; null adds a new one. */
  address: Address | null;
  onClose: () => void;
  onSaved: (address: Address) => void;
}

/**
 * Add / edit a saved address. "Search" and "Use my current location" fill the
 * fields from Google Maps through the backend (/location/*), so no Maps key
 * ships in the app. Coordinates are saved with the address for dispatch.
 */
export function AddressFormModal({ visible, address, onClose, onSaved }: Props) {
  const { user, selectedCity, selectedLocation, selectedPincode, savedAddresses } = useApp();
  const isEdit = Boolean(address);

  const [label, setLabel] = useState("Home");
  const [name, setName] = useState("");
  const [house, setHouse] = useState("");
  const [street, setStreet] = useState("");
  const [locality, setLocality] = useState("");
  const [landmark, setLandmark] = useState("");
  const [pincode, setPincode] = useState("");
  const [city, setCity] = useState(selectedCity);
  const [stateName, setStateName] = useState("Tamil Nadu");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number; pin: string } | null>(null);
  const [isDefault, setIsDefault] = useState(false);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const requestSeq = useRef(0);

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

  // Fill the form each time it opens.
  useEffect(() => {
    if (!visible) return;
    setQuery("");
    setSuggestions([]);
    setNote(null);
    setFormError(null);
    setResolving(null);
    if (address) {
      setLabel(address.label || "Home");
      setName(address.contact_name || "");
      setHouse(address.house_flat || "");
      setStreet(address.street || "");
      setLocality(address.locality || "");
      setLandmark(address.landmark || "");
      setPincode(address.postal_code || "");
      setCity(address.city || selectedCity);
      setStateName(address.state || "Tamil Nadu");
      setCoords(
        address.latitude != null && address.longitude != null
          ? { latitude: address.latitude, longitude: address.longitude, pin: address.postal_code }
          : null
      );
      setIsDefault(Boolean(address.is_default));
    } else {
      const loc = selectedLocation;
      setLabel("Home");
      setName(user?.name || "");
      setHouse(loc?.house_flat || "");
      setStreet(loc?.street || "");
      setLocality(loc?.locality || "");
      setLandmark("");
      setPincode(loc?.postal_code || selectedPincode || "");
      setCity(loc?.city || selectedCity);
      setStateName(loc?.state || "Tamil Nadu");
      setCoords(
        loc?.latitude != null && loc.longitude != null
          ? { latitude: loc.latitude, longitude: loc.longitude, pin: loc.postal_code }
          : null
      );
      setIsDefault(savedAddresses.length === 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, address?.id]);

  // Debounced Google Places autocomplete via the backend.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const seq = ++requestSeq.current;
    setSearching(true);
    const t = setTimeout(() => {
      api
        .locationAutocomplete(q, { city })
        .then((res) => {
          if (seq !== requestSeq.current) return;
          setSuggestions(res.suggestions ?? []);
          setNote(res.suggestions?.length ? null : "No matching places. Try a nearby landmark or PIN code.");
        })
        .catch((err) => {
          if (seq !== requestSeq.current) return;
          setSuggestions([]);
          setNote(errorText(err, "Address search is unavailable right now. Please type your address."));
        })
        .finally(() => {
          if (seq === requestSeq.current) setSearching(false);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [query, city]);

  /** Copies a Google Maps result into the form; fields Maps didn't return are kept. */
  const applyResolved = (loc: ResolvedLocation) => {
    if (loc.house_flat) setHouse(loc.house_flat);
    if (loc.street) setStreet(loc.street);
    if (loc.locality) setLocality(loc.locality);
    if (loc.postal_code) setPincode(loc.postal_code);
    if (loc.city) setCity(loc.city);
    if (loc.state) setStateName(loc.state);
    setCoords(
      loc.latitude != null && loc.longitude != null
        ? { latitude: loc.latitude, longitude: loc.longitude, pin: loc.postal_code }
        : null
    );
    setNote(
      loc.formatted_address
        ? `Filled from map: ${loc.formatted_address}. Check the house number before saving.`
        : "Address filled from map. Check the house number before saving."
    );
  };

  const handlePickSuggestion = async (s: LocationSuggestion) => {
    Keyboard.dismiss();
    setResolving(s.id);
    try {
      applyResolved(await api.locationGeocode(s.id));
      setQuery("");
      setSuggestions([]);
    } catch (err) {
      setNote(errorText(err, "Couldn't get that address. Please try again."));
    } finally {
      setResolving(null);
    }
  };

  const handleUseCurrentLocation = async () => {
    Keyboard.dismiss();
    setResolving("gps");
    setNote(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setNote("Allow location access to fill your address automatically, or search / type it below.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const loc = await api.locationReverseGeocode(pos.coords.latitude, pos.coords.longitude);
      applyResolved({
        ...loc,
        latitude: loc.latitude ?? pos.coords.latitude,
        longitude: loc.longitude ?? pos.coords.longitude,
      });
    } catch (err) {
      setNote(errorText(err, "Couldn't detect your location. Please search or type your address."));
    } finally {
      setResolving(null);
    }
  };

  const handleSave = async () => {
    const pin = pincode.trim();
    setFormError(null);
    if (!name.trim() || !house.trim() || !street.trim() || !locality.trim() || !city.trim()) {
      setFormError("Please fill in name, house / flat, street, area and city.");
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setFormError("Please enter a 6-digit PIN code.");
      return;
    }
    // Map coordinates help dispatch, but only while the PIN still matches the mapped place.
    const location =
      coords && coords.pin === pin
        ? { latitude: coords.latitude, longitude: coords.longitude }
        : { latitude: null, longitude: null };
    const fields = {
      label,
      contact_name: name.trim(),
      house_flat: house.trim(),
      street: street.trim(),
      locality: locality.trim(),
      landmark: landmark.trim(),
      city: city.trim(),
      state: stateName.trim() || "Tamil Nadu",
      postal_code: pin,
      is_default: isDefault,
      ...location,
    };
    setSaving(true);
    try {
      const saved = address
        ? await api.updateAddress(address.id, fields)
        : await api.createAddress({ ...fields, contact_phone: user?.phone_e164 || "" });
      onSaved(saved);
    } catch (err) {
      if (isSignInRequired(err)) {
        onClose();
        return;
      }
      setFormError(errorText(err, "Could not save the address. Please check the details and try again."));
    } finally {
      setSaving(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent={false}>
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom", "left", "right"]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>{isEdit ? "Edit address" : "Add address"}</Text>
          <View style={styles.headerBtn} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + keyboardHeight }]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Auto-fill from Google Maps (via backend) */}
          <Text style={styles.sectionLabel}>FIND ON MAP</Text>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search apartment, street or area"
              placeholderTextColor={colors.subtle}
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searching ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : query.length > 0 ? (
              <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          {suggestions.length > 0 && (
            <View style={styles.suggestionList}>
              {suggestions.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => handlePickSuggestion(s)}
                  disabled={Boolean(resolving)}
                  style={({ pressed }) => [styles.suggestionRow, pressed && { backgroundColor: colors.primarySoft }]}
                >
                  <Ionicons name="location-outline" size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.suggestionMain} numberOfLines={1}>{s.main_text}</Text>
                    {Boolean(s.secondary_text) && (
                      <Text style={styles.suggestionSub} numberOfLines={1}>{s.secondary_text}</Text>
                    )}
                  </View>
                  {resolving === s.id && <ActivityIndicator size="small" color={colors.primary} />}
                </Pressable>
              ))}
            </View>
          )}

          <Pressable
            onPress={handleUseCurrentLocation}
            disabled={Boolean(resolving)}
            style={[styles.gpsBtn, Boolean(resolving) && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel="Use my current location"
          >
            {resolving === "gps" ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="locate" size={18} color={colors.primary} />
            )}
            <Text style={styles.gpsText}>
              {resolving === "gps" ? "Detecting your address…" : "Use my current location"}
            </Text>
          </Pressable>
          {Boolean(note) && <Text style={styles.note}>{note}</Text>}

          {/* Address details */}
          <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>ADDRESS DETAILS</Text>
          <Field label="House / Flat no." value={house} onChangeText={setHouse} />
          <Field label="Street" value={street} onChangeText={setStreet} />
          <Field label="Area / Locality" value={locality} onChangeText={setLocality} />
          <Field label="Landmark (optional)" value={landmark} onChangeText={setLandmark} />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="PIN code"
                value={pincode}
                onChangeText={(t) => setPincode(t.replace(/\D/g, "").slice(0, 6))}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="City" value={city} onChangeText={setCity} />
            </View>
          </View>
          <Field label="Contact name" value={name} onChangeText={setName} autoComplete="name" />

          <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>SAVE AS</Text>
          <View style={styles.labelRow}>
            {LABELS.map((l) => {
              const active = label === l;
              return (
                <Pressable
                  key={l}
                  onPress={() => setLabel(l)}
                  style={[styles.labelChip, active && styles.labelChipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons
                    name={l === "Home" ? "home-outline" : l === "Work" ? "briefcase-outline" : "location-outline"}
                    size={15}
                    color={active ? colors.primary : colors.muted}
                  />
                  <Text style={[styles.labelChipText, active && styles.labelChipTextActive]}>{l}</Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => setIsDefault((v) => !v)}
            style={styles.defaultRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isDefault }}
          >
            <Ionicons
              name={isDefault ? "checkbox" : "square-outline"}
              size={20}
              color={isDefault ? colors.primary : colors.muted}
            />
            <Text style={styles.defaultText}>Make this my default address</Text>
          </Pressable>

          {Boolean(formError) && <Text style={styles.error}>{formError}</Text>}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[styles.saveBtn, saving && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.saveBtnText}>{isEdit ? "Save changes" : "Save address"}</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  keyboardType?: "number-pad" | "default";
  autoComplete?: "name";
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        keyboardType={props.keyboardType ?? "default"}
        autoComplete={props.autoComplete}
        style={styles.input}
        placeholderTextColor={colors.subtle}
      />
    </View>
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
    paddingHorizontal: spacing.md,
    height: 52,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  headerBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 17, fontWeight: "700", color: colors.ink },
  content: { padding: spacing.lg, gap: spacing.sm },
  sectionLabel: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8, color: colors.muted },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 0 },
  suggestionList: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  suggestionMain: { fontSize: 14, fontWeight: "700", color: colors.ink },
  suggestionSub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.primarySoft,
  },
  gpsText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  note: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  row: { flexDirection: "row", gap: spacing.sm },
  field: { gap: 4 },
  fieldLabel: { fontSize: 12, fontWeight: "600", color: colors.inkSecondary },
  input: {
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  labelRow: { flexDirection: "row", gap: spacing.sm },
  labelChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  labelChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  labelChipText: { fontSize: 13, fontWeight: "600", color: colors.inkSecondary },
  labelChipTextActive: { color: colors.primary, fontWeight: "800" },
  defaultRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 },
  defaultText: { fontSize: 14, color: colors.ink },
  error: { fontSize: 13, color: colors.error, lineHeight: 18 },
  footer: {
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    backgroundColor: colors.surface,
  },
  saveBtn: {
    height: 50,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: { fontSize: 15, fontWeight: "800", color: colors.white },
});
