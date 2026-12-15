package expo.modules.prayerwidget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import kotlin.math.max
import kotlin.math.min

/**
 * Draws the whole widget onto one bitmap so every element can carry its own font, size and colour.
 * RemoteViews can only style a TextView with the system faces, so the drawing happens here and the
 * finished bitmap is handed to the ImageView in the widget layout.
 */
class PrayerWidgetRenderer(private val context: Context) {

  private val typefaces = HashMap<String, Typeface>()

  private fun typeface(font: String, bold: Boolean): Typeface {
    val key = "$font:${if (bold) 1 else 0}"
    typefaces[key]?.let { return it }
    val file = when (font) {
      "aref" -> if (bold) "fonts/aref_ruqaa_bold.ttf" else "fonts/aref_ruqaa.ttf"
      "amiri" -> if (bold) "fonts/amiri_bold.ttf" else "fonts/amiri.ttf"
      "reem" -> "fonts/reem_kufi.ttf"
      "scheherazade" -> "fonts/scheherazade.ttf"
      "rakkas" -> "fonts/rakkas.ttf"
      else -> if (bold) "fonts/cairo_bold.ttf" else "fonts/cairo_regular.ttf"
    }
    val loaded = try {
      Typeface.createFromAsset(context.assets, file)
    } catch (_: Exception) {
      Typeface.create(if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT, Typeface.NORMAL)
    }
    typefaces[key] = loaded
    return loaded
  }

