package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.*
import androidx.compose.foundation.text.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import java.time.LocalDate
import kotlin.math.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// An item's page, the Use sheet, the level check, and its small sheets.

/** An item from the lists, or read on its own when it is in none of them: finished, or in a kitchen that is not on screen. */
class ItemRead(val x: KitchenItem?, val load: Load<KitchenItem>)
@Composable internal fun rememberItem(id: String, kitchen: String): ItemRead { val s = LocalStore.current; val here = s.item(id); var last by remember(id) { mutableStateOf(here) }; if (here != null) SideEffect { last = here }
    val load = rememberLoad(id, here == null) { s.item(id) ?: s.api.item(kitchen, id) }
    return ItemRead(here ?: load.value ?: last, load) }
/** Who is in a kitchen, whichever one is on screen. */
@Composable internal fun rememberPeople(kitchen: String): List<Member> { val s = LocalStore.current; val here = s.data.members[kitchen]
    return here ?: rememberLoad(kitchen) { if (kitchen == PERSONAL_KITCHEN) emptyList() else s.api.members(kitchen) }.value.orEmpty() }
private fun Store.mine(x: KitchenItem) = x.kitchen == PERSONAL_KITCHEN || x.paidBy == data.me.id
private fun gone(e: ApiError?) = e?.status == 404

/** All that is left, used by you. */
fun finish(s: Store, x: KitchenItem) { if (s.offline) { Haptics.error(); s.say("You’re offline. Nothing was logged", true) } else { Haptics.used(); s.use(x, x.qtyLeftMilli) } }
/** "Throw away what is left?", and who that costs. */
@Composable fun WasteAsk(x: KitchenItem, close: () -> Unit) { val s = LocalStore.current; val once = remember { Once() }; val worth = x.worthMinor.money(x.currency); val shared = x.kitchen != PERSONAL_KITCHEN
    val rule = x.wastePolicy ?: s.data.pantries.firstOrNull { it.key == x.kitchen }?.wastePolicy
    AskTwo("Throw away the ${Qty.text(x.qtyLeftMilli, x.base)} left?", if (!shared) "That is $worth of food." else if (rule == "buyer_absorbs") "$worth, which whoever bought it absorbs." else "$worth, split equally by everyone in ${x.pantry.name}.", "Keep it", "Mark wasted", close, danger = true) {
        s.attempt { val r = s.refusals(x) { once.send(x.id) { s.api.waste(x, key = it) } }; Haptics.delete(); s.put(r.item); s.undoable("${x.name} marked wasted") { s.put(s.api.undoMove(x, r.move.id).item); s.refreshSoon() }; s.refreshSoon() }
    }
}
/** A question with two answers. */
@Composable internal fun AskTwo(title: String, text: String, no: String, yes: String, close: () -> Unit, danger: Boolean = false, run: () -> Unit) = AlertDialog(close, { LinkButton(yes, color = if (danger) P.owe else P.ink) { close(); run() } }, dismissButton = { LinkButton(no) { close() } },
    title = { Text(title) }, text = { Text(text, style = MaterialTheme.typography.bodyLarge) }, containerColor = P.sheet, titleContentColor = P.ink, textContentColor = P.muted)

