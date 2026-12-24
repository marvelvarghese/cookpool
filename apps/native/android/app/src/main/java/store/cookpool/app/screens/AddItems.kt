package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import android.Manifest
import android.graphics.Bitmap
import androidx.activity.compose.*
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.view.PreviewView
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.text.*
import androidx.compose.runtime.saveable.*
import androidx.compose.ui.focus.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.*
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.*
import java.time.LocalDate
import kotlin.math.roundToInt
import kotlinx.coroutines.*
import kotlinx.serialization.Serializable
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// Add items: the camera above for a bill, a drawer with the list below. The drawer has three stops and its height drives the camera's.

/** One thing you bought: its amounts as typed, so nothing typed is lost. [why] says where the row comes from: "Recent", "Running low". */
@Serializable data class Draft(val id: String, val name: String, val category: String, val unit: String, val quantity: String, val price: String, val expiresOn: String? = null, val on: Boolean = false, val why: String? = null, val tag: String? = null, val askFirst: Boolean = false) {
    val qty get() = Using.parse(quantity)
    val minor get() = if (price.isBlank()) 0L else paise(price)
    val ok get() = qty != null && minor != null && name.isNotBlank()
    fun line(kitchen: String) = PurchaseLine(kitchen, name.trim(), category, quantity.trim().replace(',', '.'), unit, minor ?: 0, expiresOn = expiresOn)
}
private fun inDays(n: Int?) = n?.takeIf { it > 0 }?.let { LocalDate.now().plusDays(it.toLong()).toString() }
private fun drafts() = Catalogue.foods.map { Draft(it.id, it.name, it.category, it.unit, quantity((it.quantity * 1000).toLong()), typed(it.priceMinor), inDays(it.days)) }
private fun draftOf(p: PastItem): Draft { val u = p.unit.takeIf { it in Units.all } ?: Units.family(p.unit).first(); return Draft("past|" + nameKey(p.name), p.name, p.category, u, if (p.qtyMilli > 0) Units.number(p.qtyMilli, u) else "1", if (p.priceMinor > 0) typed(p.priceMinor) else "", inDays(p.useByDays), why = "Recent") }
private fun draftOf(r: RestockLine): Draft { val u = r.last.unit.takeIf { it in Units.all } ?: Units.family(r.last.unit).first(); return Draft("past|" + nameKey(r.name), r.name, r.category, u, if (r.last.quantityMilli > 0) Units.number(r.last.quantityMilli, u) else "1", if (r.last.priceMinor > 0) typed(r.last.priceMinor) else "", inDays(r.last.expiresAfterDays), why = when (r.reason) { "finished" -> "Finished"; "usual" -> "Your usual"; else -> "Running low" }) }

/** What the page holds while it is open, and through a rotation. */
class AddState(first: List<Draft>, payer: String? = null) {
    val rows = first.toMutableStateList(); var payer by mutableStateOf(payer)
    val on get() = rows.filter { it.on }
    fun put(d: Draft) { val i = rows.indexOfFirst { it.id == d.id }; if (i >= 0) rows[i] = d else rows.add(0, d) }
    /** Puts what you bought before above the usual foods, in the place of the one with its name. What is ticked stays as you left it. */
    fun merge(more: List<Draft>, top: Boolean) { val has = rows.filter { it.on || it.id.startsWith("new|") }.map { nameKey(it.name) }.toSet(); val add = more.distinctBy { nameKey(it.name) }.filter { nameKey(it.name) !in has }; val names = add.map { nameKey(it.name) }.toSet()
        rows.removeAll { nameKey(it.name) in names }; if (top) rows.addAll(rows.count { it.on }, add) else rows.addAll(add) }
    @Serializable private data class Kept(val rows: List<Draft>, val payer: String?)
    companion object { val Saver = Saver<AddState, String>({ json.encodeToString(Kept(it.rows.toList(), it.payer)) }, { k -> json.decodeFromString<Kept>(k).let { AddState(it.rows, it.payer) } }) }
}

