package expo.modules.prayerwidget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.roundToInt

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

    AsyncFunction("updateWaterAsync") { ml: Int, goalMl: Int ->
      val ctx = context() ?: return@AsyncFunction false
      OmniWaterWidgetProvider.store(ctx, ml, goalMl)
      OmniWaterWidgetProvider.refresh(ctx)
      true
    }

    AsyncFunction("hasWaterWidgetAsync") {
      val ctx = context() ?: return@AsyncFunction false
      OmniWaterWidgetProvider.hasWidgets(ctx)
    }

    AsyncFunction("updateHabitsAsync") { json: String ->
      val ctx = context() ?: return@AsyncFunction false
      OmniHabitWidgetProvider.store(ctx, json)
      OmniHabitWidgetProvider.refresh(ctx)
      true
    }

    AsyncFunction("hasHabitWidgetAsync") {
      val ctx = context() ?: return@AsyncFunction false
      OmniHabitWidgetProvider.hasWidgets(ctx)
    }

    AsyncFunction("updateTasksAsync") { json: String ->
      val ctx = context() ?: return@AsyncFunction false
      OmniTasksWidgetProvider.store(ctx, json)
      OmniTasksWidgetProvider.refresh(ctx)
      true
    }

    AsyncFunction("takeTasksTogglesAsync") {
      val ctx = context() ?: return@AsyncFunction "[]"
      OmniTasksWidgetProvider.takePending(ctx)
    }

    AsyncFunction("updateDateAsync") { json: String ->
      val ctx = context() ?: return@AsyncFunction false
      OmniDateWidgetProvider.store(ctx, json)
      OmniDateWidgetProvider.refresh(ctx)
      true
    }

    AsyncFunction("updateFocusAsync") { json: String ->
      val ctx = context() ?: return@AsyncFunction false
      OmniFocusWidgetProvider.store(ctx, json)
      OmniFocusWidgetProvider.refresh(ctx)
      true
    }

    AsyncFunction("hasExtraWidgetsAsync") { kind: String ->
      val ctx = context() ?: return@AsyncFunction false
      when (kind) {
        "tasks" -> OmniTasksWidgetProvider.hasWidgets(ctx)
        "date" -> OmniDateWidgetProvider.hasWidgets(ctx)
        "focus" -> OmniFocusWidgetProvider.hasWidgets(ctx)
        else -> false
      }
    }

    AsyncFunction("pinExtraWidgetAsync") { kind: String ->
      val ctx = context() ?: return@AsyncFunction false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@AsyncFunction false
      val cls = when (kind) {
        "tasks" -> OmniTasksWidgetProvider::class.java
        "date" -> OmniDateWidgetProvider::class.java
        "focus" -> OmniFocusWidgetProvider::class.java
        else -> return@AsyncFunction false
      }
      val manager = AppWidgetManager.getInstance(ctx) ?: return@AsyncFunction false
      if (!manager.isRequestPinAppWidgetSupported) return@AsyncFunction false
      manager.requestPinAppWidget(ComponentName(ctx, cls), null, null)
      true
    }

    AsyncFunction("takeHabitTogglesAsync") {
      val ctx = context() ?: return@AsyncFunction "[]"
      OmniHabitWidgetProvider.takePending(ctx)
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

    /** Draws the widget with the real renderer and hands the PNG back, so the settings preview
     *  can never drift from what lands on the home screen. */
    AsyncFunction("renderPreviewAsync") { json: String, widthDp: Int, heightDp: Int ->
      val ctx = context() ?: return@AsyncFunction ""
      val density = ctx.resources.displayMetrics.density
      val width = (widthDp.coerceIn(80, 600) * density).roundToInt()
      val height = (heightDp.coerceIn(40, 800) * density).roundToInt()
      val config = PrayerWidgetConfig.fromJson(json)
      val renderer = PrayerWidgetRenderer(ctx)
      // المعاينة بترسم نفس اللي بيروح للانشر: مكان العدّاد بيتساب فاضي، والمعاينة بتحط Chronometer
      // حقيقي فوقه، فالشكل اللي محمد بيشوفه هو الشكل اللي هيظهر على الشاشة الرئيسية.
      renderer.drawLiveCountdown = config.option("showSeconds", false)
      val bitmap = renderer.render(config, width, height)
      val out = java.io.ByteArrayOutputStream()
      bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
      val box = renderer.lastCountdownBox
      val boxJson = if (box == null) "null" else
        """{"x":${box.x},"baseline":${box.baseline},"sizePx":${box.sizePx},"color":${box.color},"width":$width,"height":$height,"endAt":${box.endAt}}"""
      """{"png":"${android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)}","box":$boxJson}"""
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
