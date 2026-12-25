package store.cookpool.app.screens

import android.content.*
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import kotlinx.coroutines.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The recipe page, for the server's recipes and the built-in ones alike. [Place.Recipe.from] is the key of the card or row it grew out of.

/** A recipe, from the phone at once when it was opened before, and read again. */
@Composable fun rememberRecipe(id: String): Load<Recipe> { val s = LocalStore.current; val l = rememberLoad("recipe", id) { Bench.read(s.api, id) }; remember(l) { if (l.value == null) l.value = Bench.recipe(id); l }; return l }
/** Its ingredients against the kitchen on screen. By name until the server has said what they are. */
@Composable fun rememberFound(r: Recipe?): List<Found> { val s = LocalStore.current; val stock = stockWord()
    if (r != null) LaunchedEffect(r.id, r.updatedAt, stock, s.offline, Bench.links(r.id) == null) { if (s.items != null && !s.offline && Bench.links(r.id)?.stock != stock) runCatching { Bench.readLinks(s.api, r.id, stock) } }
    val links = r?.let { Bench.links(it.id) }; return remember(r, links, s.items) { if (r == null) emptyList() else Match.find(r, s.items.orEmpty(), links) } }
/** Low when the phone lies on its side, so the words still show. */
@Composable fun photoHeight(tall: Dp = 300.dp): Dp { val h = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.height.toDp() }; return minOf(tall, h * 0.42f).coerceAtLeast(120.dp) }
/** The way an ingredient's amount is typed: in its line's own unit. */
private fun plainUnit(milli: Long, unit: String?) = Qty.plain(milli * 1000 / Scale.unit(unit)).replace(",", "")
fun lineAmount(milli: Long, unit: String?) = "${plainUnit(milli, unit)} ${unit.orEmpty()}".trim()

@Composable fun RecipePage(p: Place.Recipe) {
    val s = LocalStore.current; val nav = LocalNav.current; val load = rememberRecipe(p.id); val r = load.value; val found = rememberFound(r); val d = Bench.draft(p.id); val start = rememberTimerStart()
    rememberLoad("mine") { Bench.readMine(s.api) }
    val copy = r?.let(Bench::copyOf); var menu by remember { mutableStateOf(false) }; var busy by remember { mutableStateOf(false) }; var shake by remember { mutableIntStateOf(0) }; val cooking = rememberCookStart()
    val once = remember { Once() }; val scope = rememberCoroutineScope()
    fun save(open: Boolean) { val it = r ?: return; if (busy) return; if (copy != null) { if (open) nav.go(Place.Recipe(copy.id)) else drop(s, copy); return }
        busy = true; scope.launch { try { val new = copyRecipe(s, it, once); Haptics.yum(true); s.say(if (open) "A copy is in My recipes" else "Saved to my recipes"); if (open) nav.go(Place.Recipe(new.id)) } catch (e: Exception) { s.say(e) } finally { busy = false } } }
    PhotoPage(r?.name ?: "Recipe", { Photo(Catalogue.photo(p.id, r?.name), it) }, p.from, photoHeight(), actions = { if (r != null) {
        if (r.mine) PhotoButton(R.drawable.ic_edit, "Edit recipe") { nav.go(Place.EditRecipe(r.id)) } else PhotoButton(if (copy != null) R.drawable.ic_mark_fill else R.drawable.ic_mark, if (copy != null) "Saved. Remove from my recipes" else "Save to my recipes", copy != null) { save(false) }
        PhotoButton(R.drawable.ic_share, "Who can see it") { nav.sheet = SheetFor.RecipeVisibility(r.id) }
        Box { PhotoButton(R.drawable.ic_more2, "More") { menu = true }; Menu(menu, { menu = false }) {
            fun pick(f: () -> Unit) { menu = false; f() }
            MenuRow("See the plan", R.drawable.ic_clock) { pick { nav.go(Place.Plan(r.id)) } }
            MenuRow("Who can see it", R.drawable.ic_eye) { pick { nav.sheet = SheetFor.RecipeVisibility(r.id) } }
            // Only a recipe that has a link can be looked at through it.
            r.linkCode?.let { code -> MenuRow("Open as someone with the link", R.drawable.ic_link) { pick { nav.go(Place.RecipeLink(code)) } } }
            if (r.mine) { MenuRow("Edit", R.drawable.ic_edit) { pick { nav.go(Place.EditRecipe(r.id)) } }; MenuRow("Delete recipe", R.drawable.ic_trash, danger = true) { pick { nav.back(); drop(s, r, "${r.name} deleted") } } }
            else MenuRow(if (copy != null) "Open my copy" else "Make my own copy", R.drawable.ic_copy) { pick { save(true) } }
        } }
    } }, footer = if (r == null) null else ({ val quick = rememberQuickCook(r, found) { shake++ }
        Pair2(Modifier.shake(shake.takeIf { it > 0 })) { m -> MainButton("Cooked!", m, quiet = true, busy = quick.busy) { quick.go() }; MainButton(if (s.cooking?.recipe == r.id) "Resume cooking" else "Start step by step", m, enabled = r.guidedSteps.isNotEmpty()) { cooking(r) } } })) {
        loaded(load) { r -> recipeBody(s, nav, r, found, d, p.from, start) }
    }
}
/** Two buttons side by side, or one above the other when the words are large. */
@Composable fun Pair2(modifier: Modifier = Modifier, first: Float = 0.38f, content: @Composable (Modifier) -> Unit) = if (LocalDensity.current.fontScale > 1.4f) Column(modifier, Arrangement.spacedBy(8.dp)) { content(Modifier) }
    else androidx.compose.ui.layout.Layout({ content(Modifier) }, modifier) { all, c -> val gap = 8.dp.roundToPx(); val w = c.maxWidth - gap * (all.size - 1)
        val a = (w * first).toInt(); val got = all.mapIndexed { i, m -> m.measure(Constraints.fixedWidth(if (i == 0) a else w - a)) }; val h = got.maxOf { it.height }
        layout(c.maxWidth, h) { var x = 0; got.forEach { it.placeRelative(x, (h - it.height) / 2); x += it.width + gap } } }

