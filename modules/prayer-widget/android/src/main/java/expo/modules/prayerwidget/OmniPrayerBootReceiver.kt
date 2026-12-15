package expo.modules.prayerwidget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Re-draws the widget and re-arms the ticker after a reboot, a clock change or an app update. */
class OmniPrayerBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    OmniPrayerWidgetProvider.refresh(context)
    OmniPrayerTickReceiver.ensureScheduled(context)
  }
}
