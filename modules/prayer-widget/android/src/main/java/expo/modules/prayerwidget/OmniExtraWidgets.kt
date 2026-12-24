package expo.modules.prayerwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/**
 * الودجات التلاتة التانية على شاشة الأندرويد الرئيسية: المهام، اليوم والتاريخ، والتركيز.
 * نفس أسلوب ودجت العادات: كل حاجة محلية على الجهاز، والتطبيق هو اللي بيبعت البيانات.
 * التركيز بيرسم حلقته على bitmap لأن RemoteViews مش بيرسم أقواس.
 */
class OmniTasksWidgetProvider : AppWidgetProvider() {

  companion object {
    const val ACTION_TOGGLE = "omni.tasks.TOGGLE"
    const val EXTRA_ID = "taskId"
    private const val PREFS = "omni_tasks_widget"
    private const val KEY_ITEMS = "items"
    private const val KEY_PENDING = "pending"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private val rowIds = intArrayOf(R.id.omni_tasks_row_1, R.id.omni_tasks_row_2, R.id.omni_tasks_row_3, R.id.omni_tasks_row_4)
    private val checkIds = intArrayOf(R.id.omni_tasks_check_1, R.id.omni_tasks_check_2, R.id.omni_tasks_check_3, R.id.omni_tasks_check_4)
    private val titleIds = intArrayOf(R.id.omni_tasks_title_1, R.id.omni_tasks_title_2, R.id.omni_tasks_title_3, R.id.omni_tasks_title_4)

    fun hasWidgets(context: Context): Boolean {
      val manager = AppWidgetManager.getInstance(context) ?: return false
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniTasksWidgetProvider::class.java))
      return ids != null && ids.isNotEmpty()
    }

    /** التطبيق بيبعت مهام النهاردة كـ JSON: [{id,title,done}] */
    fun store(context: Context, json: String) {
      prefs(context).edit().putString(KEY_ITEMS, json).apply()
    }

    fun takePending(context: Context): String {
      val pending = prefs(context).getString(KEY_PENDING, "[]") ?: "[]"
      prefs(context).edit().putString(KEY_PENDING, "[]").apply()
      return pending
    }

    private fun appendPending(context: Context, taskId: String) {
      val current = try { JSONArray(prefs(context).getString(KEY_PENDING, "[]")) } catch (_: Exception) { JSONArray() }
      current.put(taskId)
      prefs(context).edit().putString(KEY_PENDING, current.toString()).apply()
    }

    private fun items(context: Context): JSONArray = try {
      JSONArray(prefs(context).getString(KEY_ITEMS, "[]"))
    } catch (_: Exception) { JSONArray() }

    private fun toggle(context: Context, taskId: String) {
      val array = items(context)
      for (index in 0 until array.length()) {
        val item = array.optJSONObject(index) ?: continue
        if (item.optString("id") == taskId) item.put("done", !item.optBoolean("done"))
      }
      prefs(context).edit().putString(KEY_ITEMS, array.toString()).apply()
      appendPending(context, taskId)
      refresh(context)
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniTasksWidgetProvider::class.java))
      if (ids == null || ids.isEmpty()) return
      val array = items(context)
      // المهام اللي لسه مخلصتش بتظهر الأول، عشان الويدجت يوضّح اللي ناقص.
      val ordered = (0 until array.length()).mapNotNull { array.optJSONObject(it) }
        .sortedBy { if (it.optBoolean("done")) 1 else 0 }
      var done = 0
      for (index in 0 until array.length()) if (array.optJSONObject(index)?.optBoolean("done") == true) done += 1
      val open = array.length() - done

      for (widgetId in ids) {
        val views = RemoteViews(context.packageName, R.layout.omni_tasks_widget)
        views.setTextViewText(R.id.omni_tasks_count, "$done من ${array.length()} خلصت")
        val today = java.text.SimpleDateFormat("EEEE d MMMM", java.util.Locale("ar")).format(java.util.Date())
        views.setTextViewText(R.id.omni_tasks_date, today)
        val extra = (array.length() - rowIds.size).coerceAtLeast(0)
        views.setTextViewText(R.id.omni_tasks_more, if (extra > 0) "+ $extra كمان" else "")
        views.setViewVisibility(R.id.omni_tasks_more, if (extra > 0) View.VISIBLE else View.GONE)
        views.setTextViewText(R.id.omni_tasks_hint, when {
          array.length() == 0 -> "افتح التطبيق وأضف مهمة"
          open == 0 -> "خلصت مهام النهاردة"
          else -> "فاضل $open"
        })
        views.setProgressBar(R.id.omni_tasks_bar, array.length().coerceAtLeast(1), done, false)
        for (slot in 0 until rowIds.size) {
          val item = if (slot < ordered.size) ordered[slot] else null
          if (item == null) {
            views.setViewVisibility(rowIds[slot], View.GONE)
            continue
          }
          views.setViewVisibility(rowIds[slot], View.VISIBLE)
          val isDone = item.optBoolean("done")
          views.setTextViewText(checkIds[slot], if (isDone) "✓" else "○")
          views.setTextViewText(titleIds[slot], item.optString("title"))
          views.setOnClickPendingIntent(rowIds[slot], toggleIntent(context, item.optString("id"), 5200 + slot))
        }
        views.setOnClickPendingIntent(R.id.omni_tasks_title, openIntent(context, "tasks", 5201))
        manager.updateAppWidget(widgetId, views)
      }
    }

    private fun openIntent(context: Context, route: String, requestCode: Int): PendingIntent {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
      launch.putExtra("omni-route", route)
      launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      return PendingIntent.getActivity(context, requestCode, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun toggleIntent(context: Context, taskId: String, requestCode: Int): PendingIntent {
      val intent = Intent(context, OmniTasksWidgetProvider::class.java).apply {
        action = ACTION_TOGGLE
        putExtra(EXTRA_ID, taskId)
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

class OmniDateWidgetProvider : AppWidgetProvider() {

  companion object {
    private const val PREFS = "omni_date_widget"
    private const val KEY_DATA = "data"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun hasWidgets(context: Context): Boolean {
      val manager = AppWidgetManager.getInstance(context) ?: return false
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniDateWidgetProvider::class.java))
      return ids != null && ids.isNotEmpty()
    }

    /** {day, month, weekday, hijriDay, hijriMonth, hijriYear} */
    fun store(context: Context, json: String) {
      prefs(context).edit().putString(KEY_DATA, json).apply()
    }

    private fun data(context: Context): JSONObject = try {
      JSONObject(prefs(context).getString(KEY_DATA, "{}"))
    } catch (_: Exception) { JSONObject() }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniDateWidgetProvider::class.java))
      if (ids == null || ids.isEmpty()) return
      val json = data(context)
      for (widgetId in ids) {
        val views = RemoteViews(context.packageName, R.layout.omni_date_widget)
        views.setTextViewText(R.id.omni_date_day, json.optString("day", "—"))
        views.setTextViewText(R.id.omni_date_month, json.optString("month", ""))
        views.setTextViewText(R.id.omni_date_weekday, json.optString("weekday", ""))
        views.setTextViewText(R.id.omni_date_hijri, if (json.optString("hijriDay").isEmpty()) "" else "${json.optString("hijriDay")} ${json.optString("hijriMonth")} ${json.optString("hijriYear")} هـ")
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
        launch.putExtra("omni-route", "dashboard")
        launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        views.setOnClickPendingIntent(R.id.omni_date_root, PendingIntent.getActivity(context, 5300, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        manager.updateAppWidget(widgetId, views)
      }
    }
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    refresh(context)
  }
}

class OmniFocusWidgetProvider : AppWidgetProvider() {

  companion object {
    private const val PREFS = "omni_focus_widget"
    private const val KEY_DATA = "data"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun hasWidgets(context: Context): Boolean {
      val manager = AppWidgetManager.getInstance(context) ?: return false
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniFocusWidgetProvider::class.java))
      return ids != null && ids.isNotEmpty()
    }

    /** {minutes, goal, sessions, done} */
    fun store(context: Context, json: String) {
      prefs(context).edit().putString(KEY_DATA, json).apply()
    }

    private fun data(context: Context): JSONObject = try {
      JSONObject(prefs(context).getString(KEY_DATA, "{}"))
    } catch (_: Exception) { JSONObject() }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, OmniFocusWidgetProvider::class.java))
      if (ids == null || ids.isEmpty()) return
      val json = data(context)
      val minutes = json.optInt("minutes", 0)
      val goal = json.optInt("goal", 50).coerceAtLeast(1)
      val sessions = json.optInt("sessions", 0)
      val bitmap = OmniFocusRenderer.render(minutes, goal, sessions)

      for (widgetId in ids) {
        val views = RemoteViews(context.packageName, R.layout.omni_focus_widget)
        views.setImageViewBitmap(R.id.omni_focus_image, bitmap)
        views.setTextViewText(R.id.omni_focus_caption, "$minutes من $goal دقيقة")
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
        launch.putExtra("omni-route", "tunnel")
        launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        views.setOnClickPendingIntent(R.id.omni_focus_root, PendingIntent.getActivity(context, 5400, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        manager.updateAppWidget(widgetId, views)
      }
    }
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    refresh(context)
  }
}

