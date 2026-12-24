package store.cookpool.app.design

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import store.cookpool.app.core.Haptics

// The chef's hat is the app's one piece of character: its crown puffs up as you pull, and beats while the kitchen loads.

private val crown by lazy { PathParser().parsePathString("M17 17v-2.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V17").toPath() }
private val band by lazy { PathParser().parsePathString("M6 17h12v3a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z").toPath() }

/** [puff] is the crown's height from its band: 1 is the logo's. Read while drawing, so it animates without recomposing. */
@Composable fun Hat(size: Dp, modifier: Modifier = Modifier, color: Color = P.ink, puff: () -> Float = { 1f }) = Canvas(modifier.size(size)) {
    val k = this.size.width / 24; val line = Stroke(2f, cap = StrokeCap.Round, join = StrokeJoin.Round)
    // The outline is scaled, not the pen: a squashed hat keeps its line.
    withTransform({ scale(k, k, Offset.Zero) }) {
        val tall = Path().apply { addPath(crown); transform(Matrix().apply { translate(0f, 17f); scale(1f, puff().coerceIn(0.05f, 1.6f)); translate(0f, -17f) }) }
        drawPath(tall, color, style = line); drawPath(band, color, style = line)
    }
}
/** The logo: a white hat on its brown tile. */
@Composable fun Logo(size: Dp, modifier: Modifier = Modifier, puff: () -> Float = { 1f }) = Box(modifier.size(size).background(Brand, RoundedCornerShape(size * 0.28f)), Alignment.Center) { Hat(size * 0.62f, color = Color.White, puff = puff) }

/** While the app opens: the hat dips and puffs once. It is drawn where the system's splash left it. */
@Composable fun Splash() {
    val puff = remember { Animatable(1f) }
    LaunchedEffect(Unit) { if (!Motion.still) { delay(120); puff.animateTo(0.7f, tween(140)); puff.animateTo(1f, Motion.snap()) } }
    Box(Modifier.fillMaxSize().background(P.page), Alignment.Center) { Logo(108.dp) { puff.value } }
}

/** Pull 150 dp down and let go. The crown goes from 30% to 115% as you pull, then beats until [refresh] is done. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun HatPull(refresh: suspend () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, content: @Composable BoxScope.() -> Unit) {
    var on by remember { mutableStateOf(false) }; val scope = rememberCoroutineScope(); val state = rememberPullToRefreshState()
    LaunchedEffect(state) { var past = false; snapshotFlow { state.distanceFraction >= 1f }.collect { now -> if (now && !past && !on) Haptics.pull(); past = now } }
    // The system counts half of the finger's travel, so 75 dp is 150 of it.
    Box(modifier.pullToRefresh(on, state, enabled, 75.dp) { on = true; scope.launch { try { refresh() } finally { on = false } } }) {
        content()
        val beat = if (on && !Motion.still) rememberInfiniteTransition(label = "beat").animateFloat(0.55f, 1.1f, infiniteRepeatable(tween(240, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "beat") else null
        Box(Modifier.align(Alignment.TopCenter).graphicsLayer {
            val f = state.distanceFraction; translationY = (-52 + f.coerceAtMost(1.4f) * 68) * density; alpha = (f * 3).coerceIn(0f, 1f); shadowElevation = if (f > 0) 6.dp.toPx() else 0f; shape = CircleShape
        }.size(44.dp).background(P.raised, CircleShape), Alignment.Center) { Hat(24.dp) { beat?.value ?: (0.3f + state.distanceFraction.coerceIn(0f, 1f) * 0.85f) } }
    }
}
