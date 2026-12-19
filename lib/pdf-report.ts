import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

/**
 * توليد تقرير PDF على الجهاز ومشاركته.
 *
 * مفيش أي حاجة بتطلع لسيرفر: الـHTML بيتحول PDF محليًا عن طريق expo-print، وبعدها بيتفتح شيت
 * المشاركة عشان المستخدم يحفظه أو يبعته لنفسه.
 */
export async function exportReportPdf(html: string, filename: string): Promise<{ uri: string; shared: boolean }> {
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  let shared = false;
  try {
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: filename, UTI: "com.adobe.pdf" });
      shared = true;
    }
  } catch {
    // المستخدم قفل شيت المشاركة: الملف موجود على الجهاز وبنرجّع مساره.
  }
  return { uri, shared };
}
