package store.cookpool.app.screens

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import android.util.Base64
import androidx.camera.core.*
import androidx.camera.core.Preview
import androidx.camera.lifecycle.*
import androidx.camera.view.PreviewView
import androidx.compose.runtime.*
import androidx.core.content.ContextCompat
import androidx.lifecycle.*
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.*
import store.cookpool.app.core.*

/**
 * The camera for bills. Binding it is the slow part and holds up the main thread, so it is done once, while nothing moves, and
 * kept; with its own lifecycle, showing it only opens the camera, which happens on other threads. Closed, it holds no camera.
 */
object Lens : LifecycleOwner {
    private val life = LifecycleRegistry(this); override val lifecycle: Lifecycle get() = life
    private val preview by lazy { Preview.Builder().build() }; private val capture by lazy { ImageCapture.Builder().build() }
    private val turn = Mutex()
    var camera by mutableStateOf<Camera?>(null); private set

    fun allowed(c: Context) = ContextCompat.checkSelfPermission(c, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    /** False when this phone has no camera to give. */
    suspend fun warm(c: Context): Boolean = turn.withLock {
        if (camera != null) return@withLock true
        if (!allowed(c)) return@withLock false
        try { val p = ProcessCameraProvider.awaitInstance(c.applicationContext); life.currentState = Lifecycle.State.CREATED; camera = p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, capture); true } catch (e: CancellationException) { throw e } catch (e: Exception) { false }
    }
    fun show(v: PreviewView) { v.display?.rotation?.let { capture.targetRotation = it }; preview.surfaceProvider = v.surfaceProvider; life.currentState = Lifecycle.State.RESUMED }
    fun hide() { if (life.currentState.isAtLeast(Lifecycle.State.STARTED)) life.currentState = Lifecycle.State.CREATED }
    fun torch(on: Boolean) { camera?.cameraControl?.enableTorch(on) }
    val hasTorch get() = camera?.cameraInfo?.hasFlashUnit() == true
    /** The photo, the right way up. */
    suspend fun shoot(c: Context): Bitmap = suspendCancellableCoroutine { go -> capture.takePicture(ContextCompat.getMainExecutor(c), object : ImageCapture.OnImageCapturedCallback() {
        override fun onCaptureSuccess(image: ImageProxy) { val r = runCatching { image.use { BillFile.turned(it.toBitmap(), it.imageInfo.rotationDegrees) } }; if (go.isActive) r.fold(go::resume, go::resumeWithException) }
        override fun onError(e: ImageCaptureException) { if (go.isActive) go.resumeWithException(e) }
    }) }
}

/** A bill's photo, on its way to be read. */
object BillFile {
    fun turned(b: Bitmap, degrees: Int): Bitmap = if (degrees % 360 == 0) b else Bitmap.createBitmap(b, 0, 0, b.width, b.height, Matrix().apply { postRotate(degrees.toFloat()) }, true)
    /** A picked photo, the right way up and no bigger than it needs to be; null when it can't be opened. */
    suspend fun open(c: Context, u: Uri): Bitmap? = withContext(Dispatchers.IO) { runCatching {
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }; c.contentResolver.openInputStream(u)!!.use { BitmapFactory.decodeStream(it, null, size) }
        var k = 1; while (maxOf(size.outWidth, size.outHeight) / (k * 2) >= 1200) k *= 2
        val b = c.contentResolver.openInputStream(u)!!.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = k }) }!!
        val way = runCatching { c.contentResolver.openInputStream(u)!!.use { android.media.ExifInterface(it).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1) } }.getOrDefault(1)
        turned(b, when (way) { 3 -> 180; 6 -> 90; 8 -> 270; else -> 0 })
    }.getOrNull() }
    /** JPEG in base64, as small as the server wants it; null when no try fits. */
    suspend fun encode(b: Bitmap): String? = withContext(Dispatchers.Default) { for (t in BillPhoto.tries(b.width, b.height)) { ensureActive(); val out = ByteArrayOutputStream()
        // A photo may have see-through parts: they become white, as on the website.
        val small = Bitmap.createBitmap(t.width, t.height, Bitmap.Config.ARGB_8888); Canvas(small).apply { drawColor(Color.WHITE); drawBitmap(b, null, Rect(0, 0, t.width, t.height), Paint(Paint.FILTER_BITMAP_FLAG)) }
        small.compress(Bitmap.CompressFormat.JPEG, t.quality, out); small.recycle(); if (BillPhoto.fits(out.size())) return@withContext Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP) }; null }
    /** What went wrong, in words that say what to do next. */
    fun problem(e: ApiError) = when { e.offline -> "You’re offline. Photos can’t be read; tick items below"; e.status == 429 -> "That’s a lot of scans this hour. Try again later"; e.reason == "not_a_receipt" || e.code == "not_a_receipt" -> "That doesn’t look like a receipt. Retake, or add by hand"; e.status == 503 -> "Can’t reach SplitEco. Retake, or add by hand"; else -> "Couldn’t read this receipt. Retake, or add by hand" }
}
