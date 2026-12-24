package store.cookpool.app.design

import androidx.compose.animation.*
import androidx.compose.animation.core.tween
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// A card or row opens into the page it stands for, and closes back into it. Both
// sides name the same key: "recipe/<id>/<where it was opened from>".

@OptIn(ExperimentalSharedTransitionApi::class) val LocalShared = compositionLocalOf<SharedTransitionScope?> { null }
val LocalVisible = compositionLocalOf<AnimatedVisibilityScope?> { null }

private val NEAR = androidx.compose.ui.geometry.Rect(1f, 1f, 1f, 1f)
/** On the card and on the page: they share these bounds. The page lies on top and stays solid until it has nearly reached the card again. */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable fun Modifier.morph(key: String?, corner: Dp = 28.dp, page: Boolean = false): Modifier {
    val shared = LocalShared.current; val visible = LocalVisible.current
    if (key == null || shared == null || visible == null || Motion.still) return this
    return with(shared) {
        this@morph.sharedBounds(rememberSharedContentState(key), visible, enter = fadeIn(tween(if (page) 90 else 0)), exit = if (page) fadeOut(tween(110, 170)) else fadeOut(tween(200)),
            zIndexInOverlay = if (page) 0.5f else 0f, boundsTransform = { _, _ -> Motion.zoom(NEAR) }, resizeMode = SharedTransitionScope.ResizeMode.scaleToBounds(ContentScale.FillWidth, Alignment.TopCenter),
            clipInOverlayDuringTransition = OverlayClip(RoundedCornerShape(corner)))
    }
}
/** The one thing that travels from the card to the page: its picture or its round icon. Put it before size and clip. */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable fun Modifier.travel(key: String?, shape: Shape = CircleShape): Modifier {
    val shared = LocalShared.current; val visible = LocalVisible.current
    if (key == null || shared == null || visible == null || Motion.still) return this
    return with(shared) { this@travel.sharedElement(rememberSharedContentState(key), visible, boundsTransform = { _, _ -> Motion.zoom(NEAR) }, zIndexInOverlay = 0.7f, clipInOverlayDuringTransition = OverlayClip(shape)) }
}
/** A title that travels and grows: two sizes of the same words. It passes behind the picture. */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable fun Modifier.travelText(key: String?): Modifier {
    val shared = LocalShared.current; val visible = LocalVisible.current
    if (key == null || shared == null || visible == null || Motion.still) return this
    return with(shared) { this@travelText.sharedBounds(rememberSharedContentState(key), visible, enter = fadeIn(tween(120)), exit = fadeOut(tween(120)), boundsTransform = { _, _ -> Motion.zoom(NEAR) }, zIndexInOverlay = 0.6f,
        resizeMode = SharedTransitionScope.ResizeMode.scaleToBounds(ContentScale.FillWidth, Alignment.TopStart)) }
}
