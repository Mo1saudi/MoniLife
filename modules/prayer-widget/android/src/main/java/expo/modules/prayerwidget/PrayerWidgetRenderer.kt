package expo.modules.prayerwidget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import java.util.Calendar
import java.util.Locale
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Draws the whole widget onto one bitmap so every element can carry its own font, size and colour.
 * RemoteViews can only style a TextView with the system faces, so the drawing happens here and the
 * finished bitmap is handed to the ImageView in the widget layout.
 */
class PrayerWidgetRenderer(private val context: Context) {

  /**
   * مكان العدّاد اللي الرسمة حجزته: الـview الأصلي بيرسم النص المتغيّر فوق نفس المكان ده بالظبط،
   * فالعدّاد بيتحرك كل ثانية والرسمة الثابتة متتغيّرش.
   */
  data class CountdownBox(
    val x: Float,
    val baseline: Float,
    val sizePx: Float,
    val color: Int,
    val font: String,
    val bold: Boolean,
    val endAt: Long,
  )

  var lastCountdownBox: CountdownBox? = null
    private set

  /** true = الرقم بيتساب لـChronometer (عدّاد النظام المتحرك)، false = الرقم بيتحط في الصورة. */
  var drawLiveCountdown = false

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

  /**
   * The remaining time in words. Minutes are never rounded: the clock and this line are both read
   * from the same instant, so they have to agree exactly.
   * Arabic number agreement: 1 دقيقة, 2 دقيقتين, 3-10 دقايق, 11 and up دقيقة.
   */
  private fun durationWords(minutes: Long): String {
    val m = minutes.coerceAtLeast(0L)
    return when {
      m < 1L -> "دلوقتي"
      m == 1L -> "دقيقة"
      m == 2L -> "دقيقتين"
      m <= 10L -> "$m دقايق"
      m < 60L -> "$m دقيقة"
      m < 90L -> "ساعة"
      m < 120L -> "ساعة ونص"
      m < 150L -> "ساعتين"
      m < 180L -> "ساعتين ونص"
      else -> "${Math.round(m / 60.0)} ساعات"
    }
  }

