package store.cookpool.app.core

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.media.*
import android.os.*
import androidx.compose.runtime.*
import androidx.core.app.*
import androidx.core.content.ContextCompat
import kotlinx.coroutines.*
import kotlinx.serialization.Serializable
import store.cookpool.app.MainActivity
import store.cookpool.app.R

/** A step's timer. It runs until [endsAt] (the phone's clock, in milliseconds), or waits with [left]. Once it [rang] it stays until someone says Done. */
@Serializable data class StepTimer(val id: Int, val recipe: String, val step: Int, val dish: String, val what: String, val total: Long, val endsAt: Long? = null, val left: Long? = null, val rang: Boolean = false) {
    val running get() = endsAt != null && !rang
    fun left(now: Long) = if (rang) 0 else (endsAt?.minus(now) ?: left ?: 0).coerceAtLeast(0)
}

/**
 * The timers of what is being cooked. They are kept on the phone, and each has an alarm of the system's, so they ring with the
 * app closed and after a restart. The alarm is exact when the person allows that; without, Android may let it wait a few minutes
 * while the phone sleeps. Without notifications, the phone buzzes and plays its alarm sound for a few seconds instead.
 */
object CookTimers {
    var all by mutableStateOf<List<StepTimer>>(emptyList()); private set
    private lateinit var app: Context
    private val scope = MainScope(); private var next: Job? = null
    private val alarms get() = app.getSystemService(AlarmManager::class.java)
    private val notes get() = NotificationManagerCompat.from(app)
    private val buzz = longArrayOf(0, 700, 300, 700, 300, 700)
    private const val RING = "timer.ring"; private const val RUNNING = "timer.running"

    fun open(c: Context) {
        app = c.applicationContext
        notes.createNotificationChannelsCompat(listOf(
            NotificationChannelCompat.Builder(RING, NotificationManagerCompat.IMPORTANCE_HIGH).setName("Timer finished").setDescription("Rings when a cooking step’s time is up").setVibrationEnabled(true).setVibrationPattern(buzz)
                .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build(),
            NotificationChannelCompat.Builder(RUNNING, NotificationManagerCompat.IMPORTANCE_LOW).setName("Running timers").setDescription("Counts down while you cook").setShowBadge(false).build()))
        all = Prefs.text("cook.timers")?.let { runCatching { json.decodeFromString<List<StepTimer>>(it) }.getOrNull() }.orEmpty().filter { !it.rang || (it.endsAt ?: 0) > System.currentTimeMillis() - 6 * 3_600_000 }
        all.forEach(::arm); await()
    }
    val allowed get() = notes.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
    /** Whether the system lets it ring to the second while the phone sleeps. */
    val exact get() = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()

    fun of(recipe: String, step: Int) = all.firstOrNull { it.recipe == recipe && it.step == step }
    /** False when that step's timer is there already. */
    fun start(recipe: String, step: Int, dish: String, what: String, seconds: Int): Boolean {
        if (of(recipe, step) != null) return false
        val ms = seconds * 1000L; val t = StepTimer((all.maxOfOrNull { it.id } ?: 0) + 1, recipe, step, dish, what, ms, System.currentTimeMillis() + ms)
        keep(all + t); arm(t); return true
    }
    fun pause(id: Int) = change(id) { if (it.running) it.copy(left = it.left(System.currentTimeMillis()), endsAt = null) else it }
    fun resume(id: Int) = change(id) { t -> t.left?.let { t.copy(endsAt = System.currentTimeMillis() + it, left = null) } ?: t }
    fun more(id: Int) = change(id) { t -> val left = t.left(System.currentTimeMillis()) + 60_000; t.copy(total = maxOf(t.total, left), endsAt = System.currentTimeMillis() + left, left = null, rang = false) }
    fun stop(id: Int) { all.firstOrNull { it.id == id }?.let(::disarm); keep(all.filter { it.id != id }) }
    fun stopAll(recipe: String) = all.filter { it.recipe == recipe }.forEach { stop(it.id) }
    fun clear() = all.forEach { stop(it.id) }
    /** Permissions changed, or the app was updated: set every alarm again. */
    fun again() { all.forEach(::arm); await() }

