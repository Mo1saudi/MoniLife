package expo.modules.prayerwidget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** A reboot or a clock change clears exact alarms, so the stored plan is re-armed. */
class OmniAdhanBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> OmniAdhanScheduler.reschedule(context)
    }
  }
}