@Composable fun ItemPage(p: Place.Item) { val s = LocalStore.current; val nav = LocalNav.current; val it = rememberItem(p.id, p.kitchen); val x = it.x; val key = p.from.ifEmpty { null }
    val stub = remember(p) { KitchenItem(p.id, PantryRef(orgId = p.kitchen.takeIf { it != PERSONAL_KITCHEN })) }
    val past = rememberLoad(p.id) { s.api.moves(stub) }; val usual = rememberLoad(p.id) { s.api.usuals().usuals.firstOrNull { it.itemId == p.id }?.let { it.now?.qtyMilli?.takeIf { q -> q > 0 } ?: it.lastQtyMilli } ?: 0L }
    val asks = rememberLoad(p.id) { if (p.kitchen == PERSONAL_KITCHEN) emptyList() else s.api.asks().mine.filter { it.item.id == p.id && it.state == "pending" } }
    var all by rememberSaveable { mutableStateOf(false) }; var menu by remember { mutableStateOf(false) }; var edit by rememberSaveable { mutableStateOf(false) }; var waste by remember { mutableStateOf(false) }; val again = remember { Once() }; var buying by remember { mutableStateOf(false) }
    val mine = x != null && s.mine(x); val shared = p.kitchen != PERSONAL_KITCHEN; val manages = !shared || rememberPeople(p.kitchen).firstOrNull { it.subjectId == s.data.me.id }?.role in listOf("owner", "admin")

    fun gotMore(x: KitchenItem) { if (buying) return; buying = true; s.attempt({ buying = false }) {
        val keeps = x.expiresOn?.let { java.time.temporal.ChronoUnit.DAYS.between(Day.date(x.boughtOn), Day.date(it)) }?.takeIf { it > 0 }
        val r = s.buy(listOf(PurchaseLine(p.kitchen, x.name, x.category, quantity(x.qtyBoughtMilli), x.base, x.priceMinor, expiresOn = keeps?.let { LocalDate.now().plusDays(it).toString() }, fromItemId = x.id)), again)
        buying = false; Haptics.save(); s.boughtNotice("Got ${x.name} again, like last time", r.purchaseId)
    } }
    fun remove(x: KitchenItem) { if (x.qtyLeftMilli < x.qtyBoughtMilli) { Haptics.error(); s.say("Some of it was used, so it can’t be removed. Mark the rest finished or wasted.", true); return }
        Haptics.delete(); s.drop(x.id); nav.back(); s.hold("${x.name} removed", { s.undrop(x.id) }) { s.refusals(x) { s.api.removeItem(x) } } }

    Box(Modifier.fillMaxSize().morph(key, 28.dp, page = true)) { Page(x?.name ?: "Item", refresh = { it.load.refresh(); past.refresh(); s.refresh() }, actions = { if (x != null && x.canUse) Box { RoundButton(R.drawable.ic_more2, "More") { menu = true }
        Menu(menu, { menu = false }) { fun pick(run: () -> Unit) { menu = false; run() }
            MenuRow("Edit", R.drawable.ic_edit) { pick { edit = true } }; MenuRow("Note", R.drawable.ic_note) { pick { nav.sheet = SheetFor.ItemNote(p.id, p.kitchen) } }
            if (!shared && x.qtyLeftMilli > 0) MenuRow("Move to a group", R.drawable.ic_swap) { pick { nav.sheet = SheetFor.MoveItem(p.id) } }
            MenuRow("Remove from kitchen", R.drawable.ic_trash, danger = true) { pick { remove(x) } } } } }) {
        if (x == null || gone(it.load.failed) || x.state == "removed") { if (x == null && it.load.failed == null) item("loading") { Skeleton(5) } else if (x == null && !gone(it.load.failed)) item("failed") { Failed(it.load.failed) { it.load.again() } } else item("gone") { EmptyNote("This item isn’t here", "It was finished, moved or removed.", icon = R.drawable.ic_kitchen) }; return@Page }
        if (s.offline) item("offline") { OfflineNote() }
        item("head") { Row(Modifier.padding(16.dp, 8.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) { FoodDisc(x.name, FoodGroup.of(x.kitchenCategory), 64.dp, Modifier.travel("$key/icon"))
            Column { Text(x.name, Modifier.travelText("$key/title").semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineSmall)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) { Chip("${if (mine) "Yours" else s.first(x.paidBy) + "’s"} · ${if (shared) x.pantry.name else "Personal"}") { if (shared) nav.go(Place.Kitchen(p.kitchen)) else s.say("Only you see this") }; x.tag?.let { Tag(it) }; if (x.askFirst) Tag("Ask first") } } } }
        item("level") { Column(Modifier.padding(12.dp, 6.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(P.card).clickable(x.canUse, "Fix how much is left") { nav.go(Place.LevelCheck(p.id, p.kitchen)) }.padding(16.dp), Arrangement.spacedBy(12.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.Bottom) { if (x.qtyLeftMilli > 0) Rolling(Qty.text(x.qtyLeftMilli, x.base), x.qtyLeftMilli, MaterialTheme.typography.headlineMedium, P.ink) else Text("None left", color = P.ink, style = MaterialTheme.typography.headlineMedium); Small("of ${Qty.text(x.qtyBoughtMilli, x.base)}", Modifier.padding(bottom = 4.dp)) }
            LevelBar(x.qtyLeftMilli.toFloat() / x.qtyBoughtMilli.coerceAtLeast(1), Shelf.low(x), height = 14.dp)
            Small(keeps(x) + " · bought for ${x.priceMinor.money(x.currency)}" + (x.note?.let { " · $it" } ?: ""), lines = 3)
        } }
        if (x.qtyLeftMilli > 0 && x.canUse) if (x.mustAsk) item("ask") { val who = s.first(x.answerer ?: x.paidBy); val a = min(usual.value?.takeIf { it > 0 } ?: Using.guess(x), x.qtyLeftMilli); val waits = asks.value?.firstOrNull(); Column(Modifier.padding(16.dp, 10.dp)) {
            MainButton("Ask $who for ${Qty.text(a, x.base)}") { if (waits != null) s.say("Still waiting for $who") else if (s.offline) { Haptics.error(); s.say("You’re offline. Nothing was asked", true) } else { Haptics.save(); s.ask(x, a) } }
            if (waits == null) LinkButton("Another amount") { nav.sheet = SheetFor.UseItem(p.id, p.kitchen) }
            else Row(Modifier.padding(top = 10.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) { Glyph(R.drawable.ic_wait, size = 18.dp, tint = P.muted); Small("Waiting for $who: ${waits.amount.ifEmpty { Qty.text(waits.qtyMilli, x.base) }}. It lapses in 24 h, and nothing is logged yet.", Modifier.weight(1f), lines = 4)
                LinkButton("Cancel") { s.attempt { s.api.cancelAsk(waits); Haptics.tick(); s.say("Ask cancelled"); s.refreshSoon(0) } } }
        } } else item("use") { Section("Use some"); val ready = usual.value != null || usual.failed != null; val quick = Using.quick(x, usual.value); QuickGrid(quick.size + 1) { i, m -> val a = quick.getOrNull(i)
            if (a == null) QuickButton("Other", "amount", modifier = m) { nav.sheet = SheetFor.UseItem(p.id, p.kitchen) } else QuickButton(Qty.text(a, x.base), if (mine) "yours" else x.cost(a).money(x.currency), modifier = m, enabled = ready, label = "Use ${Qty.text(a, x.base)}") { if (s.offline) { Haptics.error(); s.say("You’re offline. Nothing was logged", true) } else { Haptics.used(); s.use(x, a) } } } }
        if (x.canUse) item("acts") { val left = x.qtyLeftMilli > 0 && !x.mustAsk; FlowRow(Modifier.fillMaxWidth().padding(12.dp, 14.dp, 12.dp, 4.dp), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp), maxItemsInEachRow = if (LocalDensity.current.fontScale > 1.4f) 2 else 4) { val m = Modifier.weight(1f)
            Act(R.drawable.ic_cart, "Got more", m, !buying) { gotMore(x) }; if (left) { Act(R.drawable.ic_check, "Finished", m) { finish(s, x) }; Act(R.drawable.ic_trash, "Wasted", m) { waste = true }; Act(R.drawable.ic_cook, "Cook with it", m) { nav.go(Place.Making(item = x.id)) } } } }
        if (x.canUse) { val who = shared && mine; val n = 3 + (if (who) 1 else 0) + if (!shared && x.qtyLeftMilli > 0) 1 else 0
            item("fix") { Spacer(Modifier.height(12.dp)); LinkRow(0, n, R.drawable.ic_ruler, "Fix how much is left", "When the jar and the app disagree") { nav.go(Place.LevelCheck(p.id, p.kitchen)) } }
            item("measures") { LinkRow(1, n, R.drawable.ic_scale, "Measures", x.measures.joinToString(", ") { Words.row(x.dimension, it) }.ifEmpty { if (x.pieces) "${x.rate(1000).money(x.currency)} per ${if (x.base == "pack") "pack" else "piece"}" else "${x.rate(100_000).money(x.currency)} per 100 ${x.base}" }) { nav.sheet = SheetFor.Measures(p.id, p.kitchen) } }
            item("note") { LinkRow(2, n, R.drawable.ic_note, "Note", x.note ?: "For Sunday’s curry") { nav.sheet = SheetFor.ItemNote(p.id, p.kitchen) } }
            if (who) item("who") { LinkRow(3, n, R.drawable.ic_shield, "Who can use it", if (x.askFirst) "Ask me first" else "Anyone in ${x.pantry.name}") { nav.sheet = SheetFor.WhoCanUse(p.id, p.kitchen) } }
            if (!shared && x.qtyLeftMilli > 0) item("move") { LinkRow(3, n, R.drawable.ic_swap, "Move to a group", "It becomes theirs, paid by you") { nav.sheet = SheetFor.MoveItem(p.id) } } }
        val moves = past.value; val rows = moves.orEmpty(); val n = rows.size + if (rows.size < 30) 1 else 0
        if (moves != null) { item("past") { Section("History", if (n > 3) (if (all) "Show less" else "See all") else null) { all = !all } }
            val show = if (all) n else min(3, n)
            items(show, { rows.getOrNull(it)?.id ?: "added" }) { i -> val m = rows.getOrNull(i); val name = { id: String -> s.first(id) }
                if (m == null) PastRow(i, show, "${s.first(x.createdBy)} added ${Qty.text(x.qtyBoughtMilli, x.base)}", if (x.paidBy != x.createdBy) "${s.first(x.paidBy)} paid" else null, x.createdAt.ifEmpty { x.boughtOn }, x.priceMinor.takeIf { it > 0 }?.money(x.currency))
                else { val w = Past.row(m, rows, x, name); PastRow(i, show, w.what, listOfNotNull(w.by, "Undone".takeIf { m.undone }).joinToString(" · ").ifEmpty { null }, m.at, m.costMinor.takeIf { it > 0 && m.kind != "reversal" }?.money(x.currency),
                    if (x.canUse && Past.canUndo(m, rows, s.data.me.id, manages)) ({ s.attempt { val r = s.refusals(x) { s.api.undoMove(x, m.id) }; Haptics.save(); s.put(r.item); s.say("Undone. ${x.name} is at ${Qty.text(r.item.qtyLeftMilli, x.base)}"); s.refreshSoon(0) } }) else null) } } }
        else if (past.failed != null) item("nopast") { Section("History", "Try again") { past.again() }; Cell { Small("The history couldn’t be loaded.", lines = 2) } }
    } }
    if (edit && x != null) EditItemSheet(x) { edit = false }
    if (waste && x != null) WasteAsk(x) { waste = false }
}
private fun keeps(x: KitchenItem) = when (val d = x.daysToUseBy) { null -> "No use-by date"; else -> if (d < 0) "Expired" else Day.due(d)?.let { "Use " + (if (d < 2) "by " else "") + it.lowercase() } ?: "Keeps for $d days" }

@Composable private fun PastRow(i: Int, n: Int, what: String, by: String?, at: String, cost: String?, undo: (() -> Unit)? = null) = Cell(i, n) {
    Column(Modifier.weight(1f)) { Body(what, lines = 3); Small(listOfNotNull(by, Day.label(Day.date(at)) + if (at.length > 10) ", ${Day.time(at)}" else "").joinToString(" · "), lines = 2) }
    if (cost != null) Body(cost); if (undo != null) RoundButton(R.drawable.ic_undo, "Undo: $what", onClick = undo)
}
/** Buttons in even columns; two across with large text. */
@Composable internal fun QuickGrid(n: Int, modifier: Modifier = Modifier.padding(horizontal = 12.dp), button: @Composable (Int, Modifier) -> Unit) { val across = if (LocalDensity.current.fontScale > 1.4f) 2 else n
    Column(modifier, Arrangement.spacedBy(6.dp)) { (0 until n).chunked(across).forEach { row -> Row(Modifier.height(IntrinsicSize.Min), Arrangement.spacedBy(6.dp)) { row.forEach { button(it, Modifier.weight(1f).fillMaxHeight()) }; repeat(across - row.size) { Spacer(Modifier.weight(1f)) } } } } }
@Composable internal fun QuickButton(title: String, note: String?, on: Boolean = false, modifier: Modifier = Modifier, enabled: Boolean = true, label: String = title, press: () -> Unit) { val bg = if (on) P.action else LocalCell.current ?: P.card; val fg = if (on) P.onAction else P.ink
    Column(modifier.heightIn(min = if (note != null) 64.dp else 52.dp).clip(RoundedCornerShape(16.dp)).background(bg).clickable(enabled, label, Role.Button, onClick = press).semantics { selected = on }.padding(4.dp, 8.dp), Arrangement.Center, Alignment.CenterHorizontally) {
        Text(title, color = fg, style = MaterialTheme.typography.bodyLarge.merge(Digits), fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis); if (note != null) Text(note, color = if (on) fg else P.muted, style = MaterialTheme.typography.bodyMedium.merge(Digits), maxLines = 1, overflow = TextOverflow.Ellipsis) } }
@Composable private fun Act(icon: Int, text: String, modifier: Modifier, enabled: Boolean = true, press: () -> Unit) = Column(modifier.heightIn(min = 76.dp).clip(RoundedCornerShape(20.dp)).background(P.raised).clickable(enabled, role = Role.Button, onClick = press).padding(4.dp, 12.dp), Arrangement.spacedBy(6.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
    Glyph(icon, tint = P.ink); Text(text, color = P.ink, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center, maxLines = 2) }

// Using some

/** How much, and who had it. For an item you must ask for, it asks instead. */
@Composable fun UseSheet(f: SheetFor.UseItem, gone: () -> Unit) { val s = LocalStore.current; val it = rememberItem(f.id, f.kitchen); val x = it.x
    if (x == null || x.qtyLeftMilli <= 0) { if (it.load.failed != null || x != null) LaunchedEffect(Unit) { s.say(if (x == null) "That item couldn’t be opened. Try again." else "None left now."); gone() }; return }
    val shared = f.kitchen != PERSONAL_KITCHEN; val me = s.data.me.id; val people = rememberPeople(f.kitchen); val units = remember(x.id) { Using.units(x) }; val usual = rememberLoad(f.id) { s.api.usuals().usuals.firstOrNull { it.itemId == f.id }?.let { it.now?.qtyMilli?.takeIf { q -> q > 0 } ?: it.lastQtyMilli } ?: 0L }
    fun words(milli: Long) = Using.text(milli / units[0].milli)
    var at by rememberSaveable { mutableIntStateOf(0) }; var typed by rememberSaveable { mutableStateOf(words(min(Using.guess(x), x.qtyLeftMilli))) }; var touched by rememberSaveable { mutableStateOf(false) }; var who by rememberSaveable { mutableStateOf(listOf(me)) }; var wrong by remember { mutableIntStateOf(0) }
    LaunchedEffect(usual.value) { val u = usual.value ?: 0; if (!touched && u > 0) typed = words(min(u, x.qtyLeftMilli)) }
    val unit = units[at.coerceIn(units.indices)]; val count = Using.parse(typed); val half = unit.measure != null; val milli = count?.let { Using.milli(x, it, unit) } ?: 0; val over = milli > x.qtyLeftMilli; val b = min(milli, x.qtyLeftMilli); val said = if (half && count != null) Using.said(count, unit.measure!!) else Qty.text(b, x.base)
    val own = s.mine(x); val free = own && who == listOf(me); val payer = s.first(x.paidBy); val ask = x.mustAsk
    fun set(c: Double, u: Int = at) { touched = true; at = u; typed = Using.text(c) }
    fun bad(why: String) { wrong++; Haptics.error(); s.say(why, true) }
    Sheet(gone, if (ask) "Ask for ${x.name}" else "Use ${x.name}", footer = { MainButton(if (ask) "Ask ${s.first(x.answerer ?: x.paidBy)} for $said" else "Use $said") {
        when { b <= 0 -> bad("Set an amount first"); over -> bad("Only ${Qty.text(x.qtyLeftMilli, x.base)} left"); half && (count!! * 2) % 1.0 != 0.0 -> bad("Count ${unit.measure!!.many} in halves"); s.offline -> bad(if (ask) "You’re offline. Nothing was asked" else "You’re offline. Nothing was logged")
            else -> { val had = who.takeIf { shared }; Haptics.used(); close { if (ask) s.ask(x, b, had) else s.use(x, b, had, count.takeIf { half }, unit.measure) } } }
    } }) {
        Small("${if (own) "Your item" else "Bought by $payer"} · ${Qty.text(x.qtyLeftMilli, x.base)} left", Modifier.padding(start = 20.dp, end = 20.dp, bottom = 12.dp), lines = 2)
        val picks = Using.presets(x).filter { p -> units.any { it.word == p.unit } && Using.milli(x, p.count, units.first { it.word == p.unit }) < x.qtyLeftMilli }
        QuickGrid(picks.size + 1, Modifier.padding(horizontal = 16.dp)) { i, m -> val p = picks.getOrNull(i); if (p == null) QuickButton("All", null, b == x.qtyLeftMilli, m) { Haptics.tick(); set(x.qtyLeftMilli / units[0].milli, 0) } else { val u = units.indexOfFirst { it.word == p.unit }; QuickButton(if (p.unit == "pcs") Qty.text((p.count * 1000).toLong(), "pcs") else "${Using.text(p.count)} ${p.unit}", null, at == u && count == p.count, m) { Haptics.tick(); set(p.count, u) } } }
        Row(Modifier.fillMaxWidth().padding(16.dp, 18.dp).shake(wrong.takeIf { it > 0 }), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            HoldButton(R.drawable.ic_minus, "Less", big = true, enabled = b > 0) { set(Using.step(x, count ?: 0.0, unit, false)) }
            val style = MaterialTheme.typography.displaySmall.merge(Digits); val focus = LocalFocusManager.current
            // As wide as its number: a field sized by its own words cuts off the last digit.
            val measure = androidx.compose.ui.text.rememberTextMeasurer(); val wide = with(LocalDensity.current) { remember(typed, style) { measure.measure(typed, style, maxLines = 1, softWrap = false).size.width }.toDp() + 6.dp }
            Row(Modifier.weight(1f), Arrangement.Center, Alignment.CenterVertically) {
                BasicTextField(typed, { t -> touched = true; typed = t.filter { it.isDigit() || it == '.' || it == ',' }.take(7) }, Modifier.weight(1f, false).width(maxOf(wide, 48.dp)).semantics { contentDescription = "Amount in ${unit.word}" }, singleLine = true, cursorBrush = SolidColor(P.ink), textStyle = style.copy(color = if (over) P.owe else P.ink, textAlign = TextAlign.End),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done), keyboardActions = KeyboardActions { focus.clearFocus() })
                Text(if (half && (count ?: 0.0) > 1) unit.measure!!.many else unit.word, Modifier.padding(start = 8.dp).weight(1f, false), P.muted, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            HoldButton(R.drawable.ic_plus, "More", big = true, enabled = b < x.qtyLeftMilli) { set(Using.step(x, count ?: 0.0, unit, true)) }
        }
        fun turn(i: Int) { val c = count ?: 0.0; touched = true; typed = Using.text(if (c > 0) Using.turn(c, unit, units[i]) else 1.0); at = i }
        if (units.size > 1) if (units.size <= 5 && LocalDensity.current.fontScale < 1.4f) Segments(units.indices.toList(), at, { units[it].word }, Modifier.padding(horizontal = 16.dp), ::turn) else ChipRow { units.forEachIndexed { i, u -> Chip(u.word, i == at, chosen = i == at) { if (i != at) { Haptics.tick(); turn(i) } } } }
        if (shared) { Heading("Who had it"); FlowRow(Modifier.fillMaxWidth().padding(horizontal = 12.dp), Arrangement.spacedBy(4.dp), Arrangement.spacedBy(4.dp)) { people.sortedByDescending { it.subjectId == me }.forEach { m -> Face(m.subjectId, if (m.subjectId == me) "You" else s.first(m.subjectId).takeIf { it != "Someone" } ?: m.displayName.orEmpty().substringBefore(' '), m.displayName.orEmpty(), m.subjectId in who) {
            if (m.subjectId !in who) { Haptics.tick(); who = who + m.subjectId } else if (who.size > 1) { Haptics.tick(); who = who - m.subjectId } } } } }
        val total = x.cost(b); Column(Modifier.padding(12.dp, 14.dp, 12.dp, 0.dp).fillMaxWidth().background(LocalCell.current ?: P.card, RoundedCornerShape(20.dp)).padding(16.dp), Arrangement.spacedBy(2.dp)) {
            Small(if (free) "You bought this" else if (ask) "Once they say yes, goes to SplitEco by itself" else "Goes to SplitEco by itself", lines = 2)
            if (free) Text("Costs nothing", color = P.ink, style = MaterialTheme.typography.titleLarge) else FlowRow(itemVerticalAlignment = Alignment.CenterVertically) { val each = Buying.split(total, who.size); Rolling(each.money(x.currency), each, MaterialTheme.typography.titleLarge, P.ink); if (who.size > 1) Text(" each", color = P.ink, style = MaterialTheme.typography.titleLarge) }
            Small("${Qty.text(b, x.base)} of the ${Qty.text(x.qtyBoughtMilli, x.base)} bought for ${x.priceMinor.money(x.currency)}" + if (free) "" else ", owed to ${if (x.paidBy == me) "you" else payer}", lines = 3)
        }
    }
}
/** Someone to tick, by their picture. */
@Composable internal fun Face(id: String, name: String, full: String, on: Boolean, flip: () -> Unit) = Column(Modifier.width(if (LocalDensity.current.fontScale > 1.4f) 112.dp else 76.dp).clip(RoundedCornerShape(16.dp)).toggleable(on, role = Role.Checkbox) { flip() }.padding(4.dp, 8.dp), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
    Box { Avatar(id, full, 52.dp, Modifier.graphicsLayer { alpha = if (on) 1f else 0.45f }); if (on) Box(Modifier.align(Alignment.BottomEnd).size(20.dp).background(P.action, CircleShape), Alignment.Center) { Glyph(R.drawable.ic_check, size = 14.dp, tint = P.onAction) } }
    Small(name, color = if (on) P.ink else P.muted) }

// How much is really left

@Composable fun LevelCheckPage(p: Place.LevelCheck) { val s = LocalStore.current; val nav = LocalNav.current; val it = rememberItem(p.id, p.kitchen); val x = it.x
    var says by rememberSaveable { mutableLongStateOf(-1) }; var gone by rememberSaveable { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }; val once = remember { Once() }; val people = rememberPeople(p.kitchen)
    if (x == null) { Page("Level") { if (it.load.failed != null) item { Failed(it.load.failed) { it.load.again() } } else item { Skeleton(3) } }; return }
    val now = if (says < 0) x.qtyLeftMilli else says; val books = x.qtyLeftMilli; val less = books - now; val ways = Level.gone(x); val way = gone?.takeIf { it in ways } ?: ways[0]; val shared = p.kitchen != PERSONAL_KITCHEN; val u = x.base
    fun move(to: Long) { if (to == now) return; Haptics.level(Level.mark(x, to)); says = to }
    fun save() { if (less == 0L) { nav.back(); s.say("Checked. Nothing changed"); return }; if (busy) return; busy = true; s.attempt({ busy = false }) {
        val r = s.refusals(x) { once.send(listOf(now, way.takeIf { less > 0 })) { s.api.setLeft(x, now, way.takeIf { less > 0 }, it) } }; busy = false; s.put(r.item); Haptics.save(); nav.back()
        s.undoable("Fixed ${x.name} to ${Qty.text(now, u)}") { s.put(s.api.undoMove(x, r.move.id).item); s.refreshSoon() }; s.refreshSoon()
    } }
    Page(x.name, footer = { MainButton(if (less > 0) "Save · ${Qty.text(less, u)} used" else if (less < 0) "Save · ${Qty.text(now, u)} left" else "It’s right", busy = busy, onClick = ::save) }) {
        if (s.offline) item("offline") { OfflineNote() }
        item("ask") { Column(Modifier.padding(20.dp, 6.dp)) { Text("How much is really left?", Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineSmall); Small("Drag the level to match what you see.", lines = 2) } }
        item("jar") { Jar(x, now, ::move) }
        item("amount") { Box(Modifier.fillMaxWidth().padding(16.dp, 10.dp), Alignment.Center) { Rolling(if (now > 0) Qty.text(now, u) else "None left", now, MaterialTheme.typography.displaySmall, P.ink) } }
        if (less > 0) { item("where") { Heading("The books say ${Qty.text(books, u)}. Where did the rest go?") }; val cost = x.cost(less)
            items(ways.size, { ways[it] }) { i -> val w = ways[i]; RadioRow(i, ways.size, w == way, when (w) { "split" -> "Split with ${x.pantry.name}"; "me" -> "I used it"; else -> "It went bad" }, when (w) { "split" -> if (people.isEmpty()) null else "${Buying.split(cost, people.size).money(x.currency)} each"; "me" -> if (s.mine(x)) "Costs nothing" else "${cost.money(x.currency)} to ${s.first(x.paidBy)}"; else -> "Counts as waste" }) { gone = w } }
            if (shared && x.mustAsk) item("must") { Small("Ask ${s.first(x.answerer ?: x.paidBy)} to log what was used", Modifier.padding(28.dp, 10.dp), lines = 3) }
        } else item("fine") { Small(if (less < 0) "More than CookPool thought. Fixing it moves no money." else "That matches the books.", Modifier.fillMaxWidth().padding(16.dp), align = TextAlign.Center, lines = 3) }
    }
}
/** A jar you drag to the level you see. The dashed line is where the books have it. */
@Composable private fun Jar(x: KitchenItem, now: Long, set: (Long) -> Unit) { val part = now.toFloat() / x.qtyBoughtMilli.coerceAtLeast(1); val was = x.qtyLeftMilli.toFloat() / x.qtyBoughtMilli.coerceAtLeast(1); val put by rememberUpdatedState(set); val item by rememberUpdatedState(x); val level by rememberUpdatedState(now)
    val strong = P.strong; val raised = P.raised; val ink = P.ink; val color = FoodGroup.of(x.kitchenCategory).color; val tall = 258.dp
    Row(Modifier.fillMaxWidth().padding(top = 14.dp), Arrangement.Center, Alignment.Bottom) {
        Spacer(Modifier.width(64.dp))
        Canvas(Modifier.size(190.dp, 290.dp)
            .semantics { contentDescription = "Level"; stateDescription = if (level > 0) "${Qty.text(level, item.base)} of ${Qty.text(item.qtyBoughtMilli, item.base)}" else "Empty"; progressBarRangeInfo = ProgressBarRangeInfo(part, 0f..1f); setProgress { put(Level.at(item, it)); true }
                customActions = listOf(CustomAccessibilityAction("A step more") { put(Level.next(item, level, true)); true }, CustomAccessibilityAction("A step less") { put(Level.next(item, level, false)); true }) }
            .pointerInput(x.id) { fun at(y: Float) { val glass = tall.toPx(); put(Level.at(item, 1 - (y - (size.height - glass)) / glass)) }
                awaitEachGesture { val down = awaitFirstDown(); down.consume(); at(down.position.y); drag(down.id) { it.consume(); at(it.position.y) } } }) {
            val top = size.height - tall.toPx(); val edge = 4.dp.toPx(); val r = 30.dp.toPx(); val r2 = 40.dp.toPx()
            drawRoundRect(strong, Offset(24.dp.toPx(), 0f), Size(size.width - 48.dp.toPx(), 26.dp.toPx()), CornerRadius(9.dp.toPx()))
            fun glass(pad: Float) = Path().apply { addRoundRect(RoundRect(pad, top + pad, size.width - pad, size.height - pad, CornerRadius(r - pad), CornerRadius(r - pad), CornerRadius(r2 - pad), CornerRadius(r2 - pad))) }
            drawPath(glass(0f), strong); drawPath(glass(edge), raised)
            clipPath(glass(edge * 2)) { val y = top + tall.toPx() * (1 - part); if (part > 0) { drawRect(color, Offset(0f, y), Size(size.width, size.height - y)); drawRect(Color.White, Offset(0f, y), Size(size.width, 7.dp.toPx()), 0.33f) }
                val line = (top + tall.toPx() * (1 - was)).coerceIn(top + edge * 2 + 1, size.height - edge * 2 - 1); drawLine(ink, Offset(0f, line), Offset(size.width, line), 2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 5.dp.toPx()))) }
        }
        Box(Modifier.width(64.dp).height(tall + 10.dp).clearAndSetSemantics { }) { Level.marks.forEach { (t, v) -> val on = abs(part - v) < 0.03f; Text(t, Modifier.align(BiasAlignment(-1f, 1 - 2 * v)).padding(start = 12.dp), if (on) P.ink else P.muted, style = MaterialTheme.typography.bodyMedium, fontWeight = if (on) FontWeight.SemiBold else null, maxLines = 1) } }
    }
}

// Its small sheets

/** Name, kind, use-by, tag; and what was bought and paid, until some of it is used. */
@Composable private fun EditItemSheet(x: KitchenItem, gone: () -> Unit) { val s = LocalStore.current; val fresh = x.qtyLeftMilli == x.qtyBoughtMilli && s.mine(x); val u0 = remember { Units.family(x.displayUnit).let { f -> x.displayUnit.takeIf { it in f } ?: f[0] } }; val n0 = remember { Units.number(x.qtyBoughtMilli, u0) }; val p0 = remember { typed(x.priceMinor) }
    var name by rememberSaveable { mutableStateOf(x.name) }; var kind by rememberSaveable { mutableStateOf(x.kitchenCategory) }; var by by rememberSaveable { mutableStateOf(x.expiresOn) }; var tag by rememberSaveable { mutableStateOf(x.tag) }; var qty by rememberSaveable { mutableStateOf(n0) }; var unit by rememberSaveable { mutableStateOf(u0) }; var price by rememberSaveable { mutableStateOf(p0) }
    var wrong by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }
    Sheet(gone, "Edit ${x.name}", footer = { MainButton("Save", busy = busy) {
        val n = Using.parse(qty); val p = if (price.isBlank()) 0L else paise(price); wrong = if (name.isBlank()) "Give it a name" else if (fresh && n == null) "How much was it?" else if (fresh && p == null) "The price isn’t a number" else null
        val change = buildList { if (name.trim() != x.name) add("name" to name.trim()); if (kind != x.kitchenCategory) add("category" to kind); if (by != x.expiresOn) add("expiresOn" to by); if (tag != x.tag) add("tag" to tag); if (fresh && (qty != n0 || unit != u0)) { add("quantity" to qty.trim().replace(',', '.')); add("unit" to unit) }; if (fresh && price != p0) add("priceMinor" to p) }
        if (wrong != null) Haptics.error() else if (change.isEmpty()) close { } else { busy = true; s.attempt({ busy = false }) { val r = s.refusals(x) { s.api.changeItem(x, changes(*change.toTypedArray())) }; busy = false; s.put(r); Haptics.save(); close { s.say("Saved") }; s.refreshSoon() } }
    } }) { Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp)) {
        Field(name, { name = it.take(80); wrong = null }, "Name", caps = KeyboardCapitalization.Sentences)
        if (fresh) { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Labelled("Bought", Modifier.weight(1f)) { Field(qty, { qty = it; wrong = null }, "Amount", type = KeyboardType.Decimal) }; Labelled("Price", Modifier.weight(1f)) { Field(price, { price = it; wrong = null }, "0", type = KeyboardType.Decimal) } }
            if (Units.family(u0).size > 1) Segments(Units.family(u0), unit, { it }) { unit = it } }
        else Small(if (s.mine(x)) "What was bought and paid can’t change once some was used." else "Only its buyer can change what was bought and paid.", lines = 3)
        wrong?.let { Small(it, color = P.owe, lines = 2) } }
        DetailRows(kind, { kind = it }, by, { by = it }, tag, { tag = it }, 0, 3)
    }
}
@Composable internal fun Labelled(text: String, modifier: Modifier = Modifier, field: @Composable () -> Unit) = Column(modifier, Arrangement.spacedBy(4.dp)) { Small(text, Modifier.padding(start = 4.dp)); field() }
/** What the server takes as a tag. */
internal val itemTags = listOf("Breakfast", "Dinner", "Urgent", "Organic", "Shared", "Cooked Dish")
/** Category, use-by and tag, as rows [i] to i + 2 of [n]. */
@Composable internal fun DetailRows(kind: String, setKind: (String) -> Unit, by: String?, setBy: (String?) -> Unit, tag: String?, setTag: (String?) -> Unit, i: Int, n: Int) { var open by remember { mutableIntStateOf(0) }; var date by remember { mutableStateOf(false) }
    Spacer(Modifier.height(12.dp)); val down = @Composable { Glyph(R.drawable.ic_down, size = 20.dp, tint = P.muted) }
    Box { LinkRow(i, n, FoodGroup.of(kind).icon, "Category", FoodGroup.of(kind).label, end = down) { open = 1 }; Menu(open == 1, { open = 0 }, DpOffset(24.dp, 0.dp)) { FoodGroup.entries.forEach { g -> MenuRow(g.label, g.icon, FoodGroup.of(kind) == g) { open = 0; Haptics.tick(); setKind(g.label) } } } }
    LinkRow(i + 1, n, R.drawable.ic_calendar, "Use by", by?.let { Day.label(LocalDate.parse(it)) } ?: "No date", end = { if (by != null) RoundButton(R.drawable.ic_close, "Clear the date") { setBy(null) } else down() }) { date = true }
    Box { LinkRow(i + 2, n, R.drawable.ic_leaf, "Tag", tag ?: "None", end = down) { open = 2 }; Menu(open == 2, { open = 0 }, DpOffset(24.dp, 0.dp)) { (listOf<String?>(null) + itemTags).forEach { t -> MenuRow(t ?: "None", chosen = t == tag) { open = 0; Haptics.tick(); setTag(t) } } } }
    if (date) DateAsk(by, { date = false }) { setBy(it) }
}
@OptIn(ExperimentalMaterial3Api::class)
@Composable internal fun DateAsk(start: String?, close: () -> Unit, pick: (String) -> Unit) { val day = 86_400_000L; val st = rememberDatePickerState((start?.let { LocalDate.parse(it) } ?: LocalDate.now().plusDays(3)).toEpochDay() * day)
    DatePickerDialog(close, { LinkButton("Set") { st.selectedDateMillis?.let { pick(LocalDate.ofEpochDay(it / day).toString()) }; close() } }, dismissButton = { LinkButton("Cancel") { close() } }, colors = DatePickerDefaults.colors(containerColor = P.sheet)) {
        DatePicker(st, colors = DatePickerDefaults.colors(containerColor = P.sheet, selectedDayContainerColor = P.action, selectedDayContentColor = P.onAction, todayContentColor = P.ink, todayDateBorderColor = P.strong)) } }

