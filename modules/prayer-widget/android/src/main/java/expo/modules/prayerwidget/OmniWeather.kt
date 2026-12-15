package expo.modules.prayerwidget

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * The weather line inside the widget. Open-Meteo is free, needs no key and no account, and the fetch
 * runs in the widget's own process so the line stays current while the app is closed. No network or
 * no answer simply means no weather line — never a dash or a zero.
 */
object OmniWeather {
  private const val PREFS = "omni_prayer_widget_weather"
  private const val KEY_TEXT = "text"
  private const val KEY_AT = "fetchedAt"
  private const val MAX_AGE_MS = 45 * 60 * 1000L
  private const val MIN_GAP_MS = 10 * 60 * 1000L

  fun cached(context: Context): String =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_TEXT, "") ?: ""

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
  }

  /** True when a fetch would actually be useful, so the widget never polls the network for nothing. */
  fun shouldFetch(context: Context): Boolean {
    val last = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(KEY_AT, 0L)
    val now = System.currentTimeMillis()
    if (last == 0L) return true
    if (now - last < MIN_GAP_MS) return false
    return now - last >= MAX_AGE_MS
  }

  /** Blocking; call it off the main thread. Returns true when a fresh value was stored. */
  fun refresh(context: Context, latitude: Double, longitude: Double, unit: String): Boolean {
    val unitParam = if (unit == "f") "fahrenheit" else "celsius"
    val url = "https://api.open-meteo.com/v1/forecast?latitude=$latitude&longitude=$longitude" +
      "&current=temperature_2m,weather_code&temperature_unit=$unitParam&timezone=auto"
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
      val code = current.optInt("weather_code", -1)
      val text = "${glyph(code)} ${Math.round(temperature)}°"
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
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

  /** WMO weather codes, collapsed to the handful of shapes worth drawing on a widget. */
  private fun glyph(code: Int): String = when (code) {
    0 -> "☀"
    1, 2 -> "⛅"
    3 -> "☁"
    45, 48 -> "🌫"
    in 51..57 -> "🌦"
    in 61..67 -> "🌧"
    in 71..77 -> "🌨"
    in 80..82 -> "🌧"
    in 85..86 -> "🌨"
    in 95..99 -> "⛈"
    else -> "☁"
  }
}
