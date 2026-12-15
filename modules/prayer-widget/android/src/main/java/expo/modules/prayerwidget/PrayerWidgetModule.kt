package expo.modules.prayerwidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PrayerWidgetModule : Module() {
  private fun context() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("PrayerWidget")

    AsyncFunction("isAvailableAsync") {
      context() != null
    }

    AsyncFunction("configureAsync") { json: String ->
      val ctx = context() ?: return@AsyncFunction false
      OmniPrayerWidgetProvider.store(ctx, json)
      OmniPrayerWidgetProvider.refresh(ctx)
      OmniPrayerTickReceiver.ensureScheduled(ctx)
      true
    }

    AsyncFunction("refreshAsync") {
      val ctx = context() ?: return@AsyncFunction false
      OmniPrayerWidgetProvider.refresh(ctx)
      OmniPrayerTickReceiver.ensureScheduled(ctx)
      true
    }

    AsyncFunction("scheduleAdhanAsync") { planJson: String, soundId: String, variant: String ->
      val ctx = context() ?: return@AsyncFunction false
      OmniAdhanScheduler.schedule(ctx, planJson, soundId, variant)
    }

    AsyncFunction("cancelAdhanAsync") {
      val ctx = context() ?: return@AsyncFunction false
      OmniAdhanScheduler.cancelAll(ctx)
      true
    }

    AsyncFunction("getAdhanStatusAsync") {
      val ctx = context() ?: return@AsyncFunction mapOf<String, Any?>()
      OmniAdhanScheduler.status(ctx)
    }

    AsyncFunction("stopAdhanAsync") {
      val ctx = context() ?: return@AsyncFunction false
      ctx.startService(android.content.Intent(ctx, OmniAdhanService::class.java).apply { action = OmniAdhanService.ACTION_STOP })
      true
    }

    AsyncFunction("getConfigAsync") {
      val ctx = context() ?: return@AsyncFunction null
      OmniPrayerWidgetProvider.storedJson(ctx)
    }

    AsyncFunction("hasWidgetsAsync") {
      val ctx = context() ?: return@AsyncFunction false
      OmniPrayerWidgetProvider.hasWidgets(ctx)
    }

    AsyncFunction("requestPinAsync") {
      val ctx = context() ?: return@AsyncFunction false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@AsyncFunction false
      val manager = AppWidgetManager.getInstance(ctx) ?: return@AsyncFunction false
      val supported = manager.isRequestPinAppWidgetSupported
      android.util.Log.i("OmniWidget", "pin supported=$supported")
      if (!supported) return@AsyncFunction false
      val accepted = manager.requestPinAppWidget(ComponentName(ctx, OmniPrayerWidgetProvider::class.java), null, null)
      android.util.Log.i("OmniWidget", "pin requested accepted=$accepted")
      accepted
    }

    AsyncFunction("consumeLaunchRouteAsync") {
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      val route = activity.intent?.getStringExtra("omni-route") ?: return@AsyncFunction null
      activity.intent?.removeExtra("omni-route")
      route
    }
  }
}