private fun LazyListScope.recipeBody(s: Store, nav: Nav, r: Recipe, found: List<Found>, d: Sizing, from: String, start: (Recipe, Int, Int) -> Boolean) {
    fun set(n: Sizing) = Bench.draft(r.id, n)
    val spec = Catalogue.find(r.id); val main = r.mainLine; val mainFound = found.firstOrNull { it.line.position == main?.position }; val here = if (s.personal) "your kitchen" else s.kitchenName
    val timers = CookTimers.all.filter { it.recipe == r.id }; val on = r.lines.count { it.position !in d.off }
    item("title") { Column(Modifier.padding(16.dp, 16.dp, 16.dp, 4.dp), Arrangement.spacedBy(6.dp)) {
        Text(r.name, Modifier.travelText("$from/title").semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge)
        spec?.let { Body(it.subtitle, color = P.muted, lines = 3) }
        Small(if (spec != null) "by CookPool · ${spec.region}" else (if (r.mine) "by you" else "by ${r.ownerName ?: "someone"}") + (r.source?.ownerName?.let { " · from $it" } ?: ""), lines = 2)
    } }
    item("facts") { val cost = d.cost(found); val all = listOfNotNull(r.minutes?.let { Triple("$it min", "in all", null) }, spec?.let { Triple("${it.kcal} kcal", "${it.proteinG} g protein", null) }, Triple(if (cost > 0) cost.moneyWhole(s.pantry?.currency ?: "INR") else "–", "from $here", null)); Facts(*all.toTypedArray()) }
    if (main != null) item("size") { Column { Section("How much"); Plate {
        val now = d.need(main)!!; val step = Scale.mainStep(main.qtyMilli!!, main.unit)
        FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, itemVerticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.padding(end = 8.dp)) { Body(main.name, lines = 2); Small("serves ${Scale.portions(r.servesHalf, d.factor).label}") }
            Stepper(lineAmount(now, main.unit), now, { Haptics.scale(); set(d.set(r, main, (now - step).coerceAtLeast(minOf(step, main.qtyMilli)))) }, { Haptics.scale(); set(d.set(r, main, now + step)) }, what = main.name, canLess = now > minOf(step, main.qtyMilli), canMore = d.factor < 20_000)
        }
        Segments(Scale.sizes, Scale.near(d.factor) ?: 0, { if (it == 500) "½×" else if (it == 1000) "1×" else if (it == 1500) "1½×" else "2×" }) { Haptics.scale(); set(d.size(it)) }
        if (mainFound?.status(now) == "short") LinkButton("Use all ${lineAmount(mainFound.available, main.unit)} you have") { Haptics.scale(); set(d.set(r, main, mainFound.available)) }
    } } }
    val long = r.guidedSteps.firstOrNull { it.kind == Phase.Wait && (it.minSeconds ?: 0) >= 3600 && it.position !in d.done } ?: r.guidedSteps.firstOrNull()?.takeIf { it.kind == Phase.Wait && (it.minSeconds ?: 0) >= 720 && it.position !in d.done }
    if (long != null && CookTimers.of(r.id, long.position) == null) item("long") { Plate(Modifier.animateItem()) { Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) { Glyph(R.drawable.ic_wait, tint = P.ink); Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
        Body("Long prep first", weight = FontWeight.SemiBold); Body(long.text, color = P.muted, lines = 6); long.time(d.factor)?.let { Small(span(it)) }
        FlowRow { LinkButton(StepWords.startNow(long.text)) { start(r, long.position, d.factor) }; LinkButton("Already done", color = P.muted) { Haptics.tick(); set(d.copy(done = d.done + long.position)) } }
    } } } }
    item("ing") { Section("Ingredients ($on/${r.lines.size})", "Add missing") { addMissing(s, found, d) } }
    cells(r.lines, { "i${it.position}" }) { i, l -> val f = found.getOrNull(i); IngredientRow(i, r.lines.size, l, f, d, s, r) }
    ask(s, r, found)
    if (timers.isNotEmpty()) { item("timers") { Section("Kitchen timers") }; cells(timers, { "t${it.id}" }) { i, t -> TimerRow(i, timers.size, t) } }
    if (r.guidedSteps.isNotEmpty()) { item("steps") { Section("Steps", "See the plan") { nav.go(Place.Plan(r.id)) } }
        cells(r.guidedSteps, { "s${it.position}" }) { i, st -> val done = st.position in d.done; val pale by animateFloatAsState(if (done) 0.5f else 1f, Motion.fade(), label = "done")
            Cell(i, r.guidedSteps.size) { Box(Modifier.align(Alignment.Top).size(48.dp).clip(CircleShape).toggleable(done, role = Role.Checkbox) { Haptics.tick(); set(d.copy(done = if (done) d.done - st.position else d.done + st.position)) }.semantics { contentDescription = "Step ${i + 1} done" }, Alignment.Center) {
                    Box(Modifier.size(32.dp).background(if (done) P.action else P.raised, CircleShape), Alignment.Center) { if (done) Glyph(R.drawable.ic_check, size = 18.dp, tint = P.onAction) else Text("${i + 1}", Modifier.clearAndSetSemantics { }, P.ink, fontSize = 14.dp.fixedSp()) } }
                Column(Modifier.weight(1f).graphicsLayer { alpha = pale }) { Body(st.text, lines = 12)
                    st.tip?.let { Small(it, lines = 4) }
                    val time = st.time(d.factor); if (time != null) Chip(if (st.whistles != null && st.minSeconds == null) "${st.whistles} whistles, about ${span(time)}" else "Start ${span(time)} timer", icon = R.drawable.ic_timer) { start(r, st.position, d.factor) } } } } }
}
/** A box of its own on the page. */
@Composable fun Plate(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Column(modifier.padding(12.dp, 6.dp).fillMaxWidth().background(P.card, RoundedCornerShape(20.dp)).padding(16.dp, 14.dp), Arrangement.spacedBy(10.dp), content = content)

@Composable private fun LazyItemScope.IngredientRow(i: Int, n: Int, l: RecipeLine, f: Found?, d: Sizing, s: Store, r: Recipe) {
    val on = l.position !in d.off; val pale by animateFloatAsState(if (on) 1f else 0.5f, Motion.fade(), label = "off"); val need = d.need(l); val status = f?.status(need) ?: "always"; var once by remember { mutableStateOf(false) }
    // Large words leave no room beside them for the amount.
    val large = LocalDensity.current.fontScale > 1.4f
    val amount = @Composable { if (l.toTaste || need == null) Small("to taste") else AmountField(l, need) { Bench.draft(r.id, d.set(r, l, it)) } }
    Cell(i, n) {
        Box(Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).toggleable(on, role = Role.Checkbox) { Haptics.tick(); Bench.draft(r.id, d.copy(off = if (on) d.off + l.position else d.off - l.position)) }.semantics { contentDescription = l.name }, Alignment.Center) { Tick(on) }
        Column(Modifier.weight(1f).graphicsLayer { alpha = pale }) { Body(l.name, lines = 2)
            when (status) {
                "have" -> Row(verticalAlignment = Alignment.CenterVertically) { Glyph(R.drawable.ic_check, size = 14.dp, tint = P.muted); Spacer(Modifier.width(4.dp)); Small("In ${if (s.personal) "your kitchen" else s.kitchenName}") }
                "short" -> Small("Short · you have ${f!!.items.groupBy { it.base }.entries.joinToString(" and ") { (u, all) -> Qty.text(all.sumOf { it.qtyLeftMilli }, u) }}", color = P.owe, lines = 2)
                "missing" -> Box(Modifier.heightIn(min = 32.dp).clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button) { if (!once) { once = true; toShop(s, listOf(l to need)) { once = false } } }, Alignment.CenterStart) { Small("Missing · add to list", color = P.ink, weight = FontWeight.Medium) }
                else -> Small("Always have")
            }
            if (large) amount()
        }
        if (!large) Box(Modifier.graphicsLayer { alpha = pale }) { amount() }
    }
}
/** The number you can change, then its unit. What is typed counts at once; an empty or odd one waits. */
@Composable private fun AmountField(l: RecipeLine, milli: Long, set: (Long) -> Unit) {
    var text by remember(l.position) { mutableStateOf(plainUnit(milli, l.unit)) }; var mine by remember { mutableLongStateOf(milli) }
    if (milli != mine) { mine = milli; text = plainUnit(milli, l.unit) }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        SmallField(text, { t -> if (t.length <= 7 && t.all { it.isDigit() || it == '.' || it == ',' }) { text = t; t.replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }?.let { mine = Math.round(it * Scale.unit(l.unit)); set(mine) } } }, "${l.name} amount in ${l.unit ?: "pieces"}"); Small(l.unit.orEmpty(), Modifier.widthIn(min = 34.dp, max = 64.dp)) }
}
/** A number in a row, small enough to stand beside its name. */
@Composable fun SmallField(value: String, change: (String) -> Unit, label: String) = androidx.compose.foundation.text.BasicTextField(value, change, Modifier.width((24 + 11 * (value.length + 1).coerceIn(4, 9) * LocalDensity.current.fontScale).dp).semantics { contentDescription = label }, singleLine = true, cursorBrush = SolidColor(P.ink),
    textStyle = MaterialTheme.typography.bodyLarge.merge(Digits).copy(color = P.ink, textAlign = TextAlign.End), keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = androidx.compose.ui.text.input.ImeAction.Done)) { inner ->
    Box(Modifier.heightIn(min = 48.dp).background(P.raised, RoundedCornerShape(12.dp)).padding(horizontal = 12.dp), Alignment.CenterEnd) { inner() } }

