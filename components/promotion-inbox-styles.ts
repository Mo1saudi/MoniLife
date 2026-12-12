import { StyleSheet } from "react-native";

export const promotionInboxStyles = StyleSheet.create({
  section: { gap: 8, marginTop: 2 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 2 },
  card: { borderColor: "rgba(242,193,78,0.38)" },
  actions: { alignItems: "center", gap: 8 },
  deleteButton: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(239,83,80,0.12)", borderWidth: 1, borderColor: "rgba(239,83,80,0.36)" },
});
