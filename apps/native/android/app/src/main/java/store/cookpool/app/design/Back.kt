package store.cookpool.app.design

import androidx.compose.runtime.*
import androidx.navigationevent.*
import androidx.navigationevent.compose.LocalNavigationEventDispatcherOwner

/**
 * The back gesture, shaped. NavHost plays its whole way back as the finger moves, so a card would be
 * home long before you let go. This stands between them: [shape] turns how far the finger is (0 to 1)
 * into how much of the way is shown. Letting go plays the rest from there; going back to the edge undoes it.
 */
@Composable fun ShapedBack(shape: (Float) -> Float, content: @Composable () -> Unit) {
    val outer = LocalNavigationEventDispatcherOwner.current?.navigationEventDispatcher; if (outer == null) { content(); return }
    val now by rememberUpdatedState(shape); val inner = remember(outer) { Between { now(it) } }
    DisposableEffect(inner) { outer.addHandler(inner.takes); inner.navigationEventDispatcher.addInput(inner.gives); onDispose { inner.takes.remove(); inner.navigationEventDispatcher.dispose() } }
    CompositionLocalProvider(LocalNavigationEventDispatcherOwner provides inner, content = content)
}
private class Between(val shape: (Float) -> Float) : NavigationEventDispatcherOwner {
    override val navigationEventDispatcher = NavigationEventDispatcher()
    val gives = Gives()
    inner class Gives : NavigationEventInput() {
        override fun onHasEnabledHandlersChanged(hasEnabledHandlers: Boolean) { takes.isBackEnabled = hasEnabledHandlers }
        fun start(e: NavigationEvent) = dispatchOnBackStarted(shaped(e)); fun move(e: NavigationEvent) = dispatchOnBackProgressed(shaped(e)); fun cancel() = dispatchOnBackCancelled(); fun done() = dispatchOnBackCompleted()
        private fun shaped(e: NavigationEvent) = NavigationEvent(e.swipeEdge, shape(e.progress), e.touchX, e.touchY, e.frameTimeMillis)
    }
    val takes: NavigationEventHandler<NavigationEventInfo> = object : NavigationEventHandler<NavigationEventInfo>(NavigationEventInfo.None, false) {
        override fun onBackStarted(event: NavigationEvent) = gives.start(event)
        override fun onBackProgressed(event: NavigationEvent) = gives.move(event)
        override fun onBackCancelled() = gives.cancel()
        override fun onBackCompleted() = gives.done()
    }
}
