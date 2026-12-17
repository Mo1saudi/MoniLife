package expo.modules.omnifocusdnd

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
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

    private data class Row(val title: String, val done: Boolean)

    private fun buildViews(context: Context, widgetId: Int, manager: AppWidgetManager?): RemoteViews {
      val options = manager?.getAppWidgetOptions(widgetId)
      val height = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) ?: 0
      val width = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
      val compact = width in 1..155
      val views = RemoteViews(context.packageName, if (compact) R.layout.omni_task_widget_compact else R.layout.omni_task_widget)
      val dayNames = listOf("النهاردة", "بكرة", "بعد بكرة")
      val date = Calendar.getInstance()
      val format = SimpleDateFormat("yyyy-MM-dd", Locale.US)
      val days = dayNames.map { name ->
        val key = format.format(date.time)
        date.add(Calendar.DAY_OF_YEAR, 1)
        Triple(key, name, mutableListOf<Row>())
      }
      try {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_TASKS, null)?.trim().orEmpty()
        val array = if (raw.startsWith("{")) JSONObject(raw).optJSONArray("tasks") ?: JSONArray() else JSONArray(raw.ifEmpty { "[]" })
        for (index in 0 until minOf(array.length(), 42)) {
          val item = array.optJSONObject(index) ?: continue
          val title = item.optString("title").trim()
          val day = item.optString("day", days.first().first)
          if (title.isNotBlank()) days.firstOrNull { it.first == day }?.third?.add(Row(title, item.optBoolean("done")))
        }
      } catch (_: Exception) {
        // Old or malformed data should leave a usable empty card.
      }
      val groups = days.filter { it.third.isNotEmpty() }
      val isEmpty = groups.isEmpty()
      views.setViewVisibility(R.id.omni_widget_tasks, if (isEmpty) android.view.View.GONE else android.view.View.VISIBLE)
      views.setViewVisibility(R.id.omni_widget_empty_block, if (isEmpty) android.view.View.VISIBLE else android.view.View.GONE)
      if (!isEmpty) {
        // The lines are bigger now, so a fifth row only appears when the widget is tall enough for it.
        val capacity = minOf(if (!compact && height >= 215) 5 else 3, groups.size * 2)
        val limits = groups.map { 1 }.toMutableList()
        repeat(capacity - groups.size) {
          val next = groups.indices.firstOrNull { limits[it] < minOf(2, groups[it].third.size) }
          if (next != null) limits[next]++
        }
        val lines = groups.flatMapIndexed { group, (_, day, tasks) ->
          tasks.take(limits[group]).mapIndexed { index, row ->
            val check = if (row.done) "☑" else "☐"
            val overflow = if (index == limits[group] - 1 && tasks.size > limits[group]) " +${tasks.size - limits[group]}" else ""
            val prefix = if (index == 0) "$day · " else ""
            "$prefix$check ${row.title}$overflow"
          }
        }
        val slots = intArrayOf(R.id.omni_widget_task_1, R.id.omni_widget_task_2, R.id.omni_widget_task_3, R.id.omni_widget_task_4, R.id.omni_widget_task_5)
        for (index in 0 until (if (compact) 3 else slots.size)) {
          val line = lines.getOrNull(index)
          views.setViewVisibility(slots[index], if (line == null) android.view.View.GONE else android.view.View.VISIBLE)
          if (line != null) views.setTextViewText(slots[index], line)
        }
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
