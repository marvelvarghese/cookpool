package store.cookpool.app.design

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.interaction.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import kotlinx.coroutines.delay

val LocalStore = compositionLocalOf<Store> { error("no store") }

// Text

private val type @Composable @ReadOnlyComposable get() = MaterialTheme.typography
/** At the largest text sizes a line that would be cut short gets a second one. */
@Composable private fun room(lines: Int) = if (LocalDensity.current.fontScale > 1.4f) lines * 2 else lines
@Composable fun Body(text: String, modifier: Modifier = Modifier, color: Color = P.ink, weight: FontWeight? = null, lines: Int = 1, align: TextAlign? = null) =
    Text(text, modifier, color, fontWeight = weight, maxLines = room(lines), overflow = TextOverflow.Ellipsis, textAlign = align, style = type.bodyLarge.merge(Digits))
@Composable fun Small(text: String, modifier: Modifier = Modifier, color: Color = P.muted, weight: FontWeight? = null, lines: Int = 1, align: TextAlign? = null) =
    Text(text, modifier, color, fontWeight = weight, maxLines = room(lines), overflow = TextOverflow.Ellipsis, textAlign = align, style = type.bodyMedium.merge(Digits))
@Composable fun Heading(text: String, modifier: Modifier = Modifier) = Text(text, modifier.padding(start = 28.dp, end = 16.dp, top = 18.dp, bottom = 8.dp).semantics { heading() }, P.muted, style = type.labelLarge)

/** Digits roll to their new value, up for more and down for less. */
@Composable fun Rolling(text: String, value: Long, style: TextStyle, color: Color, modifier: Modifier = Modifier, typed: Boolean = false) {
    val up = remember { longArrayOf(value) }; val rising = value >= up[0]
    SideEffect { up[0] = value }
    // Long amounts shrink to fit rather than lose a digit.
    BoxWithConstraints(modifier) {
        val measure = androidx.compose.ui.text.rememberTextMeasurer(); val full = style.merge(Digits)
        val wide = remember(text, full) { measure.measure(text, full, maxLines = 1, softWrap = false).size.width }
        val fit = if (wide > constraints.maxWidth && constraints.hasBoundedWidth) full.copy(fontSize = full.fontSize * (constraints.maxWidth.toFloat() / wide * 0.98f), lineHeight = TextUnit.Unspecified) else full
        Row(Modifier.clearAndSetSemantics { contentDescription = text }) {
            // Counted from the right, so the paise stay the paise when a digit is added in front.
            // While you type it is the other way round: what you typed stays, and only the new digit arrives.
            var n = 0
            text.forEachIndexed { i, ch -> key(if (!typed) text.length - i else if (ch == ',') "c$n" else "d${n++}") {
                AnimatedContent(ch, label = "digit", transitionSpec = {
                    (slideInVertically(Motion.page()) { if (rising) it / 2 else -it / 2 } + fadeIn(Motion.fade())) togetherWith
                        (slideOutVertically(Motion.page()) { if (rising) -it / 2 else it / 2 } + fadeOut(Motion.fade())) using SizeTransform(false)
                }) { Text("$it", style = fit, color = color, maxLines = 1, softWrap = false) }
            } }
        }
    }
}

// Pictures

@Composable fun Glyph(icon: Int, label: String? = null, modifier: Modifier = Modifier, size: Dp = 24.dp, tint: Color = LocalContentColor.current) =
    Icon(painterResource(icon), label, modifier.size(size), tint)
@Composable fun Dp.fixedSp() = with(LocalDensity.current) { toSp() }
@Composable fun Avatar(id: String, name: String, size: Dp = 42.dp, modifier: Modifier = Modifier) {
    val (bg, fg) = Tint.colors(id); val letters = Tint.initials(name)
    // Letters in a picture don't grow with the text size.
    val font = (size * 0.36f).fixedSp()
    Box(modifier.size(size).background(bg, CircleShape).clearAndSetSemantics { }, Alignment.Center) {
        if (letters.isEmpty()) Glyph(R.drawable.ic_person, size = size * 0.55f, tint = fg) else Text(letters, color = fg, fontSize = font, lineHeight = font, fontWeight = FontWeight.SemiBold)
    }
}
@Composable fun Disc(icon: Int, size: Dp = 42.dp) = Box(Modifier.size(size).background(P.raised, CircleShape), Alignment.Center) { Glyph(icon, size = size * 0.5f, tint = P.ink) }
@Composable fun LiveDot() {
    val a = if (Motion.still) 1f else rememberInfiniteTransition(label = "live").animateFloat(1f, 0.35f, infiniteRepeatable(tween(1800), RepeatMode.Reverse), label = "live").value
    Box(Modifier.size(8.dp).graphicsLayer { alpha = a }.background(P.owed, CircleShape))
}

