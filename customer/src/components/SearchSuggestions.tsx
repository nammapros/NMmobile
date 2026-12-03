import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing } from "../theme";
import type { Service } from "../types";
import { searchServices } from "../utils/search";

const MAX_SUGGESTIONS = 6;

interface Props {
  query: string;
  services: Service[];
  onPickService: (service: Service) => void;
  /** Opens the full results list for the typed query. */
  onSeeAll: () => void;
}

/** Service names matching what the customer is typing, from the loaded catalog. */
export function SearchSuggestions({ query, services, onPickService, onSeeAll }: Props) {
  const q = query.trim();
  const matches = useMemo(
    () => (q.length >= 2 ? searchServices(services.filter((s) => s.is_active !== false), q) : []),
    [services, q]
  );

  if (q.length < 2) return null;

  return (
    <View style={styles.panel}>
      {matches.length === 0 ? (
        <Text style={styles.empty}>No services match &ldquo;{q}&rdquo;</Text>
      ) : (
        matches.slice(0, MAX_SUGGESTIONS).map((service) => (
          <Pressable
            key={service.id}
            onPress={() => onPickService(service)}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            accessibilityRole="button"
            accessibilityLabel={service.name}
          >
            <Ionicons name="search" size={15} color={colors.muted} />
            <View style={styles.rowText}>
              <Text style={styles.name} numberOfLines={1}>{service.name}</Text>
              {Boolean(service.category_name) && (
                <Text style={styles.category} numberOfLines={1}>{service.category_name}</Text>
              )}
            </View>
            <Ionicons name="arrow-forward" size={15} color={colors.subtle} />
          </Pressable>
        ))
      )}
      {matches.length > MAX_SUGGESTIONS && (
        <Pressable onPress={onSeeAll} style={styles.seeAll} accessibilityRole="button">
          <Text style={styles.seeAllText}>
            See all {matches.length} results for &ldquo;{q}&rdquo;
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginTop: 10,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    paddingVertical: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  rowPressed: { backgroundColor: colors.primarySoft },
  rowText: { flex: 1 },
  name: { fontSize: 14, fontWeight: "600", color: colors.ink },
  category: { fontSize: 11.5, color: colors.muted, marginTop: 1 },
  empty: { fontSize: 13, color: colors.muted, paddingHorizontal: spacing.md, paddingVertical: 12 },
  seeAll: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  seeAllText: { fontSize: 13, fontWeight: "700", color: colors.primary },
});
