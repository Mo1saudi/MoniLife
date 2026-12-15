package expo.modules.prayerwidget

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock

/**
 * Keeps the countdown honest. A one-minute window alarm re-arms itself while a widget exists, and
 * stops as soon as the last widget is removed, so nothing ticks in the background for no reason.
 */
class OmniPrayerTickReceiver : BroadcastReceiver() {

  companion object {
    private const val REQUEST_CODE = 4402
    private const val INTERVAL_MS = 60_000L
    private const val WINDOW_MS = 20_000L

    fun ensureScheduled(context: Context) {
      if (!OmniPrayerWidgetProvider.hasWidgets(context)) return
      val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      manager.setWindow(
        AlarmManager.ELAPSED_REALTIME,
        SystemClock.elapsedRealtime() + INTERVAL_MS,
        WINDOW_MS,
        pendingIntent(context),
      )
    }

    fun cancel(context: Context) {
      val manager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      manager.cancel(pendingIntent(context))
    }

    private fun pendingIntent(context: Context): PendingIntent {
      val intent = Intent(context, OmniPrayerTickReceiver::class.java).setAction(OmniPrayerWidgetProvider.ACTION_TICK)
      return PendingIntent.getBroadcast(
        context,
        REQUEST_CODE,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    Thread {
      try {
        val config = PrayerWidgetConfig.fromJson(OmniPrayerWidgetProvider.storedJson(context))
        val latitude = config.placeLatitude
        val longitude = config.placeLongitude
        val wantsWeather = config.layoutTopLine == "weather+hijri+city" && config.option("showWeather", true)
        if (wantsWeather && latitude != null && longitude != null && OmniWeather.shouldFetch(context)) {
          OmniWeather.refresh(context, latitude, longitude, config.weatherUnit)
        }
      } catch (_: Exception) {
        /* the clock keeps ticking even if the weather call fails */
      } finally {
        OmniPrayerWidgetProvider.refresh(context)
        ensureScheduled(context)
        pending.finish()
      }
    }.start()
  }
}
