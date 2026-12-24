package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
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
import android.content.pm.PackageManager
import android.graphics.Bitmap
import androidx.activity.compose.*
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.*
import androidx.camera.view.*
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.text.*
import androidx.compose.runtime.saveable.*
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.text.input.*
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlin.math.roundToInt
import kotlinx.coroutines.*
import kotlinx.serialization.Serializable
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// Add items: the camera above, a drawer with the list below. The drawer has three stops and its height drives the camera's.

/** One thing you bought: its amounts as typed, so nothing typed is lost. */
@Serializable data class Draft(val id: String, val name: String, val category: String, val unit: String, val quantity: String, val price: String, val days: Int? = null, val on: Boolean = false) {
    val qty get() = quantity.replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }
    val minor get() = (price.ifBlank { "0" }).replace(',', '.').toBigDecimalOrNull()?.takeIf { it.signum() >= 0 }?.movePointRight(2)?.setScale(0, java.math.RoundingMode.HALF_UP)?.toLong()
    fun line(kitchen: String) = PurchaseLine(kitchen, name, category, quantity.replace(',', '.'), unit, minor ?: 0, expiresOn = days?.let { java.time.LocalDate.now().plusDays(it.toLong()).toString() })
    val ok get() = qty != null && minor != null
}
/** What the page holds while it is open, and through a rotation. */
class AddState(first: List<Draft>) {
    val rows = first.toMutableStateList()
    val on get() = rows.filter { it.on }
    fun put(d: Draft) { val i = rows.indexOfFirst { it.id == d.id }; if (i >= 0) rows[i] = d else rows.add(0, d) }
    companion object { val Saver = Saver<AddState, String>({ json.encodeToString(it.rows.toList()) }, { AddState(json.decodeFromString(it)) }) }
}
private fun drafts() = Catalogue.foods.map { Draft(it.id, it.name, it.category, it.unit, Qty.plain((it.quantity * 1000).toLong()).replace(",", ""), (it.priceMinor / 100).toString(), it.days) }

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
    val s = LocalStore.current; val nav = LocalNav.current; val scope = rememberCoroutineScope(); val d = LocalDensity.current; val focus = LocalFocusManager.current
    val add = rememberSaveable(saver = AddState.Saver) { AddState(drafts()) }; var find by rememberSaveable { mutableStateOf(p.name) }; var receipt by rememberSaveable { mutableStateOf(p.receipt) }
    val drawer = remember { DrawerState(scope, Drawer.HALF) }; var busy by remember { mutableStateOf(false) }; val once = remember { Once() }
    val list = rememberLazyListState(); val flash = remember { Animatable(0f) }; val lens = remember { mutableStateOf<LifecycleCameraController?>(null) }
    val on = add.on; val ready = on.isNotEmpty() && on.all { it.ok }; val total = on.sumOf { it.minor ?: 0 }

    // The drawer takes a scroll first on the way up, and what the list leaves on the way down.
    val nested = remember { object : NestedScrollConnection {
        override fun onPreScroll(available: Offset, source: NestedScrollSource) = if (available.y < 0 && source == NestedScrollSource.UserInput) Offset(0f, drawer.drag(available.y / d.density) * d.density) else Offset.Zero
        override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource) = if (available.y > 0 && source == NestedScrollSource.UserInput) Offset(0f, drawer.drag(available.y / d.density) * d.density) else Offset.Zero
        override suspend fun onPreFling(available: androidx.compose.ui.unit.Velocity): androidx.compose.ui.unit.Velocity { if (!drawer.between) return androidx.compose.ui.unit.Velocity.Zero; drawer.settle(available.y / d.density); return available }
    } }
    val handle = Modifier.draggable(rememberDraggableState { drawer.drag(it / d.density) }, Orientation.Vertical, onDragStopped = { v -> drawer.settle(v / d.density) })
    fun shoot() { val c = lens.value ?: return; Haptics.shutter(); scope.launch { flash.snapTo(0.9f); flash.animateTo(0f, tween(300)) }
        c.takePicture(ContextCompat.getMainExecutor(nav.c.context), object : ImageCapture.OnImageCapturedCallback() {
            override fun onCaptureSuccess(image: ImageProxy) { val b = image.use { it.toBitmap() }; read(s, nav, b, receipt) }
            override fun onError(e: ImageCaptureException) { Haptics.error(); s.say("That photo didn’t work. Try again.", true) }
        }) }
    fun save() { if (busy) return; busy = true; s.attempt({ busy = false }) { s.buy(on.map { it.line(s.kitchen) }, once); Haptics.save(); nav.back(); s.say("Added ${on.size} ${if (on.size == 1) "item" else "items"} to ${s.kitchenName}") } }

    LightIcons(true)
    BoxWithConstraints(Modifier.fillMaxSize().morph(p.from.ifEmpty { null }, 18.dp, page = true).background(Color.Black)) {
        val h = maxHeight.value; SideEffect { drawer.fit(h) }
        val placed by remember { derivedStateOf { drawer.y.value >= 0 } }; if (!placed) return@BoxWithConstraints
        // The picture keeps its size and slides, so following a finger costs no layout.
        val tall = (Drawer.stops[Drawer.CAMERA] * h + 30).dp
        Box(Modifier.fillMaxWidth().height(tall).graphicsLayer { translationY = (Drawer.camera(drawer.y.value) - tall.value) / 2 * density; alpha = Drawer.cameraAlpha(drawer.y.value) }) {
            Viewfinder(lens); Box(Modifier.fillMaxSize().drawBehind { drawRect(Color.White, alpha = flash.value) })
        }
        CameraControls(receipt, { receipt = it }, Modifier.fillMaxWidth().height(tall).graphicsLayer { alpha = Drawer.controlsAlpha(drawer.y.value) }, { drawer.y.value }, lens, ::shoot) { read(s, nav, it, receipt) }

        Column(Modifier.fillMaxWidth().offset { IntOffset(0, (drawer.y.value * density).roundToInt()) }.height((h * (1 - Drawer.stops[Drawer.FULL])).dp).clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(P.page).nestedScroll(nested)) {
            Column(handle.semantics { customActions = listOf(CustomAccessibilityAction("Show the whole list") { scope.launch { drawer.go(Drawer.FULL) }; true }, CustomAccessibilityAction("Show the camera") { scope.launch { drawer.go(Drawer.CAMERA) }; true }) }) {
                Box(Modifier.fillMaxWidth().height(24.dp), Alignment.Center) { Box(Modifier.size(36.dp, 4.dp).background(P.strong, CircleShape)) }
                Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (on.isEmpty()) "Tick what you bought" else "${on.size} ticked", Modifier.weight(1f).semantics { heading(); liveRegion = LiveRegionMode.Polite }, P.ink, style = MaterialTheme.typography.titleLarge)
                    Chip(s.kitchenName, icon = R.drawable.ic_kitchen) { nav.sheet = SheetFor.PickKitchen }
                }
            }
            Search(find, { find = it; if (drawer.stop != Drawer.FULL) scope.launch { drawer.go(Drawer.FULL) } }, "Search or type a new item")
            // Names, then three narrow columns.
            Row(Modifier.fillMaxWidth().padding(start = 28.dp, end = 12.dp, top = 6.dp).clearAndSetSemantics { }, Arrangement.spacedBy(6.dp)) { Small("Item", Modifier.weight(1f)); Small("Qty", Modifier.width(62.dp), align = TextAlign.Center); Small("Price", Modifier.width(62.dp), align = TextAlign.Center); Spacer(Modifier.width(44.dp)) }
            val q = find.trim(); val shown = if (q.isEmpty()) add.rows.toList() else add.rows.filter { q.lowercase() in it.name.lowercase() }
            // Only what is above the screen's edge is the list's height; the rest of the drawer is below it.
            Box(Modifier.weight(1f).fillMaxWidth()) { LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(bottom = (h * Drawer.stops[Drawer.CAMERA]).dp + 24.dp)) {
                if (q.isNotEmpty() && add.rows.none { it.name.equals(q, true) }) item("new") { LinkRow(0, 1, R.drawable.ic_plus, "Add “$q”") { Haptics.tick(); add.put(Draft("new_" + q.lowercase(), q.replaceFirstChar(Char::uppercase), "Other", "pcs", "1", "", on = true)); find = ""; focus.clearFocus() } }
                cells(shown, { it.id }) { i, x -> DraftRow(x, i, shown.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { add.put(it) } }
            } }
        }
        AnimatedVisibility(on.isNotEmpty() || drawer.stop != Drawer.CAMERA, Modifier.align(Alignment.BottomCenter), enter = slideInVertically(Motion.page()) { it }, exit = slideOutVertically(Motion.page()) { it }) {
            Box(Modifier.background(P.page).imePadding()) { Footer { MainButton(if (on.isEmpty()) "Add items" else "Add ${on.size} ${if (on.size == 1) "item" else "items"} · ${total.money()}", Modifier.fillMaxWidth(), ready, busy = busy, onClick = ::save) } }
        }
        Snackbars(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().imePadding().padding(bottom = 84.dp))
    }
}

