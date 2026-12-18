package expo.modules.prayerwidget

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.os.SystemClock
import android.util.AttributeSet
import android.view.View
import java.util.Locale
import android.widget.RemoteViews.RemoteView

/**
 * عدّاد الويدجت اللي بيعدّ بنفسه كل ثانية.
 *
 * محمد طلب العدّاد يظهر بالساعات:الدقايق:الثواني وينقص لحظة بلحظة، من غير ما التطبيق يبعت تحديث
 * للويدجت كل ثانية. عشان كده العدّاد هنا View أصلي بيرسم بنفسه ويجدول نفسه كل ثانية، فالشغل كله
 * جوه عملية اللانشر: التطبيق ممكن يكون مقفول والعدّاد لسه بيعّد، ومفيش أي استهلاك من جافاسكريبت.
 *
 * الرسم نفسه بيحصل في الـbitmap (عشان كل عنصر ليه خطه ولونه)، فالـview ده بيرسم نص العدّاد بس،
 * في نفس المكان ونفس الخط واللون اللي الرسمة حجزتهم له.
 */
@RemoteView
class OmniCountdownView @JvmOverloads constructor(
  context: Context,
  attrs: AttributeSet? = null,
) : View(context, attrs) {

  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    isSubpixelText = true
    textAlign = Paint.Align.LEFT
  }
  private var base = 0L
  private var x = 0f
  private var baseline = 0f
  private var fontPath = "fonts/cairo_regular.ttf"

  private val ticker = object : Runnable {
    override fun run() {
      invalidate()
      if (base > 0L) postDelayed(this, DELAY_MS)
    }
  }

  /** لحظة النهاية على ساعة elapsedRealtime، عشان العدّاد ميتأثرش بتغيير ساعة الجهاز. */
  fun setCountdownBase(value: Long) {
    base = value
    removeCallbacks(ticker)
    if (value > 0L) {
      post(ticker)
    }
    invalidate()
  }

  fun setCountdownX(value: Float) { x = value; invalidate() }

  fun setCountdownBaseline(value: Float) { baseline = value; invalidate() }

  fun setCountdownSize(value: Float) { paint.textSize = value; invalidate() }

  fun setCountdownColor(value: Int) { paint.color = value; invalidate() }

  fun setCountdownFont(value: String) {
    fontPath = value
    paint.typeface = typefaceFor(value)
    invalidate()
  }

  fun setCountdownBold(value: Boolean) {
    paint.typeface = typefaceFor(fontPath, value)
    invalidate()
  }

  private fun typefaceFor(path: String, bold: Boolean = false): Typeface {
    val key = "$path:$bold"
    cache[key]?.let { return it }
    val resolved = try {
      Typeface.createFromAsset(context.assets, path)
    } catch (_: Exception) {
      if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }
    cache[key] = resolved
    return resolved
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (base <= 0L) return
    val remainingMs = base - SystemClock.elapsedRealtime()
    val seconds = if (remainingMs <= 0L) 0L else remainingMs / 1000L
    val hours = seconds / 3600L
    val minutes = (seconds % 3600L) / 60L
    val secs = seconds % 60L
    val text = String.format(Locale.US, "%02d:%02d:%02d", hours, minutes, secs)
    canvas.drawText(text, x, baseline, paint)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (base > 0L) {
      removeCallbacks(ticker)
      post(ticker)
    }
  }

  override fun onDetachedFromWindow() {
    removeCallbacks(ticker)
    super.onDetachedFromWindow()
  }

  private companion object {
    const val DELAY_MS = 1000L
    val cache = HashMap<String, Typeface>()
  }
}
