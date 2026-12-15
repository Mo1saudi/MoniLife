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
  /** The day name in the words Mohamed uses, straight from the device clock. */
  private fun dayName(now: Calendar): String = when (now.get(Calendar.DAY_OF_WEEK)) {
    Calendar.SATURDAY -> "السبت"
    Calendar.SUNDAY -> "الحد"
    Calendar.MONDAY -> "الاتنين"
    Calendar.TUESDAY -> "التلات"
    Calendar.WEDNESDAY -> "الأربع"
    Calendar.THURSDAY -> "الخميس"
    else -> "الجمعة"
  }

  /** "5:11 ص" — the clock form every other time in the widget uses. */
  private fun clockText(at: Long): String {
    val c = Calendar.getInstance().apply { timeInMillis = at }
    val h24 = c.get(Calendar.HOUR_OF_DAY)
    return String.format(Locale.US, "%d:%02d %s", if (h24 % 12 == 0) 12 else h24 % 12, c.get(Calendar.MINUTE), if (h24 < 12) "ص" else "م")
  }

  private fun liveConfig(config: PrayerWidgetConfig, now: Long): PrayerWidgetConfig {
    val clockNow = Calendar.getInstance().apply { timeInMillis = now }
    val h24 = clockNow.get(Calendar.HOUR_OF_DAY)
    val liveClock = String.format(Locale.US, "%d:%02d %s", if (h24 % 12 == 0) 12 else h24 % 12, clockNow.get(Calendar.MINUTE), if (h24 < 12) "ص" else "م")
    val today = dayName(clockNow)
    if (config.schedule.isEmpty()) return config.copy(contentNow = liveClock, contentDayName = today)
    val next = config.schedule.firstOrNull { it.at > now }
      ?: return config.copy(contentNow = liveClock, contentDayName = today)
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
      contentNextTime = clockText(next.at),
      contentDayName = today,
      contentNow = currentTime,
      contentCountdown = countdown,
      contentCountdownLabel = "باقي على صلاة ${next.name} وقت ${clockText(next.at)}",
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
      drawReference(canvas, live, width.toFloat(), height.toFloat(), shadow, shadowColor)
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

  /** Text paint at an explicit pixel size, so the layout owns every number it draws with. */
  private fun paintAt(color: Int, sizePx: Float, font: String, align: Paint.Align, shadow: Boolean, shadowColor: Int): Paint {
    val safe = max(6f, sizePx)
    val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      this.color = color
      textSize = safe
      typeface = typeface(font, true)
      textAlign = align
      isSubpixelText = true
    }
    if (shadow) {
      val radius = 6f * (safe / 12f)
      text.setShadowLayer(radius, 0f, radius * 0.25f, shadowColor)
    }
    return text
  }

  /**
   * One set of proportions for the whole widget, measured on a 360-wide design canvas.
   * Nothing here is read from the saved widget config: only colours and visibility come from it,
   * so a widget configured on an older layout can never bring its old sizes back.
   */
  private data class Metrics(
    val pad: Float,
    val headerH: Float,
    val headerSize: Float,
    val chipH: Float,
    val labelSize: Float,
    val chipSize: Float,
    val heroH: Float,
    val clockSize: Float,
    val nameSize: Float,
    val gapAfterHero: Float,
    val boxesH: Float,
    val boxNameSize: Float,
    val boxTimeSize: Float,
    val brandH: Float,
    val brandSize: Float,
    val showHeader: Boolean,
    val showBrand: Boolean,
    val divider: Boolean,
  ) {
    val total: Float
      get() = pad * 2f + (if (showHeader) headerH else 0f) + chipH + heroH + gapAfterHero + boxesH +
        (if (showBrand) brandH else 0f)
  }

  companion object {
    /** Large, medium and small: the widget picks the biggest one that still fits its height. */
    private val TIERS = listOf(
      Metrics(14f, 20f, 11.5f, 26f, 11f, 12f, 58f, 42f, 32f, 8f, 74f, 9.5f, 11.5f, 20f, 11f, true, true, true),
      Metrics(12f, 17f, 10.5f, 23f, 10f, 11f, 48f, 36f, 27f, 6f, 62f, 8.5f, 10.5f, 17f, 10f, true, true, true),
      Metrics(10f, 15f, 9.5f, 20f, 9.5f, 10.5f, 40f, 31f, 23f, 5f, 52f, 8f, 9.5f, 0f, 0f, true, false, false),
    )

    /** The tier that fits, and the single scale everything is multiplied by. */
    private fun tierFor(width: Float, height: Float): Pair<Metrics, Float> {
      val wscale = width / 360f
      TIERS.firstOrNull { it.total * wscale <= height + 0.5f }?.let { return it to wscale }
      val last = TIERS.last()
      val squeeze = (height / (last.total * wscale)).coerceIn(0.6f, 1f)
      return last to wscale * squeeze
    }
  }

  /** City, hijri date and weather on one line, sized by the layout rather than by the saved config. */
  private fun drawHeaderRow(
    canvas: Canvas,
    config: PrayerWidgetConfig,
    width: Float,
    baseline: Float,
    sizePx: Float,
    pad: Float,
    shadow: Boolean,
    shadowColor: Int,
    color: Int,
  ) {
    val showCity = config.layoutTopLine != "hijri"
    val showWeather = config.layoutTopLine == "weather+hijri+city"
    val showHijri = config.layoutDayName != "none" && config.contentHijri.isNotBlank()
    if (showCity) {
      val cityColor = config.el("city", hex(color), 0f, "cairo").color
      canvas.drawText(config.contentCity, width - pad, baseline, paintAt(cityColor, sizePx, "cairo", Paint.Align.RIGHT, shadow, shadowColor))
    }
    if (showHijri) {
      val dateColor = config.el("date", hex(color), 0f, "cairo").color
      val align = if (showCity) Paint.Align.CENTER else Paint.Align.RIGHT
      canvas.drawText(config.contentHijri, if (showCity) width / 2f else width - pad, baseline, paintAt(dateColor, sizePx, "cairo", align, shadow, shadowColor))
    }
    if (showWeather && config.contentWeather.isNotBlank()) {
      val weatherColor = config.el("weather", hex(color), 0f, "cairo").color
      canvas.drawText(config.contentWeather, pad, baseline, paintAt(weatherColor, sizePx, "cairo", Paint.Align.LEFT, shadow, shadowColor))
    }
  }

  /**
   * Preset "roofa": the current time is the hero in gold, the next prayer keeps its calligraphic
   * name, the remaining time sits in a small chip beside its label, and the five prayers are
   * ordered boxes. Every length comes from the tier and the widget's own size.
   */
  private fun drawReference(
    canvas: Canvas,
    config: PrayerWidgetConfig,
    width: Float,
    height: Float,
    shadow: Boolean,
    shadowColor: Int,
  ) {
    val (m, s) = tierFor(width, height)
    val pad = m.pad * s
    val textColor = config.el("text", "#FFFFFF", m.headerSize, "cairo").color
    val accent = config.el("next", "#F2C14E", m.boxTimeSize, "cairo").color
    val showLabel = config.el("label", hex(textColor), m.labelSize, "cairo").visible
    val showChip = config.el("countdown", "#25E0C4", m.chipSize, "cairo").visible
    val showClock = config.el("clock", "#F2C14E", m.clockSize, "cairo").visible
    val showName = config.el("name", "#FFFFFF", m.nameSize, "aref").visible
    var y = pad

    if (m.showHeader) {
      val baseline = y + m.headerH * 0.5f + m.headerSize * s * 0.36f
      drawHeaderRow(canvas, config, width, baseline, m.headerSize * s, pad, shadow, shadowColor, textColor)
      y += m.headerH * s
    }

    val label = if (config.contentCountdownLabel.isNotBlank()) config.contentCountdownLabel else "باقي على صلاة ${config.contentNextName}"
    val chipBaseline = y + m.chipH * 0.5f + m.chipSize * s * 0.36f
    val labelPaint = paintAt(config.el("label", hex(textColor), m.labelSize, "cairo").color, m.labelSize * s, "cairo", Paint.Align.RIGHT, shadow, shadowColor)
    if (showLabel) canvas.drawText(label, width - pad, chipBaseline, labelPaint)
    if (showChip && config.contentCountdown.isNotBlank()) {
      val chipPaint = paintAt(config.el("countdown", "#25E0C4", m.chipSize, "cairo").color, m.chipSize * s, "cairo", Paint.Align.CENTER, shadow, shadowColor)
      val textWidth = chipPaint.measureText(config.contentCountdown)
      val right = width - pad - (if (showLabel) labelPaint.measureText(label) else 0f) - 6f * s
      val left = right - textWidth - 12f * s
      val box = RectF(left, chipBaseline - m.chipSize * s * 1.05f, right, chipBaseline + m.chipSize * s * 0.35f)
      canvas.drawRoundRect(box, 7f * s, 7f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(44, 255, 255, 255) })
      canvas.drawText(config.contentCountdown, (left + right) / 2f, chipBaseline, chipPaint)
    }
    y += m.chipH * s

    val heroBaseline = y + m.heroH * 0.5f + m.clockSize * s * 0.36f
    if (showClock) {
      val clockColor = config.el("clock", "#F2C14E", m.clockSize, "cairo").color
      canvas.drawText(config.contentNow, pad, heroBaseline, paintAt(clockColor, m.clockSize * s, "cairo", Paint.Align.LEFT, shadow, shadowColor))
    }
    if (showName) {
      val nameColor = config.el("name", "#FFFFFF", m.nameSize, "aref").color
      val dayText = if (config.contentDayName.isNotBlank()) config.contentDayName else config.contentNextName
      canvas.drawText(dayText, width - pad, heroBaseline, paintAt(nameColor, m.nameSize * s, "aref", Paint.Align.RIGHT, shadow, shadowColor))
    }
    y += m.heroH * s

    if (m.divider) {
      val lineY = y + m.gapAfterHero * 0.5f * s
      canvas.drawLine(pad, lineY, width - pad, lineY, Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = if (config.theme == "light") Color.argb(26, 11, 18, 32) else Color.argb(46, 255, 255, 255)
        strokeWidth = max(1f, 1f * s)
      })
    }
    y += m.gapAfterHero * s

    drawPrayerBoxes(canvas, config, width, y, m.boxesH * s, m, s, pad, shadow, shadowColor, accent, textColor)
    y += m.boxesH * s

    if (m.showBrand) {
      canvas.drawText("OMNI LIFE", width / 2f, y + m.brandH * 0.5f + m.brandSize * s * 0.36f, paintAt(Color.WHITE, m.brandSize * s, "cairo", Paint.Align.CENTER, shadow, shadowColor))
    }
  }

  /** The five prayers as ordered boxes: name above time, the next one outlined in gold. */
  private fun drawPrayerBoxes(
    canvas: Canvas,
    config: PrayerWidgetConfig,
    width: Float,
    top: Float,
    boxHeight: Float,
    m: Metrics,
    s: Float,
    pad: Float,
    shadow: Boolean,
    shadowColor: Int,
    accent: Int,
    textColor: Int,
  ) {
    val cells = config.cells
    if (cells.isEmpty()) return
    val nameColor = config.el("prayers", hex(textColor), m.boxNameSize, "cairo").color
    val timeColor = config.el("times", hex(textColor), m.boxTimeSize, "cairo").color
    val gap = 4f * s
    val inner = width - pad * 2f
    val boxWidth = (inner - gap * (cells.size - 1)) / cells.size
    val bottom = top + boxHeight
    val radius = 9f * s
    cells.forEachIndexed { index, cell ->
      val right = width - pad - index * (boxWidth + gap)
      val left = right - boxWidth
      val rect = RectF(left, top, right, bottom)
      canvas.drawRoundRect(rect, radius, radius, Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = if (cell.next) Color.argb(52, 242, 193, 78) else Color.argb(26, 255, 255, 255)
      })
      canvas.drawRoundRect(rect, radius, radius, Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = max(1f, 1.1f * s)
        color = if (cell.next) accent else Color.argb(72, 255, 255, 255)
      })
      val center = (left + right) / 2f
      val namePaint = paintAt(if (cell.next) accent else nameColor, m.boxNameSize * s, "cairo", Paint.Align.CENTER, shadow, shadowColor)
      val timePaint = paintAt(if (cell.next) accent else timeColor, m.boxTimeSize * s, "cairo", Paint.Align.CENTER, shadow, shadowColor)
      val nameLine = m.boxNameSize * s * 1.15f
      val timeLine = m.boxTimeSize * s * 1.25f
      val start = top + (boxHeight - (nameLine + timeLine)) / 2f
      canvas.drawText(cell.name, center, start + m.boxNameSize * s, namePaint)
      canvas.drawText(cell.time, center, start + nameLine + m.boxTimeSize * s, timePaint)
    }
  }
}
