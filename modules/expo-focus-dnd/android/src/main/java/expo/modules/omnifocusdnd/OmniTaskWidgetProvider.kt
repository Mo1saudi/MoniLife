package expo.modules.omnifocusdnd

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/**
 * Home-screen task widget. It only ever renders the three short open-task titles the app already
 * sanitized and stored locally, so no private data leaves the device.
 */
class OmniTaskWidgetProvider : AppWidgetProvider() {

  companion object {
    const val PREFS = "omni_task_widget"
    const val KEY_TASKS = "tasks_json"
    const val KEY_PENDING_ACTION = "pending_action"
    const val ACTION_ADD_TASK = "omni.widget.ADD_TASK"
    const val ACTION_OPEN_TASKS = "omni.widget.OPEN_TASKS"

    fun store(context: Context, tasksJson: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit()
        .putString(KEY_TASKS, tasksJson)
        .apply()
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val component = ComponentName(context, OmniTaskWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      if (ids == null || ids.isEmpty()) return
      for (id in ids) {
        manager.updateAppWidget(id, buildViews(context, id, manager))
      }
    }

    fun consumeAction(context: Context): String? {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val action = prefs.getString(KEY_PENDING_ACTION, null)
      if (action != null) prefs.edit().remove(KEY_PENDING_ACTION).apply()
      return action
    }

    /** Small widgets get the compact layout; taller ones show up to five open tasks. */
    private fun buildViews(context: Context, widgetId: Int, manager: AppWidgetManager?): RemoteViews {
      val options = manager?.getAppWidgetOptions(widgetId)
      val minHeightDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) ?: 0
      val compact = minHeightDp in 1..140
      val views = RemoteViews(context.packageName, if (compact) R.layout.omni_task_widget_compact else R.layout.omni_task_widget)
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_TASKS, null)
      val titles = ArrayList<String>()
      var total = 0
      if (!raw.isNullOrBlank()) {
        try {
          val trimmedRaw = raw.trim()
          if (trimmedRaw.startsWith("{")) {
            val payload = JSONObject(trimmedRaw)
            val array = payload.optJSONArray("tasks") ?: JSONArray()
            total = payload.optInt("total", array.length())
            for (index in 0 until minOf(array.length(), 5)) {
              val title = array.optJSONObject(index)?.optString("title", "") ?: ""
              if (title.isNotBlank()) titles.add(title)
            }
          } else {
            val array = JSONArray(trimmedRaw)
            total = array.length()
            for (index in 0 until minOf(array.length(), 5)) {
              val title = array.optJSONObject(index)?.optString("title", "") ?: ""
              if (title.isNotBlank()) titles.add(title)
            }
          }
        } catch (_: Exception) {
          // A malformed snapshot must never crash the launcher.
        }
      }
      if (compact) {
        views.setTextViewText(R.id.omni_widget_count, total.toString())
        views.setTextViewText(R.id.omni_widget_next, titles.firstOrNull()?.let { "•  $it" } ?: "لا توجد مهام مفتوحة")
        views.setOnClickPendingIntent(R.id.omni_widget_root, pending(context, ACTION_OPEN_TASKS, 1))
        return views
      }
      val slots = intArrayOf(R.id.omni_widget_task_1, R.id.omni_widget_task_2, R.id.omni_widget_task_3, R.id.omni_widget_task_4, R.id.omni_widget_task_5)
      val visibleSlots = if (minHeightDp >= 220) 5 else 3
      val overflow = (total - titles.size).coerceAtLeast(0)
      val shownCount = if (overflow > 0) minOf(titles.size, visibleSlots - 1) else minOf(titles.size, visibleSlots)
      for ((index, slot) in slots.withIndex()) {
        val title = if (index < shownCount) titles.getOrNull(index) else null
        views.setTextViewText(slot, if (title.isNullOrBlank()) { if (index == 0) "لا توجد مهام مفتوحة" else "" } else "•  $title")
      }
      if (overflow > 0) {
        val remaining = total - shownCount
        views.setTextViewText(slots[shownCount.coerceAtMost(visibleSlots - 1)], "و $remaining ${if (remaining == 1) "مهمة أخرى" else "مهام أخرى"} · افتح للتحديث")
      }
      views.setOnClickPendingIntent(R.id.omni_widget_root, pending(context, ACTION_OPEN_TASKS, 1))
      views.setOnClickPendingIntent(R.id.omni_widget_add, pending(context, ACTION_ADD_TASK, 2))
      return views
    }

    private fun pending(context: Context, action: String, requestCode: Int): PendingIntent {
      val intent = Intent(context, OmniTaskWidgetProvider::class.java).setAction(action)
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      return PendingIntent.getBroadcast(context, requestCode, intent, flags)
    }
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) {
      appWidgetManager.updateAppWidget(id, buildViews(context, id, appWidgetManager))
    }
  }

  override fun onAppWidgetOptionsChanged(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int, newOptions: android.os.Bundle) {
    appWidgetManager.updateAppWidget(appWidgetId, buildViews(context, appWidgetId, appWidgetManager))
  }

  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action
    if (action == ACTION_ADD_TASK || action == ACTION_OPEN_TASKS) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit()
        .putString(KEY_PENDING_ACTION, action)
        .apply()
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      if (launch != null) {
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        context.startActivity(launch)
      }
      return
    }
    super.onReceive(context, intent)
  }
}
