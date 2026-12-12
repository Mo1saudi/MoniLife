package expo.modules.omnifocusdnd

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class OmniBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_LOCKED_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED -> {
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) OmniReminderStore.removeLegacyFocusReminders(context)
        OmniReminderStore.rescheduleAfterBoot(context)
        // Repaint the home-screen widget right after an update or reboot so it never
        // sits on a stale snapshot.
        OmniTaskWidgetProvider.refresh(context)
      }
      else -> Unit
    }
  }
}