@Composable fun WhoCanUseSheet(f: SheetFor.WhoCanUse, gone: () -> Unit) { val s = LocalStore.current; val it = rememberItem(f.id, f.kitchen); val x = it.x; if (x == null) { if (it.load.failed != null) LaunchedEffect(Unit) { s.say("That item couldn’t be opened. Try again.", true); gone() }; return }
    val people = rememberPeople(f.kitchen).filter { it.subjectId != s.data.me.id }; var now by remember { mutableStateOf(x) }; var busy by remember { mutableStateOf(false) }
    // One change at a time, each on the version the last one left.
    fun set(ask: Boolean, allowed: List<String>) { if (busy) return; busy = true; val before = now; now = now.copy(askFirst = ask, allowed = allowed); s.attempt({ now = before; busy = false }) {
        val r = s.refusals(before) { s.api.changeItem(before, if (ask) changes("askFirst" to true, "allowed" to allowed) else changes("askFirst" to false)) }; now = r; busy = false; s.put(r); s.refreshSoon() } }
    Sheet(gone, "Who can use it") {
        RadioRow(0, 2, !now.askFirst, "Anyone in ${x.pantry.name}", "They log it and pay for what they use") { set(false, emptyList()) }; RadioRow(1, 2, now.askFirst, "Ask me first", "You approve each use. An ask lapses after 24 h") { set(true, now.allowed) }
        if (now.askFirst && people.isNotEmpty()) { Heading("Never need to ask"); people.forEachIndexed { i, m -> val on = m.subjectId in now.allowed; CellFrame(i, people.size) { CellRow(Modifier.toggleable(on, !busy, Role.Switch) { v -> Haptics.toggle(v); set(true, if (v) now.allowed + m.subjectId else now.allowed - m.subjectId) }) { Avatar(m.subjectId, m.displayName.orEmpty(), 38.dp); Two(m.displayName ?: "Someone", null); Toggle(on, change = null) } } } }
    }
}

