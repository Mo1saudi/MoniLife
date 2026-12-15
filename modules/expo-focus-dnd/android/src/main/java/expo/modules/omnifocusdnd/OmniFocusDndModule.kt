package expo.modules.omnifocusdnd

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OmniFocusDndModule : Module() {
  private fun manager(): NotificationManager? =
    appContext.reactContext?.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

  private fun preferences() = appContext.reactContext?.getSharedPreferences("omni_focus_dnd", Context.MODE_PRIVATE)

  private fun context() = appContext.reactContext

  private var compassManager: SensorManager? = null
  private var compassListener: SensorEventListener? = null
  private var lastHeading = 0f
  private var lastEmitAt = 0L
  private var lastAccuracy = "unknown"

  private fun stopCompass() {
    compassListener?.let { listener -> compassManager?.unregisterListener(listener) }
    compassListener = null
  }

  /** Heading in degrees from magnetic north, smoothed so the needle does not jitter. */
  private fun headingFrom(event: SensorEvent): Float? {
    if (event.values.size < 3) return null
    val rotation = FloatArray(9)
    SensorManager.getRotationMatrixFromVector(rotation, event.values)
    val orientation = FloatArray(3)
    SensorManager.getOrientation(rotation, orientation)
    return ((Math.toDegrees(orientation[0].toDouble()) + 360.0) % 360.0).toFloat()
  }

  private fun smoothHeading(current: Float, next: Float, alpha: Float): Float {
    var delta = next - current
    if (delta > 180f) delta -= 360f
    if (delta < -180f) delta += 360f
    var value = current + delta * alpha
    if (value < 0f) value += 360f
    if (value >= 360f) value -= 360f
    return value
  }

  override fun definition() = ModuleDefinition {
    Name("OmniFocusDnd")

    Events("onHeading")

    OnDestroy {
      stopCompass()
    }

    AsyncFunction("consumeLaunchRouteAsync") {
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      val route = activity.intent?.getStringExtra("omni-route") ?: return@AsyncFunction null
      activity.intent?.removeExtra("omni-route")
      route
    }

    AsyncFunction("isAvailableAsync") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && manager() != null
    }

    AsyncFunction("hasPolicyAccessAsync") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) false else manager()?.isNotificationPolicyAccessGranted == true
    }

    AsyncFunction("requestPolicyAccessAsync") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return@AsyncFunction false
      val context = appContext.reactContext ?: return@AsyncFunction false
      context.startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("setFocusDndAsync") { enabled: Boolean ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return@AsyncFunction false
      val notificationManager = manager() ?: return@AsyncFunction false
      if (!notificationManager.isNotificationPolicyAccessGranted) return@AsyncFunction false
      val preferences = preferences() ?: return@AsyncFunction false
      if (enabled) {
        if (!preferences.getBoolean("focus_active", false)) {
          preferences.edit().putInt("previous_filter", notificationManager.currentInterruptionFilter).putBoolean("focus_active", true).apply()
        }
        notificationManager.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
      } else if (preferences.getBoolean("focus_active", false)) {
        notificationManager.setInterruptionFilter(preferences.getInt("previous_filter", NotificationManager.INTERRUPTION_FILTER_ALL))
        preferences.edit().remove("previous_filter").putBoolean("focus_active", false).apply()
      }
      true
    }

    AsyncFunction("schedulePersistentReminderAsync") { id: String, title: String, body: String, atMillis: Double, route: String, channelId: String, repeat: String ->
      val context = context() ?: return@AsyncFunction false
      if (atMillis.toLong() <= System.currentTimeMillis()) return@AsyncFunction false
      OmniReminderStore.schedule(context, OmniReminder(id, title, body, atMillis.toLong(), route, channelId, repeat))
      true
    }

    AsyncFunction("setSmsReceiverEnabledAsync") { enabled: Boolean ->
      val context = context() ?: return@AsyncFunction false
      OmniSmsReceiver.setEnabled(context, enabled)
      true
    }

    AsyncFunction("startCompassAsync") {
      val context = context() ?: return@AsyncFunction false
      stopCompass()
      val manager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return@AsyncFunction false
      // Only the rotation vector is trusted: a magnetometer alone can point confidently in the wrong direction.
      val sensor = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) ?: return@AsyncFunction false
      compassManager = manager
      lastHeading = 0f
      lastAccuracy = "unknown"
      val listener = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) {
          val degrees = headingFrom(event) ?: return
          lastHeading = smoothHeading(lastHeading, degrees, 0.18f)
          val now = System.currentTimeMillis()
          if (now - lastEmitAt < 80L) return
          lastEmitAt = now
          sendEvent("onHeading", mapOf("heading" to lastHeading.toDouble(), "accuracy" to lastAccuracy))
        }

        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
          lastAccuracy = when (accuracy) {
            SensorManager.SENSOR_STATUS_ACCURACY_HIGH -> "high"
            SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM -> "medium"
            SensorManager.SENSOR_STATUS_ACCURACY_LOW -> "low"
            else -> "unreliable"
          }
        }
      }
      compassListener = listener
      manager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
      true
    }

    AsyncFunction("stopCompassAsync") {
      stopCompass()
      true
    }

    AsyncFunction("setBigSpendThresholdAsync") { value: Double ->
      val context = context() ?: return@AsyncFunction false
      OmniBigSpendNotifier.setThreshold(context, value)
      true
    }

    AsyncFunction("getBigSpendThresholdAsync") {
      val context = context() ?: return@AsyncFunction 2000.0
      OmniBigSpendNotifier.getThreshold(context)
    }

    AsyncFunction("drainIncomingSmsAsync") {
      val context = context() ?: return@AsyncFunction "[]"
      OmniSmsReceiver.drain(context)
    }

    AsyncFunction("updateTaskWidgetAsync") { tasksJson: String ->
      val context = context() ?: return@AsyncFunction false
      OmniTaskWidgetProvider.store(context, tasksJson)
      OmniTaskWidgetProvider.refresh(context)
      true
    }

    AsyncFunction("refreshTaskWidgetAsync") {
      val context = context() ?: return@AsyncFunction false
      OmniTaskWidgetProvider.refresh(context)
      true
    }

    AsyncFunction("consumeTaskWidgetActionAsync") {
      val context = context() ?: return@AsyncFunction null
      OmniTaskWidgetProvider.consumeAction(context)
    }

    AsyncFunction("showFocusCountdownAsync") { id: String, deadline: Double, isArabic: Boolean, route: String ->
      val context = context() ?: return@AsyncFunction false
      OmniFocusCountdown.show(context, id, deadline.toLong(), isArabic, route)
    }

    AsyncFunction("showFocusReturnNudgeAsync") { id: String, deadline: Double, isArabic: Boolean, route: String ->
      val context = context() ?: return@AsyncFunction false
      OmniFocusCountdown.nudge(context, id, deadline.toLong(), isArabic, route)
    }

    AsyncFunction("clearFocusCountdownAsync") { id: String -> context()?.let { OmniFocusCountdown.clear(it, id) } }
    AsyncFunction("clearFocusReturnNudgeAsync") { id: String -> context()?.let { OmniFocusCountdown.clearNudge(it, id) } }

    AsyncFunction("cancelPersistentReminderAsync") { id: String ->
      val context = context() ?: return@AsyncFunction false
      OmniReminderStore.cancel(context, id)
      true
    }

    AsyncFunction("getBackgroundReliabilityStatusAsync") {
      val context = context() ?: return@AsyncFunction mapOf("available" to false, "exactAlarmAllowed" to false, "batteryOptimizationIgnored" to false)
      val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      val exactAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms?.canScheduleExactAlarms() == true
      val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
      mapOf("available" to true, "exactAlarmAllowed" to exactAllowed, "batteryOptimizationIgnored" to (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && power?.isIgnoringBatteryOptimizations(context.packageName) == true))
    }

    AsyncFunction("openExactAlarmSettingsAsync") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return@AsyncFunction false
      val context = context() ?: return@AsyncFunction false
      context.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("openBatteryOptimizationSettingsAsync") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return@AsyncFunction false
      val context = context() ?: return@AsyncFunction false
      context.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("hasBankNotificationAccessAsync") {
      val context = context() ?: return@AsyncFunction false
      OmniBankNotificationListener.hasAccess(context)
    }

    AsyncFunction("openBankNotificationSettingsAsync") {
      val context = context() ?: return@AsyncFunction false
      context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("setBankNotificationCaptureEnabledAsync") { enabled: Boolean ->
      val context = context() ?: return@AsyncFunction false
      OmniBankNotificationListener.setEnabled(context, enabled)
      true
    }

    AsyncFunction("getBankNotificationAllowlistAsync") {
      val context = context() ?: return@AsyncFunction "[]"
      val packages = OmniBankNotificationListener.allowedPackages(context).toList()
      org.json.JSONArray(packages).toString()
    }

    AsyncFunction("setBankNotificationAllowlistAsync") { packagesJson: String ->
      val context = context() ?: return@AsyncFunction false
      OmniBankNotificationListener.setAllowedPackages(context, packagesJson)
      true
    }

    AsyncFunction("drainBankNotificationsAsync") {
      val context = context() ?: return@AsyncFunction "[]"
      OmniBankNotificationListener.drain(context)
    }

    AsyncFunction("listInstalledAppsAsync") {
      val context = context() ?: return@AsyncFunction "[]"
      val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val activities = try {
        context.packageManager.queryIntentActivities(launcher, 0)
      } catch (_: Exception) {
        emptyList()
      }
      val seen = mutableSetOf<String>()
      val result = org.json.JSONArray()
      activities.forEach { activity ->
        val packageName = activity.activityInfo?.packageName ?: return@forEach
        if (packageName == context.packageName || !seen.add(packageName)) return@forEach
        val label = try {
          context.packageManager.getApplicationLabel(activity.activityInfo.applicationInfo).toString()
        } catch (_: Exception) {
          packageName
        }
        result.put(org.json.JSONObject().put("package", packageName).put("label", label))
      }
      result.toString()
    }
  }
}
