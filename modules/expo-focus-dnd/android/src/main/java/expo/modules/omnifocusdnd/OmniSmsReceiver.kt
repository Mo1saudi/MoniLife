package expo.modules.omnifocusdnd

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import org.json.JSONArray
import org.json.JSONObject

/**
 * Captures incoming SMS only while the user has enabled the bank-SMS tracker. Messages are queued
 * locally for the JS layer to parse; nothing is uploaded and nothing is deleted.
 */
class OmniSmsReceiver : BroadcastReceiver() {

  companion object {
    const val PREFS = "omni_sms_inbox"
    const val KEY_QUEUE = "queue"
    const val KEY_ENABLED = "enabled"
    private const val MAX_QUEUE = 40

    fun isEnabled(context: Context): Boolean =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, false)

    fun setEnabled(context: Context, enabled: Boolean) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun drain(context: Context): String {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val queued = prefs.getString(KEY_QUEUE, null) ?: return "[]"
      prefs.edit().remove(KEY_QUEUE).apply()
      return queued
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    if (!isEnabled(context)) return
    val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
    if (messages.isEmpty()) return
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val queue = try {
      JSONArray(prefs.getString(KEY_QUEUE, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
    val body = messages.joinToString(separator = "") { it.displayMessageBody ?: "" }
    val sender = messages.firstOrNull()?.displayOriginatingAddress ?: ""
    if (body.isBlank()) return
    val entry = JSONObject()
      .put("address", sender)
      .put("body", body)
      .put("date", System.currentTimeMillis())
    queue.put(entry)
    val trimmed = JSONArray()
    val start = maxOf(0, queue.length() - MAX_QUEUE)
    for (index in start until queue.length()) trimmed.put(queue.get(index))
    prefs.edit().putString(KEY_QUEUE, trimmed.toString()).apply()
    // A payment at or above the user's threshold raises a real Android notification while the app is closed.
    OmniBigSpendNotifier.maybeNotify(context, body)
  }
}