@Composable fun MeasuresSheet(f: SheetFor.Measures, gone: () -> Unit) { val s = LocalStore.current; val it = rememberItem(f.id, f.kitchen); val x = it.x; if (x == null) { if (it.load.failed != null) LaunchedEffect(Unit) { s.say("That item couldn’t be opened. Try again.", true); gone() }; return }
    val list = remember { x.measures.toMutableStateList() }; var add by remember { mutableStateOf(false) }; var word by rememberSaveable { mutableStateOf("") }; var wrong by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }; val dim = x.dimension; val step = Words.step(dim); val kinds = Words.kinds(dim)
    fun put(one: String, size: Long) { wrong = Words.problem(one, list); if (wrong != null) { Haptics.error(); return }; Haptics.tick(); list += Words.make(dim, one, size); word = ""; add = false }
    Sheet(gone, "Measures for ${x.name}", footer = { MainButton("Save", busy = busy, enabled = list.toList() != x.measures) { busy = true; s.attempt({ busy = false }) { val r = s.api.setMeasures(x, list.toList()); busy = false; s.put((s.item(x.id) ?: x).copy(measures = r)); Haptics.save(); close { s.say("Saved") }; s.refreshSoon() } } }) {
        Small("Counted as", Modifier.padding(20.dp, 0.dp, 20.dp, 8.dp)); val n = list.size + 1
        list.forEachIndexed { i, m -> val size = Words.size(dim, m); Cell(i, n) { Column(Modifier.weight(1f)) { Body(if (dim == "pack") m.many.replaceFirstChar(Char::uppercase) + " in a pack" else "1 ${m.one} ${if (x.pieces) "=" else "≈"}", lines = 2) }
            Stepper(if (dim == "pack") "$size" else Qty.text(size * 1000, x.base), size, { list[i] = Words.resize(dim, m, max(step, size - step)) }, { list[i] = Words.resize(dim, m, size + step) }, what = m.one, canLess = size > step); RoundButton(R.drawable.ic_close, "Remove ${m.one}") { Haptics.tick(); list.removeAt(i) } } }
        LinkRow(n - 1, n, R.drawable.ic_plus, "Add a measure", if (list.size >= Words.MOST) "Three is the most" else null, end = {}) { if (list.size >= Words.MOST) { Haptics.error(); s.say("Three is the most") } else add = !add }
        if (add) { ChipRow(Modifier.padding(top = 6.dp)) { kinds.filter { k -> list.none { it.one.equals(k.one, true) } }.forEach { k -> Chip(k.one.replaceFirstChar(Char::uppercase)) { put(k.one, k.size) } } }
            Row(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) { Field(word, { word = it; wrong = null }, "Or type a word, like “onion”", Modifier.weight(1f), done = { put(word, kinds[0].size) }); LinkButton("Add") { put(word, kinds[0].size) } }; wrong?.let { Small(it, Modifier.padding(20.dp, 6.dp), P.owe, lines = 2) } }
        Small("Past uses stay as they were.", Modifier.padding(20.dp, 12.dp), lines = 2)
    }
}