/** The drawer's place, in dp from the top. Every drag, scroll and throw moves this one value, so any of them can catch another. */
private class DrawerState(private val scope: CoroutineScope, private val start: Int) {
    val y = Animatable(-1f); var stop by mutableIntStateOf(start); var height = 0f
    fun at(i: Int) = Drawer.stops[i] * height
    fun fit(h: Float) { if (h != height) { height = h; scope.launch { y.snapTo(at(stop)) } } }
    /** Moves by [by] dp and says how much of it was used. */
    fun drag(by: Float): Float { val to = (y.value + by).coerceIn(at(Drawer.FULL), at(Drawer.CAMERA)); val used = to - y.value; if (used != 0f) scope.launch(start = CoroutineStart.UNDISPATCHED) { y.snapTo(to) }; return used }
    /** Lets go at [v] dp a second. */
    suspend fun settle(v: Float) = go(Drawer.nearest(y.value, v, height), v)
    suspend fun go(i: Int, v: Float = 0f) { if (i != stop) { Haptics.drawer(); stop = i }; y.animateTo(at(i), Motion.sheet(), v) }
    val between get() = Drawer.stops.indices.none { kotlin.math.abs(at(it) - y.value) < 0.5f }
}

@Composable fun AddItemsPage(p: Place.AddItems) {
    val s = LocalStore.current; val nav = LocalNav.current; val scope = rememberCoroutineScope(); val d = LocalDensity.current; val context = LocalContext.current
    val add = rememberSaveable(saver = AddState.Saver) { AddState(drafts()) }; var find by rememberSaveable { mutableStateOf(p.name) }
    val drawer = remember { DrawerState(scope, if (p.receipt) Drawer.CAMERA else Drawer.HALF) }; var busy by remember { mutableStateOf(false) }; val once = remember { Once() }
    val list = rememberLazyListState(); val flash = remember { Animatable(0f) }; val bill = remember { BillRead() }; var cell by remember { mutableStateOf<String?>(null) }; var open by rememberSaveable { mutableStateOf<String?>(null) }; var leave by remember { mutableStateOf(false) }
    val on = add.on; val total = on.sumOf { it.minor ?: 0 }; val shared = !s.personal; val payer = add.payer?.takeIf { id -> shared && s.members.any { it.subjectId == id } } ?: s.data.me.id
    val settled = settled()

    // What you bought before, once the page has landed: it must not hold up the way there.
    LaunchedEffect(settled, s.kitchen) { if (!settled) return@LaunchedEffect
        val (again, past) = coroutineScope { val a = async { runCatching { s.api.restock() }.getOrNull() }; val b = async { runCatching { s.api.pastItems() }.getOrNull() }; a.await() to b.await() }
        val lines = again?.let { it.finished + it.runningLow + it.usual }.orEmpty().filter { it.pantry.key == s.kitchen }.map { draftOf(it) }; if (lines.isEmpty() && past == null) return@LaunchedEffect
        val top = list.firstVisibleItemIndex == 0; add.merge(lines + past.orEmpty().map { draftOf(it) }, true); if (top) list.requestScrollToItem(0) }
    LaunchedEffect(find) { val q = find.trim(); if (q.length < 2) return@LaunchedEffect; delay(250); runCatching { s.api.pastItems(q) }.getOrNull()?.let { add.merge(it.map { x -> draftOf(x) }, false) } }

    // The drawer takes a scroll first on the way up, and what the list leaves on the way down.
    val nested = remember { object : NestedScrollConnection {
        override fun onPreScroll(available: Offset, source: NestedScrollSource) = if (available.y < 0 && source == NestedScrollSource.UserInput) Offset(0f, drawer.drag(available.y / d.density) * d.density) else Offset.Zero
        override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource) = if (available.y > 0 && source == NestedScrollSource.UserInput) Offset(0f, drawer.drag(available.y / d.density) * d.density) else Offset.Zero
        override suspend fun onPreFling(available: androidx.compose.ui.unit.Velocity): androidx.compose.ui.unit.Velocity { if (!drawer.between) return androidx.compose.ui.unit.Velocity.Zero; drawer.settle(available.y / d.density); return available }
    } }
    val handle = Modifier.draggable(rememberDraggableState { drawer.drag(it / d.density) }, Orientation.Vertical, onDragStopped = { v -> drawer.settle(v / d.density) })
    /** A bill is read here, then checked line by line on its own page, with whatever is ticked already. */
    fun read(photo: suspend () -> Bitmap?) { if (bill.busy) return; if (s.offline) { Haptics.error(); s.say("You’re offline. Photos can’t be read; tick items below", true); return }
        bill.job = scope.launch { bill.busy = true; try { val b = photo(); if (b == null) { Haptics.error(); s.say("Couldn’t use this photo. Try another", true); return@launch }
            bill.photo = b.asImageBitmap(); Haptics.edges(); val sent = BillFile.encode(b); if (sent == null) { Haptics.error(); s.say("Couldn’t use this photo. Try another", true); return@launch }
            val r = s.api.readReceipt(sent); Haptics.read(); Handed.bill = r; Handed.lines = add.on.map { BoughtLine("add|" + it.id, it.name, it.quantity, it.unit, it.price, it.category, expiresOn = it.expiresOn) }
            if (nav.c.previousBackStackEntry.place() is Place.Bought) nav.back() else nav.swap(Place.Bought(true))
        } catch (e: CancellationException) { throw e } catch (e: ApiError) { Haptics.error(); s.say(BillFile.problem(e), true) } catch (e: Exception) { Haptics.error(); s.say("That photo didn’t work. Try again.", true) } finally { bill.busy = false; bill.photo = null } } }
    fun shoot() { Haptics.shutter(); scope.launch { flash.snapTo(0.9f); flash.animateTo(0f, tween(300)) }; read { Lens.shoot(context) } }
    fun save() { if (busy) return; val bad = on.firstOrNull { !it.ok }; if (bad != null || on.size > 30) { Haptics.error(); s.say(if (bad == null) "At most 30 items at once" else if (bad.qty == null) "${bad.name} needs an amount" else "${bad.name}: the price isn’t a number", true); return }
        busy = true; val kitchen = s.kitchenName; s.attempt({ busy = false }) {
            val r = s.buy(on.map { it.line(s.kitchen) }, once, payer.takeIf { it != s.data.me.id }); Haptics.save()
            // A purchase carries neither, so they follow on the items it made.
            val missed = on.zip(r.items).filter { (x, _) -> x.tag != null || x.askFirst && shared && payer == s.data.me.id }.filter { (x, i) -> runCatching { s.put(s.api.changeItem(i, changes(*listOfNotNull(x.tag?.let { "tag" to it }, if (x.askFirst && shared && payer == s.data.me.id) "askFirst" to true else null).toTypedArray()))) }.isFailure }
            nav.back(); s.boughtNotice("Added ${count(on.size, "item")} to $kitchen" + if (missed.isEmpty()) "" else ". Open ${missed[0].first.name} to finish its settings", r.purchaseId) } }
    BackHandler(on.isNotEmpty() && !busy) { leave = true }

    LightIcons(true)
    BoxWithConstraints(Modifier.fillMaxSize().morph(p.from.ifEmpty { null }, 18.dp, page = true).background(Color.Black)) {
        val h = maxHeight.value; SideEffect { drawer.fit(h) }
        val placed by remember { derivedStateOf { drawer.y.value >= 0 } }; if (!placed) return@BoxWithConstraints
        // The picture keeps its size and slides, so following a finger costs no layout.
        val tall = (Drawer.stops[Drawer.CAMERA] * h + 30).dp
        Box(Modifier.fillMaxWidth().height(tall).graphicsLayer { translationY = (Drawer.camera(drawer.y.value) - tall.value) / 2 * density; alpha = Drawer.cameraAlpha(drawer.y.value) }) {
            Viewfinder(settled); bill.photo?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.Crop, alpha = 0.6f) }
            Box(Modifier.fillMaxSize().drawBehind { if (flash.value > 0) drawRect(Color.White, alpha = flash.value) })
        }
        CameraControls(bill, Modifier.fillMaxWidth().height(tall).graphicsLayer { alpha = Drawer.controlsAlpha(drawer.y.value) }, { drawer.y.value }, { if (on.isEmpty()) nav.back() else leave = true }, ::shoot) { u -> Haptics.tick(); read { BillFile.open(context, u) } }

        Column(Modifier.fillMaxWidth().offset { IntOffset(0, (drawer.y.value * density).roundToInt()) }.height((h * (1 - Drawer.stops[Drawer.FULL])).dp).clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(P.page).nestedScroll(nested)) {
            Column(handle.semantics { customActions = listOf(CustomAccessibilityAction("Show the whole list") { scope.launch { drawer.go(Drawer.FULL) }; true }, CustomAccessibilityAction("Show the camera") { scope.launch { drawer.go(Drawer.CAMERA) }; true }) }) {
                Box(Modifier.fillMaxWidth().height(24.dp), Alignment.Center) { Box(Modifier.size(36.dp, 4.dp).background(P.strong, CircleShape)) }
                Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 4.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                    Text("Add items", Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.titleLarge, maxLines = 1); Small(if (on.isEmpty()) "Tick what you bought" else "${on.size} ticked", Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite }, align = TextAlign.End)
                }
            }
            Search(find, { find = it; if (drawer.stop != Drawer.FULL) scope.launch { drawer.go(Drawer.FULL) } }, "Search items")
            // Names, then three narrow columns.
            Row(Modifier.fillMaxWidth().padding(start = 28.dp, end = 12.dp, top = 6.dp).clearAndSetSemantics { }, Arrangement.spacedBy(6.dp)) { Small("Item", Modifier.weight(1f)); Small("Qty", Modifier.width(62.dp), align = TextAlign.Center); Small("Price", Modifier.width(62.dp), align = TextAlign.Center); Spacer(Modifier.width(44.dp)) }
            val q = find.trim(); val shown = if (q.isEmpty()) add.rows.toList() else add.rows.filter { q.lowercase() in it.name.lowercase() }
            // Only what is above the screen's edge is the list's height; the rest of the drawer is below it.
            val typing = WindowInsets.ime.getBottom(d) > 0
            Box(Modifier.weight(1f).fillMaxWidth().then(if (typing) Modifier.imePadding().padding(bottom = 80.dp) else Modifier)) { LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(bottom = if (typing) 8.dp else (h * Drawer.stops[Drawer.CAMERA]).dp + 24.dp)) {
                if (shared && on.isNotEmpty()) item("payer") { PayerRow(payer) { add.payer = it } }
                cells(shown, { it.id }) { i, x -> DraftRow(x, i, shown.size, if (settled) Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade()) else Modifier, cell, { cell = it; if (it != null && drawer.stop != Drawer.FULL) scope.launch { drawer.go(Drawer.FULL) } }, { open = x.id }) { add.put(it) } }
                if (q.isNotEmpty() && add.rows.none { it.name.equals(q, true) }) item("new") { Column(Modifier.fillMaxWidth().padding(18.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) { if (shown.isEmpty()) Small("No “$q” yet"); MainButton("Add “$q”", Modifier.widthIn(max = 280.dp)) { Haptics.tick(); val x = Draft("new|" + nameKey(q), q.replaceFirstChar(Char::uppercase), "Other", "pcs", "1", "", on = true); add.put(x); find = ""; open = x.id } } }
            } }
        }
        AnimatedVisibility(on.isNotEmpty() || drawer.stop != Drawer.CAMERA, Modifier.align(Alignment.BottomCenter), enter = slideInVertically(Motion.page()) { it }, exit = slideOutVertically(Motion.page()) { it }) {
            Box(Modifier.background(P.page).imePadding()) { Footer { MainButton(if (on.isEmpty()) "Add items" else "Add ${count(on.size, "item")} · ${total.money()}", Modifier.fillMaxWidth(), on.isNotEmpty(), busy = busy, onClick = ::save) } }
        }
        Snackbars(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().imePadding().padding(bottom = 84.dp))
    }
    open?.let { id -> add.rows.firstOrNull { it.id == id }?.let { x -> DraftSheet(x, payer, { add.payer = it }, { open = null }) { add.put(it) } } }
    if (leave) AskTwo("Leave without adding?", "What you ticked isn’t in the kitchen yet.", "Stay", "Leave", { leave = false }, danger = true) { nav.back() }
}
/** The page has arrived where it was going: nothing slow should run before that. */
@Composable internal fun settled(): Boolean { val t = LocalVisible.current?.transition ?: return true; return t.currentState == EnterExitState.Visible && t.targetState == EnterExitState.Visible }
/** A bill being read. */
private class BillRead { var busy by mutableStateOf(false); var photo by mutableStateOf<ImageBitmap?>(null); var job: Job? = null }
/** What was read from a bill, on its way to "What did you buy?", with the lines you had ticked. */
internal object Handed { var bill by mutableStateOf<Receipt?>(null); var lines: List<BoughtLine> = emptyList() }

