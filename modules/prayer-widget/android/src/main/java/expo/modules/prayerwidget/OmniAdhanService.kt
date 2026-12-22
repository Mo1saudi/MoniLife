package expo.modules.prayerwidget

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * Plays the adhan itself, not a notification blip. It runs as a foreground service so Android keeps it
 * alive with the screen off, takes audio focus politely, respects Do Not Disturb, and offers a stop
 * button because the full adhan is minutes long.
 */
class OmniAdhanService : Service() {
  companion object {
    const val CHANNEL = "omni_adhan_playback"
    const val ACTION_STOP = "omni.adhan.STOP"
    private const val NOTIFICATION_ID = 4711
  }

  private var player: MediaPlayer? = null
  private var focusRequest: AudioFocusRequest? = null
  private var audioManager: AudioManager? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopPlayback()
      return START_NOT_STICKY
    }
    val sound = intent?.getStringExtra("sound") ?: OmniAdhanScheduler.storedSound(this)
    val variant = intent?.getStringExtra("variant") ?: OmniAdhanScheduler.storedVariant(this)
    startForeground(NOTIFICATION_ID, buildNotification(sound))
    if (!shouldPlay()) {
      stopPlayback()
      return START_NOT_STICKY
    }
    play(sound, variant)
    return START_NOT_STICKY
  }

  /** Do Not Disturb means the user asked for silence; the adhan stays quiet. */
  private fun shouldPlay(): Boolean {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      return manager.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_ALL
    }
    return true
  }

  /** الملف الصوتي بنفس معرّف المكتبة (makkah / madinah / adhan-1..3)، ولو مش موجود يرجع لمكة بدل ما يفضل ساكت. */
  private fun assetName(sound: String, variant: String): String {
    val suffix = if (variant == "short") "-short" else ""
    val candidates = listOf("adhan/$sound$suffix.m4a", "adhan/$sound.m4a", "adhan/haram$suffix.m4a", "adhan/haram.m4a")
    return candidates.firstOrNull { name -> try { assets.open(name).close(); true } catch (_: Exception) { false } } ?: "adhan/haram.m4a"
  }

  /**
   * الصوت اللي المستخدم نزّله من المكتبة بيتخزّن في filesDir/adhan بنفس اسم الملف،
   * وبيتقدّم على المضمّن — عشان الأذان يشتغل والتطبيق مقفول ومن غير إنترنت.
   */
  private fun localFile(sound: String, variant: String): java.io.File? {
    val suffix = if (variant == "short") "-short" else ""
    val dir = java.io.File(filesDir, "adhan")
    return listOf(java.io.File(dir, "$sound$suffix.m4a"), java.io.File(dir, "$sound.m4a"))
      .firstOrNull { it.isFile && it.length() > 0L }
  }

  private fun play(sound: String, variant: String) {
    val asset = assetName(sound, variant)
    val local = localFile(sound, variant)
    try {
      player = MediaPlayer().apply {
        setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
        if (local != null) setDataSource(local.absolutePath)
        else assets.openFd(asset).use { fd -> setDataSource(fd.fileDescriptor, fd.startOffset, fd.length) }
        setOnCompletionListener { stopPlayback() }
        prepare()
        start()
      }
      requestFocus()
    } catch (_: Exception) {
      stopPlayback()
    }
  }

  private fun requestFocus() {
    audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
        .build()
      focusRequest = request
      audioManager?.requestAudioFocus(request)
    }
  }

  private fun stopPlayback() {
    try {
      player?.stop()
    } catch (_: Exception) {
      /* Already stopped. */
    }
    player?.release()
    player = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) focusRequest?.let { audioManager?.abandonAudioFocusRequest(it) }
    stopForeground(true)
    stopSelf()
  }

  private fun buildNotification(sound: String): android.app.Notification {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager?.createNotificationChannel(NotificationChannel(CHANNEL, "الأذان", NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null); enableVibration(false) })
    }
    val stop = PendingIntent.getService(this, 1, Intent(this, OmniAdhanService::class.java).apply { action = ACTION_STOP }, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 2, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    val builder = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_lock_silent_mode_off)
      .setContentTitle("الأذان")
      .setContentText("بيشتغل دلوقتي — تقدر توقفه من هنا")
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setOngoing(true)
      .addAction(0, "إيقاف الأذان", stop)
    if (open != null) builder.setContentIntent(open)
    return builder.build()
  }
}
