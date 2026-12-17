package expo.modules.prayerwidget

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * درجة الحرارة على سطر المدينة في الويدجت.
 *
 * Open-Meteo مجاني ومن غير مفتاح ولا حساب، والطلب مابياخدش غير إحداثيات المكان اللي الويدجت
 * شغال عليه أصلًا (GPS أو المدينة اليدوية). القراءة بتتنفذ جوه عملية الويدجت نفسه، فالسطر بيفضل
 * محدّث والتطبيق مقفول.
 *
 * قاعدة محمد (18 ديسمبر 2026): لو مفيش نت أو مفيش إجابة تظهر «—» مش رقم قديم ولا رقم مخترع.
 */
object OmniWeather {
  private const val PREFS = "omni_prayer_widget_weather"
  private const val KEY_TEXT = "text"
  private const val KEY_AT = "fetchedAt"
  private const val KEY_TRY = "triedAt"
  /** قراءة جديدة بعد 45 دقيقة، فالرقم عمره ما يعدّي ساعة على الشاشة. */
  private const val REFRESH_MS = 45 * 60 * 1000L
  /** بعد ساعتين القيمة القديمة بتبقى كذب، فالسطر يقول «—». */
  private const val SHOW_MAX_AGE_MS = 2 * 60 * 60 * 1000L
  /** مفيش محاولة شبكة أكتر من مرة كل 10 دقايق، حتى لو اللي قبلها فشلت. */
  private const val MIN_GAP_MS = 10 * 60 * 1000L

  const val NO_DATA = "—"

  /** آخر قراءة لسه طازة، أو "" لو مفيش حاجة تستحق العرض. */
  fun cachedIfFresh(context: Context): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val text = prefs.getString(KEY_TEXT, "") ?: ""
    val at = prefs.getLong(KEY_AT, 0L)
    if (text.isBlank() || at == 0L) return ""
    if (System.currentTimeMillis() - at > SHOW_MAX_AGE_MS) return ""
    return text
  }

  /** اللي بيتعرض: قراءة الويدجت الطازة، وإلا اللي التطبيق بعته، وإلا «—». */
  fun display(context: Context, fallback: String): String {
    val fresh = cachedIfFresh(context)
    if (fresh.isNotBlank()) return fresh
    if (fallback.isNotBlank()) return fallback
    return NO_DATA
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
  }

  /** True when a fetch would actually be useful, so the widget never polls the network for nothing. */
  fun shouldFetch(context: Context): Boolean {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val tried = prefs.getLong(KEY_TRY, 0L)
    val fetched = prefs.getLong(KEY_AT, 0L)
    val now = System.currentTimeMillis()
    if (tried != 0L && now - tried < MIN_GAP_MS) return false
    if (fetched == 0L) return true
    return now - fetched >= REFRESH_MS
  }

  /** Blocking; call it off the main thread. Returns true when a fresh value was stored. */
  fun refresh(context: Context, latitude: Double, longitude: Double, unit: String): Boolean {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    prefs.edit().putLong(KEY_TRY, System.currentTimeMillis()).apply()
    val unitParam = if (unit == "f") "fahrenheit" else "celsius"
    val url = "https://api.open-meteo.com/v1/forecast?latitude=$latitude&longitude=$longitude" +
      "&current=temperature_2m&temperature_unit=$unitParam&timezone=auto"
    var connection: HttpURLConnection? = null
    return try {
      connection = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 6000
        readTimeout = 6000
        requestMethod = "GET"
        setRequestProperty("Accept", "application/json")
      }
      if (connection.responseCode != 200) return false
      val body = connection.inputStream.bufferedReader().use { it.readText() }
      val current = JSONObject(body).optJSONObject("current") ?: return false
      val temperature = current.optDouble("temperature_2m", Double.NaN)
      if (temperature.isNaN()) return false
      // الرقم لوحده: المدينة والدرجة على سطر واحد «القاهرة · 21°»، والأيقونة بترسمها الواجهة.
      val text = "${Math.round(temperature)}°"
      prefs.edit()
        .putString(KEY_TEXT, text)
        .putLong(KEY_AT, System.currentTimeMillis())
        .apply()
      true
    } catch (_: Exception) {
      false
    } finally {
      connection?.disconnect()
    }
  }
}
