const { withAndroidManifest } = require("@expo/config-plugins");

/**
 * التطبيق بيركب من أندرويد 7 (API 24)، ومكتبة Health Connect بترفع الحد لـ26 في الـmanifest بتاعها.
 *
 * من غير السطر ده الـmanifest merger بيرفض البناء كله: "minSdkVersion 24 cannot be smaller than
 * version 26 declared in library [androidx.health.connect:connect-client]". السطر ده بيقول للمدمج
 * إننا عارفين إن المكتبة عايزة 26 وإننا مسؤولين عن عدم استخدامها على الأجهزة الأقدم.
 *
 * والحماية الفعلية في الكود: lib/health-connect.ts مابيلمسش الموديول خالص تحت API 26، والواجهة
 * بتقول «Health Connect مش متاح على الجهاز ده» والإدخال اليدوي بيفضل شغال.
 */
// اسم الحزمة في الـmanifest مش اسم الاعتماد: المكتبة اسمها connect-client والحزمة
// androidx.health.connect.client، وده اللي Gradle نفسه بيقترحه في رسالة الخطأ.
const OVERRIDE_LIBRARIES = ["androidx.health.connect.client"];

module.exports = function withHealthConnectMinSdk(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    const existing = Array.isArray(manifest["uses-sdk"]) ? manifest["uses-sdk"] : [];
    const merged = new Set(OVERRIDE_LIBRARIES);
    for (const entry of existing) {
      const value = entry?.$?.["tools:overrideLibrary"];
      if (typeof value === "string") value.split(",").map((item) => item.trim()).filter(Boolean).forEach((item) => merged.add(item));
    }
    manifest["uses-sdk"] = [{ $: { "tools:overrideLibrary": Array.from(merged).join(",") } }];
    return mod;
  });
};