// Food the list doesn't know, the shopping list, and copies

/** "Use Red onions for Onion?": a name in this kitchen that the server can't place, and a missing line that shares a word with it. */
private fun LazyListScope.ask(s: Store, r: Recipe, found: List<Found>) {
    val links = Bench.links(r.id) ?: return; val missing = found.filter { !it.always && it.items.isEmpty() && it.line.foodKey != null }
    fun words(t: String) = t.lowercase().split(Regex("[^\\p{L}]+")).filter { it.length > 2 }.map { it.removeSuffix("s") }.toSet()
    val (u, l) = links.unlinked.filter { u -> s.items.orEmpty().any { it.id == u.itemId } }.firstNotNullOfOrNull { u -> missing.firstOrNull { (words(it.line.name) intersect words(u.name)).isNotEmpty() }?.let { u to it.line } } ?: return
    item("food") { var busy by remember(u.nameKey) { mutableStateOf(false) }
        fun answer(yes: Boolean) { busy = true; s.attempt({ busy = false }) { links.unlinked.filter { it.nameKey == u.nameKey }.map { it.orgId }.distinct().forEach { s.api.nameFood(u.nameKey, if (yes) l.foodKey else null, it) }; Haptics.tick(); Bench.unlink(r.id); s.say(if (yes) "${u.name} counts as ${l.name} from now on" else "Kept apart") } }
        Plate { Body("Use ${u.name} for ${l.name}?", lines = 3); FlowRow { LinkButton("Yes", enabled = !busy) { answer(true) }; LinkButton("No", enabled = !busy, color = P.muted) { answer(false) } } } }
}
/** Puts lines on the list of the kitchen on screen, with Undo. */
private fun toShop(s: Store, all: List<Pair<RecipeLine, Long?>>, failed: () -> Unit = {}) { val at = s.kitchen
    s.attempt(failed) {
        val put = all.mapNotNull { (l, need) -> try { s.api.addToShopping(at, l.name, need, need?.let { Scale.base(l.unit) }) } catch (e: ApiError) { if (e.reason == "already_listed") null else throw e } }
        Haptics.tick(); val one = all.singleOrNull()?.first?.name
        if (put.isEmpty()) s.say(if (one != null) "$one is on the list already" else "Those are on the list already") else s.undoable(if (one != null) "$one is on the list" else "Added ${put.size} to the shopping list") { put.forEach { s.api.removeFromShopping(at, it.id) }; s.refreshSoon() }
        s.refreshSoon()
    } }