/** Who paid for all of it, out of the kitchen's people. */
@Composable private fun PayerRow(payer: String, i: Int = 0, n: Int = 1, set: (String) -> Unit) { val s = LocalStore.current; var open by remember { mutableStateOf(false) }
    Box(Modifier.padding(bottom = if (n == 1) 8.dp else 0.dp)) { Cell(i, n, onClick = { open = true }, role = Role.Button) { Avatar(payer, s.name(payer), 36.dp); Column(Modifier.weight(1f)) { Small("Paid by"); Body(s.first(payer)) }; Glyph(R.drawable.ic_down, size = 20.dp, tint = P.muted) }
        Menu(open, { open = false }, DpOffset(24.dp, 0.dp)) { s.members.sortedByDescending { it.subjectId == s.data.me.id }.forEach { m -> MenuRow(s.first(m.subjectId), chosen = m.subjectId == payer, picture = { Avatar(m.subjectId, m.displayName.orEmpty(), 26.dp) }) { open = false; Haptics.tick(); set(m.subjectId) } } } } }
/** Everything about one row: name, amount, price, kind, use-by, tag, who paid and whether to ask. */
@Composable private fun DraftSheet(x: Draft, payer: String, pay: (String) -> Unit, gone: () -> Unit, put: (Draft) -> Unit) { val s = LocalStore.current; val mine = payer == s.data.me.id
    fun set(d: Draft) = put(d.copy(on = true))
    Sheet(gone, x.name.ifBlank { "New item" }, footer = { MainButton("Done") { if (x.name.isBlank()) { Haptics.error(); s.say("Give it a name", true) } else close { } } }) {
        Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp)) {
            if (x.id.startsWith("new|")) Labelled("Name") { Field(x.name, { set(x.copy(name = it.take(80))) }, "Name", caps = KeyboardCapitalization.Sentences) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Labelled("Amount", Modifier.weight(1f)) { Field(x.quantity, { set(x.copy(quantity = it.take(7))) }, "1", type = KeyboardType.Decimal) }; Labelled("Price", Modifier.weight(1f)) { Field(x.price, { set(x.copy(price = it.take(9))) }, "0", type = KeyboardType.Decimal) } }
        }
        ChipRow(Modifier.padding(top = 6.dp)) { Units.all.forEach { u -> Chip(u, u == x.unit, chosen = u == x.unit) { Haptics.tick(); set(x.copy(unit = u)) } } }
        val n = if (s.personal) 3 else if (mine) 5 else 4
        DetailRows(x.category, { set(x.copy(category = it)) }, x.expiresOn, { set(x.copy(expiresOn = it)) }, x.tag, { set(x.copy(tag = it)) }, 0, n)
        if (!s.personal) { PayerRow(payer, 3, n, pay); if (mine) SwitchRow(4, n, x.askFirst, "Ask me first", "You approve each use. Change who never needs to ask on its page.", R.drawable.ic_shield) { set(x.copy(askFirst = it)) } }
        if (!s.personal) Small("Who paid counts for everything you add now.", Modifier.padding(28.dp, 8.dp), lines = 2)
    }
}

