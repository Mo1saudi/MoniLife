package expo.modules.omnifocusdnd

import android.content.ComponentName
import android.content.Context
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Reads bank and wallet app notifications only for the apps the user allowed, and only after the
 * user grants notification access from Settings. Captured notifications are queued on the device
 * for the JS layer to parse; nothing is uploaded and nothing is dismissed or modified.
 */
class OmniBankNotificationListener : NotificationListenerService() {

  companion object {
    const val PREFS = "omni_bank_notifications"
    const val KEY_QUEUE = "queue"
    const val KEY_ENABLED = "capture_enabled"
    const val KEY_APPS = "allowed_apps"
    private const val MAX_QUEUE = 200

    fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)

    fun setEnabled(context: Context, enabled: Boolean) {
      prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun allowedPackages(context: Context): Set<String> {
      val raw = prefs(context).getString(KEY_APPS, "[]") ?: "[]"
      return try {
        val array = JSONArray(raw)
        (0 until array.length()).mapNotNull { array.optString(it).takeIf { value -> value.isNotBlank() } }.toSet()
      } catch (_: Exception) {
        emptySet()
      }
    }

    fun setAllowedPackages(context: Context, packagesJson: String) {
      prefs(context).edit().putString(KEY_APPS, packagesJson).apply()
    }

    fun drain(context: Context): String {
      val store = prefs(context)
      val queued = store.getString(KEY_QUEUE, null) ?: return "[]"
      store.edit().remove(KEY_QUEUE).apply()
      return queued
    }

    /** True when this app is listed in the system notification-access screen. */
    fun hasAccess(context: Context): Boolean {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
      val expected = ComponentName(context, OmniBankNotificationListener::class.java)
      return enabled.split(":").any { entry ->
        val component = ComponentName.unflattenFromString(entry)
        component != null && component.packageName == expected.packageName && component.className == expected.className
      }
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val notification = sbn ?: return
    val context = applicationContext ?: return
    if (!isEnabled(context)) return
    if (notification.packageName == context.packageName) return
    if (allowedPackages(context).let { it.isNotEmpty() && !it.contains(notification.packageName) }) return
    if (notification.isOngoing) return
    val extras = notification.notification?.extras ?: return
    val title = extras.getCharSequence("android.title")?.toString()?.trim().orEmpty()
    val text = (extras.getCharSequence("android.text") ?: extras.getCharSequence("android.bigText"))?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence("android.bigText")?.toString()?.trim().orEmpty()
    val body = if (bigText.length > text.length) bigText else text
    if (title.isBlank() && body.isBlank()) return
    val appLabel = try {
      val info = context.packageManager.getApplicationInfo(notification.packageName, 0)
      context.packageManager.getApplicationLabel(info).toString()
    } catch (_: Exception) {
      notification.packageName
    }
    val store = prefs(context)
    val queue = try {
      JSONArray(store.getString(KEY_QUEUE, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
    val entry = JSONObject()
      .put("package", notification.packageName)
      .put("app", appLabel)
      .put("title", title.take(200))
      .put("body", body.take(600))
      .put("date", notification.postTime)
    queue.put(entry)
    val trimmed = JSONArray()
    val start = maxOf(0, queue.length() - MAX_QUEUE)
    for (index in start until queue.length()) trimmed.put(queue.get(index))
    store.edit().putString(KEY_QUEUE, trimmed.toString()).apply()
    // Every payment gets its own notification, the same way an SMS does, so a bank app telling him
    // about a payment is not quieter than a text message about it.
    OmniBigSpendNotifier.maybeNotify(context, "$title $body")
  }
}