/** For the Add screen's builder: a photo was taken or picked. POST it to be read, then tick what was found (Items) or go to Place.Bought (Receipt). */
private fun read(s: Store, nav: Nav, photo: Bitmap, receipt: Boolean) { s.say(if (receipt) "Reading bills isn’t ready yet. Tick what you bought." else "Finding items in a photo isn’t ready yet. Tick what you bought.") }

@Composable private fun DraftRow(x: Draft, i: Int, n: Int, modifier: Modifier, put: (Draft) -> Unit) = CellFrame(i, n, modifier) {
    fun flip() { Haptics.tick(); put(x.copy(on = !x.on)) }
    Row(Modifier.fillMaxWidth().clickable(onClick = ::flip).heightIn(min = 60.dp).padding(start = 12.dp, end = 0.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        FoodDisc(x.name, FoodGroup.of(x.category), 36.dp)
        Column(Modifier.weight(1f)) { Body(x.name, lines = 2); Small(x.unit) }
        Cellet(x.quantity, "Quantity of ${x.name}, ${x.unit}", x.on && x.qty == null) { put(x.copy(quantity = it, on = true)) }
        Cellet(x.price, "Price of ${x.name}", x.on && x.minor == null) { put(x.copy(price = it, on = true)) }
        Box(Modifier.size(48.dp).semantics(true) { contentDescription = x.name; role = Role.Checkbox; toggleableState = androidx.compose.ui.state.ToggleableState(x.on); onClick { flip(); true } }, Alignment.Center) { Tick(x.on) }
    }
}
/** A small number box in a row. */
@Composable private fun Cellet(value: String, label: String, wrong: Boolean, change: (String) -> Unit) { val focus = LocalFocusManager.current
    // Focus selects what is there, so typing replaces it.
    var box by remember { mutableStateOf(TextFieldValue(value)) }; if (box.text != value) box = TextFieldValue(value, androidx.compose.ui.text.TextRange(value.length))
    BasicTextField(box, { val moved = it.text != box.text; box = it; if (moved) change(it.text.filter { c -> c.isDigit() || c == '.' || c == ',' }.take(7)) }, Modifier.width(62.dp).heightIn(min = 48.dp).background(P.raised, RoundedCornerShape(12.dp)).then(if (wrong) Modifier.border(2.dp, P.owe, RoundedCornerShape(12.dp)) else Modifier)
        .onFocusChanged { if (it.isFocused) box = box.copy(selection = androidx.compose.ui.text.TextRange(0, box.text.length)) }.semantics { contentDescription = label }, singleLine = true, cursorBrush = SolidColor(P.ink), textStyle = MaterialTheme.typography.bodyMedium.merge(Digits).copy(color = P.ink, textAlign = TextAlign.Center),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Next), keyboardActions = KeyboardActions(onNext = { focus.moveFocus(androidx.compose.ui.focus.FocusDirection.Next) })) { inner -> Box(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 14.dp), Alignment.Center) { if (value.isEmpty()) Small("–"); inner() } }
}

