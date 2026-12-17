type UpdateNotes = { versionCode: number; notes?: string; notesAr?: string };

const legacyArabicNotes: Partial<Record<number, string>> = {
  10089: "تذكيرات المهام حسب الخطة: 3 للمجانية و7 للبرو، ومن غير حد خاص بالخطة للإيليت.\nشاشة «اليوم» بتجمع أولوياتك في مكان واحد.\nتحسينات لأمان النسخ الاحتياطية واستيراد البيانات.",
};

export function arabicUpdateNotes(manifest: UpdateNotes): string[] {
  const arabicLetters = /[\u0621-\u064a]/;
  const candidates = [manifest.notesAr, legacyArabicNotes[manifest.versionCode], manifest.notes];
  for (const note of candidates) {
    if (!note) continue;
    const lines = note.split(/\r?\n/).map((line) => line.trim().replace(/^[•\-]\s*/, "")).filter(Boolean);
    if (lines.length && lines.every((line) => arabicLetters.test(line))) return lines;
  }
  // No invented features or untranslated English notes if the feed has no Arabic copy.
  return [];
}
