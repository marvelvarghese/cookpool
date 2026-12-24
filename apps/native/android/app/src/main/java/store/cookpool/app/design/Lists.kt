package store.cookpool.app.design

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import store.cookpool.app.R
import store.cookpool.app.core.Haptics

// Rows sit in rounded groups: 20 outside, 5 between, 2 dp apart.

fun cellShape(i: Int, n: Int): RoundedCornerShape { val t = if (i == 0) 20.dp else 5.dp; val b = if (i == n - 1) 20.dp else 5.dp; return RoundedCornerShape(t, t, b, b) }
/** What rows are drawn on; a grouped page or a sheet sets its own. */
val LocalCell = compositionLocalOf<Color?> { null }
private val type @Composable @ReadOnlyComposable get() = MaterialTheme.typography

/** Row [i] of a group of [n]. */
@Composable fun Cell(i: Int = 0, n: Int = 1, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, role: Role? = null, content: @Composable RowScope.() -> Unit) =
    CellFrame(i, n, modifier) { CellRow(if (onClick != null) Modifier.clickable(role = role, onClick = onClick) else Modifier, content) }
/** Only the rounded place of a row in its group, for rows that swipe. */
@Composable fun CellFrame(i: Int, n: Int, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) =
    Box(modifier.padding(start = 12.dp, end = 12.dp, bottom = 2.dp).fillMaxWidth().clip(cellShape(i, n)).background(LocalCell.current ?: P.card), content = content)
@Composable fun CellRow(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) =
    Row(modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically, content)
inline fun <T> LazyListScope.cells(items: List<T>, crossinline key: (T) -> Any, crossinline content: @Composable LazyItemScope.(Int, T) -> Unit) = itemsIndexed(items, { _, v -> key(v) }) { i, v -> content(i, v) }
/** A row's words: a title, and a line about it. */
@Composable fun RowScope.Two(a: String, b: String?, weight: FontWeight? = null, lines: Int = 1) = Column(Modifier.weight(1f)) { Body(a, weight = weight, lines = lines); if (!b.isNullOrEmpty()) Small(b, lines = lines) }
@Composable fun Chevron() = Glyph(R.drawable.ic_right, size = 20.dp, tint = P.muted)
/** The usual row: icon, title, a line about it, and a chevron when it opens something. */
@Composable fun LinkRow(i: Int, n: Int, icon: Int?, title: String, note: String? = null, danger: Boolean = false, end: (@Composable () -> Unit)? = null, onClick: () -> Unit) = Cell(i, n, onClick = onClick, role = Role.Button) {
    icon?.let { Glyph(it, size = 22.dp, tint = if (danger) P.owe else P.ink) }
    Column(Modifier.weight(1f)) { Body(title, color = if (danger) P.owe else P.ink, lines = 2); if (!note.isNullOrEmpty()) Small(note, lines = 2) }
    if (end != null) end() else if (!danger) Chevron()
}
@Composable fun SwitchRow(i: Int, n: Int, on: Boolean, title: String, note: String? = null, icon: Int? = null, enabled: Boolean = true, change: (Boolean) -> Unit) = CellFrame(i, n) {
    CellRow(Modifier.toggleable(on, enabled, Role.Switch) { Haptics.toggle(it); change(it) }) { icon?.let { Glyph(it, size = 22.dp) }; Two(title, note, lines = 3); Toggle(on, enabled, change = null) }
}
@Composable fun RadioRow(i: Int, n: Int, on: Boolean, title: String, note: String? = null, end: (@Composable () -> Unit)? = null, pick: () -> Unit) = CellFrame(i, n) {
    CellRow(Modifier.selectable(on, role = Role.RadioButton) { if (!on) { Haptics.tick(); pick() } }) {
        RadioButton(on, null, colors = RadioButtonDefaults.colors(P.action, P.strong)); Two(title, note, lines = 3); end?.invoke()
    }
}
@Composable fun TickRow(i: Int, n: Int, on: Boolean, title: String, note: String? = null, picture: (@Composable () -> Unit)? = null, change: (Boolean) -> Unit) = CellFrame(i, n) {
    CellRow(Modifier.toggleable(on, role = Role.Checkbox) { Haptics.tick(); change(it) }) { picture?.invoke(); Two(title, note, lines = 2); Tick(on) }
}
/** A group's name, with something to do beside it. */
@Composable fun Section(title: String, action: String? = null, run: () -> Unit = {}) = Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(start = 28.dp, end = 12.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(title, Modifier.weight(1f).semantics { heading() }, P.muted, style = type.labelLarge); if (action != null) LinkButton(action, onClick = run)
}

