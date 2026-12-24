package store.cookpool.app.design

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import kotlin.math.roundToInt
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import store.cookpool.app.R
import store.cookpool.app.core.*

/**
 * Swipe right to use some: the distance is the amount. The row fills behind the
 * finger while the amount and its cost count up; sliding back under 18 dp
 * cancels, and nothing is logged until you let go. [content] is told what would
 * be left, so its level bar can follow. Amounts are thousandths of the unit shown.
 *
 * [askFirst] ("Ask Meera first") says so instead of a cost. [blocked] is asked on letting go: a reason, and nothing is logged.
 */
@Composable fun SwipeToUse(
    left: Long, bought: Long, pieces: Boolean, words: (Long) -> String, cost: (Long) -> String?, use: (Long) -> Unit, modifier: Modifier = Modifier,
    enabled: Boolean = true, askFirst: String? = null, action: String = "Use some", blocked: () -> String? = { null }, openUse: () -> Unit, content: @Composable (left: Long) -> Unit,
) {
    val x = remember { Animatable(0f) }; val fade = remember { Animatable(1f) }; val scope = rememberCoroutineScope(); val d = LocalDensity.current; val store = LocalStore.current
    var wide by remember { mutableIntStateOf(1) }; var amount by remember { mutableLongStateOf(0L) }; var held by remember { mutableStateOf(false) }
    // Once logged, the list itself has the new level; only the words on the pill stay.
    var logged by remember { mutableStateOf(false) }
    val dragging = held || x.value > 0.5f
    val edge = P.action; val fill = P.raised
    fun put(to: Float) { with(d) { Measure.amount(to.toDp().value, wide.toDp().value, left, bought, pieces) }.let { if (it != amount) { Haptics.measure(); amount = it } } }
    Box(modifier.fillMaxWidth()
        .semantics { if (enabled) customActions = listOf(CustomAccessibilityAction(action) { openUse(); true }) }
        .draggable(rememberDraggableState { by ->
            // At once: a late one would cancel the spring that follows the finger.
            scope.launch(start = CoroutineStart.UNDISPATCHED) { val to = (x.value + by).coerceIn(0f, wide.toFloat()); x.snapTo(to); put(to) }
        }, Orientation.Horizontal, enabled, onDragStarted = { held = true; logged = false; fade.snapTo(1f); put(x.value) }, onDragStopped = { v ->
            held = false
            val a = amount; val why = if (a == 0L) null else blocked()
            if (why != null) { Haptics.error(); amount = 0; store.say(why, true); x.animateTo(0f, Motion.snap()) }
            else if (a == 0L) x.animateTo(0f, Motion.snap(), v.coerceAtMost(0f))
            else { Haptics.used(); scope.launch {
                // The fill runs out to the right; the use is logged on the way, not at the end.
                launch { delay(if (Motion.still) 0 else 140); logged = true; use(a) }
                launch { fade.animateTo(0f, Motion.fade(90)) }
                x.animateTo(wide.toFloat(), Motion.sheet()); x.snapTo(0f); amount = 0; logged = false; fade.snapTo(1f)
            } }
        })
        .drawBehind { wide = size.width.roundToInt(); if (x.value > 0f) {
            drawRect(fill, size = Size(x.value, size.height), alpha = fade.value); drawRect(edge, Offset(x.value - 3.dp.toPx(), 0f), Size(3.dp.toPx(), size.height), fade.value)
        } }) {
        Box(Modifier.graphicsLayer { translationX = (x.value * 0.12f).coerceAtMost(22.dp.toPx()) }) { content(if (logged) left else left - amount) }
        if (dragging) Row(Modifier.align(Alignment.CenterEnd).padding(end = 12.dp).graphicsLayer { alpha = fade.value * (x.value / 12.dp.toPx()).coerceIn(0f, 1f) }.height(44.dp).background(P.action, RoundedCornerShape(22.dp)).padding(horizontal = 16.dp)
            .clearAndSetSemantics { }, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            val s = MaterialTheme.typography.bodyMedium.merge(Digits)
            if (amount == 0L) Text("Let go to cancel", color = P.onAction, style = s, maxLines = 1)
            else { Text(words(amount), color = P.onAction, style = s, fontWeight = FontWeight.SemiBold, maxLines = 1); (askFirst ?: cost(amount))?.let { Text("· $it", color = P.onAction, style = s, maxLines = 1) } }
        }
    }
}

/**
 * Swipe left past 120 dp, let go, and it is gone. The row resists there, says so
 * once with a tap you can feel, and does nothing until you let go. [delete]
 * takes the row out of the list, which closes up; offer Undo with Store.hold or undoable.
 */
@Composable fun SwipeToDelete(delete: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, content: @Composable () -> Unit) {
    val x = remember { Animatable(0f) }; var pull by remember { mutableFloatStateOf(0f) }; val scope = rememberCoroutineScope(); val d = LocalDensity.current
    var armed by remember { mutableStateOf(false) }; var wide by remember { mutableIntStateOf(1) }
    val grow by animateFloatAsState(if (armed) 1f else 0f, Motion.snap(), label = "grow")
    Box(modifier.fillMaxWidth()
        .semantics { if (enabled) customActions = listOf(CustomAccessibilityAction("Delete") { Haptics.delete(); delete(); true }) }
        .draggable(rememberDraggableState { by ->
            pull = (pull + by / d.density).coerceAtMost(0f)
            scope.launch(start = CoroutineStart.UNDISPATCHED) { x.snapTo(Swipe.place(pull) * d.density) }
            val past = pull <= -Swipe.ARM
            if (past && !armed) Haptics.swipe()
            armed = past
        }, Orientation.Horizontal, enabled, onDragStarted = { pull = Swipe.pull(x.value / d.density) }, onDragStopped = { v ->
            // It leaves on its own: a row that is gone must not come back because the list moved.
            if (armed) { Haptics.delete(); scope.launch { x.animateTo(-wide * 1.1f, Motion.page(), v.coerceAtMost(0f)); delete() } } else x.animateTo(0f, Motion.snap(), v)
        })) {
        val red = P.owe; val on = P.page
        Box(Modifier.matchParentSize().drawBehind { wide = size.width.roundToInt(); val far = -x.value; if (far > 0) { val w = far + (size.width - far) * grow.coerceIn(0f, 1f); drawRect(red, Offset(size.width - w, 0f), Size(w, size.height)) } }) {
            if (x.value < -1f) Row(Modifier.align(Alignment.CenterEnd).padding(end = 20.dp).graphicsLayer { val k = 1f + grow * 0.12f; scaleX = k; scaleY = k; alpha = (-x.value / 60.dp.toPx()).coerceIn(0f, 1f) }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Glyph(R.drawable.ic_trash, size = 22.dp, tint = on); if (armed) Text("Delete", color = on, style = MaterialTheme.typography.labelLarge)
            }
        }
        Box(Modifier.offset { IntOffset(x.value.roundToInt(), 0) }.background(LocalCell.current ?: P.card)) { content() }
    }
}
