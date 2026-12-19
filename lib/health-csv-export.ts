import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import { buildHealthCsv, healthCsvFilename } from "@/lib/health-csv";
import type { MetricHistoryEntry } from "@/lib/metric-history";

export type HealthCsvExport = { ok: boolean; filename: string };

/**
 * بيكتب ملف CSV لقراءات الصحة ويفتح شيت المشاركة. الملف بيتكتب في كاش التطبيق بس،
 * ومفيش أي رفع لأي سيرفر.
 */
export async function exportHealthCsv(history: MetricHistoryEntry[]): Promise<HealthCsvExport> {
  const rows = history
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((entry) => ({ date: entry.date, values: entry.values }));
  const csv = buildHealthCsv(rows);
  const filename = healthCsvFilename(new Date());

  if (Platform.OS === "web") return { ok: false, filename };

  const uri = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, `\uFEFF${csv}`, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "OMNI LIFE health CSV" });
    return { ok: true, filename };
  }
  return { ok: false, filename };
}
