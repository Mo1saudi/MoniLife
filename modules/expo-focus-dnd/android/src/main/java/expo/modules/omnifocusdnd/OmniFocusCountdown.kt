package expo.modules.omnifocusdnd

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/** The launcher draws the countdown, so it doesn't require a running JS interval or service. */
object OmniFocusCountdown {
  private const val TIMER_CHANNEL = "omni-focus-countdown-v1"
  private const val NUDGE_CHANNEL = "omni-focus-return-v1"
  private const val TIMER_TAG = "omni-focus-countdown"
  private const val NUDGE_TAG = "omni-focus-return"
  private fun manager(context: Context) = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
  private fun open(context: Context, id: String, route: String): PendingIntent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    if (route.isNotBlank()) intent.data = Uri.parse(route)
    intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, id.hashCode() and 0x7fffffff, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
  private fun allowed(context: Context) = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
  private fun channels(context: Context, manager: NotificationManager) {
    if (Build.VERSION.SDK_INT < 26) return
    manager.createNotificationChannel(NotificationChannel(TIMER_CHANNEL, "Focus countdown", NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null); enableVibration(false) })
    manager.createNotificationChannel(NotificationChannel(NUDGE_CHANNEL, "Focus reminders", NotificationManager.IMPORTANCE_DEFAULT))
  }
  fun show(context: Context, id: String, deadline: Long, isArabic: Boolean, route: String): Boolean {
    val duration = deadline - System.currentTimeMillis()
    if (!allowed(context) || duration <= 0) return false
    val manager = manager(context) ?: return false
    channels(context, manager)
    val notification = NotificationCompat.Builder(context, TIMER_CHANNEL)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(if (isArabic) "جلسة التركيز شغالة" else "Focus session running")
      .setContentText(if (isArabic) "اضغط عشان ترجع للمؤقت" else "Tap to return to the timer")
      .setWhen(deadline).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
      .setTimeoutAfter(duration).setOngoing(true).setSilent(true).setOnlyAlertOnce(true)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setContentIntent(open(context, id, route)).build()
    manager.notify(TIMER_TAG, id.hashCode(), notification)
    return true
  }
  fun nudge(context: Context, id: String, deadline: Long, isArabic: Boolean, route: String): Boolean {
    val duration = deadline - System.currentTimeMillis()
    if (!allowed(context) || duration <= 0) return false
    val manager = manager(context) ?: return false
    channels(context, manager)
    val nudge = NotificationCompat.Builder(context, NUDGE_CHANNEL)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(if (isArabic) "لسه في جلسة تركيز" else "You're still in a focus session")
      .setContentText(if (isArabic) "ارجع للمؤقت وكمل تركيزك" else "Return to the timer and keep focusing")
      .setContentIntent(open(context, id, route)).setAutoCancel(true).setTimeoutAfter(minOf(duration, 20_000L))
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).build()
    manager.notify(NUDGE_TAG, id.hashCode(), nudge)
    return true
  }
  fun clearNudge(context: Context, id: String) { manager(context)?.cancel(NUDGE_TAG, id.hashCode()) }
  fun clear(context: Context, id: String) {
    manager(context)?.cancel(TIMER_TAG, id.hashCode())
    clearNudge(context, id)
  }
}
