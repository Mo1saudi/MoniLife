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
      if (!manager.isRequestPinAppWidgetSupported) return@AsyncFunction false
      manager.requestPinAppWidget(ComponentName(ctx, OmniPrayerWidgetProvider::class.java), null, null)
      true
    }

    AsyncFunction("consumeLaunchRouteAsync") {
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      val route = activity.intent?.getStringExtra("omni-route") ?: return@AsyncFunction null
      activity.intent?.removeExtra("omni-route")
      route
    }
  }
}
