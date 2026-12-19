package expo.modules.prayerwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/**
 * ودجت المية: بيعرض اللي شربته النهاردة من هدفك، والضغط عليه بيزيد كوباية (250 مل) من غير ما
 * التطبيق يتفتح. كل الأرقام محلية على الجهاز — مفيش أي إرسال.
 */
class OmniWaterWidgetProvider : AppWidgetProvider() {

  companion object {
    const val ACTION_ADD_CUP = "omni.water.ADD_CUP"
    const val PREFS = "omni_water_widget"
    const val KEY_ML = "ml"
    const val KEY_GOAL = "goal"
    const val KEY_DAY = "day"
    const val CUP_ML = 250

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** اليوم بيتغير: نبدأ من صفر كل يوم جديد. */
    private fun todayKey(): String = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())

    private fun storedMl(context: Context): Int {
      val p = prefs(context)
      val day = p.getString(KEY_DAY, "")
      return if (day == todayKey()) p.getInt(KEY_ML, 0) else 0
    }

    fun store(context: Context, ml: Int, goalMl: Int) {
      prefs(context).edit()
        .putInt(KEY_ML, ml.coerceAtLeast(0))
        .putInt(KEY_GOAL, if (goalMl > 0) goalMl else 2000)
        .putString(KEY_DAY, todayKey())
        .apply()
    }

    fun hasWidgets(context: Context): Boolean {
      val manager = AppWidgetManager.getInstance(context) ?: return false
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniWaterWidgetProvider::class.java))
      return ids != null && ids.isNotEmpty()
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniWaterWidgetProvider::class.java))
      if (ids == null || ids.isEmpty()) return
      val ml = storedMl(context)
      val goal = prefs(context).getInt(KEY_GOAL, 2000).let { if (it > 0) it else 2000 }
      val cups = ml / CUP_ML
      val goalCups = (goal + CUP_ML - 1) / CUP_ML
      val percent = if (goal > 0) (ml * 100 / goal).coerceIn(0, 100) else 0
      for (id in ids) {
        val views = RemoteViews(context.packageName, R.layout.omni_water_widget)
        views.setTextViewText(R.id.omni_water_value, "$cups / $goalCups")
        views.setTextViewText(R.id.omni_water_hint, if (percent >= 100) "وصلت هدفك النهاردة" else "$percent%")
        views.setProgressBar(R.id.omni_water_progress, 100, percent, false)
        views.setOnClickPendingIntent(R.id.omni_water_root, openIntent(context))
        views.setOnClickPendingIntent(R.id.omni_water_add, addCupIntent(context))
        manager.updateAppWidget(id, views)
      }
    }

    private fun openIntent(context: Context): PendingIntent {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
      launch.putExtra("omni-route", "health")
      launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      return PendingIntent.getActivity(
        context,
        4201,
        launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    private fun addCupIntent(context: Context): PendingIntent {
      val intent = Intent(context, OmniWaterWidgetProvider::class.java).apply { action = ACTION_ADD_CUP }
      return PendingIntent.getBroadcast(
        context,
        4202,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    refresh(context)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_ADD_CUP) {
      val ml = storedMl(context) + CUP_ML
      val goal = prefs(context).getInt(KEY_GOAL, 2000)
      store(context, ml, goal)
      refresh(context)
      return
    }
    refresh(context)
  }
}
