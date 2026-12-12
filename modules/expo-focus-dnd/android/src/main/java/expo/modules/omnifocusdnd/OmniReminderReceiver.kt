package expo.modules.omnifocusdnd

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

class OmniReminderReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_SNOOZE = "expo.modules.omnifocusdnd.REMINDER.SNOOZE"
    private val SNOOZE_CHOICES = listOf(10 to "١٠ دقايق", 60 to "ساعة", 1440 to "بكرة")
  }

  private fun notificationId(id: String) = id.hashCode() and 0x7fffffff

  private fun snoozeIntent(context: Context, id: String, minutes: Int, slot: Int): PendingIntent {
    val intent = Intent(context, OmniReminderReceiver::class.java).apply {
      action = ACTION_SNOOZE
      putExtra("id", id)
      putExtra("minutes", minutes)
    }
    return PendingIntent.getBroadcast(context, notificationId(id) + slot, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra("id") ?: return
    val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

    // One-tap snooze: re-arm the same reminder and drop the notification. This never
    // opens the app, so it works from the lock screen and while the app is closed.
    if (intent.action == ACTION_SNOOZE) {
      OmniReminderStore.snooze(context, id, intent.getIntExtra("minutes", 10))
      notificationManager?.cancel(notificationId(id))
      return
    }

    if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
    val route = intent.getStringExtra("route") ?: ""
    val openIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
      data = Uri.parse(route)
      flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val contentIntent = openIntent?.let { PendingIntent.getActivity(context, notificationId(id), it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    val builder = NotificationCompat.Builder(context, intent.getStringExtra("channelId") ?: "omni-life-high-priority")
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(intent.getStringExtra("title") ?: "OMNI LIFE")
      .setContentText(intent.getStringExtra("body") ?: "")
      .setStyle(NotificationCompat.BigTextStyle().bigText(intent.getStringExtra("body") ?: ""))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setAutoCancel(true)
      .setContentIntent(contentIntent)
    if (id.startsWith("omni-focus-")) OmniFocusCountdown.clear(context, id)
    else SNOOZE_CHOICES.forEachIndexed { index, (minutes, label) ->
      builder.addAction(context.applicationInfo.icon, label, snoozeIntent(context, id, minutes, index + 1))
    }
    notificationManager?.notify(notificationId(id), builder.build())
    OmniReminderStore.markDelivered(context, id)
  }
}
