package expo.modules.prayerwidget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import java.util.Calendar
import java.util.Locale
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
    val clockNow = Calendar.getInstance().apply { timeInMillis = now }
    val h24 = clockNow.get(Calendar.HOUR_OF_DAY)
    val liveClock = String.format(Locale.US, "%d:%02d %s", if (h24 % 12 == 0) 12 else h24 % 12, clockNow.get(Calendar.MINUTE), if (h24 < 12) "ص" else "م")
    if (config.schedule.isEmpty()) return config.copy(contentNow = liveClock)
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
    val clock = Calendar.getInstance().apply { timeInMillis = now }
    val hour24 = clock.get(Calendar.HOUR_OF_DAY)
    val hour12 = if (hour24 % 12 == 0) 12 else hour24 % 12
    val meridiem = if (hour24 < 12) "ص" else "م"
    val currentTime = String.format(Locale.US, "%d:%02d %s", hour12, clock.get(Calendar.MINUTE), meridiem)
    return config.copy(
      contentNextName = next.name,
      contentNow = currentTime,
      contentCountdown = countdown,
      contentCountdownLabel = "باقي على صلاة ${next.name}",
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

  /**
   * The reference layout owns its own geometry. A widget that was configured before this layout
   * existed still has the old element sizes stored (the 1.0.96 countdown was a huge number), so the
   * colour is kept but the size always comes from the layout — otherwise the old giant countdown
   * and the giant calligraphic name come back and sit on top of the clock and the top row.
   */
  private fun fixed(
    config: PrayerWidgetConfig,
    key: String,
    color: String,
    size: Float,
    font: String,
    min: Float = size,
    max: Float = size,
  ): ElementStyle {
    val stored = config.el(key, color, size, font)
    return stored.copy(size = stored.size.coerceIn(min, max))
  }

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

  /**
   * Preset "roofa": the current time is the hero, the next prayer keeps its calligraphic name, the
   * remaining time sits in a small chip beside its label, and the five prayers are ordered boxes.
   */
  private fun drawReference(canvas: Canvas, config: PrayerWidgetConfig, width: Float, height: Float, scale: Float, pad: Float, shadow: Boolean, shadowColor: Int) {
    val textStyle = config.el("text", "#FFFFFF", 11.5f, "cairo")
    drawTopRow(canvas, config, width, 24f * scale, scale, shadow, shadowColor)

    // «باقي على صلاة الفجر» with the remaining time in a chip right beside it.
    val labelStyle = fixed(config, "label", hex(textStyle.color), 11f, "cairo", 10f, 14f)
    val chipStyle = fixed(config, "countdown", "#25E0C4", 12f, "cairo", 10f, 16f)
    val label = if (config.contentCountdownLabel.isNotBlank()) config.contentCountdownLabel else "باقي على صلاة ${config.contentNextName}"
    val labelPaint = paint(labelStyle, scale, Paint.Align.RIGHT, shadow, shadowColor)
    val labelY = 56f * scale
    if (labelStyle.visible) canvas.drawText(label, width - pad, labelY, labelPaint)
    if (chipStyle.visible && config.contentCountdown.isNotBlank()) {
      val chipPaint = paint(chipStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
      val textWidth = chipPaint.measureText(config.contentCountdown)
      val right = width - pad - (if (labelStyle.visible) labelPaint.measureText(label) else 0f) - 8f * scale
      val left = right - textWidth - 14f * scale
      val box = RectF(left, labelY - chipStyle.size * scale * 1.0f, right, labelY + 6f * scale)
      canvas.drawRoundRect(box, 8f * scale, 8f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(40, 255, 255, 255) })
      canvas.drawText(config.contentCountdown, (left + right) / 2f, labelY, chipPaint)
    }

    // The current time in gold on the left, the calligraphic name of the next prayer on the right.
    val clockStyle = fixed(config, "clock", "#F2C14E", 44f, "cairo", 36f, 52f)
    if (clockStyle.visible) {
      canvas.drawText(config.contentNow, pad, 118f * scale, paint(clockStyle, scale, Paint.Align.LEFT, shadow, shadowColor))
    }
    val nameStyle = fixed(config, "name", "#FFFFFF", 34f, "aref", 26f, 40f)
    if (nameStyle.visible) {
      canvas.drawText(config.contentNextName, width - pad, 120f * scale, paint(nameStyle, scale, Paint.Align.RIGHT, shadow, shadowColor))
    }

    val dividerY = 132f * scale
    canvas.drawLine(pad, dividerY, width - pad, dividerY, Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = if (config.theme == "light") Color.argb(26, 11, 18, 32) else Color.argb(46, 255, 255, 255)
      strokeWidth = 1f * scale
    })

    drawPrayerBoxes(canvas, config, width, scale, pad, shadow, shadowColor, textStyle)

    val brand = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      textSize = 11f * scale
      typeface = typeface("cairo", true)
      textAlign = Paint.Align.CENTER
    }
    if (shadow) brand.setShadowLayer(6f * scale, 0f, 1.5f * scale, shadowColor)
    canvas.drawText("OMNI LIFE", width / 2f, 230f * scale, brand)
  }

  /** The five prayers as ordered boxes: name above time, the next one outlined in gold. */
  private fun drawPrayerBoxes(canvas: Canvas, config: PrayerWidgetConfig, width: Float, scale: Float, pad: Float, shadow: Boolean, shadowColor: Int, textStyle: ElementStyle) {
    val cells = config.cells
    if (cells.isEmpty()) return
    val nameStyle = fixed(config, "prayers", hex(textStyle.color), 9f, "cairo", 8f, 12f)
    val timeStyle = fixed(config, "times", hex(textStyle.color), 10.5f, "cairo", 9f, 14f)
    val accent = config.el("next", "#F2C14E", 10.5f, "cairo").color
    val gap = 4f * scale
    val top = 142f * scale
    val bottom = 212f * scale
    val inner = width - pad * 2
    val boxWidth = (inner - gap * (cells.size - 1)) / cells.size
    cells.forEachIndexed { index, cell ->
      val right = width - pad - index * (boxWidth + gap)
      val left = right - boxWidth
      val rect = RectF(left, top, right, bottom)
      val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = if (cell.next) Color.argb(46, 242, 193, 78) else Color.argb(18, 255, 255, 255)
      }
      canvas.drawRoundRect(rect, 10f * scale, 10f * scale, fill)
      val border = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1f * scale
        color = if (cell.next) accent else Color.argb(56, 255, 255, 255)
      }
      canvas.drawRoundRect(rect, 10f * scale, 10f * scale, border)
      val center = (left + right) / 2f
      val namePaint = paint(nameStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
      val timePaint = paint(timeStyle, scale, Paint.Align.CENTER, shadow, shadowColor)
      namePaint.color = if (cell.next) accent else nameStyle.color
      timePaint.color = if (cell.next) accent else timeStyle.color
      canvas.drawText(cell.name, center, top + 25f * scale, namePaint)
      canvas.drawText(cell.time, center, top + 52f * scale, timePaint)
    }
  }
}