/** The live picture, once allowed. It asks here and nowhere else; the list works without it. */
@Composable private fun Viewfinder(lens: MutableState<LifecycleCameraController?>) {
    val context = LocalContext.current; val owner = LocalLifecycleOwner.current
    var allowed by remember { mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }; var asked by rememberSaveable { mutableStateOf(false) }; var said by rememberSaveable { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = it; said = true }
    LaunchedEffect(Unit) { if (!allowed && !asked) { asked = true; ask.launch(Manifest.permission.CAMERA) } }
    if (!allowed && !said) return
    if (!allowed) { Column(Modifier.fillMaxSize().padding(horizontal = 32.dp), Arrangement.spacedBy(8.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Text("CookPool can’t use the camera", color = Color.White, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center); LinkButton("Allow the camera", color = Color.White) { ask.launch(Manifest.permission.CAMERA) }
    }; return }
    // The page grows first; the camera starts once it has landed, so opening never waits for it.
    var landed by remember { mutableStateOf(Motion.still) }; LaunchedEffect(Unit) { delay(320); landed = true }
    if (!landed) return
    DisposableEffect(owner) { val c = LifecycleCameraController(context).apply { setEnabledUseCases(CameraController.IMAGE_CAPTURE); isPinchToZoomEnabled = false }; runCatching { c.bindToLifecycle(owner) }; lens.value = c; onDispose { c.unbind(); lens.value = null } }
    lens.value?.let { c -> AndroidView({ PreviewView(it).apply { controller = c; scaleType = PreviewView.ScaleType.FILL_CENTER; implementationMode = PreviewView.ImplementationMode.COMPATIBLE } }, Modifier.fillMaxSize()) }
}

/** Close, what to point at, Items or Receipt, and gallery, shutter and flash, which ride on the drawer's edge. */
@Composable private fun CameraControls(receipt: Boolean, set: (Boolean) -> Unit, modifier: Modifier, y: () -> Float, lens: MutableState<LifecycleCameraController?>, shoot: () -> Unit, picked: (Bitmap) -> Unit) {
    val nav = LocalNav.current; val context = LocalContext.current; val scope = rememberCoroutineScope(); val s = LocalStore.current; var torch by remember { mutableStateOf(false) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { u -> if (u != null) scope.launch { val b = withContext(Dispatchers.IO) { runCatching { context.contentResolver.openInputStream(u)!!.use { android.graphics.BitmapFactory.decodeStream(it, null, android.graphics.BitmapFactory.Options().apply { inSampleSize = 2 }) } }.getOrNull() }; if (b != null) picked(b) else s.say("That photo couldn’t be opened.", true) } }
    Box(modifier) {
        Row(Modifier.statusBarsPadding().padding(4.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            RoundButton(R.drawable.ic_close, "Close", tint = Color.White) { nav.back() }; Spacer(Modifier.weight(1f))
            Row(Modifier.background(Color.Black.copy(alpha = 0.5f), CircleShape).padding(3.dp)) { listOf(false to "Items", true to "Receipt").forEach { (v, t) -> val on = receipt == v
                Box(Modifier.heightIn(min = 42.dp).clip(CircleShape).background(if (on) Color.White else Color.Transparent).selectableRole(on) { if (!on) { Haptics.tick(); set(v) } }.padding(horizontal = 18.dp), Alignment.Center) { Text(t, color = if (on) Color.Black else Color.White, style = MaterialTheme.typography.labelLarge) } } }
            Spacer(Modifier.weight(1f)); Spacer(Modifier.size(48.dp))
        }
        Column(Modifier.fillMaxWidth().offset { IntOffset(0, ((y() - 132) * density).roundToInt()) }, horizontalAlignment = Alignment.CenterHorizontally) {
            AnimatedContent(if (receipt) "Fit the whole bill in" else "Point at what you bought", label = "caption", transitionSpec = { fadeIn(Motion.fade()) togetherWith fadeOut(Motion.fade()) }) { Text(it, Modifier.background(Color.Black.copy(alpha = 0.5f), CircleShape).padding(14.dp, 7.dp), Color.White, style = MaterialTheme.typography.bodyMedium) }
            Row(Modifier.fillMaxWidth().padding(horizontal = 36.dp, vertical = 10.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                RoundButton(R.drawable.ic_gallery, "Choose a photo", tint = Color.White) { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
                Box(Modifier.size(72.dp).border(4.dp, Color.White, CircleShape).padding(7.dp).clip(CircleShape).background(Color.White.copy(alpha = if (lens.value == null) 0.4f else 1f)).clickable(lens.value != null, "Take the photo", Role.Button, onClick = shoot).semantics { contentDescription = "Take the photo" })
                RoundButton(R.drawable.ic_flash, if (torch) "Turn the light off" else "Turn the light on", enabled = lens.value != null, tint = if (torch) Color(0xFFFFD54A) else Color.White) { torch = !torch; lens.value?.enableTorch(torch) }
            }
        }
    }
}
private fun Modifier.selectableRole(on: Boolean, pick: () -> Unit) = this.clickable(role = Role.Tab, onClick = pick).semantics { selected = on }
