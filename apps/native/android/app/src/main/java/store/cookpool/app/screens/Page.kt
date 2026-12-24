package store.cookpool.app.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.*
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.core.view.WindowCompat
import kotlinx.coroutines.CancellationException
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

/**
 * The frame every reading page shares: a bar that tints as you scroll, a list, and the hat that puffs as you pull.
 *
 * [head] replaces the title. [footer] is the page's own button, kept above the keyboard. [refresh] is what a pull reads again;
 * leave it null for a page with nothing to pull. [bottom] leaves room for the Add button and the bar.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Page(
    title: String, modifier: Modifier = Modifier, root: Boolean = false, head: (@Composable () -> Unit)? = null, grouped: Boolean = false, refresh: (suspend () -> Unit)? = null, back: (() -> Unit)? = null, close: Boolean = false,
    list: LazyListState = rememberLazyListState(), actions: @Composable RowScope.() -> Unit = {}, bar: (@Composable () -> Unit)? = null, footer: (@Composable () -> Unit)? = null, content: LazyListScope.() -> Unit,
) {
    val nav = LocalNav.current; val scroll = TopAppBarDefaults.pinnedScrollBehavior(); val bg = if (grouped) P.grouped else P.page
    CompositionLocalProvider(LocalCell provides if (grouped) P.cell else P.card) { Column(modifier.fillMaxSize().background(bg).nestedScroll(scroll.nestedScrollConnection).then(if (footer != null) Modifier.imePadding() else Modifier)) {
        if (bar != null) bar() else TopAppBar({ if (head != null) head() else Text(title, Modifier.semantics { heading() }, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            navigationIcon = { if (!root) RoundButton(if (close) R.drawable.ic_close else R.drawable.ic_left, if (close) "Close" else "Back") { back?.invoke() ?: nav.back() } }, actions = actions, scrollBehavior = scroll,
            colors = TopAppBarDefaults.topAppBarColors(containerColor = bg, scrolledContainerColor = P.card, titleContentColor = P.ink))
        val body = @Composable { LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(top = 4.dp, bottom = if (footer != null) 24.dp else 168.dp + LocalStrip.current + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()), content = content) }
        Box(Modifier.weight(1f).fillMaxWidth()) { if (refresh != null) HatPull(refresh) { body() } else body() }
        footer?.let { Footer(it) }
    } }
}
/** Room the cooking strip takes above the bar. */
val LocalStrip = compositionLocalOf { 0.dp }
@Composable fun Footer(content: @Composable () -> Unit) = Box(Modifier.background(P.page).navigationBarsPadding().padding(16.dp, 8.dp)) { content() }

/**
 * A page under a photo: a recipe or a dish. The photo moves at a third of the scroll and lies under the bar, whose title
 * comes in once the page's own title has gone under it. [morph] is what the card shared: its bounds and "<key>/photo".
 */
@Composable fun PhotoPage(title: String, photo: @Composable (Modifier) -> Unit, from: String?, height: Dp = 300.dp, actions: @Composable RowScope.() -> Unit = {}, footer: (@Composable () -> Unit)? = null, content: LazyListScope.() -> Unit) {
    val nav = LocalNav.current; val list = rememberLazyListState(); val d = LocalDensity.current
    val past by remember { derivedStateOf { list.firstVisibleItemIndex > 0 || with(d) { list.firstVisibleItemScrollOffset.toDp() } > height - 40.dp } }
    val solid by animateFloatAsState(if (past) 1f else 0f, Motion.fade(), label = "bar"); val key = from?.ifEmpty { null }; val card = P.card; val page = P.page
    LightIcons(!past)
    // Composed while measuring, as the list's items are: their shared bounds then start on the same frame, and the photo stays on its page.
    CompositionLocalProvider(LocalCell provides P.card) { BoxWithConstraints { Box(Modifier.fillMaxSize().morph(key, 28.dp, page = true).background(page)) {
        Column(Modifier.fillMaxSize().then(if (footer != null) Modifier.imePadding() else Modifier)) {
            LazyColumn(Modifier.weight(1f).fillMaxWidth(), list, PaddingValues(bottom = 24.dp + if (footer == null) WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding() else 0.dp)) {
                item("photo") { Box(Modifier.fillMaxWidth().height(height).graphicsLayer { clip = true }) {
                    Box(Modifier.fillMaxSize().travel(key?.let { "$it/photo" }, androidx.compose.ui.graphics.RectangleShape)) { photo(Modifier.fillMaxSize().graphicsLayer { if (!Motion.still && list.firstVisibleItemIndex == 0) translationY = list.firstVisibleItemScrollOffset * 0.35f })
                        // A little shade, so the clock reads on any photo.
                        Box(Modifier.fillMaxWidth().height(72.dp).background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.4f), Color.Transparent)))) }
                } }
                content()
            }
            footer?.let { Footer(it) }
        }
        Row(Modifier.fillMaxWidth().drawBehind { drawRect(card, alpha = solid) }.statusBarsPadding().height(64.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            // On the photo, buttons sit on a round of the page's colour.
            CompositionLocalProvider(LocalOnPhoto provides (1 - solid)) {
                PhotoButton(R.drawable.ic_left, "Back") { nav.back() }
                Text(title, Modifier.weight(1f).padding(horizontal = 8.dp).graphicsLayer { alpha = solid }.then(if (past) Modifier else Modifier.clearAndSetSemantics { }), P.ink, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                actions()
            }
        }
    } } }
}
/** White clock and battery while this page is on screen, for one that is dark behind them; the theme's own again when it leaves. */
@Composable fun LightIcons(on: Boolean) { val view = LocalView.current; val dark = P.dark
    DisposableEffect(on, dark) { val w = (view.context as? android.app.Activity)?.window?.let { WindowCompat.getInsetsController(it, view) }; w?.isAppearanceLightStatusBars = !on && !dark; onDispose { w?.isAppearanceLightStatusBars = !dark } }
}
val LocalOnPhoto = compositionLocalOf { 0f }
/** A button in a PhotoPage's bar. */
@Composable fun PhotoButton(icon: Int, label: String, on: Boolean = false, onClick: () -> Unit) { val a = LocalOnPhoto.current; val bg = P.page; Box(Modifier.padding(horizontal = 2.dp).size(48.dp), Alignment.Center) {
    Box(Modifier.size(42.dp).background(bg.copy(alpha = 0.86f * a), CircleShape)); RoundButton(icon, label, onClick = onClick, modifier = Modifier.semantics { if (on) selected = true })
} }