// Things you press

@Composable fun RoundButton(icon: Int, label: String, modifier: Modifier = Modifier, enabled: Boolean = true, badge: Boolean = false, tint: Color = P.ink, onClick: () -> Unit) {
    IconButton(onClick, modifier.size(48.dp), enabled) {
        Box { Glyph(icon, label, tint = if (enabled) tint else P.muted.copy(alpha = 0.5f)); if (badge) Box(Modifier.align(Alignment.TopEnd).size(9.dp).background(P.owe, CircleShape)) }
    }
}
/** The big button: round, and squarer while it is pressed. */
@Composable fun MainButton(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, quiet: Boolean = false, busy: Boolean = false, icon: Int? = null, onClick: () -> Unit) {
    val touch = remember { MutableInteractionSource() }; val down by touch.collectIsPressedAsState()
    val corner by animateDpAsState(if (down) 16.dp else 28.dp, Motion.snap(), label = "corner")
    Button(onClick, modifier.fillMaxWidth().heightIn(min = 56.dp), enabled && !busy, RoundedCornerShape(corner), interactionSource = touch,
        colors = ButtonDefaults.buttonColors(if (quiet) P.raised else P.action, if (quiet) P.ink else P.onAction, P.raised, P.muted)) {
        if (busy) CircularProgressIndicator(Modifier.size(22.dp), P.muted, 2.5.dp)
        else { icon?.let { Glyph(it, size = 20.dp); Spacer(Modifier.width(8.dp)) }; Text(text, style = type.titleMedium, textAlign = TextAlign.Center) }
    }
}
@Composable fun LinkButton(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, color: Color = P.ink, onClick: () -> Unit) =
    TextButton(onClick, modifier.heightIn(min = 48.dp), enabled, colors = ButtonDefaults.textButtonColors(contentColor = color, disabledContentColor = P.muted)) { Text(text, style = type.titleMedium) }
