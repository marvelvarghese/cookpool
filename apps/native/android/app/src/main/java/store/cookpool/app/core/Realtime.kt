package store.cookpool.app.core

import java.util.concurrent.TimeUnit
import kotlin.math.min
import kotlin.math.pow
import kotlin.random.Random
import kotlinx.coroutines.*
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

/**
 * A kitchen's live channel: what anyone does there arrives as a small event, and
 * [changed] is the moment to read again. Events carry no data and aren't kept, so
 * it also runs (with null) after each reconnection, for whatever was missed.
 * Same protocol as the website's lib/kitchen-live.ts. Personal has no channel.
 */
class Realtime(private val api: Api, private val kitchen: String, private val scope: CoroutineScope, private val changed: (LiveEvent?) -> Unit) {
    private var job: Job? = null
    private val http = api.http.newBuilder().callTimeout(0, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).build()

    fun start() {
        if (job?.isActive == true) return
        job = scope.launch {
            var attempt = 0; var before = false
            while (isActive) {
                val opened = try { listen(before) } catch (e: ApiError) {
                    // Signed out, or no longer in this kitchen: the next read says so.
                    if (e.status in listOf(401, 403, 404)) return@launch
                    false
                }
                before = before || opened
                attempt = if (opened) 1 else attempt + 1
                delay((min(30.0, 2.0.pow(attempt)) * Random.nextDouble(0.5, 1.0) * 1000).toLong())
            }
        }
    }
    fun stop() { job?.cancel(); job = null }

    /** One connection, until it drops. True when it opened. */
    private suspend fun listen(again: Boolean): Boolean {
        val ticket = api.liveTicket(kitchen)
        val done = CompletableDeferred<Unit>()
        var opened = false; var heard = System.nanoTime()
        val ws = http.newWebSocket(Request.Builder().url(api.base + ticket.path).build(), object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) { opened = true; heard = System.nanoTime(); if (again) scope.launch { changed(null) } }
            override fun onMessage(webSocket: WebSocket, text: String) {
                heard = System.nanoTime()
                if (text == "pong") return
                val e = runCatching { json.decodeFromString<LiveEvent>(text) }.getOrNull() ?: return
                scope.launch { changed(e) }
            }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); done.complete(Unit) }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) { done.complete(Unit) }
        })
        // A phone that changed networks may never hear of the drop: no pong means it is gone.
        val beat = scope.launch { while (isActive) { delay(25_000); if (System.nanoTime() - heard > 60_000_000_000) done.complete(Unit) else ws.send("ping") } }
        try { done.await() } finally { beat.cancel(); ws.cancel() }
        return opened
    }
}
