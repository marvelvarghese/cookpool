package store.cookpool.app.core

import java.io.IOException
import java.io.InterruptedIOException
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import store.cookpool.app.BuildConfig

/** What went wrong, in words to show. Status 0 is the phone's side: no network, or too slow. */
class ApiError(val code: String, override val message: String, val status: Int, val details: JsonObject = JsonObject(emptyMap())) : Exception(message) {
    /** The rule that refused it, such as "insufficient_stock" or "ask_first". */
    val reason get() = (details["reason"] as? JsonPrimitive)?.contentOrNull
    /** What each field got wrong, by the name it was sent under. */
    val fields: Map<String, String> get() = (details["fields"] as? JsonObject)?.mapNotNull { (k, v) -> ((v as? JsonArray)?.firstOrNull() as? JsonPrimitive)?.contentOrNull?.let { k to it } }?.toMap() ?: emptyMap()
    val offline get() = status == 0
    fun number(k: String) = (details[k] as? JsonPrimitive)?.longOrNull
    fun text(k: String) = (details[k] as? JsonPrimitive)?.contentOrNull
}

val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; explicitNulls = false }

fun newKey(): String = UUID.randomUUID().toString()

/**
 * One save's idempotency key. While it is unknown whether the server did it (no
 * network, too slow, a 5xx), trying again sends the same key, so nothing is saved
 * twice. After any other answer the key is new: the server repeats its first
 * answer to a key for a day, refusals too. Keep one of these with the form, and
 * pass what is being saved, so a changed form isn't taken for the old one.
 */
class Once {
    private var key = newKey(); private var last: Any? = null
    suspend fun <T> send(what: Any? = null, block: suspend (key: String) -> T): T {
        if (what != last) { key = newKey(); last = what }
        return try { block(key).also { key = newKey() } } catch (e: ApiError) { if (e.status in 1..499) key = newKey(); throw e }
    }
}

/** CookPool's edge API: one envelope in, one envelope out, as packages/sdk speaks it. The routes are in KitchenApi.kt. */
class Api(val base: String = BuildConfig.API_BASE) {
    val http: OkHttpClient = OkHttpClient.Builder().callTimeout(20, TimeUnit.SECONDS).build()
    @Volatile var token: String? = null

    suspend inline fun <reified T> get(path: String, vararg query: Pair<String, Any?>): T = decode(call("GET", path, query.toList(), null, null))
    /** A write. A POST without a body sends {}. */
    suspend inline fun <reified T> send(method: String, path: String, body: JsonElement? = null, key: String? = newKey(), seconds: Int = 20): T = decode(call(method, path, emptyList(), body, key, seconds))

    suspend inline fun <reified T> decode(text: String): T = withContext(Dispatchers.Default) {
        try { json.decodeFromJsonElement<T>(json.parseToJsonElement(text).jsonObject.getValue("data")) }
        catch (e: Exception) { if (e is IllegalArgumentException || e is NoSuchElementException) throw ApiError("unreadable", "CookPool answered in a way this version doesn't understand. Try updating the app.", 520) else throw e }
    }

    /** Queries that are null are left out. */
    suspend fun call(method: String, path: String, query: List<Pair<String, Any?>>, body: JsonElement?, key: String?, seconds: Int = 20): String {
        val url = (base + path).toHttpUrl().newBuilder().apply { for ((k, v) in query) if (v != null) addQueryParameter(k, v.toString()) }.build()
        val type = "application/json".toMediaType()
        val payload = body?.toString()?.toRequestBody(type) ?: if (method == "POST" || method == "PUT" || method == "PATCH") "{}".toRequestBody(type) else null
        val request = Request.Builder().url(url).method(method, payload).header("accept", "application/json").header("x-request-id", "req_" + newKey().replace("-", "")).apply {
            token?.let { header("authorization", "Bearer $it") }
            key?.let { header("idempotency-key", it) }
        }.build()
        val client = if (seconds == 20) http else http.newBuilder().callTimeout(seconds.toLong(), TimeUnit.SECONDS).build()
        val res = try { client.newCall(request).await() } catch (e: IOException) { throw lost(e) }
        return withContext(Dispatchers.IO) {
            res.use {
                val text = try { it.body.string() } catch (e: IOException) { throw lost(e) }
                if (!it.isSuccessful) throw refused(it.code, text, it.header("retry-after")?.toLongOrNull())
                text
            }
        }
    }
    private fun lost(e: IOException) = if (e is InterruptedIOException) ApiError("timeout", "That took too long. Try again.", 0) else ApiError("offline", "You're offline. Check your connection and try again.", 0)
}

/** An error answer in words: the server's own, except where those say nothing to a person. */
internal fun refused(status: Int, text: String, retryAfter: Long? = null): ApiError {
    val e = runCatching { json.parseToJsonElement(text).jsonObject.getValue("error").jsonObject }.getOrNull()
    val code = (e?.get("code") as? JsonPrimitive)?.contentOrNull ?: "http_$status"
    val said = (e?.get("message") as? JsonPrimitive)?.contentOrNull
    val got = ApiError(code, said ?: "Something went wrong. Try again.", status, e?.get("details") as? JsonObject ?: JsonObject(emptyMap()))
    val better = when {
        status >= 500 -> "CookPool can't be reached right now. Try again in a moment."
        status == 429 && got.reason == null -> if (retryAfter != null) "Too much at once. Try again in $retryAfter s." else "Too much at once. Try again in a minute."
        code == "validation_failed" -> got.fields.entries.firstOrNull()?.let { (k, v) -> "${k.words()}: $v" }
        else -> null
    }
    return if (better == null) got else ApiError(code, better, status, got.details)
}
/** "priceMinor" as "Price". */
private fun String.words() = substringAfterLast('.').removeSuffix("Minor").replace(Regex("([a-z])([A-Z])"), "$1 $2").lowercase().replaceFirstChar(Char::uppercase)

private suspend fun Call.await(): Response = suspendCancellableCoroutine { c ->
    c.invokeOnCancellation { cancel() }
    enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) { if (!c.isCancelled) c.resumeWithException(e) }
        // A screen that left first ends up here on the main thread, and closing reads what is left of the answer from the network.
        override fun onResponse(call: Call, response: Response) { c.resume(response) { _, r, _ -> kotlin.concurrent.thread { runCatching { r.close() } } } }
    })
}