/** One of a filter's choices, or something to do. */
@Composable fun Chip(text: String, on: Boolean = false, icon: Int? = null, live: Boolean = false, chosen: Boolean? = null, onClick: () -> Unit) {
    val bg by animateColorAsState(if (on) P.action else Color.Transparent, Motion.fade(), label = "chip")
    Box(Modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(10.dp)).clickable(role = if (chosen != null) Role.RadioButton else Role.Button, onClick = onClick).semantics { if (chosen != null) selected = chosen }, Alignment.Center) {
        Row(Modifier.heightIn(min = 36.dp).background(bg, RoundedCornerShape(10.dp)).border(1.dp, if (on) Color.Transparent else P.strong, RoundedCornerShape(10.dp)).padding(horizontal = 14.dp),
            Arrangement.spacedBy(7.dp), Alignment.CenterVertically) {
            val fg = if (on) P.onAction else P.ink
            if (live) LiveDot(); icon?.let { Glyph(it, size = 18.dp, tint = fg) }
            Text(text, Modifier.widthIn(max = 190.dp), color = fg, style = type.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}
@Composable fun ChipRow(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) = Row(modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp), Arrangement.spacedBy(8.dp), content = content)

/** Separate buttons that share a row; the chosen one is solid and turns round. */
@Composable fun <T> Segments(all: List<T>, chosen: T, label: (T) -> String, modifier: Modifier = Modifier, pick: (T) -> Unit) {
    Row(modifier.fillMaxWidth().selectableGroup(), Arrangement.spacedBy(3.dp)) { all.forEachIndexed { i, v ->
        val on = v == chosen
        val l by animateDpAsState(if (on || i == 0) 20.dp else 9.dp, Motion.snap(), label = "l"); val r by animateDpAsState(if (on || i == all.lastIndex) 20.dp else 9.dp, Motion.snap(), label = "r")
        val bg by animateColorAsState(if (on) P.action else P.raised, Motion.fade(), label = "bg")
        val shape = RoundedCornerShape(l.coerceAtLeast(0.dp), r.coerceAtLeast(0.dp), r.coerceAtLeast(0.dp), l.coerceAtLeast(0.dp))
        Box(Modifier.weight(1f).heightIn(min = 48.dp).selectable(on, remember { MutableInteractionSource() }, null, role = Role.RadioButton) { if (!on) { Haptics.tick(); pick(v) } }, Alignment.Center) {
            Box(Modifier.fillMaxWidth().heightIn(min = 40.dp).background(bg, shape), Alignment.Center) { Text(label(v), color = if (on) P.onAction else P.ink, style = type.labelLarge, maxLines = 1) }
        }
    } }
}
@Composable fun Toggle(on: Boolean, enabled: Boolean = true, modifier: Modifier = Modifier, change: ((Boolean) -> Unit)?) = Switch(on, change?.let { f -> { v -> Haptics.toggle(v); f(v) } }, modifier, enabled = enabled,
    colors = SwitchDefaults.colors(P.onAction, P.action, uncheckedThumbColor = P.muted, uncheckedTrackColor = P.raised, uncheckedBorderColor = P.strong))

@Composable fun Field(value: String, change: (String) -> Unit, hint: String, modifier: Modifier = Modifier, type: KeyboardType = KeyboardType.Text, action: ImeAction = ImeAction.Done, lines: Int = 1,
    align: TextAlign = TextAlign.Start, style: TextStyle = MaterialTheme.typography.bodyLarge, bg: Color = P.raised, caps: KeyboardCapitalization = KeyboardCapitalization.Unspecified, end: (@Composable () -> Unit)? = null, done: (() -> Unit)? = null) {
    val touch = remember { MutableInteractionSource() }; val on by touch.collectIsFocusedAsState(); val focus = LocalFocusManager.current
    BasicTextField(value, change, modifier.fillMaxWidth().semantics { contentDescription = hint }, singleLine = lines == 1, minLines = lines, maxLines = if (lines == 1) 1 else 8, interactionSource = touch, cursorBrush = SolidColor(P.ink),
        textStyle = style.merge(Digits).copy(color = P.ink, textAlign = align), keyboardOptions = KeyboardOptions(caps, keyboardType = type, imeAction = if (lines == 1) action else ImeAction.Default, autoCorrectEnabled = type == KeyboardType.Text),
        keyboardActions = KeyboardActions { if (done != null) done() else focus.clearFocus() },
    ) { inner ->
        Row(Modifier.heightIn(min = 52.dp).background(bg, RoundedCornerShape(14.dp)).border(2.dp, if (on) P.ink else Color.Transparent, RoundedCornerShape(14.dp)).padding(start = 16.dp, end = if (end == null) 16.dp else 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f).padding(vertical = 14.dp), if (align == TextAlign.Center) Alignment.Center else Alignment.CenterStart) {
                if (value.isEmpty()) Text(hint, Modifier.clearAndSetSemantics { }, P.muted, style = style, maxLines = 1, overflow = TextOverflow.Ellipsis); inner()
            }
            end?.invoke()
        }
    }
}

// Asking

@Composable fun Menu(open: Boolean, close: () -> Unit, offset: DpOffset = DpOffset(0.dp, 4.dp), content: @Composable ColumnScope.() -> Unit) =
    DropdownMenu(open, close, Modifier.widthIn(min = 214.dp).padding(horizontal = 6.dp), offset, shape = RoundedCornerShape(18.dp), containerColor = if (P.dark) P.raised else P.card, content = content)