@Composable fun ItemNoteSheet(f: SheetFor.ItemNote, gone: () -> Unit) { val s = LocalStore.current; val it = rememberItem(f.id, f.kitchen); val x = it.x; if (x == null) { if (it.load.failed != null) LaunchedEffect(Unit) { s.say("That item couldn’t be opened. Try again.", true); gone() }; return }
    var text by rememberSaveable { mutableStateOf(x.note ?: "") }; var busy by remember { mutableStateOf(false) }
    Sheet(gone, "Note", footer = { MainButton("Save note", busy = busy) { val note = text.trim().ifEmpty { null }; if (note == x.note) close { } else { busy = true; s.attempt({ busy = false }) { val r = s.refusals(x) { s.api.changeItem(x, changes("note" to note)) }; busy = false; s.put(r); Haptics.save(); close { }; s.refreshSoon() } } } }) {
        Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(6.dp)) { Small(if (f.kitchen == PERSONAL_KITCHEN) "Only you see it" else "Everyone in ${x.pantry.name} sees it", Modifier.padding(horizontal = 4.dp), lines = 2); Field(text, { text = it.take(80) }, "For Sunday’s curry", caps = KeyboardCapitalization.Sentences); Small("${text.length} of 80", Modifier.fillMaxWidth().padding(end = 4.dp), align = TextAlign.End) } } }