/** What stands between you and someone, or a kitchen. */
@Composable fun Owing(minor: Long, amount: String, plus: String = "owes you", minus: String = "you owe") {
    if (minor == 0L) Small("settled") else Column(horizontalAlignment = Alignment.End) { val c = P.money(minor)
        Text(if (minor > 0) plus else minus, color = c, style = type.bodySmall, maxLines = 1); Text(amount, color = c, style = type.bodyLarge.merge(Digits), fontWeight = FontWeight.SemiBold, maxLines = 1) }
}

// Empty, loading, failed, offline

@Composable fun EmptyNote(title: String, note: String, action: String? = null, icon: Int? = null, run: () -> Unit = {}) = Column(Modifier.fillMaxWidth().padding(horizontal = 36.dp, vertical = 48.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
    if (icon == null) Logo(72.dp, Modifier.padding(bottom = 8.dp)) else Box(Modifier.padding(bottom = 8.dp).size(84.dp).background(P.raised, CircleShape), Alignment.Center) { Glyph(icon, size = 40.dp, tint = P.ink) }
    Text(title, Modifier.semantics { heading() }, P.ink, style = type.titleLarge, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center)
    Text(note, Modifier.widthIn(max = 300.dp), P.muted, style = type.bodyLarge, textAlign = TextAlign.Center)
    if (action != null) MainButton(action, Modifier.padding(top = 14.dp).widthIn(max = 240.dp), onClick = run)
}
@Composable fun OfflineNote() = Row(Modifier.padding(16.dp, 6.dp).fillMaxWidth().background(P.raised, RoundedCornerShape(14.dp)).padding(horizontal = 14.dp, vertical = 9.dp), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) {
    Glyph(R.drawable.ic_cloud, size = 18.dp, tint = P.ink); Small("Offline. Showing what you saw last", Modifier.weight(1f, false), P.ink, lines = 2)
}
@Composable private fun breathe(): State<Float> = if (Motion.still) remember { mutableFloatStateOf(1f) } else rememberInfiniteTransition(label = "sk").animateFloat(1f, 0.45f, infiniteRepeatable(tween(1300), RepeatMode.Reverse), label = "sk")
/** Rows' shapes while the first load is on its way. */
@Composable fun Skeleton(rows: Int = 6, picture: Dp = 42.dp) {
    val a = breathe()
    Column(Modifier.graphicsLayer { alpha = a.value }.clearAndSetSemantics { contentDescription = "Loading" }) { repeat(rows) { i -> Cell(i, rows) {
        Box(Modifier.size(picture).background(P.raised, if (picture > 42.dp) RoundedCornerShape(16.dp) else CircleShape))
        Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) { Box(Modifier.fillMaxWidth(listOf(0.6f, 0.45f, 0.7f)[i % 3]).height(14.dp).background(P.raised, CircleShape)); Box(Modifier.fillMaxWidth(0.34f).height(12.dp).background(P.raised, CircleShape)) }
    } } }
}
@Composable fun SkeletonBlock(height: Dp = 250.dp, modifier: Modifier = Modifier.padding(16.dp, 8.dp)) { val a = breathe(); Box(modifier.fillMaxWidth().height(height).graphicsLayer { alpha = a.value }.background(P.raised, RoundedCornerShape(28.dp))) }
