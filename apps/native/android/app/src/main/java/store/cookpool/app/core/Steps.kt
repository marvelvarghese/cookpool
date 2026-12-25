package store.cookpool.app.core

import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToLong

// The sums behind the gestures, with no Android in them, so they can be tested.

/** Holding a plus or minus: after 400 ms it repeats, from every 220 ms down to every 50. */
object Repeat {
    const val HOLD = 400L
    fun gap(n: Int): Long = (220 * 0.86.pow(n)).roundToLong().coerceAtLeast(50)
}

/** Swiping an item right to use some. Quantities are thousandths of the unit shown. */
object Measure {
    const val SLOP = 18f
    /** What the finger's travel is worth: 70% of the row's width past the first 18 dp is all that is left. 0 is not yet, or back to cancel. */
    fun amount(travelDp: Float, widthDp: Float, left: Long, bought: Long, pieces: Boolean): Long {
        val x = travelDp - SLOP
        if (x <= 0 || left <= 0 || widthDp <= 0) return 0
        val k = (x / (widthDp * 0.7f)).coerceAtMost(1f).toDouble()
        if (k >= 1.0) return left
        val step = step(bought, pieces)
        return ((left * k / step).roundToLong() * step).coerceAtLeast(step).coerceAtMost(left)
    }
    /** 1 for pieces and portions, 10 for packs of 500 g or ml and over, 5 below that, 0.1 for very small amounts. */
    fun step(bought: Long, pieces: Boolean): Long = when { pieces -> 1_000; bought >= 500_000 -> 10_000; bought > 10_000 -> 5_000; else -> 100 }
}

/** The item drawer over the camera: three stops, as shares of the height from the top. */
object Drawer {
    val stops = listOf(0.05f, 0.39f, 0.76f)
    const val FULL = 0; const val HALF = 1; const val CAMERA = 2
    /** Where a let-go drawer goes: the stop nearest to where 180 ms more at this speed would take it. */
    fun nearest(y: Float, velocity: Float, height: Float): Int { val to = y + velocity * 0.18f; return stops.indices.minBy { abs(stops[it] * height - to) } }
    /** The camera is this tall while the drawer is at [y] (dp). */
    fun camera(y: Float) = (y + 30).coerceAtLeast(180f)
    fun cameraAlpha(y: Float) = ((y - 44) / 160).coerceIn(0f, 1f)
    fun controlsAlpha(y: Float) = ((y - 44) / 120).coerceIn(0f, 1f)
}

/** An activity row swiped left: past 120 dp it deletes when let go, and past 130 it resists. */
object Swipe {
    const val ARM = 120f
    fun place(dx: Float): Float = dx.coerceAtMost(0f).let { if (it < -130) -130 + (it + 130) * 0.45f else it }
    /** The finger's travel for a row seen at [x], for a drag that catches it on its way. */
    fun pull(x: Float): Float = if (x < -130) -130 + (x + 130) / 0.45f else x.coerceAtMost(0f)
}
