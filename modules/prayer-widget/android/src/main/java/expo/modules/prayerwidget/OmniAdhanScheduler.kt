package expo.modules.prayerwidget

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Schedules the adhan as exact alarms, one per prayer. A plain notification sound is two seconds; this
 * starts the adhan itself through a foreground service, and it still fires while the phone sleeps.
 * The scheduled list is kept on disk so a reboot or a time-zone change can rebuild it.
 */
object OmniAdhanScheduler {
  const val PREFS = "omni_adhan"
  private const val KEY_PLAN = "plan"
  private const val KEY_SOUND = "sound"
  private const val KEY_VARIANT = "variant"
  private const val KEY_SCHEDULED_AT = "scheduledAt"
  private const val KEY_LAST_FIRED = "lastFired"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun exactAlarmAllowed(context: Context): Boolean {
    val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
    return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()
  }

  /** Replaces the whole plan: [{key, at}], where at is epoch millis of the prayer. */
  fun schedule(context: Context, planJson: String, soundId: String, variant: String): Boolean {
    cancelAll(context)
    val plan = try { JSONArray(planJson) } catch (_: Exception) { JSONArray() }
    val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
    val now = System.currentTimeMillis()
    var scheduled = 0
    for (index in 0 until plan.length()) {
      val entry = plan.optJSONObject(index) ?: continue
      val at = entry.optLong("at")
      val key = entry.optString("key")
      if (at <= now || key.isBlank()) continue
      val intent = Intent(context, OmniAdhanReceiver::class.java).apply {
        action = OmniAdhanReceiver.ACTION_FIRE
        putExtra("prayer", key)
        putExtra("sound", soundId)
        putExtra("variant", variant)
        data = android.net.Uri.parse("omni-adhan://$key/$at")
      }
      val pending = PendingIntent.getBroadcast(context, (key + at).hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
        else manager.setExact(AlarmManager.RTC_WAKEUP, at, pending)
        scheduled += 1
      } catch (_: SecurityException) {
        // Exact alarms were revoked: fall back to an inexact alarm so the adhan still lands close.
        manager.set(AlarmManager.RTC_WAKEUP, at, pending)
        scheduled += 1
      }
    }
    prefs(context).edit()
      .putString(KEY_PLAN, planJson)
      .putString(KEY_SOUND, soundId)
      .putString(KEY_VARIANT, variant)
      .putString(KEY_SCHEDULED_AT, SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).format(Date()))
      .putInt("scheduledCount", scheduled)
      .apply()
    return scheduled > 0
  }

  fun cancelAll(context: Context) {
    val plan = storedPlan(context)
    val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    for (index in 0 until plan.length()) {
      val entry = plan.optJSONObject(index) ?: continue
      val at = entry.optLong("at")
      val key = entry.optString("key")
      val intent = Intent(context, OmniAdhanReceiver::class.java).apply {
        action = OmniAdhanReceiver.ACTION_FIRE
        data = android.net.Uri.parse("omni-adhan://$key/$at")
      }
      val pending = PendingIntent.getBroadcast(context, (key + at).hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      manager.cancel(pending)
      pending.cancel()
    }
  }

  fun storedPlan(context: Context): JSONArray = try {
    JSONArray(prefs(context).getString(KEY_PLAN, "[]"))
  } catch (_: Exception) {
    JSONArray()
  }

  fun storedSound(context: Context): String = prefs(context).getString(KEY_SOUND, "makkah") ?: "makkah"
  fun storedVariant(context: Context): String = prefs(context).getString(KEY_VARIANT, "full") ?: "full"

  /** Re-arms the stored plan after a reboot, a time change or a time-zone change. */
  fun reschedule(context: Context) {
    val plan = storedPlan(context)
    if (plan.length() == 0) return
    schedule(context, plan.toString(), storedSound(context), storedVariant(context))
  }

  fun status(context: Context): Map<String, Any?> {
    val plan = storedPlan(context)
    var pending = 0
    val now = System.currentTimeMillis()
    for (index in 0 until plan.length()) {
      val at = plan.optJSONObject(index)?.optLong("at") ?: 0
      if (at > now) pending += 1
    }
    return mapOf(
      "scheduled" to pending,
      "lastScheduledAt" to (prefs(context).getString(KEY_SCHEDULED_AT, null) ?: ""),
      "lastFiredAt" to prefs(context).getLong(KEY_LAST_FIRED, 0L),
      "exactAlarmAllowed" to exactAlarmAllowed(context),
      "sound" to storedSound(context),
      "variant" to storedVariant(context),
    )
  }

  fun markFired(context: Context) {
    prefs(context).edit().putLong(KEY_LAST_FIRED, System.currentTimeMillis()).apply()
  }
}