@Composable fun MenuRow(text: String, icon: Int? = null, chosen: Boolean = false, danger: Boolean = false, picture: (@Composable () -> Unit)? = null, onClick: () -> Unit) {
    val fg = if (danger) P.owe else P.ink
    DropdownMenuItem({ Text(text, color = fg, style = type.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis) }, onClick, Modifier.clip(RoundedCornerShape(12.dp)).semantics { if (chosen) selected = true },
        leadingIcon = picture ?: icon?.let { { Glyph(it, tint = fg, size = 22.dp) } }, trailingIcon = if (chosen) ({ Glyph(R.drawable.ic_check, tint = fg, size = 20.dp) }) else null, contentPadding = PaddingValues(horizontal = 12.dp))
}
/** A small question with room for one answer. [yes] returns what is wrong with it, or null to close. */
@Composable fun Ask(title: String, close: () -> Unit, yes: String, text: String? = null, start: String? = null, hint: String = "", type: KeyboardType = KeyboardType.Text, danger: Boolean = false, set: (String) -> String?) {
    var typed by remember { mutableStateOf(start ?: "") }; var wrong by remember { mutableStateOf<String?>(null) }
    val focus = remember { androidx.compose.ui.focus.FocusRequester() }
    fun go() { val w = set(typed); if (w == null) close() else { Haptics.error(); wrong = w } }
    if (start != null) LaunchedEffect(Unit) { delay(80); runCatching { focus.requestFocus() } }
    AlertDialog(close, { LinkButton(yes, color = if (danger) P.owe else P.ink) { go() } }, dismissButton = { LinkButton("Cancel") { close() } }, title = { Text(title) }, containerColor = P.sheet, titleContentColor = P.ink, textContentColor = P.muted,
        text = if (text == null && start == null) null else ({ Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            text?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
            if (start != null) Field(typed, { typed = it; wrong = null }, hint, Modifier.focusRequester(focus), type, done = ::go)
            wrong?.let { Small(it, color = P.owe, lines = 3) }
        } }))
}

/** A food's round picture: its own shape on its group's colour. */
@Composable fun FoodDisc(name: String, group: FoodGroup, size: Dp = 42.dp, modifier: Modifier = Modifier) = Box(modifier.size(size).background(group.color, CircleShape), Alignment.Center) { Glyph(FoodGroup.icon(name, group), size = size * 0.52f, tint = OnColor) }
/** A kitchen's tile; a null id is the personal one. */
@Composable fun KitchenTile(id: String?, size: Dp = 42.dp, modifier: Modifier = Modifier) =
    Box(modifier.size(size).background(Brush.linearGradient(Tint.kitchen(id)), RoundedCornerShape(size * 0.29f)), Alignment.Center) { Glyph(if (id == null) R.drawable.ic_lock else R.drawable.ic_house, size = size * 0.52f, tint = Color.White) }
