import { MaterialCommunityIcons } from "@expo/vector-icons";
import React from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { color, Icon, Txt } from "./ui";

type McIcon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

/** An icon for each service skill the server knows ("AC_SPECIALIST" …); anything new gets a toolbox. */
const SKILL_ICONS: Record<string, McIcon> = {
  AC: "air-conditioner",
  CARPENTER: "hand-saw",
  CCTV: "cctv",
  CHIMNEY: "stove",
  DISHWASHER: "dishwasher",
  ELECTRICIAN: "lightning-bolt",
  FULL_HOUSE_CLEANING: "broom",
  GEYSER: "water-boiler",
  KITCHEN_CLEANING: "silverware-clean",
  MICROWAVE_OVEN: "microwave",
  MOSQUITO_NET: "window-shutter",
  PLUMBER: "pipe-wrench",
  REFRIGERATOR: "fridge-outline",
  SOFA: "sofa",
  TV: "television",
  WASHING_MACHINE: "washing-machine",
  WATER_PURIFIER: "cup-water",
  WATER_TANK_CLEANING: "storage-tank",
};

export function skillIcon(code: string): McIcon {
  return SKILL_ICONS[code.replace(/_SPECIALIST$/, "")] ?? "toolbox-outline";
}

/** "AC_SPECIALIST" → "AC", "WATER_TANK_CLEANING_SPECIALIST" → "Water tank cleaning". */
export function serviceName(code: string) {
  const text = code.replace(/_SPECIALIST$/, "").toLowerCase().split("_").filter(Boolean).join(" ");
  return text.replace(/\b(ac|tv|cctv)\b/g, (w) => w.toUpperCase()).replace(/^./, (c) => c.toUpperCase());
}

export function SkillIcon({ code, size = 26, tint = color.wine }: { code: string; size?: number; tint?: string }) {
  return <MaterialCommunityIcons name={skillIcon(code)} size={size} color={tint} />;
}

/**
 * Services as icon tiles in a grid that fits the screen width (4 across on phones, 3 on small ones), so all the
 * services show at once without scrolling sideways. Tap to pick; a tick marks the chosen ones.
 */
export function ServiceGrid({ skills, selected, onToggle }: { skills: string[]; selected?: string[]; onToggle?: (code: string) => void }) {
  const { width } = useWindowDimensions();
  const columns = width < 340 ? 3 : 4;
  const gap = 8;
  // Screen padding is 20 on each side (s.content).
  const tile = Math.floor((Math.min(width, 520) - 40 - gap * (columns - 1)) / columns);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
      {skills.map((code) => {
        const on = selected?.includes(code) ?? false;
        return (
          <Pressable key={code} accessibilityRole={onToggle ? "checkbox" : "text"} accessibilityState={{ checked: on }}
            accessibilityLabel={serviceName(code)} disabled={!onToggle} onPress={() => onToggle?.(code)}
            style={({ pressed }) => ({
              width: tile, height: Math.round(tile * 0.84), borderRadius: 14, paddingVertical: 6, paddingHorizontal: 4, alignItems: "center",
              justifyContent: "center", gap: 4, borderWidth: 1.5, borderColor: on ? color.wine : color.line,
              backgroundColor: on ? color.rose : color.white, opacity: pressed ? 0.85 : 1,
            })}>
            <SkillIcon code={code} size={Math.min(28, tile * 0.32)} tint={on || !onToggle ? color.wine : color.muted} />
            <Txt style={{ fontSize: 10, lineHeight: 12, textAlign: "center", color: on ? color.wine : color.ink, fontWeight: on ? "600" : "400" }}
              numberOfLines={2}>{serviceName(code)}</Txt>
            {on && (
              <View style={{ position: "absolute", top: 4, right: 4 }}>
                <Icon name="checkmark-circle" size={16} tint={color.wine} />
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