@Composable private fun DraftRow(x: Draft, i: Int, n: Int, modifier: Modifier, cell: String?, edit: (String?) -> Unit, open: () -> Unit, put: (Draft) -> Unit) = CellFrame(i, n, modifier) {
    fun flip() { Haptics.tick(); put(x.copy(on = !x.on)) }; val q = x.id + "|q"; val p = x.id + "|p"
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(end = 0.dp, top = 2.dp, bottom = 2.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        Row(Modifier.weight(1f).heightIn(min = 56.dp).clickable(onClickLabel = "Change its details", role = Role.Button, onClick = open).padding(start = 12.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) { FoodDisc(x.name, FoodGroup.of(x.category), 36.dp)
            Column(Modifier.weight(1f)) { Body(x.name, lines = 2); Row(verticalAlignment = Alignment.CenterVertically) { Small(x.unit + (x.why?.let { " · $it" } ?: ""), Modifier.weight(1f, false)); Glyph(R.drawable.ic_down, size = 14.dp, tint = P.muted) } } }
        Cellet(x.quantity, "Quantity of ${x.name}, ${x.unit}", x.on && x.qty == null, cell == q, { edit(q) }, { edit(p) }, { edit(null) }) { put(x.copy(quantity = it, on = true)) }
        Cellet(x.price, "Price of ${x.name}", x.on && x.minor == null, cell == p, { edit(p) }, null, { edit(null) }) { put(x.copy(price = it, on = true)) }
        Box(Modifier.size(48.dp).toggleable(x.on, role = Role.Checkbox) { flip() }.semantics { contentDescription = "Add ${x.name}" }, Alignment.Center) { Tick(x.on) }
    }
}
/** A small number box in a row. It is only words until you tap it: a list of real text fields is slow to draw. */
@Composable internal fun Cellet(value: String, label: String, wrong: Boolean, on: Boolean, start: () -> Unit, next: (() -> Unit)?, done: () -> Unit, width: Dp = 62.dp, change: (String) -> Unit) {
    val style = MaterialTheme.typography.bodyMedium.merge(Digits).copy(color = P.ink, textAlign = TextAlign.Center); val frame = Modifier.width(width).heightIn(min = 48.dp).background(P.raised, RoundedCornerShape(12.dp)).then(if (wrong) Modifier.border(2.dp, P.owe, RoundedCornerShape(12.dp)) else Modifier)
    // Stays a field until the next one has the keyboard, so that it doesn't close in between.
    var focused by remember { mutableStateOf(false) }
    if (!on && !focused) { Box(frame.clip(RoundedCornerShape(12.dp)).clickable(onClickLabel = "Change", onClick = start).semantics { contentDescription = label }, Alignment.Center) { Text(value.ifEmpty { "–" }, style = if (value.isEmpty()) style.copy(color = P.muted) else style, maxLines = 1) }; return }
    // Focus selects what is there, so typing replaces it.
    var box by remember { mutableStateOf(TextFieldValue(value, TextRange(0, value.length))) }; if (box.text != value) box = TextFieldValue(value, TextRange(value.length)); val focus = remember { FocusRequester() }; val keys = LocalFocusManager.current
    LaunchedEffect(on) { if (on) runCatching { focus.requestFocus() } }
    BasicTextField(box, { val moved = it.text != box.text; box = it; if (moved) change(it.text.filter { c -> c.isDigit() || c == '.' || c == ',' }.take(7)) }, frame.focusRequester(focus).onFocusChanged { if (focused && !it.isFocused && on) done(); focused = it.isFocused }.semantics { contentDescription = label }, singleLine = true, cursorBrush = SolidColor(P.ink), textStyle = style,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = if (next != null) ImeAction.Next else ImeAction.Done), keyboardActions = KeyboardActions(onNext = { next?.invoke() }, onDone = { keys.clearFocus() })) { inner -> Box(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 14.dp), Alignment.Center) { if (value.isEmpty()) Text("–", style = style.copy(color = P.muted)); inner() } }
}