// Loading, failed, empty, offline

/** A page that keeps its own data: what it shows before, after and without it. With [keep], the last answer stays on the phone for offline. */
class Load<T> { var value by mutableStateOf<T?>(null); var failed by mutableStateOf<ApiError?>(null); var stale by mutableStateOf(false); internal var tries by mutableIntStateOf(0); internal var read: (suspend () -> T)? = null
    fun again() { failed = null; tries++ }
    /** For a pull: reads again and waits. */
    suspend fun refresh() { val r = read ?: return; try { value = r(); failed = null; stale = false } catch (e: CancellationException) { throw e } catch (e: ApiError) { if (value == null) failed = e else stale = e.status == 0 } }
}
/** Reads again when a [keys] changes, when the kitchen changes somewhere else (Store.changes), and after again(). */
@Composable fun <T> rememberLoad(vararg keys: Any?, load: suspend () -> T): Load<T> {
    val s = LocalStore.current; val l = remember(*keys) { Load<T>() }; val now by rememberUpdatedState(load)
    LaunchedEffect(l) { l.read = { now() } }
    LaunchedEffect(l, l.tries, s.changes) { l.read = { now() }; l.refresh() }
    return l
}
/** Shows a page's own [Load] in its state: rows' shapes, what went wrong with Try again, or [content]. */
fun <T> LazyListScope.loaded(l: Load<T>, rows: Int = 5, content: LazyListScope.(T) -> Unit) {
    val v = l.value; val f = l.failed
    if (v != null) { if (l.stale) item("offline") { OfflineNote() }; content(v) } else if (f != null) item("failed") { Failed(f) { l.again() } } else item("loading") { Skeleton(rows) }
}
@Composable fun Failed(e: ApiError?, again: () -> Unit) = if (e?.status == 0) EmptyNote("You're offline", "This hasn't been saved on this phone yet. Connect, then try again.", "Try again", R.drawable.ic_cloud, again)
    else EmptyNote("Couldn't load this", e?.message ?: "Something went wrong. Try again.", "Try again", R.drawable.ic_cloud, again)
/** The same, for what the Store keeps: loading, failed, [empty] or [content], with the offline note above. */
fun LazyListScope.gate(s: Store, ready: Boolean, empty: (@Composable () -> Unit)?, photos: Boolean = false, content: LazyListScope.() -> Unit) {
    if (s.offline && ready) item("offline") { OfflineNote() }
    when {
        !ready && s.failed != null -> item("failed") { Failed(s.failed) { s.retry() } }
        !ready -> item("loading") { Column { if (photos) SkeletonBlock(); Skeleton(6, if (photos) 60.dp else 42.dp) } }
        empty != null -> item("empty") { empty() }
        else -> content()
    }
}

/** Stands in for a screen that is still to be built. */
@Composable fun ToBuild(icon: Int) = EmptyNote("Not built yet", "This page is on its way.", icon = icon)