  private fun liveConfig(config: PrayerWidgetConfig, now: Long): PrayerWidgetConfig {
    val use24 = config.option("use24Hour", false)
    val clockNow = Calendar.getInstance().apply { timeInMillis = now }
    val h24 = clockNow.get(Calendar.HOUR_OF_DAY)
    val liveClock = if (use24) {
      String.format(Locale.US, "%d:%02d", h24, clockNow.get(Calendar.MINUTE))
    } else {
      String.format(Locale.US, "%d:%02d %s", if (h24 % 12 == 0) 12 else h24 % 12, clockNow.get(Calendar.MINUTE), if (h24 < 12) "ص" else "م")
    }
    val today = dayName(clockNow)
    if (config.schedule.isEmpty()) return config.copy(contentNow = liveClock, contentDayName = today)
    val next = config.schedule.firstOrNull { it.at > now }
      ?: return config.copy(contentNow = liveClock, contentDayName = today)
    val remaining = next.at - now
    // One instant, one number. The clock is cut to the minute and the prayer time is exact, so the
    // remaining minutes round up: that is the same difference the two times on screen show, and it
    // never claims a prayer is further away than it is.
    val totalMinutes = if (remaining <= 0L) 0L else (remaining + 59_999L) / 60_000L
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
      contentNextTime = clockText(next.at),
      contentDayName = today,
      contentNow = liveClock,
      contentCountdown = countdown,
      contentCountdownLabel = "باقي على صلاة ${next.name} وقت ${clockText(next.at)}",
      contentDurationWords = durationWords(totalMinutes),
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
      drawRoofa(canvas, live, width.toFloat(), height.toFloat(), shadow, shadowColor)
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
    // مفاتيح الإعدادات بتحكم فعليًا في الظهور — من غير كده تبقى أزرار مش بتعمل حاجة.
    val showCity = config.option("showCity", true) && config.layoutTopLine != "hijri"
    val showWeather = config.option("showWeather", true) && config.layoutTopLine == "weather+hijri+city"
    val showHijri = config.option("showHijri", true) && config.layoutDayName != "none" && config.contentHijri.isNotBlank()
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
      // «00:00:00» بدل الرقم الحقيقي: الـview الأصلي بيرسم الرقم اللي بيتحرك فوقه، والقيمة دي
      // بتخلي عرض النص ثابت فالرسمة مش بترقص مع تغيّر الأرقام.
      val countPaint = paint(countStyle, scale, Paint.Align.LEFT, shadow, shadowColor)
      // لما العدّاد المتحرك شغال، المكان بيتساب فاضي وChronometer بيرسم الرقم بنفسه فوقه.
      if (!drawLiveCountdown) canvas.drawText(config.contentCountdown, pad, countBaseline, countPaint)
      lastCountdownBox = CountdownBox(
        x = pad,
        baseline = countBaseline,
        sizePx = countPaint.textSize,
        color = countStyle.color,
        font = when (countStyle.font) {
          "aref" -> if (countStyle.bold) "fonts/aref_ruqaa_bold.ttf" else "fonts/aref_ruqaa.ttf"
          "amiri" -> if (countStyle.bold) "fonts/amiri_bold.ttf" else "fonts/amiri.ttf"
          "reem" -> "fonts/reem_kufi.ttf"
          "scheherazade" -> "fonts/scheherazade.ttf"
          "rakkas" -> "fonts/rakkas.ttf"
          else -> if (countStyle.bold) "fonts/cairo_bold.ttf" else "fonts/cairo_regular.ttf"
        },
        bold = countStyle.bold,
        endAt = config.schedule.firstOrNull { it.at > System.currentTimeMillis() }?.at ?: 0L,
      )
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
    if (showHijri || config.contentGregorian.isNotBlank()) {
      val dateColor = config.el("date", hex(color), 0f, "cairo").color
      val align = if (showCity) Paint.Align.CENTER else Paint.Align.RIGHT
      val gregorian = config.contentGregorian
      val label = when {
        config.contentHijri.isBlank() -> gregorian
        gregorian.isBlank() -> config.contentHijri
        else -> "$gregorian · ${config.contentHijri}"
      }
      canvas.drawText(label, if (showCity) width / 2f else width - pad, baseline, paintAt(dateColor, sizePx, "cairo", align, shadow, shadowColor))
    }
    if (showWeather && config.contentWeather.isNotBlank()) {
      val weatherColor = config.el("weather", hex(color), 0f, "cairo").color
      canvas.drawText(config.contentWeather, pad, baseline, paintAt(weatherColor, sizePx, "cairo", Paint.Align.LEFT, shadow, shadowColor))
    }
  }