/** The live picture, once allowed. It asks here and nowhere else; the list works without it. Dark until there is a picture to show, and dark again on the way out. */
@Composable private fun Viewfinder(settled: Boolean) {
    val context = LocalContext.current; val owner = LocalLifecycleOwner.current; var allowed by remember { mutableStateOf(Lens.allowed(context)) }; var asked by rememberSaveable { mutableStateOf(false) }; var said by rememberSaveable { mutableStateOf(false) }; var none by remember { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = it; said = true }
    LaunchedEffect(settled) { if (settled && !allowed && !asked) { asked = true; ask.launch(Manifest.permission.CAMERA) } }
    if (!allowed && !said) return
    if (!allowed || none) { Column(Modifier.fillMaxSize().padding(horizontal = 32.dp), Arrangement.spacedBy(8.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Text(if (none) "No camera on this phone" else "CookPool can’t use the camera", color = Color.White, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center); if (!none) LinkButton("Allow the camera", color = Color.White) { ask.launch(Manifest.permission.CAMERA) }
    }; return }
    var once by remember { mutableStateOf(false) }; LaunchedEffect(settled) { if (settled) { none = !Lens.warm(context); once = !none } }
    if (!once) return
    var live by remember { mutableStateOf(false) }; val view = remember { PreviewView(context).apply { scaleType = PreviewView.ScaleType.FILL_CENTER; implementationMode = PreviewView.ImplementationMode.COMPATIBLE } }
    DisposableEffect(view) { val seen = androidx.lifecycle.Observer<PreviewView.StreamState> { live = it == PreviewView.StreamState.STREAMING }; view.previewStreamState.observe(owner, seen); onDispose { view.previewStreamState.removeObserver(seen) } }
    LifecycleStartEffect(view) { Lens.show(view); onStopOrDispose { Lens.hide() } }
    // On the way out it stops drawing camera frames at once; the page itself is what moves.
    val seen by animateFloatAsState(if (live && settled) 1f else 0f, if (settled) Motion.fade() else snap(), label = "live")
    AndroidView({ view }, Modifier.fillMaxSize(), update = { it.visibility = if (settled) android.view.View.VISIBLE else android.view.View.INVISIBLE })
    Box(Modifier.fillMaxSize().drawBehind { if (seen < 1f) drawRect(Color.Black, alpha = 1 - seen) })
}

/** Close, the kitchen it goes to, what to point at, and gallery, shutter and flash, which ride on the drawer's edge. */
@Composable private fun CameraControls(bill: BillRead, modifier: Modifier, y: () -> Float, close: () -> Unit, shoot: () -> Unit, picked: (android.net.Uri) -> Unit) {
    val nav = LocalNav.current; val s = LocalStore.current; var torch by remember { mutableStateOf(false) }; val ready = Lens.camera != null && !bill.busy
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { u -> if (u != null) picked(u) }
    Box(modifier) {
        Row(Modifier.statusBarsPadding().padding(4.dp).fillMaxWidth(), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
            RoundButton(R.drawable.ic_close, "Close", tint = Color.White, onClick = close); Spacer(Modifier.weight(1f))
            Row(Modifier.heightIn(min = 48.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.5f)).clickable(onClickLabel = "Change kitchen", role = Role.Button) { nav.sheet = SheetFor.PickKitchen }.padding(start = 10.dp, end = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                KitchenTile(s.kitchen.takeIf { !s.personal }, 26.dp); Text(s.kitchenName, Modifier.widthIn(max = 180.dp), Color.White, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis); Glyph(R.drawable.ic_down, size = 18.dp, tint = Color.White) }
            Spacer(Modifier.weight(1f)); Spacer(Modifier.size(48.dp))
        }
        Column(Modifier.fillMaxWidth().offset { IntOffset(0, ((y() - 132) * density).roundToInt()) }, horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.background(Color.Black.copy(alpha = 0.5f), CircleShape).padding(14.dp, 7.dp).semantics { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) { if (bill.busy) CircularProgressIndicator(Modifier.size(16.dp), Color.White, 2.dp); Text(if (bill.busy) "Reading your receipt…" else "Got a bill? Fit the whole of it in", color = Color.White, style = MaterialTheme.typography.bodyMedium) }
            Row(Modifier.fillMaxWidth().padding(horizontal = 36.dp, vertical = 10.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                RoundButton(R.drawable.ic_gallery, "Choose a photo", enabled = !bill.busy, tint = Color.White) { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
                if (bill.busy) RoundButton(R.drawable.ic_close, "Stop reading", Modifier.size(72.dp), tint = Color.White) { bill.job?.cancel() }
                else Box(Modifier.size(72.dp).border(4.dp, Color.White, CircleShape).padding(7.dp).clip(CircleShape).background(Color.White.copy(alpha = if (ready) 1f else 0.4f)).clickable(ready, "Take the photo", Role.Button, onClick = shoot).semantics { contentDescription = "Take a photo of the bill" })
                RoundButton(R.drawable.ic_flash, if (torch) "Turn the light off" else "Turn the light on", enabled = ready && Lens.hasTorch, tint = if (torch) Color(0xFFFFD54A) else Color.White) { torch = !torch; Lens.torch(torch) }
            }
        }
    }
}
