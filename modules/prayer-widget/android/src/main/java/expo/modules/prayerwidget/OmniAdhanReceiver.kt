package expo.modules.prayerwidget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/** An exact alarm reached a prayer time: start the adhan, then re-arm tomorrow's plan from JS on next open. */
class OmniAdhanReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_FIRE = "omni.adhan.FIRE"
  }

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != ACTION_FIRE) return
    OmniAdhanScheduler.markFired(context)
    val service = Intent(context, OmniAdhanService::class.java).apply {
      putExtra("prayer", intent.getStringExtra("prayer") ?: "")
      putExtra("sound", intent.getStringExtra("sound") ?: OmniAdhanScheduler.storedSound(context))
      putExtra("variant", intent.getStringExtra("variant") ?: OmniAdhanScheduler.storedVariant(context))
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(service) else context.startService(service)
  }
}