private fun addMissing(s: Store, found: List<Found>, d: Sizing) { if (s.items == null) return s.say("Your kitchen hasn’t loaded yet"); val need = found.filter { it.line.position !in d.off && it.status(d.need(it.line)) in listOf("missing", "short") }
    if (need.isEmpty()) s.say("You have everything") else toShop(s, need.map { f -> val n = d.need(f.line); f.line to n?.minus(f.available)?.coerceAtLeast(0)?.let { Scale.line(it, if (Scale.base(f.line.unit) == "pcs") f.line.unit else Scale.base(f.line.unit), 1000) } }) }

/** Your own copy. A built-in recipe isn't on the server, so it is written there as a new one, each ingredient with the food it is. */
suspend fun copyRecipe(s: Store, r: Recipe, once: Once): Recipe {
    val new = if (!Catalogue.has(r.id)) once.send(r.id) { s.api.saveRecipe(r.id, it) } else {
        val foods = coroutineScope { r.lines.chunked(4).flatMap { four -> four.map { l -> async { s.api.foodFor(l.name.split('/', '(').first().trim())?.key } }.awaitAll() } }
        val body = NewRecipe(r.name, r.servesHalf, r.lines.mapIndexed { i, l -> if (l.toTaste || l.quantity == null) NewLine(l.name, toTaste = true, foodKey = foods[i]) else NewLine(l.name, java.math.BigDecimal(l.quantity.toString()).stripTrailingZeros().toPlainString(), l.unit, isMain = l.isMain.takeIf { it }, foodKey = foods[i]) },
            r.guidedSteps.map { NewStep(it.text, phase = it.phase, heat = it.heat, minSeconds = it.minSeconds, maxSeconds = it.maxSeconds, handsOff = it.handsOff) }, r.minutes, visibility = "only_me")
        once.send(body) { s.api.addRecipe(body, it) } }
    Bench.keep(new); Bench.setMine(listOf(new) + Bench.mine.orEmpty().filter { it.id != new.id }); s.refreshSoon(); return new
}
/** Takes a recipe of yours away, and only tells the server once Undo has gone. */
fun drop(s: Store, r: Recipe, text: String = "Removed from my recipes") { val was = Bench.mine; Bench.setMine(was.orEmpty().filter { it.id != r.id }); Haptics.delete(); s.hold(text, { was?.let(Bench::setMine) }) { s.api.deleteRecipe(r.id); Bench.forget(r.id) } }

