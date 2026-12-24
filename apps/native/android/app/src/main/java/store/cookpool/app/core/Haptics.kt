package store.cookpool.app.core

import android.view.View
import androidx.core.view.HapticFeedbackConstantsCompat as H
import androidx.core.view.ViewCompat

/**
 * The spec's haptics table, one helper per row, all of it the system's own
 * feedback so a phone plays what its maker tuned and follows the reader's
 * settings. Call on the frame the thing happens; never two at once; none for
 * plain navigation (push, open, sheet). A finished timer rings through its
 * notification channel, not here.
 */
object Haptics {
    private var view: View? = null
    fun attach(v: View) { view = v }
    private fun give(kind: Int) { view?.let { ViewCompat.performHapticFeedback(it, kind) } }

    /** Change tab. */ fun tab() = give(H.SEGMENT_TICK)
    /** Back, once it will go back. Android gives this one itself during its back gesture; only for drags of our own. */
    fun back() = give(H.GESTURE_THRESHOLD_ACTIVATE)
    /** Add items opens. */ fun add() = give(H.CONTEXT_CLICK)
    /** The item drawer reaches a stop. */ fun drawer() = give(H.SEGMENT_TICK)
    /** Take the photo. */ fun shutter() = give(H.CONTEXT_CLICK)
    /** The camera finds the bill or the item. */ fun edges() = give(H.SEGMENT_TICK)
    /** The photo has been read. */ fun read() = give(H.CONFIRM)
    /** Swipe a pantry item: each step of the amount. */ fun measure() = give(H.SEGMENT_FREQUENT_TICK)
    /** Let go, and the amount is logged. */ fun used() = give(H.CONFIRM)
    /** A step up or down in an amount. */ fun key() = give(H.SEGMENT_TICK)
    /** Make more or less of a recipe. */ fun scale() = give(H.SEGMENT_TICK)
    /** Tick an ingredient, a filter, a person. */ fun tick() = give(H.SEGMENT_TICK)
    /** Next or previous cooking step. */ fun step() = give(H.SEGMENT_TICK)
    /** Start, pause or resume a timer. */ fun timer(on: Boolean) = toggle(on)
    /** Count a cooker whistle. */ fun whistle() = give(H.VIRTUAL_KEY)
    /** Drag the level; [mark] at empty, ¼, ½, ¾ and full. */ fun level(mark: Boolean) = give(if (mark) H.SEGMENT_TICK else H.SEGMENT_FREQUENT_TICK)
    /** Press and hold an item or an activity row. */ fun menu() = give(H.LONG_PRESS)
    /** Swipe an activity row far enough to delete it. Once per gesture, again only after going back past it. */
    fun swipe() = give(H.GESTURE_THRESHOLD_ACTIVATE)
    /** Something is deleted or discarded. */ fun delete() = give(H.CONFIRM)
    /** Saved, cooked, sent, bought. */ fun save() = give(H.CONFIRM)
    /** Yum, follow, bookmark. */ fun yum(on: Boolean) = toggle(on)
    /** Switch a setting. */ fun toggle(on: Boolean) = give(if (on) H.TOGGLE_ON else H.TOGGLE_OFF)
    /** Pull to refresh has gone far enough. */ fun pull() = give(H.GESTURE_THRESHOLD_ACTIVATE)
    /** Something was not saved. */ fun error() = give(H.REJECT)
}