  /**
   * The design Mohamed approved: a transparent card, one header line (city + pin on the right,
   * hijri in the middle, temperature + icon on the left), the current time huge in gold with the
   * day name in faint calligraphy behind it, the prayers in one row (two rows of three in a tall
   * widget) with the next one in a gold pill, and the remaining time in words underneath.
   * Every length comes from the widget's own size; the config only supplies colours, fonts,
   * visibility and the content strings.
   */
  private fun drawRoofa(
    canvas: Canvas,
    config: PrayerWidgetConfig,
    width: Float,
    height: Float,
    shadow: Boolean,
    shadowColor: Int,
  ) {
    val s = width / 280f
    val pad = 8f * s
    val dark = config.theme != "light"
    val textColor = config.el("text", if (dark) "#FFFFFF" else "#0B1220", 11f, "cairo").color
    val mutedColor = config.el("label", if (dark) "#9FB0C4" else "#4A5A6E", 9.5f, "cairo").color
    val accent = config.el("next", "#F2C14E", 11f, "cairo").color
    val clockColor = config.el("clock", "#F2C14E", 40f, "cairo").color
    val nameStyle = config.el("name", "#FFFFFF", 40f, "cairo")
    val cityColor = config.el("city", hex(mutedColor), 0f, "cairo").color
    val dateColor = config.el("date", hex(mutedColor), 0f, "cairo").color
    val weatherColor = config.el("weather", hex(mutedColor), 0f, "cairo").color

    val showCity = config.option("showCity", true) && config.contentCity.isNotBlank()
    val showHijri = config.option("showHijri", true) && config.contentHijri.isNotBlank()
    val showWeather = config.option("showWeather", true) && config.contentWeather.isNotBlank()
    val showGregorian = config.option("showGregorian", true) && config.contentGregorian.isNotBlank()
    val showHeader = showCity || showHijri || showWeather || showGregorian
    val showClock = config.option("showClock", true)
    val showDayName = config.option("showDayName", true) && config.contentDayName.isNotBlank()
    val showDuration = config.option("showDuration", true) && config.contentDurationWords.isNotBlank()

    val cells = config.cells
    val inner = width - 2f * pad
    val tall = height / s >= 200f
    // Mohamed's rule (Dec 17, 2026): the short widget keeps all six on ONE line — two rows read
    // badly. Only a tall widget splits them, and there the extra height pays for it.
    val rows = if (tall && cells.size > 3) 2 else 1
    val perRow = if (rows == 2) (cells.size + 1) / 2 else cells.size
    val colGap = 3f * s
    val colW = if (perRow > 0) (inner - colGap * (perRow - 1)) / perRow else inner

    // التاريخ الميلادي بينزل سطر تاني تحت سطر المدينة والهجري، فالرأس بياخد ارتفاعه. الويدجت
    // القصير مالوش مساحة للسطر الزيادة، فالميلادي يقعد جنب الهجري على نفس السطر.
    val inlineDates = !tall && showHijri && showGregorian
    val hdrH = if (showHeader) (if (showGregorian && !inlineDates) 21f else 11f) * s else 0f
    val durH = if (showDuration) 10f * s else 0f
    val rowGap = 5f * s
    val avail = height - 2f * pad
    val gap = 0.028f * avail

    fun metrics(grow: Float): Triple<Float, Float, Float> {
      var n = min(9f * s * grow, colW * 0.40f)
      var t = min(11.5f * s * grow, colW * 0.44f)
      var guard = 0
      while (guard < 24) {
        guard += 1
        var widest = 0f
        val np = paintAt(textColor, n, "cairo", Paint.Align.CENTER, false, 0)
        val tp = paintAt(textColor, t, "cairo", Paint.Align.CENTER, false, 0)
        cells.forEach { cell ->
          widest = max(widest, max(np.measureText(cell.name), tp.measureText(cell.time)))
        }
        if (widest <= colW - 4f * s) break
        n *= 0.96f
        t *= 0.96f
      }
      return Triple(n, t, n * 1.10f + t * 1.50f + 3f * s)
    }

    // What the «باقي على» line really covers: its own ink plus the small gap above it. Reserving
    // more than this leaves a dead strip at the bottom of the widget.
    val durBlock = if (showDuration) durH * 1.25f + gap * 1.3f else 0f
    val fixedGaps = 2f * gap
    var grow = 0.6f
    var best = metrics(grow)
    while (grow <= 2.6f) {
      val m = metrics(grow)
      val left = avail - hdrH - rows * m.third - (rows - 1) * rowGap - durBlock - fixedGaps
      if (left >= 0.38f * avail) {
        best = m
        grow += 0.04f
      } else {
        break
      }
    }
    val ns = best.first
    val ts = best.second
    val rowH = best.third
    val pillH = ts * 1.5f
    // The clock and the day name take everything the rows leave, so the hero fills the widget at
    // every size instead of leaving an empty strip under the countdown.
    val band = (avail - hdrH - rows * rowH - (rows - 1) * rowGap - durBlock - fixedGaps)
      .coerceAtLeast(0.20f * avail)

    // The clock and the day name split the hero band. The calligraphic face carries a small ink box
    // inside a big em, so the name is sized from its measured ink and gets an explicit gap under the
    // digits: it can never crowd the clock, and it never shrinks into an unreadable smudge.
    val clockRef = paintAt(clockColor, 100f, "cairo", Paint.Align.CENTER, false, 0)
    val clockFit = 100f * (inner * 0.86f) / max(1f, clockRef.measureText(config.contentNow))
    val nameRef = paintAt(nameStyle.color, 100f, nameStyle.font, Paint.Align.CENTER, false, 0)
    val nameInk = Rect()
    nameRef.getTextBounds(config.contentDayName, 0, config.contentDayName.length, nameInk)
    val nameInkH = max(1f, nameInk.height().toFloat())
    val nameInkW = max(1f, nameInk.width().toFloat())
    // The day name is a label under the clock, not a second hero: it sits at the size of the city
    // label (11dp) plus a fifth at most, and the clock keeps the rest of the band. The element's
    // size still scales it, but only downward, so the slider can never turn it back into a headline.
    val labelSize = 11f * s
    val dayScale = (nameStyle.size / 40f).coerceIn(0.55f, 1.8f)
    val daySize = min(labelSize * dayScale, inner * 0.90f * 100f / nameInkW)
    val nameGap = if (showDayName) (band * 0.07f).coerceAtLeast(3f * s) else 0f
    // The name needs room under the clock, not a particular widget height: it draws whenever the
    // hero band can hold the name at a readable size and still leave the clock most of the band.
    val dayNeeds = if (showDayName) nameInkH * daySize / 100f else 0f
    val drawDayName = showDayName && daySize >= 5f * s && band >= dayNeeds * 1.6f
    val heroNameH = if (drawDayName) nameInkH * daySize / 100f else 0f
    val heroClockH = band - heroNameH - (if (drawDayName) nameGap else 0f)
    val clockSize = min(heroClockH * 0.88f, clockFit)

    var y = pad
    if (showHeader) {
      val baseline = y + 8.5f * s
      // Mohamed's rule (Dec 18, 2026): the temperature sits on the city line itself — «القاهرة · 21°»
      // — not on the far end of it. In RTL the city stays rightmost and the degree follows it to the
      // left, so the two read as one phrase.
      var citySpan = 0f
      if (showCity || showWeather) {
        val cityPaint = paintAt(cityColor, 11f * s, "cairo", Paint.Align.RIGHT, shadow, shadowColor)
        val tempPaint = paintAt(weatherColor, 11f * s, "cairo", Paint.Align.RIGHT, shadow, shadowColor)
        val city = if (showCity) config.contentCity else ""
        val temp = if (showWeather) config.contentWeather else ""
        val right = width - pad
        var edge = right
        if (city.isNotBlank()) {
          canvas.drawText(city, edge, baseline, cityPaint)
          edge -= cityPaint.measureText(city)
          // الدبوس بيلزق في اسم المدينة، مش في الدرجة اللي جواه.
          drawPin(canvas, edge - 8.5f * s, baseline - 4f * s, 12.5f * s, accent)
          edge -= 15f * s
        }
        // النقطة بتترسم لوحدها بين الاسم والدرجة. كسلسلة واحدة الـbidi بيحطها على الطرف التاني
        // فالسطر كان بيقرا «القاهرة 12° ·» بدل «القاهرة · 12°».
        if (temp.isNotBlank()) {
          if (city.isNotBlank()) {
            val gap = 3.5f * s
            edge -= gap
            canvas.drawText("·", edge, baseline, tempPaint)
            edge -= tempPaint.measureText("·")
            edge -= gap
          }
          canvas.drawText(temp, edge, baseline, tempPaint)
          edge -= tempPaint.measureText(temp)
        }
        citySpan = right - edge
      }
      if (showHijri) {
        val full = if (inlineDates) "${config.contentHijri} · ${config.contentGregorian}" else config.contentHijri
        // الحرارة على اليمين، فالتاريخ يقعد على الشمال بدل النص عشان مايتلاقاش معاها، وبيصغّر
        // لو المساحة ضاقت. لو حتى أصغر حجم مش كافي، الهجري لوحده.
        val align = if (citySpan > 0f) Paint.Align.LEFT else Paint.Align.CENTER
        val x = if (align == Paint.Align.LEFT) pad else width / 2f
        val room = width - 2f * pad - citySpan - 12f * s
        var text = full
        var size = 10.5f * s
        var p = paintAt(dateColor, size, "cairo", align, shadow, shadowColor)
        if (citySpan > 0f) {
          var guard = 0
          while (p.measureText(text) > room && guard < 24) {
            guard += 1
            if (size > 7.5f * s) {
              size *= 0.94f
              p = paintAt(dateColor, size, "cairo", align, shadow, shadowColor)
            } else if (text == full && full != config.contentHijri) {
              text = config.contentHijri
            } else {
              break
            }
          }
        }
        if (citySpan <= 0f || p.measureText(text) <= room) canvas.drawText(text, x, baseline, p)
      }
      if (showGregorian && !inlineDates) {
        // «17 ديسمبر 2026» — بأرقام إنجليزي زي ما محمد طلب، والشهر بالعربي.
        val p = paintAt(dateColor, 10f * s, "cairo", Paint.Align.CENTER, shadow, shadowColor)
        canvas.drawText(config.contentGregorian, width / 2f, baseline + 10.5f * s, p)
      }
      y += hdrH
    }
    y += gap

    val clockMid = y + heroClockH / 2f
    if (showClock) {
      // The digits are the hero; «ص»/«م» sits beside them at about 40% of their height so it reads
      // as a marker rather than a second number.
      val raw = config.contentNow.trim()
      val parts = raw.split(" ")
      val hasMeridiem = parts.size == 2 && (parts[1] == "ص" || parts[1] == "م")
      val digits = if (hasMeridiem) parts[0] else raw
      val meridiem = if (hasMeridiem) parts[1] else ""
      val numPaint = paintAt(clockColor, clockSize, "cairo", Paint.Align.RIGHT, false, 0)
      val merPaint = paintAt(clockColor, clockSize * 0.40f, "cairo", Paint.Align.RIGHT, false, 0)
      val numW = numPaint.measureText(digits)
      val merW = if (meridiem.isNotBlank()) merPaint.measureText(meridiem) else 0f
      val gap = if (meridiem.isNotBlank()) clockSize * 0.08f else 0f
      val numInk = Rect()
      numPaint.getTextBounds(digits, 0, digits.length, numInk)
      val baseline = clockMid - (numInk.top + numInk.bottom) / 2f
      val rightEdge = width / 2f + (numW + gap + merW) / 2f
      canvas.drawText(digits, rightEdge, baseline, numPaint)
      if (meridiem.isNotBlank()) canvas.drawText(meridiem, rightEdge - numW - gap, baseline, merPaint)
    }
    if (drawDayName) {
      val p = paintAt(nameStyle.color, daySize, nameStyle.font, Paint.Align.CENTER, false, 0)
      val ink = Rect()
      p.getTextBounds(config.contentDayName, 0, config.contentDayName.length, ink)
      val nameMid = y + heroClockH + nameGap + heroNameH / 2f
      canvas.drawText(config.contentDayName, width / 2f, nameMid - (ink.top + ink.bottom) / 2f, p)
    }
    y += band + gap

    val namePaint = paintAt(textColor, ns, "cairo", Paint.Align.CENTER, shadow, shadowColor)
    val timePaint = paintAt(textColor, ts, "cairo", Paint.Align.CENTER, shadow, shadowColor)
    val nextNamePaint = paintAt(accent, ns, "cairo", Paint.Align.CENTER, shadow, shadowColor)
    val onPill = paintAt(Color.parseColor("#08182B"), ts, "cairo", Paint.Align.CENTER, false, 0)
    for (r in 0 until rows) {
      val rowTop = y + r * (rowH + rowGap)
      val nameBase = rowTop + ns
      val timeBase = nameBase + ts * 0.74f + pillH * 0.60f
      for (i in 0 until perRow) {
        val cell = cells.getOrNull(r * perRow + i) ?: continue
        val right = width - pad - i * (colW + colGap)
        val cx = right - colW / 2f
        canvas.drawText(cell.name, cx, nameBase, if (cell.next) nextNamePaint else namePaint)
        if (cell.next) {
          val tw = timePaint.measureText(cell.time)
          val pill = RectF(
            cx - tw / 2f - 4.5f * s,
            timeBase - pillH * 0.80f,
            cx + tw / 2f + 4.5f * s,
            timeBase + pillH * 0.20f,
          )
          canvas.drawRoundRect(pill, pillH * 0.5f, pillH * 0.5f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent })
          canvas.drawText(cell.time, cx, timeBase, onPill)
        } else {
          canvas.drawText(cell.time, cx, timeBase, timePaint)
        }
      }
    }
    y += rows * rowH + (rows - 1) * rowGap