@Composable fun MoveItemSheet(f: SheetFor.MoveItem, gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; val x = rememberItem(f.id, PERSONAL_KITCHEN).x ?: return; val all = s.data.pantries.filter { it.key != PERSONAL_KITCHEN }; var to by remember { mutableStateOf<Pantry?>(null) }; val once = remember { Once() }
    Sheet(gone, "Move to a group") {
        if (all.isEmpty()) { Small("You have no shared kitchen yet.", Modifier.padding(20.dp, 0.dp, 20.dp, 12.dp), lines = 2); LinkRow(0, 1, R.drawable.ic_plus, "Start a kitchen", end = {}) { close { nav.sheet = SheetFor.StartKitchen } } }
        all.forEachIndexed { i, k -> Cell(i, all.size, onClick = { to = k }, role = Role.Button) { KitchenTile(k.key, 48.dp); Two(k.name, "${x.name} becomes theirs, paid by you", lines = 2); Chevron() } }
        to?.let { k -> AskTwo("Move ${x.name} to ${k.name}?", "It can’t be moved back.", "Not now", "Move it", { to = null }) { close { s.attempt { val r = s.refusals(x) { once.send(k.key) { s.api.share(x, k.key, it) } }; Haptics.save(); if (r.item.id != x.id) s.drop(x.id); if (nav.place is Place.Item) nav.back(); s.say("${x.name} is in ${k.name}"); s.refreshSoon(0) } } } }
    }
}