/** حلقة التركيز على bitmap بنفس ألوان الهوية. */
object OmniFocusRenderer {
  private const val SIZE = 320

  fun render(minutes: Int, goal: Int, sessions: Int): Bitmap {
    val bitmap = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val background = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#0D2033") }
    canvas.drawRoundRect(RectF(0f, 0f, SIZE.toFloat(), SIZE.toFloat()), 56f, 56f, background)

    val ringRect = RectF(48f, 48f, SIZE - 48f, SIZE - 48f)
    val track = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 16f
      color = Color.parseColor("#15364A")
    }
    canvas.drawArc(ringRect, 0f, 360f, false, track)

    val progress = (minutes.toFloat() / goal.toFloat()).coerceIn(0f, 1f)
    if (progress > 0f) {
      val accent = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 16f
        color = Color.parseColor("#2DD4BF")
        strokeCap = Paint.Cap.ROUND
      }
      canvas.drawArc(ringRect, -90f, 360f * progress, false, accent)
    }

    val value = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.parseColor("#EAF7F8")
      textSize = 62f
      textAlign = Paint.Align.CENTER
      typeface = Typeface.DEFAULT_BOLD
    }
    canvas.drawText("$minutes", SIZE / 2f, SIZE / 2f + 6f, value)

    val label = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.parseColor("#7E96A8")
      textSize = 26f
      textAlign = Paint.Align.CENTER
    }
    canvas.drawText(if (sessions > 0) "$sessions جلسات" else "دقايق النهاردة", SIZE / 2f, SIZE / 2f + 46f, label)
    return bitmap
  }
}
