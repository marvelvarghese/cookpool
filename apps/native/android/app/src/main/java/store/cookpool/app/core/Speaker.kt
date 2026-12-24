package store.cookpool.app.core

import android.content.Context
import android.speech.tts.*
import java.util.Locale
import kotlinx.coroutines.*

/** Reads a step aloud with the phone's own voice. The engine is another app: it can be missing, hang or crash, and then [say] calls failed, once, and nothing else happens. */
class Speaker(private val c: Context) {
    private var tts: TextToSpeech? = null; private var ready = false
    private val scope = MainScope(); private var wait: Job? = null; private var no: (() -> Unit)? = null
    fun say(text: String, failed: () -> Unit) {
        no = failed; wait?.cancel()
        wait = scope.launch { delay(6000); fail() }
        if (ready) speak(text) else { close(false); runCatching { tts = TextToSpeech(c.applicationContext) { status -> scope.launch { if (status == TextToSpeech.SUCCESS) { ready = true; speak(text) } else fail() } } }.onFailure { fail() } }
    }
    private fun speak(text: String) { val t = tts ?: return fail()
        runCatching {
            // The recipes are in English, whatever the phone speaks.
            if (Locale.getDefault().language != "en") t.setLanguage(Locale.US)
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) { wait?.cancel(); no = null }
                override fun onDone(id: String?) {}
                @Deprecated("Deprecated in Java") override fun onError(id: String?) { scope.launch { fail() } }
                override fun onError(id: String?, code: Int) { scope.launch { fail() } }
            })
            check(t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "step") == TextToSpeech.SUCCESS)
        }.onFailure { fail() }
    }
    /** The next try gets a new connection. */
    private fun fail() { wait?.cancel(); val f = no; no = null; close(false); f?.invoke() }
    fun hush() { wait?.cancel(); no = null; runCatching { tts?.stop() } }
    fun close(forGood: Boolean = true) { ready = false; val t = tts; tts = null; runCatching { t?.stop() }; runCatching { t?.shutdown() }; if (forGood) scope.cancel() }
}
