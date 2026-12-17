package expo.modules.omnifocusdnd

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Posts one Android notification for a bank message: every payment gets one, and a payment at or
 * above the user's own threshold is titled as the big one. It runs inside the SMS receiver and the
 * notification listener, so it works while the app is closed. Nothing leaves the device, and the
 * same movement never notifies twice.
 */
object OmniBigSpendNotifier {
  private const val PREFS = "omni_sms_alerts"
  private const val KEY_THRESHOLD = "threshold"
  private const val KEY_EVERY = "notify_every"
  private const val KEY_RECENT = "recent"
  private const val CHANNEL = "omni_big_spend"
  private const val DEFAULT_THRESHOLD = 2000.0
  private const val MAX_RECENT = 20

  private val AMOUNT = Regex("""(?i)(\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:egp|e£|le\b|جنيه|ج\.?\s*م\.?)""")
  private val EXPENSE = Regex("""(?i)(خصم|مشتريات|شراء|سحب|مدفوع|دفع|purchase|debit|withdrawal|paid|payment)""")
  private val MERCHANT = Regex("""(?i)(?:لدى|at)\s*[:\-]?\s*([^\n\.،؛]{2,40})""")
  private val TAIL = Regex("""(?:بـ|ب|ending|ends)\s*(\d{4})\b""")

  fun getThreshold(context: Context): Double =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getFloat(KEY_THRESHOLD, DEFAULT_THRESHOLD.toFloat()).toDouble()

  fun setThreshold(context: Context, value: Double) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putFloat(KEY_THRESHOLD, value.toFloat()).apply()
  }

  /** Every transaction notifies by default; turning this off leaves only the big-spend alert. */
  fun getNotifyEvery(context: Context): Boolean =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_EVERY, true)

  fun setNotifyEvery(context: Context, value: Boolean) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_EVERY, value).apply()
  }

  fun maybeNotify(context: Context, body: String) {
    if (!EXPENSE.containsMatchIn(body)) return
    val amount = AMOUNT.find(body)?.groupValues?.get(1)?.replace(",", "")?.replace(" ", "")?.toDoubleOrNull() ?: return
    val big = amount >= getThreshold(context)
    if (!big && !getNotifyEvery(context)) return
    val merchant = MERCHANT.find(body)?.groupValues?.get(1)?.trim()?.take(40).orEmpty()
    val last4 = TAIL.find(body)?.groupValues?.get(1).orEmpty()
    val day = SimpleDateFormat("yyyyMMdd", Locale.US).format(Date())
    val key = "$amount|$last4|$merchant|$day"

    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val recent = try { JSONArray(prefs.getString(KEY_RECENT, "[]")) } catch (_: Exception) { JSONArray() }
    for (index in 0 until recent.length()) if (recent.optString(index) == key) return
    val kept = JSONArray()
    kept.put(key)
    for (index in maxOf(0, recent.length() - MAX_RECENT + 1) until recent.length()) kept.put(recent.optString(index))
    prefs.edit().putString(KEY_RECENT, kept.toString()).apply()

    if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "تنبيهات المعاملات", NotificationManager.IMPORTANCE_HIGH))
    }
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val pending = launch?.let { PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    val title = if (big) "مصروف كبير: ${formatAmount(amount)} ج.م" else "معاملة جديدة: ${formatAmount(amount)} ج.م"
    val parts = mutableListOf<String>()
    if (merchant.isNotBlank()) parts.add(merchant)
    if (last4.isNotBlank()) parts.add("•• $last4")
    val text = if (parts.isEmpty()) "عملية بنكية" else parts.joinToString(" · ")
    val icon = context.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_dialog_info
    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(icon)
      .setContentTitle(title)
      .setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(text))
      .setPriority(if (big) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
      .setAutoCancel(true)
    if (pending != null) builder.setContentIntent(pending)
    manager.notify(key.hashCode(), builder.build())
  }

  private fun formatAmount(value: Double): String {
    val rounded = Math.round(value * 100) / 100.0
    return if (rounded % 1.0 == 0.0) rounded.toLong().toString() else String.format(Locale.US, "%.2f", rounded)
  }
}