    if (showDuration) {
      val label = "باقي على ${config.contentNextName}"
      // العدّاد المتحرك بيقعد في مكان الرقم جنب «باقي على …»؛ بنحجز له عرض ثابت
      // عشان السطر ميلعبش مع تغيّر عدد الأرقام كل ثانية.
      val sample = "88:88:88"
      val value = if (drawLiveCountdown) "" else config.contentDurationWords
      val lp = paintAt(mutedColor, 9.5f * s, "cairo", Paint.Align.RIGHT, shadow, shadowColor)
      val vp = paintAt(accent, 9.5f * s, "cairo", Paint.Align.RIGHT, shadow, shadowColor)
      val lw = lp.measureText(label)
      val vw = vp.measureText(if (drawLiveCountdown) sample else value)
      val space = 4f * s
      val total = lw + vw + space
      val baseline = y + gap * 1.3f + 9.5f * s
      val valueRight = width / 2f + total / 2f - lw - space
      canvas.drawText(label, width / 2f + total / 2f, baseline, lp)
      if (drawLiveCountdown) {
        lastCountdownBox = CountdownBox(
          x = valueRight - vw,
          baseline = baseline,
          sizePx = vp.textSize,
          color = accent,
          font = "fonts/cairo_regular.ttf",
          bold = false,
          endAt = config.schedule.firstOrNull { it.at > System.currentTimeMillis() }?.at ?: 0L,
        )
      } else {
        canvas.drawText(value, valueRight, baseline, vp)
      }
    }
  }

  /** The little map pin beside the city, with a transparent hole in the middle. */
  private fun drawPin(canvas: Canvas, cx: Float, cy: Float, h: Float, color: Int) {
    val r = h * 0.34f
    val top = cy - h * 0.5f + r
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
    canvas.drawCircle(cx, top, r, paint)
    val path = Path().apply {
      moveTo(cx - r * 0.66f, top + r * 0.62f)
      lineTo(cx + r * 0.66f, top + r * 0.62f)
      lineTo(cx, cy + h * 0.5f)
      close()
    }
    canvas.drawPath(path, paint)
    val hole = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      this.color = Color.TRANSPARENT
      xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR)
    }
    canvas.drawCircle(cx, top, r * 0.36f, hole)
  }

  /** Sun behind a cloud, drawn with plain circles so no icon font has to be bundled. */
  private fun drawWeather(canvas: Canvas, cx: Float, cy: Float, h: Float, sunColor: Int) {
    val sunPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = sunColor }
    val sr = h * 0.23f
    val sx = cx + h * 0.16f
    val sy = cy - h * 0.24f
    for (i in 0 until 8) {
      val angle = Math.toRadians(i * 45.0)
      canvas.drawLine(
        sx + cos(angle).toFloat() * sr * 1.30f,
        sy + sin(angle).toFloat() * sr * 1.30f,
        sx + cos(angle).toFloat() * sr * 1.72f,
        sy + sin(angle).toFloat() * sr * 1.72f,
        Paint(Paint.ANTI_ALIAS_FLAG).apply { color = sunColor; strokeWidth = max(1f, h * 0.05f) },
      )
    }
    canvas.drawCircle(sx, sy, sr, sunPaint)
    val cloud = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; alpha = 240 }
    val cr = h * 0.25f
    val cy2 = cy + h * 0.14f
    canvas.drawCircle(cx - h * 0.42f, cy2, cr, cloud)
    canvas.drawCircle(cx - h * 0.10f, cy2 - cr * 0.12f, cr * 1.12f, cloud)
    canvas.drawCircle(cx + h * 0.24f, cy2, cr * 0.88f, cloud)
    canvas.drawRoundRect(RectF(cx - h * 0.42f, cy2 - h * 0.01f, cx + h * 0.25f, cy2 + cr * 0.92f), cr * 0.92f, cr * 0.92f, cloud)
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
