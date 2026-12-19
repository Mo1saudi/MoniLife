package expo.modules.prayerwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/**
 * ودجت العادات: عادات النهاردة وحالتها، والضغط على العادة بيسجّلها من غير ما التطبيق يتفتح.
 * كل حاجة محلية على الجهاز. الودجت ده مستقل تمامًا عن ودجت الصلاة والمهام والمية.
 */
class OmniHabitWidgetProvider : AppWidgetProvider() {

  companion object {
    const val ACTION_TOGGLE = "omni.habit.TOGGLE"
    const val ACTION_REFRESH = "omni.habit.REFRESH"
    const val EXTRA_ID = "habitId"
    const val PREFS = "omni_habit_widget"
    const val KEY_ITEMS = "items"
    const val KEY_PENDING = "pending"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private val rowIds = intArrayOf(R.id.omni_habit_row_1, R.id.omni_habit_row_2, R.id.omni_habit_row_3, R.id.omni_habit_row_4)
    private val checkIds = intArrayOf(R.id.omni_habit_check_1, R.id.omni_habit_check_2, R.id.omni_habit_check_3, R.id.omni_habit_check_4)
    private val titleIds = intArrayOf(R.id.omni_habit_title_1, R.id.omni_habit_title_2, R.id.omni_habit_title_3, R.id.omni_habit_title_4)

    fun hasWidgets(context: Context): Boolean {
      val manager = AppWidgetManager.getInstance(context) ?: return false
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniHabitWidgetProvider::class.java))
      return ids != null && ids.isNotEmpty()
    }

    /** التطبيق بيبعت عادات النهاردة كـ JSON: [{id,title,done}] */
    fun store(context: Context, json: String) {
      prefs(context).edit().putString(KEY_ITEMS, json).apply()
    }

    /** الضغطات اللي حصلت من الودجت ولسه التطبيق ما قرأهاش. */
    fun takePending(context: Context): String {
      val pending = prefs(context).getString(KEY_PENDING, "[]") ?: "[]"
      prefs(context).edit().putString(KEY_PENDING, "[]").apply()
      return pending
    }

    private fun appendPending(context: Context, habitId: String) {
      val current = try { JSONArray(prefs(context).getString(KEY_PENDING, "[]")) } catch (_: Exception) { JSONArray() }
      current.put(habitId)
      prefs(context).edit().putString(KEY_PENDING, current.toString()).apply()
    }

    private fun items(context: Context): JSONArray = try {
      JSONArray(prefs(context).getString(KEY_ITEMS, "[]"))
    } catch (_: Exception) { JSONArray() }

    private fun toggle(context: Context, habitId: String) {
      val array = items(context)
      for (index in 0 until array.length()) {
        val item = array.optJSONObject(index) ?: continue
        if (item.optString("id") == habitId) {
          item.put("done", !item.optBoolean("done"))
        }
      }
      prefs(context).edit().putString(KEY_ITEMS, array.toString()).apply()
      appendPending(context, habitId)
      refresh(context)
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniHabitWidgetProvider::class.java))
      if (ids == null || ids.isEmpty()) return
      val array = items(context)
      var done = 0
      for (index in 0 until array.length()) if (array.optJSONObject(index)?.optBoolean("done") == true) done += 1

      for (widgetId in ids) {
        val views = RemoteViews(context.packageName, R.layout.omni_habit_widget)
        views.setTextViewText(R.id.omni_habit_progress, "$done / ${array.length()}")
        views.setTextViewText(R.id.omni_habit_hint, if (array.length() == 0) "افتح التطبيق وأضف عادة" else if (done == array.length()) "خلصت عادات النهاردة" else "اضغط على العادة تعلّمها")
        for (slot in 0 until rowIds.size) {
          val item = if (slot < array.length()) array.optJSONObject(slot) else null
          if (item == null) {
            views.setViewVisibility(rowIds[slot], View.GONE)
            continue
          }
          views.setViewVisibility(rowIds[slot], View.VISIBLE)
          val isDone = item.optBoolean("done")
          views.setTextViewText(checkIds[slot], if (isDone) "✓" else "○")
          views.setTextViewText(titleIds[slot], item.optString("title"))
          views.setOnClickPendingIntent(rowIds[slot], toggleIntent(context, item.optString("id"), 5100 + slot))
        }
        views.setOnClickPendingIntent(R.id.omni_habit_title, openIntent(context))
        manager.updateAppWidget(widgetId, views)
      }
    }

    private fun openIntent(context: Context): PendingIntent {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
      launch.putExtra("omni-route", "habits")
      launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      return PendingIntent.getActivity(context, 5101, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun toggleIntent(context: Context, habitId: String, requestCode: Int): PendingIntent {
      val intent = Intent(context, OmniHabitWidgetProvider::class.java).apply {
        action = ACTION_TOGGLE
        putExtra(EXTRA_ID, habitId)
      }
      return PendingIntent.getBroadcast(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    refresh(context)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_TOGGLE) {
      val id = intent.getStringExtra(EXTRA_ID)
      if (!id.isNullOrEmpty()) toggle(context, id)
      return
    }
    refresh(context)
  }
}