/** Three figures side by side: the figure, what it is, and its colour. */
@Composable fun Facts(vararg all: Triple<String, String, Color?>) = Row(Modifier.padding(16.dp, 10.dp).fillMaxWidth().height(IntrinsicSize.Max), Arrangement.spacedBy(3.dp)) { all.forEachIndexed { i, (a, b, c) ->
    val l = if (i == 0) 20.dp else 5.dp; val r = if (i == all.lastIndex) 20.dp else 5.dp
    Column(Modifier.weight(1f).fillMaxHeight().background(P.card, RoundedCornerShape(l, r, r, l)).padding(horizontal = 10.dp, vertical = 12.dp).semantics(true) { }, horizontalAlignment = Alignment.CenterHorizontally) { Body(a, color = c ?: P.ink, weight = FontWeight.SemiBold, align = TextAlign.Center); Small(b, align = TextAlign.Center, lines = 2) }
} }

// Who can see it

private enum class Level(val title: String, val note: String) { Me("Only me", "Nobody else can open it"), Groups("My groups", "People in your kitchens"), Link("Anyone with the link", "Only people you send it to"), Public("Public", "On your profile and in Explore") }
private val Recipe.level get() = when { visibility == "link" && listed -> Level.Public; visibility == "link" -> Level.Link; visibility == "only_me" -> Level.Me; else -> Level.Groups }
fun recipeUrl(code: String) = "https://cookpool.store/r/$code"
/** Newer phones say themselves that something was copied. */
fun copyText(c: Context, s: Store, text: String, said: String) { c.getSystemService(android.content.ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("CookPool", text)); Haptics.tick(); if (android.os.Build.VERSION.SDK_INT < 33) s.say(said) }
fun sendText(c: Context, text: String) { runCatching { c.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)) } }

