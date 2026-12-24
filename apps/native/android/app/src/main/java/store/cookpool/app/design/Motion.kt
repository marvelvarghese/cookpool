package store.cookpool.app.design

import android.animation.ValueAnimator
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween

/** The design's five springs and its fades. `near` is how close counts as arrived: without it a spring in pixels runs on unseen for a second. With animations off in the phone's settings, movements jump and only the fades stay. */
object Motion {
    /** Push and pop, the tab indicator. */
    fun <T> page(near: T? = null): FiniteAnimationSpec<T> = move(0.9f, 380f, near)
    /** A card or row into a page and back, level bars. */
    fun <T> zoom(near: T? = null): FiniteAnimationSpec<T> = move(0.8f, 300f, near)
    /** Sheets, the item drawer, pull to refresh. */
    fun <T> sheet(): FiniteAnimationSpec<T> = move(0.8f, 380f)
    /** Menus, snackbars, ticks, found items. */
    fun <T> menu(): FiniteAnimationSpec<T> = move(0.7f, 800f)
    /** Swiped rows, digits, switches, Yum. */
    fun <T> snap(): FiniteAnimationSpec<T> = move(0.6f, 800f)
    fun <T> fade(delay: Int = 0): FiniteAnimationSpec<T> = tween(150, delay)
    /** One tab fading through the other. */
    fun <T> tab(): FiniteAnimationSpec<T> = tween(if (still) 150 else 210, easing = CubicBezierEasing(0.2f, 0f, 0f, 1f))
    /** A page leaving to the side. */
    fun <T> leave(): FiniteAnimationSpec<T> = if (still) snap(0) else tween(240, easing = CubicBezierEasing(0.3f, 0f, 0.8f, 0.2f))

    private fun <T> move(damping: Float, stiffness: Float, near: T? = null): FiniteAnimationSpec<T> = if (still) snap(0) else spring(damping, stiffness, near)
    /** Someone turned animations off: nothing may move by itself, loop or count up. */
    val still get() = !ValueAnimator.areAnimatorsEnabled()
}