/** A number on a button in the top bar. */
@Composable fun CountButton(icon: Int, label: String, count: Int = 0, dot: Boolean = false, onClick: () -> Unit) = Box {
    RoundButton(icon, label, badge = dot, onClick = onClick)
    if (count > 0) Box(Modifier.align(Alignment.TopEnd).padding(top = 3.dp, end = 1.dp).defaultMinSize(18.dp, 18.dp).background(P.action, CircleShape).padding(horizontal = 5.dp).clearAndSetSemantics { }, Alignment.Center) {
        Text("$count", color = P.onAction, fontSize = 11.dp.fixedSp(), lineHeight = 14.dp.fixedSp(), fontWeight = FontWeight.SemiBold)
    }
}
/** A small word on a row or a picture: "2 missing", "Cook now". [go] is the good one. */
@Composable fun Tag(text: String, go: Boolean = false, modifier: Modifier = Modifier) = Row(modifier.heightIn(min = 26.dp).background(if (go) P.action else P.raised, RoundedCornerShape(9.dp)).padding(horizontal = 9.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
    val fg = if (go) P.onAction else P.ink
    if (go) Glyph(R.drawable.ic_check, size = 14.dp, tint = fg)
    Text(text, color = fg, style = type.labelMedium, maxLines = 1)
}

@Composable fun Search(value: String, change: (String) -> Unit, hint: String, modifier: Modifier = Modifier, icon: Int = R.drawable.ic_search, done: (() -> Unit)? = null) {
    val focus = LocalFocusManager.current
    BasicTextField(value, change, modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().semantics { contentDescription = hint }, singleLine = true, cursorBrush = SolidColor(P.ink), textStyle = type.bodyLarge.copy(color = P.ink),
        keyboardOptions = KeyboardOptions(imeAction = if (done != null) ImeAction.Done else ImeAction.Search), keyboardActions = KeyboardActions { if (done != null) done() else focus.clearFocus() }) { inner ->
        Row(Modifier.heightIn(min = 52.dp).background(P.raised, RoundedCornerShape(26.dp)).padding(start = 16.dp, end = 4.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Glyph(icon, size = 22.dp, tint = P.muted)
            Box(Modifier.weight(1f)) { if (value.isEmpty()) Text(hint, Modifier.clearAndSetSemantics { }, P.muted, style = type.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis); inner() }
            if (value.isNotEmpty()) RoundButton(R.drawable.ic_close, if (done != null) "Clear" else "Clear search") { change("") }
        }
    }
}

/** A minus or plus: one tap is one step; held, it repeats after 400 ms, faster and faster. */
@Composable fun HoldButton(icon: Int, label: String, modifier: Modifier = Modifier, enabled: Boolean = true, big: Boolean = false, step: () -> Unit) {
    val now by rememberUpdatedState(step); val can by rememberUpdatedState(enabled); val touch = remember { MutableInteractionSource() }
    var held by remember { mutableStateOf(false) }
    LaunchedEffect(touch) { touch.interactions.collect { held = it is PressInteraction.Press } }
    var ran by remember { mutableStateOf(false) }
    LaunchedEffect(held) { if (held) { ran = false; delay(Repeat.HOLD); var n = 0; while (can) { ran = true; Haptics.key(); now(); delay(Repeat.gap(n++)) } } }
    Box(modifier.size(if (big) 64.dp else 48.dp).clip(CircleShape).clickable(touch, ripple(), enabled, role = Role.Button) { if (!ran) { Haptics.key(); step() }; ran = false }.semantics { contentDescription = label }, Alignment.Center) {
        Box(Modifier.size(if (big) 64.dp else 40.dp).background(P.raised, CircleShape), Alignment.Center) { Glyph(icon, size = if (big) 28.dp else 20.dp, tint = if (enabled) P.ink else P.muted.copy(alpha = 0.5f)) }
    }
}
/** An amount between a minus and a plus. [value] decides which way the digits of [text] roll. */
@Composable fun Stepper(text: String, value: Long, less: () -> Unit, more: () -> Unit, modifier: Modifier = Modifier, what: String = "", canLess: Boolean = true, canMore: Boolean = true) = Row(modifier.semantics { stateDescription = text }, verticalAlignment = Alignment.CenterVertically) {
    HoldButton(R.drawable.ic_minus, "Less $what".trim(), enabled = canLess, step = less)
    Rolling(text, value, type.bodyLarge.copy(fontWeight = FontWeight.Medium), P.ink, Modifier.widthIn(min = 44.dp, max = 110.dp))
    HoldButton(R.drawable.ic_plus, "More $what".trim(), enabled = canMore, step = more)
}

/** How much is left: a bar that drops on its own spring. */
@Composable fun LevelBar(part: Float, low: Boolean = false, modifier: Modifier = Modifier, height: Dp = 5.dp) {
    val w by animateFloatAsState(part.coerceIn(0f, 1f), Motion.zoom(), label = "level"); val fill by animateColorAsState(if (low) P.owe else P.ink, Motion.fade(), label = "low"); val back = P.raised
    androidx.compose.foundation.Canvas(modifier.fillMaxWidth().height(height)) {
        val r = androidx.compose.ui.geometry.CornerRadius(size.height / 2)
        drawRoundRect(back, cornerRadius = r)
        if (w > 0f) drawRoundRect(fill, size = androidx.compose.ui.geometry.Size((size.width * w.coerceIn(0f, 1f)).coerceAtLeast(size.height), size.height), cornerRadius = r)
    }
}

/** The square tick of lists; it springs in. The row around it takes the tap. */
@Composable fun Tick(on: Boolean, modifier: Modifier = Modifier) {
    val k by animateFloatAsState(if (on) 1f else 0f, Motion.menu(), label = "tick"); val bg by animateColorAsState(if (on) P.action else Color.Transparent, Motion.fade(), label = "bg")
    Box(modifier.size(26.dp).background(bg, RoundedCornerShape(9.dp)).border(2.dp, if (on) Color.Transparent else P.strong, RoundedCornerShape(9.dp)), Alignment.Center) { Glyph(R.drawable.ic_check, size = 19.dp, tint = P.onAction, modifier = Modifier.graphicsLayer { scaleX = k; scaleY = k; alpha = k.coerceIn(0f, 1f) }) }
}

/** Shakes when [wrong] changes to a new problem; what you typed stays. */
@Composable fun Modifier.shake(wrong: Any?): Modifier {
    val x = remember { Animatable(0f) }
    LaunchedEffect(wrong) { if (wrong != null && !Motion.still) for (to in listOf(-9f, 8f, -6f, 4f, 0f)) x.animateTo(to, tween(55)) }
    return graphicsLayer { translationX = x.value * density }
}