@Composable fun RecipeVisibilitySheet(f: SheetFor.RecipeVisibility, gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; val c = LocalContext.current; val load = rememberRecipe(f.id); val once = remember { Once() }
    var want by remember { mutableStateOf<Level?>(null) }; var busy by remember { mutableStateOf(false) }
    Sheet(gone, "Who can see it") { val r = load.value
        fun change(to: Level?, said: String?, send: suspend () -> Recipe) { if (busy) return; busy = true; want = to
            s.scope.launch { try { val n = send(); Bench.keep(n); load.value = n; s.refreshSoon(); if (said != null) s.say(said) } catch (e: ApiError) { if (e.reason == "no_profile") close { nav.go(Place.PublicProfile); s.say("Choose a handle first, then make it public") } else s.say(e) } finally { busy = false; want = null } } }
        when {
            r == null -> if (load.failed?.status == 404) EmptyNote("This recipe isn’t here", "It was deleted, or it’s no longer shared with you.", icon = R.drawable.ic_book) else if (load.failed != null) Failed(load.failed) { load.again() } else Skeleton(4)
            !r.mine -> Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp), Arrangement.spacedBy(14.dp)) {
                val copy = Bench.copyOf(r)
                Body((if (r.isSystem) "CookPool made this one, so everyone can see it." else "Only ${r.ownerName?.substringBefore(' ') ?: "its owner"} chooses who sees this recipe.") + if (copy == null) " Save your own copy to choose who sees yours." else " You choose who sees your copy.", color = P.muted, lines = 6)
                if (copy != null) MainButton("Open my copy") { close { nav.go(Place.Recipe(copy.id)) } } else MainButton("Save to my recipes", busy = busy) { busy = true; s.scope.launch { try { copyRecipe(s, r, once); Haptics.yum(true); s.say("Saved to my recipes"); close() } catch (e: Exception) { s.say(e) } finally { busy = false } } }
            }
            else -> { val now = want ?: r.level
                Level.entries.forEachIndexed { i, l -> RadioRow(i, Level.entries.size, now == l, l.title, l.note) { change(l, null) {
                    s.api.changeRecipe(r.id, when (l) { Level.Me -> changes("visibility" to "only_me"); Level.Groups -> changes("visibility" to "groups"); Level.Link -> changes("visibility" to "link", "listed" to false); Level.Public -> changes("visibility" to "link", "listed" to true) }) } } }
                val code = r.linkCode
                if (code != null && r.visibility == "link") {
                    Spacer(Modifier.height(14.dp)); Box(Modifier.padding(horizontal = 16.dp)) { Pair2(first = 0.54f) { m -> MainButton("Copy link", m, icon = R.drawable.ic_copy, enabled = !busy) { copyText(c, s, recipeUrl(code), "Link copied") }; MainButton("Send", m, quiet = true, icon = R.drawable.ic_share, enabled = !busy) { sendText(c, "${r.name}\n${recipeUrl(code)}") } } }
                    if (now == Level.Link) FlowRow(Modifier.padding(horizontal = 8.dp)) { LinkButton("New link", enabled = !busy) { change(null, "Old link stopped, new one made") { s.api.shareRecipe(r.id) } }; LinkButton("Turn off", enabled = !busy) { change(Level.Groups, "The link is off. Your groups can still see it") { s.api.stopSharing(r.id) } } }
                }
            }
        }
    }
}

