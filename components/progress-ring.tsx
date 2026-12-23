import Svg, { Circle } from "react-native-svg";
import { StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

/** دايرة نسبة: القوس بيتلف من فوق، والنص في النص. */
export function ProgressRing({ percent, size = 54, thickness = 6, color = D.accent, track = "#16324A", label, labelColor, muted }: {
  percent: number;
  size?: number;
  thickness?: number;
  color?: string;
  track?: string;
  label?: string;
  labelColor?: string;
  muted?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circumference;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={track} strokeWidth={thickness} fill="none" />
        {clamped > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={thickness}
            fill="none"
            strokeDasharray={`${dash} ${Math.max(0, circumference - dash)}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <Text style={{ fontSize: Math.round(size * 0.24), fontWeight: "900", color: muted ? D.muted : labelColor ?? color }}>
        {label ?? `${clamped}%`}
      </Text>
    </View>
  );
}
