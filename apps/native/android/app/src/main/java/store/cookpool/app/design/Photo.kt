package store.cookpool.app.design

import android.content.Context
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import okhttp3.Cache
import okhttp3.CacheControl
import okhttp3.OkHttpClient
import okhttp3.Request
import store.cookpool.app.R

/** Dish photos, from where the website loads them, kept on the phone: 60 MB on disk, a few dozen ready to draw. One copy serves the row and the page, so it can travel between them. */
object Photos {
    private var http: OkHttpClient? = null
    private val ready = object : LruCache<String, ImageBitmap>(64 * 1024) { override fun sizeOf(key: String, v: ImageBitmap) = v.width * v.height / 256 }
    private val few = Semaphore(4)
    fun open(c: Context) { http = OkHttpClient.Builder().cache(Cache(File(c.cacheDir, "photos"), 60L * 1024 * 1024)).callTimeout(25, TimeUnit.SECONDS).build() }
    fun now(url: String?) = url?.let(ready::get)
    /** No account details go with it: this is a public picture on another server. */
    suspend fun load(url: String): ImageBitmap? = ready.get(url) ?: few.withPermit { withContext(Dispatchers.IO) { ready.get(url) ?: runCatching {
        val old = CacheControl.Builder().maxStale(365, TimeUnit.DAYS).build()
        val bytes = http!!.newCall(Request.Builder().url(url).cacheControl(old).build()).execute().use { check(it.isSuccessful); it.body.bytes() }
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }; BitmapFactory.decodeByteArray(bytes, 0, bytes.size, size)
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inPreferredConfig = android.graphics.Bitmap.Config.HARDWARE; inSampleSize = (maxOf(size.outWidth, size.outHeight) / 1080).coerceAtLeast(1) })!!.asImageBitmap().also { it.prepareToDraw(); ready.put(url, it) }
    }.getOrNull() } }
}

/** A photo that fills its box, or a pot on the logo's brown while there is none. */
@Composable fun Photo(url: String?, modifier: Modifier = Modifier, label: String? = null) {
    var shot by remember(url) { mutableStateOf(Photos.now(url)) }; val a = remember(url) { Animatable(if (shot == null) 0f else 1f) }
    LaunchedEffect(url) { if (url != null && shot == null) { shot = Photos.load(url); if (shot != null) a.animateTo(1f, Motion.fade()) } }
    Box(modifier.clearAndSetSemantics { label?.let { contentDescription = it } }) {
        if (a.value < 1f) BoxWithConstraints(Modifier.fillMaxSize().background(Brush.linearGradient(listOf(Color(0xFF8C6239), Color(0xFF6F4E37), Color(0xFF2B2118)))), Alignment.Center) { Glyph(R.drawable.ic_pot, size = minOf(maxHeight * 0.42f, 72.dp), tint = Color.White.copy(alpha = 0.3f)) }
        shot?.let { Image(it, null, Modifier.fillMaxSize().graphicsLayer { alpha = a.value }, contentScale = ContentScale.Crop) }
    }
}