    private fun change(id: Int, f: (StepTimer) -> StepTimer) { val old = all.firstOrNull { it.id == id } ?: return; val new = f(old); if (new == old) return; keep(all.map { if (it.id == id) new else it }); disarm(old); arm(new) }
    private fun keep(l: List<StepTimer>) { all = l; Prefs.text("cook.timers", if (l.isEmpty()) null else json.encodeToString(l)); await() }
    /** While the app is alive it needs no alarm to be on time. */
    private fun await() { next?.cancel(); val t = all.filter { it.running }.minByOrNull { it.endsAt!! } ?: return; next = scope.launch { delay((t.endsAt!! - System.currentTimeMillis()).coerceAtLeast(0)); ring(t.id) } }

    private fun signal(id: Int, what: String) = PendingIntent.getBroadcast(app, id, Intent(app, TimerReceiver::class.java).setAction(what).putExtra("id", id).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    private fun arm(t: StepTimer) {
        if (t.rang) return; val end = t.endsAt
        if (end != null) runCatching { if (exact) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, signal(t.id, "ring")) else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, signal(t.id, "ring")) }
        post(t.id, note(t, RUNNING).setContentTitle(t.what).setContentText(if (end != null) t.dish else "Paused · ${clock(t.left ?: 0)} left").setOngoing(true).setSilent(true).setRequestPromotedOngoing(true).setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .apply { if (end != null) setWhen(end).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true) else setShowWhen(false) }
            .addAction(0, if (end != null) "Pause" else "Resume", signal(t.id, if (end != null) "pause" else "resume")).addAction(0, "Stop", signal(t.id, "stop")))
    }
    private fun disarm(t: StepTimer) { alarms.cancel(signal(t.id, "ring")); notes.cancel(t.id) }
    private fun note(t: StepTimer, channel: String) = NotificationCompat.Builder(app, channel).setSmallIcon(R.drawable.ic_timer).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setContentIntent(PendingIntent.getActivity(app, t.id, Intent(app, MainActivity::class.java).putExtra("url", if (Prefs.cooking?.contains(t.recipe) == true) "/cook/session" else "/recipes/${t.recipe}").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    @android.annotation.SuppressLint("MissingPermission") private fun post(id: Int, n: NotificationCompat.Builder) { if (allowed) runCatching { notes.notify(id, n.build()) } }

    /** Rings once, whoever gets here first. True when the caller has to make the noise itself. */
    fun ring(id: Int): Boolean {
        val t = all.firstOrNull { it.id == id }; val late = System.currentTimeMillis() - (t?.endsAt ?: Long.MAX_VALUE)
        if (t == null || !t.running || late < -400) { await(); return false }
        alarms.cancel(signal(id, "ring")); keep(all.map { if (it.id == id) it.copy(rang = true) else it })
        notes.cancel(id)
        // The phone was off for hours: the timer says so in the app, without a noise about it now.
        if (late > 3_600_000) return false
        if (allowed && notes.getNotificationChannelCompat(RING)?.importance != NotificationManagerCompat.IMPORTANCE_NONE) {
            post(id, note(t, RING).setContentTitle("Time’s up: ${t.what}").setContentText("${t.dish} · step ${t.step + 1}").setPriority(NotificationCompat.PRIORITY_MAX).setCategory(NotificationCompat.CATEGORY_ALARM).addAction(0, "+1 min", signal(id, "more")).addAction(0, "Stop", signal(id, "stop")))
            return false
        }
        noise(); return true
    }
    /** For a phone that lets CookPool post nothing. */
    private fun noise() { runCatching {
        val v = if (Build.VERSION.SDK_INT >= 31) app.getSystemService(VibratorManager::class.java).defaultVibrator else @Suppress("DEPRECATION") app.getSystemService(Vibrator::class.java)
        v.vibrate(VibrationEffect.createWaveform(buzz, -1))
        val r = RingtoneManager.getRingtone(app, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)) ?: return
        r.audioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(); r.play(); scope.launch { delay(6000); runCatching { r.stop() } }
    } }
}

/** An alarm that went off, a button on a timer's notification, or the phone after a restart. */
class TimerReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { val id = i.getIntExtra("id", 0)
        when (i.action) {
            // The noise takes a few seconds, and Android must not put the app away meanwhile.
            "ring" -> if (CookTimers.ring(id)) { val hold = goAsync(); Handler(Looper.getMainLooper()).postDelayed({ hold.finish() }, 6500) }
            "pause" -> CookTimers.pause(id); "resume" -> CookTimers.resume(id); "more" -> CookTimers.more(id); "stop" -> CookTimers.stop(id)
            else -> CookTimers.again()
        }
    }
}
