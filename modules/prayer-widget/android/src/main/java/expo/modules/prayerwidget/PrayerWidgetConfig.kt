package expo.modules.prayerwidget

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

/**
 * The widget is drawn from one JSON document the app writes.
 *
 * Element styling is an open map keyed by element id ("countdown", "name", …) so a new option can
 * be added from the app without touching this parser: anything present in the map overrides the
 * defaults passed by the renderer, and anything missing falls back to them.
 */
data class ElementStyle(
  val color: Int,
  val size: Float,
  val font: String,
  val bold: Boolean,
  val visible: Boolean = true,
)

data class PrayerCell(val name: String, val time: String, val next: Boolean)

/** A prayer as an absolute instant, so the widget can move to the next one on its own. */
data class ScheduleEntry(val name: String, val at: Long)

data class PrayerWidgetConfig(
  val preset: String,
  val theme: String,
  val layoutDayName: String,
  val layoutPrayerRow: String,
  val layoutTopLine: String,
  val backgroundMode: String,
  val backgroundColor: Int,
  val backgroundOpacity: Int,
  val cornerRadius: Float,
  val textShadow: Boolean,
  val elements: Map<String, ElementStyle>,
  val options: Map<String, Boolean>,
  val contentNow: String,
  val contentCity: String,
  val contentHijri: String,
  val contentGregorian: String,
  val contentWeather: String,
  val contentNextName: String,
  val contentDayName: String,
  val contentNextTime: String,
  val contentCountdown: String,
  val contentCountdownLabel: String,
  val contentDurationWords: String,
  val cells: List<PrayerCell>,
  val schedule: List<ScheduleEntry>,
  val placeLatitude: Double?,
  val placeLongitude: Double?,
  val weatherUnit: String,
  val updatedAt: Long,
) {
  fun el(key: String, color: String, size: Float, font: String, bold: Boolean = true): ElementStyle {
    elements[key]?.let { return it }
    return ElementStyle(
      color = PrayerWidgetConfig.parseColor(color, Color.WHITE),
      size = size,
      font = font,
      bold = bold,
    )
  }

  fun option(key: String, fallback: Boolean): Boolean = options[key] ?: fallback

  companion object {
    const val PREFS = "omni_prayer_widget"
    const val KEY_CONFIG = "config_json"

    fun parseColor(raw: String?, fallback: Int): Int {
      if (raw.isNullOrBlank()) return fallback
      return try {
        Color.parseColor(raw.trim())
      } catch (_: Exception) {
        fallback
      }
    }

    fun fromJson(raw: String?): PrayerWidgetConfig {
      val root = try {
        if (raw.isNullOrBlank()) JSONObject() else JSONObject(raw)
      } catch (_: Exception) {
        JSONObject()
      }
      val background = root.optJSONObject("background") ?: JSONObject()
      val content = root.optJSONObject("content") ?: JSONObject()

      val styles = HashMap<String, ElementStyle>()
      root.optJSONObject("elements")?.let { map ->
        val keys = map.keys()
        while (keys.hasNext()) {
          val key = keys.next()
          val item = map.optJSONObject(key) ?: continue
          styles[key] = ElementStyle(
            color = parseColor(item.optString("color", ""), Color.WHITE),
            size = item.optDouble("size", 12.0).toFloat().coerceIn(5f, 160f),
            font = item.optString("font", "cairo").ifBlank { "cairo" },
            bold = item.optBoolean("bold", true),
            visible = item.optBoolean("visible", true),
          )
        }
      }

      val options = HashMap<String, Boolean>()
      root.optJSONObject("options")?.let { map ->
        val keys = map.keys()
        while (keys.hasNext()) {
          val key = keys.next()
          options[key] = map.optBoolean(key)
        }
      }

      val cells = mutableListOf<PrayerCell>()
      val array: JSONArray? = content.optJSONArray("prayers")
      if (array != null) {
        for (index in 0 until minOf(array.length(), 6)) {
          val item = array.optJSONObject(index) ?: continue
          cells.add(PrayerCell(item.optString("name").trim(), item.optString("time").trim(), item.optBoolean("next")))
        }
      }
      if (cells.isEmpty()) {
        listOf("الفجر" to "5:11", "الشروق" to "6:43", "الظهر" to "11:50", "العصر" to "2:39", "المغرب" to "4:57", "العشاء" to "6:20")
          .forEach { (name, time) -> cells.add(PrayerCell(name, time, name == "العصر")) }
      }

      val schedule = mutableListOf<ScheduleEntry>()
      content.optJSONArray("schedule")?.let { list ->
        for (index in 0 until list.length()) {
          val item = list.optJSONObject(index) ?: continue
          val at = item.optLong("at", 0L)
          val name = item.optString("name").trim()
          if (at > 0L && name.isNotBlank()) schedule.add(ScheduleEntry(name, at))
        }
      }
      schedule.sortBy { it.at }

      val layout = root.optJSONObject("layout") ?: JSONObject()
      return PrayerWidgetConfig(
        preset = root.optString("preset", "roofa"),
        layoutDayName = layout.optString("dayName", "chip"),
        layoutPrayerRow = layout.optString("prayerRow", "twoRows"),
        layoutTopLine = layout.optString("topLine", "weather+hijri+city"),
        theme = if (root.optString("theme", "dark") == "light") "light" else "dark",
        backgroundMode = if (background.optString("mode", "color") == "none") "none" else "color",
        backgroundColor = parseColor(background.optString("color", "#050B18"), Color.parseColor("#050B18")),
        backgroundOpacity = background.optInt("opacity", 88).coerceIn(0, 100),
        cornerRadius = background.optDouble("radius", 22.0).toFloat().coerceIn(0f, 48f),
        textShadow = root.optBoolean("textShadow", true),
        elements = styles,
        options = options,
        contentNow = content.optString("now", ""),
        contentCity = content.optString("city", "مصر").ifBlank { "مصر" },
        contentHijri = content.optString("hijri", ""),
        contentGregorian = content.optString("gregorian", ""),
        contentWeather = content.optString("weather", ""),
        contentNextName = content.optString("nextName", "العصر").ifBlank { "العصر" },
        contentDayName = content.optString("dayName", ""),
        contentNextTime = content.optString("nextTime", ""),
        contentCountdown = content.optString("countdown", "--:--"),
        contentCountdownLabel = content.optString("countdownLabel", ""),
        contentDurationWords = content.optString("durationWords", ""),
        cells = cells,
        schedule = schedule,
        placeLatitude = root.optJSONObject("place")?.optDouble("latitude", Double.NaN)?.takeIf { !it.isNaN() },
        placeLongitude = root.optJSONObject("place")?.optDouble("longitude", Double.NaN)?.takeIf { !it.isNaN() },
        weatherUnit = if (root.optString("weatherUnit", "c") == "f") "f" else "c",
        updatedAt = content.optLong("updatedAt", 0L),
      )
    }
  }
}
