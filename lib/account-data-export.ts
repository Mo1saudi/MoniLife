import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform, Share } from "react-native";
import { buildHabitsCsv, buildTasksCsv } from "@/lib/tasks-habits-export";
import type { ExportHabit, ExportTask } from "@/lib/tasks-habits-export";

export type AccountExportPayload = Record<string, unknown>;

export async function exportAccountData(payload: AccountExportPayload) {
  const content = JSON.stringify(payload, null, 2);
  const filename = `omni-life-data-${new Date().toISOString().slice(0, 10)}.json`;
  if (Platform.OS === "web") {
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
    return filename;
  }
  const uri = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/json", dialogTitle: "OMNI LIFE data export" });
  } else {
    await Share.share({ title: "OMNI LIFE data export", message: content });
  }
  return filename;
}

/** CSV of the user's transactions for spreadsheets (Excel, Google Sheets). */
export function buildTransactionsCsv(entries: Array<{ date: string; title: string; category: string; amount: number; direction: "expense" | "income"; source: string }>) {
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const header = ["التاريخ", "الوصف", "التصنيف", "المبلغ", "النوع", "المصدر"].join(",");
  const rows = entries.map((entry) =>
    [entry.date, entry.title, entry.category, entry.amount.toFixed(2), entry.direction === "income" ? "دخل" : "مصروف", entry.source].map(escape).join(","),
  );
  return [header, ...rows].join("\r\n");
}

export async function exportTransactionsCsv(entries: Array<{ date: string; title: string; category: string; amount: number; direction: "expense" | "income"; source: string }>) {
  const content = "\uFEFF" + buildTransactionsCsv(entries);
  const filename = `omni-life-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  if (Platform.OS === "web") {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
    return filename;
  }
  const uri = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "OMNI LIFE CSV export" });
  }
  return filename;
}

/** تصدير المهام والعادات في ملف CSV واحد يفتح في Excel. */
export async function exportTasksHabitsCsv(tasks: ExportTask[], habits: ExportHabit[]) {
  const content = "\uFEFF" + buildTasksCsv(tasks) + "\n\n" + buildHabitsCsv(habits);
  const filename = `omni-life-tasks-habits-${new Date().toISOString().slice(0, 10)}.csv`;
  if (Platform.OS === "web") {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
    return filename;
  }
  const uri = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "OMNI LIFE CSV export" });
  }
  return filename;
}