/** A recipe someone sent a link to, before it is yours. */
@Composable fun RecipeLinkPage(p: Place.RecipeLink) {
    val s = LocalStore.current; val nav = LocalNav.current; val load = rememberLoad("link", p.code) { s.api.recipeByLink(p.code).recipe }; val r = load.value; val stock = stockWord()
    rememberLoad("mine") { Bench.readMine(s.api) }
    val links = rememberLoad("linkmatch", r?.id, stock) { r?.let { s.api.recipeMatch(it.id, 20_000, p.code).links(stock) } }.value
    val copy = r?.let(Bench::copyOf); val once = remember { Once() }; var busy by remember { mutableStateOf(false) }; val found = remember(r, links, s.items) { if (r == null || links == null) null else Match.find(r, s.items.orEmpty(), links) }
    val who = r?.ownerName?.substringBefore(' ') ?: "Someone"
    PhotoPage(r?.name ?: "Recipe", { Photo(Catalogue.photo(null, r?.name), it) }, null, photoHeight(), footer = if (r == null) null else ({
        if (r.mine) MainButton("Open it") { nav.swap(Place.Recipe(r.id)) } else if (copy != null) MainButton("Saved to my recipes", quiet = true, icon = R.drawable.ic_check) { nav.swap(Place.Recipe(copy.id)) }
        else MainButton("Save to my recipes", busy = busy) { busy = true; s.scope.launch { try { val n = once.send { s.api.saveRecipeByLink(p.code, it) }; Bench.keep(n); Bench.setMine(listOf(n) + Bench.mine.orEmpty().filter { it.id != n.id }); Haptics.yum(true); s.say("Saved to my recipes"); s.refreshSoon() } catch (e: Exception) { s.say(e) } finally { busy = false } } }
    })) {
        if (load.failed?.status == 404) { item("gone") { EmptyNote("This link doesn’t work", "It was turned off, or a new one was made. Ask for it again.", "Go to Cook", R.drawable.ic_link) { nav.back() } }; return@PhotoPage }
        loaded(load) { r ->
            item("title") { Column(Modifier.padding(16.dp, 16.dp, 16.dp, 8.dp), Arrangement.spacedBy(6.dp)) {
                Small(if (r.mine) "You shared this recipe · from your link" else "$who shared a recipe · from a link", lines = 2)
                Text(r.name, Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge)
                Body(listOfNotNull(r.minutes?.let { "$it min" }, "serves ${Scale.halves(r.servesHalf)}").joinToString(" · "), color = P.muted)
                if (found != null) { val st = found.map { it.line.name to it.status(it.line.qtyMilli) }; val had = st.count { it.second == "have" || it.second == "always" }
                    fun names(w: String) = st.filter { it.second == w }.joinToString(", ") { it.first.replaceFirstChar(Char::lowercase) }
                    Body(if (had == st.size) "You have all $had" else listOfNotNull("You have $had of ${st.size}", names("missing").ifEmpty { null }?.let { "missing $it" }, names("short").ifEmpty { null }?.let { "short of $it" }).joinToString(" · "), lines = 4) }
            } }
            item("ing") { Section("Ingredients") }
            cells(r.lines, { "i${it.position}" }) { i, l -> val st = found?.getOrNull(i)?.status(l.qtyMilli); Cell(i, r.lines.size) { Two(l.name, if (l.toTaste || l.qtyMilli == null) "to taste" else lineAmount(l.qtyMilli, l.unit), lines = 2); if (st != null) Tag(when (st) { "short" -> "Short"; "missing" -> "Missing"; else -> "Have" }, st == "have" || st == "always") } }
            if (r.guidedSteps.isNotEmpty()) { item("steps") { Section("Steps") }; cells(r.guidedSteps, { "s${it.position}" }) { i, st -> Cell(i, r.guidedSteps.size) { Small("${i + 1}", Modifier.align(Alignment.Top).widthIn(min = 20.dp), P.ink); Column(Modifier.weight(1f)) { Body(st.text, lines = 12); st.time(1000)?.let { Small(span(it)) } } } } }
            item("note") { Small(if (r.mine) "This is what people see when they open your link." else "You get your own copy. $who’s edits won’t change it.", Modifier.padding(28.dp, 12.dp), lines = 3) }
        }
    }
}
