package store.cookpool.app.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

/** Recipes and posts taken off here while the server is still to be asked: see Store.hold. */
internal object TakenOff { var ids by mutableStateOf(emptySet<String>()) }

/**
 * A recipe, new or yours. What is typed is kept on this phone every moment, so a call or a closed app loses nothing;
 * leaving by hand asks first, and then it is gone.
 */
@Composable fun RecipeEditor(p: Place.EditRecipe) {
    val s = LocalStore.current; val nav = LocalNav.current; val new = p.id.isEmpty(); val at = "editor.draft." + p.id.ifEmpty { "new" }; val focus = LocalFocusManager.current
    val kept = remember(p) { Prefs.text(at)?.let { runCatching { json.decodeFromString<RecipeDraft>(it) }.getOrNull() } }
    // What the form started from: nothing, or the recipe as the server has it when the page opened.
    var base by remember(p) { mutableStateOf(if (new) RecipeDraft() else null) }; var draft by remember(p) { mutableStateOf(kept ?: base) }; var found by remember(p) { mutableStateOf(kept != null) }
    val load = rememberLoad(p.id) { if (new) null else s.api.recipe(p.id).recipe }
    LaunchedEffect(load.value) { if (base == null) load.value?.let { r -> RecipeDraft.of(r).let { base = it; if (draft == null) draft = it } } }
    var wrong by remember { mutableStateOf(RecipeWrong()) }; var tries by remember { mutableIntStateOf(0) }; var busy by remember { mutableStateOf(false) }; var ask by remember { mutableStateOf(false) }; var paste by rememberSaveable { mutableStateOf(false) }; var open by rememberSaveable { mutableStateOf<Int?>(null) }
    val once = remember { Once() }; val list = rememberLazyListState(); val d = draft; val dirty = d != null && d != base
    fun set(v: RecipeDraft) { draft = v; if (wrong.any) wrong = if (tries > 0) RecipeRules.check(v) else RecipeWrong() }
    fun keep(v: RecipeDraft?) = Prefs.text(at, v?.let { json.encodeToString(it) })
    var done by remember { mutableStateOf(false) }
    LaunchedEffect(d, base) { delay(300); if (!done) keep(d.takeIf { dirty }) }
    DisposableEffect(p) { onDispose { if (s.phase == Store.Phase.Ready && !done && draft != null && draft != base) keep(draft) } }
    fun leave() { if (dirty && !done) ask = true else nav.back() }
    BackHandler(dirty && !done) { ask = true }

    fun save() { val v = draft ?: return; if (busy) return; focus.clearFocus(); tries++; wrong = RecipeRules.check(v); if (wrong.any) { Haptics.error(); s.say(v.lines.firstOrNull { it.id in wrong.line && wrong.name == null && wrong.minutes == null }?.name?.trim()?.ifEmpty { null }?.let { "$it: ${wrong.first!!.replaceFirstChar(Char::lowercase)}" } ?: wrong.first!!, true)
            // Up or down to the first thing to put right.
            val top = (if (s.offline) 1 else 0) + (if (found) 1 else 0); val lines = top + 3 + if (new && v == base) 1 else 0; val steps = lines + v.lines.size + 2
            val to = if (wrong.name != null || wrong.minutes != null) top else if (wrong.line.isNotEmpty()) lines + v.lines.indexOfFirst { it.id in wrong.line } else if (wrong.lines != null) lines - 1 else steps + v.steps.indexOfFirst { it.id in wrong.step }.coerceAtLeast(0) - 1
            if (list.layoutInfo.visibleItemsInfo.let { l -> to <= l.first().index || to >= l.last().index }) s.scope.launch { list.animateScrollToItem((to - 1).coerceAtLeast(0)) }
            return }
        busy = true
        s.attempt({ busy = false }) {
            // A line that isn't tied to a food always counts as missing, so what was only typed is looked up.
            val linked = coroutineScope { v.lines.filter { it.food == null && it.name.isNotBlank() }.take(15).map { l -> async { l.id to runCatching { s.api.foodFor(RecipeRules.asked(l.name)) }.getOrNull() } }.map { it.await() } }.fold(v) { a, (id, f) -> if (f == null) a else a.link(id, f, rename = false) }
            val b = RecipeRules.body(linked)
            val r = try { once.send(b) { if (new) s.api.addRecipe(b, it) else s.api.changeRecipe(p.id, changes("name" to b.name, "servesHalf" to b.servesHalf, "minutes" to b.minutes, "lines" to b.lines, "steps" to b.steps, "tools" to b.tools), it) } }
                catch (e: ApiError) { if (e.status == 422) { wrong = RecipeRules.refused(v, e); throw ApiError(e.code, wrong.first ?: e.message, e.status, e.details) }; throw e }
            done = true; keep(null); busy = false; Haptics.save()
            // The Cook tab and the recipe page keep their own copy.
            Bench.keep(r); Bench.unlink(r.id); if (new) Bench.setMine(listOf(r) + Bench.mine.orEmpty().filter { it.id != r.id }); s.refreshSoon(); s.say("${r.name} saved")
            if (nav.place == p) { if (new) nav.swap(Place.Recipe(r.id)) else nav.back() }
        }
    }
    fun remove() { done = true; keep(null); Haptics.delete(); val name = load.value?.name ?: d?.name.orEmpty(); nav.back(); if ((nav.place as? Place.Recipe)?.id == p.id) nav.back()
        val was = Bench.mine; Bench.setMine(was.orEmpty().filter { it.id != p.id })
        TakenOff.ids += p.id; s.hold("$name deleted", { TakenOff.ids -= p.id; was?.let(Bench::setMine) }) { s.api.deleteRecipe(p.id); Bench.forget(p.id) } }

    Page(if (new) "New recipe" else "Edit recipe", close = true, back = ::leave, list = list, footer = if (d == null) null else ({ MainButton(if (new) "Save recipe" else "Save changes", Modifier.shake(tries.takeIf { wrong.any }), busy = busy) { save() } })) {
        if (d == null) { loaded(load, 6) { }; return@Page }
        if (load.value?.mine == false) { item("theirs") { EmptyNote("This recipe isn’t yours", "Save it to your recipes first, then change your copy.", icon = R.drawable.ic_lock) }; return@Page }
        if (s.offline) item("offline") { OfflineNote() }
        if (found) item("kept") { Cell { Two("Picked up where you left off", "This wasn’t saved yet.", lines = 3); LinkButton("Start over") { Haptics.delete(); val old = draft; found = false; draft = base ?: RecipeDraft(); wrong = RecipeWrong(); s.hold("Started over", { draft = old }) { } } } }
        item("name") { Column(Modifier.padding(16.dp, 8.dp, 16.dp, 0.dp)) { Label("Name"); Field(d.name, { set(d.copy(name = it)) }, "Name", caps = KeyboardCapitalization.Sentences, example = "Kerala egg curry"); Wrong(wrong.name) } }
        if (new && d == base) item("paste") { Spacer(Modifier.height(12.dp)); LinkRow(0, 1, R.drawable.ic_copy, "Paste a recipe", "From a message, a note or a page") { paste = true } }
        item("size") { Column(Modifier.padding(top = 12.dp)) {
            Cell(0, 2) { Body("Serves", Modifier.weight(1f)); Stepper(Social.halves(d.servesHalf), d.servesHalf.toLong(), { draft?.let { set(it.copy(servesHalf = (it.servesHalf - 1).coerceAtLeast(1))) } }, { draft?.let { set(it.copy(servesHalf = (it.servesHalf + 1).coerceAtMost(200))) } }, what = "servings", canLess = d.servesHalf > 1, canMore = d.servesHalf < 200) }
            Cell(1, 2) { Two("Minutes", "optional"); Stepper(d.minutes?.toString() ?: "0", (d.minutes ?: 0).toLong(), { draft?.let { set(it.copy(minutes = ((it.minutes ?: 0) - 5).takeIf { m -> m > 0 })) } }, { draft?.let { set(it.copy(minutes = ((it.minutes ?: 0) + 5).coerceAtMost(RecipeRules.MINUTES))) } }, what = "minutes", canLess = d.minutes != null) }
            Wrong(wrong.minutes, Modifier.padding(horizontal = 28.dp))
        } }
        item("lines") { Section("Ingredients · main scales the rest") }
        val n = d.lines.size + 1
        cells(d.lines, { "l${it.id}" }) { i, l -> LineRow(d, l, i, n, wrong.line[l.id], Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { f -> draft?.let { set(f(it)) } } }
        item("add") { LinkRow(n - 1, n, R.drawable.ic_plus, "Add an ingredient", end = {}) { if (d.lines.size >= RecipeRules.LINES) s.say("At most ${RecipeRules.LINES} ingredients", true) else { Haptics.tick(); set(d.addLine()) } }; Wrong(wrong.lines, Modifier.padding(horizontal = 28.dp)) }
        item("steps") { Section("Steps · ${d.steps.size}") }
        val m = d.steps.size + 1
        cells(d.steps, { "s${it.id}" }) { i, x -> StepRow(x, i, m, wrong.step[x.id], list, { by -> draft?.let { set(it.moveStep(x.id, by)) } }, if (Hand.id == x.id) Modifier.zIndex(1f).graphicsLayer { translationY = Hand.by } else Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { open = x.id } }
        item("addstep") { LinkRow(m - 1, m, R.drawable.ic_plus, "Add a step", end = {}) { if (d.steps.size >= RecipeRules.STEPS) s.say("At most ${RecipeRules.STEPS} steps", true) else { focus.clearFocus(); val v = d.addStep(); set(v); open = v.steps.last().id } }; Wrong(wrong.steps ?: wrong.other, Modifier.padding(horizontal = 28.dp)) }
        if (new) item("who") { Small("Your groups can see it once it’s saved. Change that on its page.", Modifier.padding(28.dp, 12.dp), lines = 3) }
        else item("delete") { Spacer(Modifier.height(16.dp)); LinkRow(0, 1, R.drawable.ic_trash, "Delete recipe", danger = true) { remove() } }
    }
    val x = d?.steps?.firstOrNull { it.id == open }
    if (x != null) StepSheet(d, x, d.steps.indexOf(x), wrong.step[x.id], { f -> draft?.let { set(it.step(x.id, f)) } }, { draft?.let { set(it.dropStep(x.id)) } }) { open = null; draft?.let { v -> v.steps.firstOrNull { it.id == x.id }?.takeIf { it.blank }?.let { set(v.dropStep(x.id)) } } }
    if (paste) PasteSheet({ paste = false }) { set(it); tries = 0; wrong = RecipeWrong(); Haptics.read() }
    if (ask) AskTwo("Leave without saving?", "Your changes are lost.", "Keep editing", "Leave", { ask = false }, true) { done = true; keep(null); nav.back() }
}
@Composable internal fun Label(text: String, modifier: Modifier = Modifier) = Small(text, modifier.padding(start = 4.dp, bottom = 6.dp, top = 6.dp).clearAndSetSemantics { }, lines = 2)
@Composable internal fun Wrong(text: String?, modifier: Modifier = Modifier) { if (text != null) Small(text, modifier.padding(start = 4.dp, top = 6.dp).semantics { liveRegion = LiveRegionMode.Polite }, P.owe, lines = 3) }
/** The kit's field with an example shown while it is empty; TalkBack still says what it is for. */
@Composable internal fun Field(value: String, change: (String) -> Unit, says: String, example: String, modifier: Modifier = Modifier, lines: Int = 1, caps: KeyboardCapitalization = KeyboardCapitalization.Unspecified) = Field(value, change, example, modifier.semantics { contentDescription = says }, lines = lines, caps = caps)

/** Words typed straight into a row. */
@Composable private fun Inline(value: String, change: (String) -> Unit, hint: String, says: String, modifier: Modifier = Modifier, number: Boolean = false, next: Boolean = false) { val focus = LocalFocusManager.current
    BasicTextField(value, change, modifier.heightIn(min = 48.dp).semantics { contentDescription = says }, singleLine = number, maxLines = 3, cursorBrush = SolidColor(P.ink), textStyle = MaterialTheme.typography.bodyLarge.merge(Digits).copy(color = P.ink, textAlign = if (number) TextAlign.End else TextAlign.Start),
        keyboardOptions = KeyboardOptions(if (number) KeyboardCapitalization.None else KeyboardCapitalization.Sentences, keyboardType = if (number) KeyboardType.Decimal else KeyboardType.Text, imeAction = if (next) ImeAction.Next else ImeAction.Done), keyboardActions = KeyboardActions(onNext = { focus.moveFocus(FocusDirection.Next) }, onDone = { focus.clearFocus() })) { inner ->
        Box(contentAlignment = if (number) Alignment.CenterEnd else Alignment.CenterStart) { if (value.isEmpty()) Text(hint, Modifier.clearAndSetSemantics { }, P.muted, style = MaterialTheme.typography.bodyLarge, maxLines = 1); inner() } } }

@Composable private fun LineRow(d: RecipeDraft, l: DraftLine, i: Int, n: Int, wrong: String?, modifier: Modifier, set: ((RecipeDraft) -> RecipeDraft) -> Unit) { val s = LocalStore.current
    var menu by remember { mutableStateOf(false) }; var units by remember { mutableStateOf(false) }; var here by remember { mutableStateOf(false) }; var offers by remember { mutableStateOf(emptyList<Food>()) }; val called = l.name.ifBlank { "ingredient ${i + 1}" }
    // Offers the foods the kitchen knows while you type, once you pause.
    LaunchedEffect(l.name, l.food, here) { val q = RecipeRules.asked(l.name); if (!here || l.food != null || q.length < 2) { offers = emptyList(); return@LaunchedEffect }; delay(350); offers = runCatching { s.api.foods(q, 4) }.getOrDefault(offers) }
    val amount: @Composable () -> Unit = {
        if (l.toTaste) Chip("to taste") { Haptics.tick(); set { it.toTaste(l.id, false) } }
        else Row(Modifier.background(P.raised, RoundedCornerShape(12.dp)).padding(start = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Inline(l.amount, { v -> if (v.length <= 10) set { it.line(l.id) { x -> x.copy(amount = v) } } }, "", "Amount of $called", Modifier.width(if (bigText()) 84.dp else 46.dp), number = true)
            Box { Box(Modifier.heightIn(min = 48.dp).widthIn(min = 40.dp).clip(RoundedCornerShape(12.dp)).clickable(onClickLabel = "Change unit", role = Role.Button) { units = true }.padding(horizontal = 8.dp), Alignment.Center) { Small(l.unit) }
                Menu(units, { units = false }) { (RecipeRules.units + listOfNotNull(l.word, l.unit)).distinct().forEach { u -> MenuRow(u, chosen = u == l.unit) { units = false; Haptics.tick(); set { it.line(l.id) { x -> x.copy(unit = u) } } } } } }
        }
    }
    CellFrame(i, n, modifier) { Column(Modifier.padding(vertical = 6.dp)) {
        Row(Modifier.fillMaxWidth().padding(start = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            RadioButton(d.mainId == l.id, { if (l.toTaste) s.say("The main ingredient needs an amount", true) else { Haptics.tick(); set { it.copy(main = l.id) } } }, Modifier.semantics { contentDescription = "Main ingredient: $called" }, colors = RadioButtonDefaults.colors(P.action, P.strong))
            Inline(l.name, { v -> if (v.length <= RecipeRules.NAME) set { it.nameLine(l.id, v.replace("\n", " ")) } }, "Ingredient", "Ingredient ${i + 1}", Modifier.weight(1f).onFocusChanged { here = it.isFocused }, next = true)
            if (!bigText()) { Spacer(Modifier.width(8.dp)); amount() }
            Box { RoundButton(R.drawable.ic_more2, "More for $called") { menu = true }
                Menu(menu, { menu = false }) {
                    MenuRow(if (l.toTaste) "With an amount" else "To taste") { menu = false; Haptics.tick(); set { it.toTaste(l.id, !l.toTaste) } }
                    if (!l.toTaste) MenuRow("Unit") { menu = false; units = true }
                    if (i > 0) MenuRow("Move up", R.drawable.ic_up) { menu = false; Haptics.tick(); set { it.moveLine(l.id, -1) } }
                    if (i < d.lines.lastIndex) MenuRow("Move down", R.drawable.ic_down) { menu = false; Haptics.tick(); set { it.moveLine(l.id, 1) } }
                    MenuRow("Remove", R.drawable.ic_trash, danger = true) { menu = false; Haptics.delete(); set { it.dropLine(l.id) } }
                } }
        }
        if (bigText()) Row(Modifier.padding(start = 52.dp, bottom = 4.dp)) { amount() }
        if (offers.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()).padding(start = 52.dp, end = 12.dp), Arrangement.spacedBy(8.dp)) { offers.forEach { f -> Chip(f.name) { Haptics.tick(); offers = emptyList(); set { it.link(l.id, f) } } } }
        Wrong(wrong, Modifier.padding(start = 48.dp, end = 16.dp, bottom = 6.dp))
    } }
}

/** The step under the finger, and how far it has been carried. */
private object Hand { var id by mutableStateOf<Int?>(null); var by by mutableFloatStateOf(0f) }
@Composable private fun StepRow(x: DraftStep, i: Int, n: Int, wrong: String?, list: LazyListState, move: (Int) -> Unit, modifier: Modifier, open: () -> Unit) { val key = "s${x.id}"; val go by rememberUpdatedState(move)
    CellFrame(i, n, modifier) { CellRow(Modifier.clickable(onClickLabel = "Edit step", role = Role.Button, onClick = open).semantics { customActions = listOfNotNull(CustomAccessibilityAction("Move up") { go(-1); true }.takeIf { i > 0 }, CustomAccessibilityAction("Move down") { go(1); true }.takeIf { i < n - 2 }) }) {
        Box(Modifier.sizeIn(32.dp, 32.dp).background(P.raised, CircleShape), Alignment.Center) { Small("${i + 1}", color = P.ink) }
        Column(Modifier.weight(1f)) { Body(x.text.ifBlank { "What to do" }, color = if (x.text.isBlank()) P.muted else P.ink, lines = 6)
            listOfNotNull(if (x.phase == "prep") "Prep" else null, RecipeRules.heading(x), RecipeRules.until(x.sense, x.checkpoint)).joinToString(" · ").ifEmpty { null }?.let { Small(it, lines = 3) }; wrong?.let { Small(it, color = P.owe, lines = 2) } }
        // Hold the handle and carry the step past its neighbours.
        Box(Modifier.size(48.dp).pointerInput(x.id) { detectDragGesturesAfterLongPress({ Hand.by = 0f; Hand.id = x.id; Haptics.menu() }, { Hand.id = null }, { Hand.id = null }) { c, a -> c.consume(); Hand.by += a.y
            val seen = list.layoutInfo.visibleItemsInfo; val me = seen.firstOrNull { it.key == key } ?: return@detectDragGesturesAfterLongPress; val mid = me.offset + me.size / 2 + Hand.by
            val up = seen.firstOrNull { it.index == me.index - 1 && (it.key as? String)?.matches(STEP) == true }; val down = seen.firstOrNull { it.index == me.index + 1 && (it.key as? String)?.matches(STEP) == true }
            if (down != null && mid > down.offset + down.size / 2) { go(1); Hand.by -= down.size; Haptics.tick() } else if (up != null && mid < up.offset + up.size / 2) { go(-1); Hand.by += up.size; Haptics.tick() }
        } }.clearAndSetSemantics { }, Alignment.Center) { Glyph(R.drawable.ic_drag, size = 22.dp, tint = P.muted) }
    } }
}
private val STEP = Regex("s\\d+")

/** One of a few, or none of them: a second tap takes it back. */
@OptIn(ExperimentalLayoutApi::class)
@Composable private fun <T> Choice(title: String, all: List<Pair<T, String>>, on: (T) -> Boolean, pick: (T) -> Unit) { Label(title, Modifier.padding(start = 16.dp, top = 8.dp)); FlowRow(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) { all.forEach { (v, t) -> Chip(t, on(v), chosen = on(v)) { Haptics.tick(); pick(v) } } } }

@OptIn(ExperimentalLayoutApi::class)
@Composable private fun StepSheet(d: RecipeDraft, x: DraftStep, i: Int, wrong: String?, set: ((DraftStep) -> DraftStep) -> Unit, drop: () -> Unit, gone: () -> Unit) = Sheet(gone, "Step ${i + 1}", footer = {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { MainButton("Remove step", Modifier.weight(1f), quiet = true) { Haptics.delete(); close { drop() } }; MainButton("Done", Modifier.weight(1f)) { close() } }
}) { Column {
    Column(Modifier.padding(horizontal = 16.dp)) { Label("What to do"); Field(x.text, { v -> if (v.length <= RecipeRules.TEXT) set { it.copy(text = v) } }, "What to do", "Fry the onions until brown", lines = 3, caps = KeyboardCapitalization.Sentences); Wrong(wrong); Spacer(Modifier.height(10.dp))
        Segments(listOf("prep", "cook"), x.phase, { if (it == "prep") "Prep" else "Cook" }) { v -> set { it.copy(phase = v) } } }
    val lines = d.lines.filter { it.name.isNotBlank() }
    if (lines.isNotEmpty()) { Label("Goes in now, amounts follow the size", Modifier.padding(start = 16.dp, top = 8.dp)); FlowRow(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) { lines.forEach { l -> val on = l.id in x.lines; Box(Modifier.semantics { toggleableState = if (on) androidx.compose.ui.state.ToggleableState.On else androidx.compose.ui.state.ToggleableState.Off }) { Chip(l.name.trim(), on) { Haptics.tick(); set { it.copy(lines = if (on) it.lines - l.id else it.lines + l.id) } } } } } }
    Choice("Flame", listOf(0 to "Off", 1 to "Low", 2 to "Medium", 3 to "High"), { x.heat == it }) { v -> set { it.copy(heat = v.takeIf { h -> h != it.heat }) } }
    Choice("Time", listOf(DraftStep.Time.None to "None", DraftStep.Time.Minutes to "Minutes", DraftStep.Time.Whistles to "Whistles"), { x.time == it }) { v -> set { it.copy(time = v) } }
    if (x.time != DraftStep.Time.None) { Spacer(Modifier.height(8.dp))
        if (x.time == DraftStep.Time.Minutes) {
            Cell(0, 3) { Body("At least", Modifier.weight(1f)); Stepper(RecipeRules.span(x.min, x.min), x.min.toLong(), { set { RecipeRules.least(it, false) } }, { set { RecipeRules.least(it, true) } }, what = "time, at least", canLess = x.min > 60) }
            Cell(1, 3) { Body("At most", Modifier.weight(1f)); Stepper(RecipeRules.span(x.max, x.max), x.max.toLong(), { set { RecipeRules.most(it, false) } }, { set { RecipeRules.most(it, true) } }, what = "time, at most", canLess = x.max > 60, canMore = x.max < RecipeRules.SECONDS) }
        } else Cell(0, 2) { Body("Whistles", Modifier.weight(1f)); Stepper("${x.whistles}", x.whistles.toLong(), { set { it.copy(whistles = (it.whistles - 1).coerceAtLeast(1)) } }, { set { it.copy(whistles = (it.whistles + 1).coerceAtMost(RecipeRules.WHISTLES)) } }, what = "whistles", canLess = x.whistles > 1, canMore = x.whistles < RecipeRules.WHISTLES) }
        val n = if (x.time == DraftStep.Time.Minutes) 3 else 2; SwitchRow(n - 1, n, x.handsOff, "Hands off", "They can do something else meanwhile") { v -> set { it.copy(handsOff = v) } }
        Choice("More food takes", listOf("fixed" to "Same time", "partly" to "A bit longer", "linear" to "Longer"), { x.rule == it }) { v -> set { it.copy(rule = v) } }
    }
    Choice("Done when you can tell by", listOf("look" to "Look", "smell" to "Smell", "sound" to "Sound", "feel" to "Feel", "taste" to "Taste"), { x.sense == it }) { v -> set { it.copy(sense = v.takeIf { h -> h != it.sense }) } }
    Column(Modifier.padding(horizontal = 16.dp)) {
        if (x.sense != null || x.checkpoint.isNotEmpty()) { Label("What to look for"); Field(x.checkpoint, { v -> if (v.length <= RecipeRules.CHECK) set { it.copy(checkpoint = v) } }, "What to look for", when (x.sense) { "smell" -> "nutty"; "sound" -> "like it sizzles"; "feel" -> "soft"; "taste" -> "sour enough"; else -> "golden brown" }) }
        Label("Tip, optional"); Field(x.tip, { v -> if (v.length <= RecipeRules.TIP) set { it.copy(tip = v) } }, "Tip, optional", "", caps = KeyboardCapitalization.Sentences)
        Label("The cook sees"); Column(Modifier.fillMaxWidth().background(LocalCell.current ?: P.card, RoundedCornerShape(20.dp)).padding(16.dp).semantics(true) { }, Arrangement.spacedBy(4.dp)) {
            RecipeRules.heading(x)?.let { Small(it, lines = 3) }; Body(x.text.ifBlank { "What to do" }, lines = 12); val used = d.lines.filter { it.id in x.lines }.mapNotNull(RecipeRules::chip); if (used.isNotEmpty()) Small(used.joinToString(" · "), lines = 6)
            RecipeRules.until(x.sense, x.checkpoint)?.let { Small(it, lines = 3) }; x.tip.trim().ifEmpty { null }?.let { Small("Tip: $it", lines = 4) }
        }
    }
} }

@Composable private fun PasteSheet(gone: () -> Unit, use: (RecipeDraft) -> Unit) { var text by rememberSaveable { mutableStateOf("") }; var wrong by remember { mutableStateOf<String?>(null) }
    Sheet(gone, "Paste a recipe", footer = { MainButton("Read it", Modifier.shake(wrong), enabled = text.isNotBlank()) { val r = PastedRecipe.read(text); if (r == null) { Haptics.error(); wrong = "Couldn’t find an ingredient or a step in that." } else close { use(r) } } }) {
        Column(Modifier.padding(horizontal = 16.dp)) { Small("It’s read on this phone and only fills in the form. Check the amounts before you save.", lines = 4); Spacer(Modifier.height(10.dp))
            Field(text, { text = it.take(20_000); wrong = null }, "The recipe’s text", "Name, ingredients, then the steps", lines = 8, caps = KeyboardCapitalization.Sentences); Wrong(wrong) }
    }
}
