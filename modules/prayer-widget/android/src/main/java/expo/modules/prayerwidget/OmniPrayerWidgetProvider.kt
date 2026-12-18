package expo.modules.prayerwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.util.TypedValue
import android.widget.RemoteViews

/**
 * Home-screen prayer widget. The app pushes a JSON snapshot (times, next prayer, styling); this
 * provider renders it to a bitmap and paints it into the widget.
 */
class OmniPrayerWidgetProvider : AppWidgetProvider() {

  companion object {
    const val ACTION_TICK = "omni.prayer.TICK"
    const val ACTION_OPEN = "omni.prayer.OPEN"

    fun store(context: Context, json: String) {
      context.getSharedPreferences(PrayerWidgetConfig.PREFS, Context.MODE_PRIVATE)
        .edit()
        .putString(PrayerWidgetConfig.KEY_CONFIG, json)
        .apply()
    }

    fun storedJson(context: Context): String? =
      context.getSharedPreferences(PrayerWidgetConfig.PREFS, Context.MODE_PRIVATE)
        .getString(PrayerWidgetConfig.KEY_CONFIG, null)

    fun hasWidgets(context: Context): Boolean {
      val manager = AppWidgetManager.getInstance(context) ?: return false
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniPrayerWidgetProvider::class.java))
      return ids != null && ids.isNotEmpty()
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniPrayerWidgetProvider::class.java))
      if (ids == null || ids.isEmpty()) return
      val stored = PrayerWidgetConfig.fromJson(storedJson(context))
      // درجة الحرارة على سطر المدينة: قراءة الويدجت الطازة، وإلا اللي التطبيق بعته، وإلا «—».
      // Mohamed's rule (Dec 18, 2026): no network means a dash, never an old or invented number.
      val wantsWeather = stored.layoutTopLine == "weather+hijri+city" && stored.option("showWeather", true)
      val weather = if (wantsWeather) OmniWeather.display(context, stored.contentWeather) else ""
      val config = stored.copy(contentWeather = weather)
      val renderer = PrayerWidgetRenderer(context)
      val density = context.resources.displayMetrics.density
      for (id in ids) {
        val options = manager.getAppWidgetOptions(id)
        val widthDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) ?: 250
        val heightDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120) ?: 120
        val widthPx = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, widthDp.toFloat().coerceIn(110f, 520f), context.resources.displayMetrics).toInt()
        val heightPx = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, heightDp.toFloat().coerceIn(90f, 520f), context.resources.displayMetrics).toInt()
        // العدّاد المتحرك: Chronometer من عناصر النظام، بيعدّ بنفسه جوه اللانشر والتطبيق ممكن يبقى مقفول.
        // (عنصر من كود التطبيق ممنوع داخل ويدجت — ده اللي كسر الويدجت في 1.0.112.)
        val wantsTicking = config.option("showSeconds", false)
        renderer.drawLiveCountdown = wantsTicking
        val views = RemoteViews(context.packageName, R.layout.omni_prayer_widget)
        val bitmap = renderer.render(config, maxOf(widthPx, (60 * density).toInt()), maxOf(heightPx, (50 * density).toInt()))
        views.setImageViewBitmap(R.id.omni_prayer_image, bitmap)
        views.setOnClickPendingIntent(R.id.omni_prayer_root, openIntent(context))
        val box = renderer.lastCountdownBox
        val endAt = config.schedule.firstOrNull { it.at > System.currentTimeMillis() }?.at ?: 0L
        if (wantsTicking && box != null && endAt > 0L) {
          // الأساس وقت مطلق على ساعة elapsedRealtime، فالعدّاد بيفضل صح لو الويدجت اتحدّث أو الجهاز اتعمله reboot.
          val base = SystemClock.elapsedRealtime() + (endAt - System.currentTimeMillis()).coerceAtLeast(0L)
          views.setViewVisibility(R.id.omni_prayer_countdown, android.view.View.VISIBLE)
          views.setChronometer(R.id.omni_prayer_countdown, base, "%s", true)
          views.setChronometerCountDown(R.id.omni_prayer_countdown, true)
          views.setTextColor(R.id.omni_prayer_countdown, box.color)
          views.setTextViewTextSize(R.id.omni_prayer_countdown, android.util.TypedValue.COMPLEX_UNIT_PX, box.sizePx)
          views.setViewPadding(R.id.omni_prayer_countdown, box.x.toInt(), 0, 0, (heightPx - box.baseline).toInt().coerceAtLeast(0))
        } else {
          views.setViewVisibility(R.id.omni_prayer_countdown, android.view.View.GONE)
        }
        manager.updateAppWidget(id, views)
      }
    }

    private fun openIntent(context: Context): PendingIntent {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
      launch.putExtra("omni-route", "prayer")
      launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      return PendingIntent.getActivity(
        context,
        4401,
        launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    refresh(context)
    OmniPrayerTickReceiver.ensureScheduled(context)
  }

  override fun onAppWidgetOptionsChanged(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int, newOptions: android.os.Bundle) {
    refresh(context)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_TICK) refresh(context)
  }

  override fun onEnabled(context: Context) {
    OmniPrayerTickReceiver.ensureScheduled(context)
  }

  override fun onDisabled(context: Context) {
    OmniPrayerTickReceiver.cancel(context)
  }
}