  private fun paint(style: ElementStyle, scale: Float, align: Paint.Align, shadow: Boolean, shadowColor: Int): Paint {
    val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = style.color
      textSize = max(6f, style.size * scale)
      typeface = typeface(style.font, style.bold)
      textAlign = align
      isSubpixelText = true
    }
    if (shadow) text.setShadowLayer(6f * scale, 0f, 1.5f * scale, shadowColor)
    return text
  }

  /**
   * The widget repaints every minute, so the countdown and "next prayer" are worked out here from the
   * absolute instants the app pushed, instead of showing a string that froze when the app last ran.
   */
  private fun liveConfig(config: PrayerWidgetConfig, now: Long): PrayerWidgetConfig {
    if (config.schedule.isEmpty()) return config
    val next = config.schedule.firstOrNull { it.at > now } ?: return config
    val remaining = next.at - now
    val totalMinutes = (remaining / 60_000L).coerceAtLeast(0L)
    val hours = totalMinutes / 60
    val minutes = totalMinutes % 60
    val seconds = (remaining / 1_000L) % 60
    val countdown = if (config.option("showSeconds", false)) {
      String.format("%d:%02d:%02d", hours, minutes, seconds)
    } else {
      String.format("%d:%02d", hours, minutes)
    }
    return config.copy(
      contentNextName = next.name,
      contentCountdown = countdown,
      contentCountdownLabel = "باقي على ${next.name}",
      cells = config.cells.map { it.copy(next = it.name == next.name) },
    )
  }

  fun render(config: PrayerWidgetConfig, widthPx: Int, heightPx: Int): Bitmap {
    val live = liveConfig(config, System.currentTimeMillis())
    val width = max(180, min(widthPx, 1600))
    val height = max(110, min(heightPx, 1600))
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.drawColor(Color.TRANSPARENT)

    val scale = width / 360f
    val pad = 14f * scale
    val dark = config.theme != "light"
    val shadowColor = if (dark) Color.argb(190, 0, 0, 0) else Color.argb(130, 255, 255, 255)
    val shadow = config.textShadow && config.backgroundMode == "none"

    if (config.backgroundMode == "color" && config.backgroundOpacity > 0) {
      val radius = config.cornerRadius * scale
      val rect = RectF(pad * 0.12f, pad * 0.12f, width - pad * 0.12f, height - pad * 0.12f)
      val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = config.backgroundColor
        alpha = (config.backgroundOpacity * 255 / 100).coerceIn(0, 255)
      }
      canvas.drawRoundRect(rect, radius, radius, fill)
      if (config.backgroundOpacity >= 40) {
        val border = Paint(Paint.ANTI_ALIAS_FLAG).apply {
          style = Paint.Style.STROKE
          strokeWidth = 1f * scale
          color = if (dark) Color.argb(40, 255, 255, 255) else Color.argb(30, 11, 18, 32)
        }
        canvas.drawRoundRect(rect, radius, radius, border)
      }
    }

    if (live.preset != "omni") {
      drawReference(canvas, live, width.toFloat(), height.toFloat(), scale, pad, shadow, shadowColor)
    } else {
      drawCalm(canvas, live, width.toFloat(), height.toFloat(), scale, pad, shadow, shadowColor)
    }
    return bitmap
  }

  /** The element style carries a parsed colour; the config fallback wants the hex string form. */
  private fun hex(color: Int): String = String.format("#%06X", 0xFFFFFF and color)

  private fun drawTopRow(canvas: Canvas, config: PrayerWidgetConfig, width: Float, y: Float, scale: Float, shadow: Boolean, shadowColor: Int) {
    val pad = 14f * scale
    val textStyle = config.el("text", "#FFFFFF", 11.5f, "cairo")
    val cityStyle = config.el("city", hex(textStyle.color), textStyle.size, textStyle.font)
    val dateStyle = config.el("date", hex(textStyle.color), textStyle.size, textStyle.font)
    val weatherStyle = config.el("weather", hex(textStyle.color), textStyle.size, textStyle.font)
    val showCity = config.layoutTopLine != "hijri"
    val showWeather = config.layoutTopLine == "weather+hijri+city"
    val showHijri = config.layoutDayName != "none" && config.contentHijri.isNotBlank()
    if (cityStyle.visible && showCity) {
      canvas.drawText(config.contentCity, width - pad, y, paint(cityStyle, scale, Paint.Align.RIGHT, shadow, shadowColor))
    }
    if (dateStyle.visible && showHijri) {
      val datePaint = paint(dateStyle, scale, if (showCity) Paint.Align.CENTER else Paint.Align.RIGHT, shadow, shadowColor)
      if (config.layoutDayName == "chip") {
        val textWidth = datePaint.measureText(config.contentHijri)
        val centerX = if (showCity) width / 2f else width - pad
        val box = RectF(
          centerX - textWidth / 2f - 8f * scale,
          y - dateStyle.size * scale * 0.95f,
          centerX + textWidth / 2f + 8f * scale,
          y + 5f * scale,
        )
        canvas.drawRoundRect(box, 9f * scale, 9f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(38, 255, 255, 255) })
      }
      canvas.drawText(config.contentHijri, if (showCity) width / 2f else width - pad, y, datePaint)
    }
    if (weatherStyle.visible && showWeather && config.contentWeather.isNotBlank()) {
      canvas.drawText(config.contentWeather, pad, y, paint(weatherStyle, scale, Paint.Align.LEFT, shadow, shadowColor))
    }
  }

  private fun drawPrayerRow(canvas: Canvas, config: PrayerWidgetConfig, width: Float, height: Float, scale: Float, shadow: Boolean, shadowColor: Int, highlight: Boolean) {
    val pad = 14f * scale
    val cells = config.cells
    if (cells.isEmpty()) return
    val textStyle = config.el("text", "#FFFFFF", 10f, "cairo")
    val nameStyle = config.el("prayers", hex(textStyle.color), 10f, "cairo")
    val timeStyle = config.el("times", hex(textStyle.color), 10.5f, "cairo")
    if (!nameStyle.visible && !timeStyle.visible) return
    val accent = config.el("next", "#F5B400", 11f, "cairo").color
    if (config.layoutPrayerRow == "single") {
      // Everything on one line per prayer: «الفجر ٥:١١».
      val columnWidth = (width - pad * 2) / cells.size
      val inlinePaint = paint(timeStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
      val baseline = height - 14f * scale
      cells.forEachIndexed { index, cell ->
        val center = width - pad - columnWidth * (index + 0.5f)
        inlinePaint.color = if (cell.next) accent else timeStyle.color
        canvas.drawText("${cell.name} ${cell.time}", center, baseline, inlinePaint)
      }
      return
    }
    if (config.layoutPrayerRow == "columns") {
      // Two rows of three: الصف الأول فجر/شروق/ظهر، والتاني عصر/مغرب/عشاء.
      val perRow = 3
      val rows = (cells.size + perRow - 1) / perRow
      val rowHeight = 26f * scale
      val namePaintGrid = paint(nameStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
      val timePaintGrid = paint(timeStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
      cells.forEachIndexed { index, cell ->
        val row = index / perRow
        val column = index % perRow
        val cellWidth = (width - pad * 2) / perRow
        val center = width - pad - cellWidth * (column + 0.5f)
        val baseline = height - 8f * scale - (rows - 1 - row) * rowHeight
        namePaintGrid.color = if (cell.next) accent else nameStyle.color
        timePaintGrid.color = if (cell.next) accent else timeStyle.color
        canvas.drawText(cell.name, center, baseline - 12f * scale, namePaintGrid)
        canvas.drawText(cell.time, center, baseline, timePaintGrid)
      }
      return
    }
    val column = (width - pad * 2) / cells.size
    val namePaint = paint(nameStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
    val timePaint = paint(timeStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
    val nameBaseline = height - 30f * scale
    val timeBaseline = height - 11f * scale
    cells.forEachIndexed { index, cell ->
      val center = width - pad - column * (index + 0.5f)
      if (nameStyle.visible) {
        namePaint.color = if (cell.next) accent else nameStyle.color
        canvas.drawText(cell.name, center, nameBaseline, namePaint)
      }
      if (!timeStyle.visible) return@forEachIndexed
      timePaint.color = if (cell.next) accent else timeStyle.color
      if (cell.next && highlight) {
        val textWidth = timePaint.measureText(cell.time)
        val box = RectF(
          center - textWidth / 2f - 7f * scale,
          timeBaseline - timeStyle.size * scale * 0.92f,
          center + textWidth / 2f + 7f * scale,
          timeBaseline + 4f * scale,
        )
        canvas.drawRoundRect(box, 6f * scale, 6f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent })
        val onAccent = Paint(timePaint).apply {
          color = Color.parseColor("#22160A")
          clearShadowLayer()
        }
        canvas.drawText(cell.time, center, timeBaseline, onAccent)
      } else {
        canvas.drawText(cell.time, center, timeBaseline, timePaint)
      }
    }
  }

  /** Preset "calm": name on the right, countdown on the left, prayer times underneath. */
  private fun drawCalm(canvas: Canvas, config: PrayerWidgetConfig, width: Float, height: Float, scale: Float, pad: Float, shadow: Boolean, shadowColor: Int) {
    drawTopRow(canvas, config, width, 26f * scale, scale, shadow, shadowColor)

    val dividerY = height - 44f * scale
    val divider = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = if (config.theme == "light") Color.argb(26, 11, 18, 32) else Color.argb(28, 255, 255, 255)
      strokeWidth = 1f * scale
    }
    canvas.drawLine(pad, dividerY, width - pad, dividerY, divider)

    val nameStyle = config.el("name", "#EAF2FF", 46f, "amiri")
    if (nameStyle.visible) {
      canvas.drawText(config.contentNextName, width - pad, dividerY - 20f * scale, paint(nameStyle, scale, Paint.Align.RIGHT, shadow, shadowColor))
    }

    val countStyle = config.el("countdown", "#25E0C4", 58f, "cairo")
    if (countStyle.visible) {
      val countBaseline = dividerY - 14f * scale
      canvas.drawText(config.contentCountdown, pad, countBaseline, paint(countStyle, scale, Paint.Align.LEFT, shadow, shadowColor))
      if (config.contentCountdownLabel.isNotBlank() && config.option("showCountdownLabel", true)) {
        val label = paint(config.el("label", "#93A6C4", 11f, "cairo"), scale, Paint.Align.LEFT, shadow, shadowColor)
        canvas.drawText(config.contentCountdownLabel, pad, countBaseline - countStyle.size * scale * 0.92f, label)
      }
    }

    drawPrayerRow(canvas, config, width, height, scale, shadow, shadowColor, highlight = false)
  }

  /** Preset "roofa": the countdown dominates the middle and the prayer name is drawn over it. */
  private fun drawReference(canvas: Canvas, config: PrayerWidgetConfig, width: Float, height: Float, scale: Float, pad: Float, shadow: Boolean, shadowColor: Int) {
    drawTopRow(canvas, config, width, 22f * scale, scale, shadow, shadowColor)

    val countStyle = config.el("countdown", "#F5B400", 96f, "cairo")
    val nameStyle = config.el("name", "#FFFFFF", 66f, "aref")
    val countBaseline = height * 0.54f
    if (countStyle.visible) {
      canvas.drawText(config.contentCountdown, width / 2f, countBaseline, paint(countStyle, scale, Paint.Align.CENTER, shadow, shadowColor))
    }
    if (nameStyle.visible) {
      canvas.drawText(config.contentNextName, width / 2f, countBaseline + nameStyle.size * scale * 0.46f, paint(nameStyle, scale, Paint.Align.CENTER, shadow, shadowColor))
    }

    drawPrayerRow(canvas, config, width, height, scale, shadow, shadowColor, highlight = true)
  }
}
