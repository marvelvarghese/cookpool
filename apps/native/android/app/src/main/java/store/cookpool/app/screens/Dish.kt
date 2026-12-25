package store.cookpool.app.screens

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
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
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import java.time.Instant
import kotlinx.coroutines.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// What's in the dish, a cooked dish, and splitting it.

/** Makes the dish on the server. Every step is remembered, so trying again goes on where it stopped and never cooks twice. */
class Maker(private val s: Store, private val nav: Nav) {
    var busy by mutableStateOf(false); private set
    private val cook = Once(); private val split = Once(); private val close = Once(); private val saving = Once(); private var made: Dish? = null; private var from: NewDish? = null
    fun go(p: Pan, r: Recipe?, wrong: () -> Unit) { if (busy) return; busy = true
        s.scope.launch { try {
            val own = r != null && !r.isSystem; val body = made?.let { from } ?: p.dish(own, if (own) Bench.stepLog(r!!) else null); val me = s.data.me.id
            var d = made ?: cook.send(body) { s.api.cook(body, it) }.also { made = it; from = body }
            val org = d.orgId; var goes: Run? = null
            if (org != null && p.claim) { if (d.myClaimHalf == 0) d = split.send { s.api.claim(org, d.id, minOf(p.step, d.portionsHalf), it) } }
            else if (org != null) { d = split.send(p.who) { s.api.splitPortions(org, d.id, p.who, key = it) }; d = close.send { s.api.finalize(d, it) }; Sending.saw(d.id, runCatching { s.api.run(org, d.id) }.getOrNull().also { goes = it }) }
            if (p.save) try { val n = saving.send { k -> s.api.recipeFromDish(d.id, p.name.trim().ifEmpty { null }, steps = r?.guidedSteps?.map { NewStep(it.text, phase = it.phase, heat = it.heat, minSeconds = it.minSeconds, maxSeconds = it.maxSeconds, whistles = it.whistles, handsOff = it.handsOff, timeRule = it.timeRule, tip = it.tip) }, minutes = r?.minutes, key = k) }; Bench.keep(n); Bench.setMine(listOf(n) + Bench.mine.orEmpty().filter { it.id != n.id }) } catch (e: ApiError) { s.say("The dish is made, but the recipe wasn’t saved. Save it from the dish", true) }
            Haptics.save(); if (p.recipe.isNotEmpty()) { CookTimers.stopAll(p.recipe); Bench.finish(p.recipe) }; if (s.cooking?.recipe == p.recipe) s.cook(null); Pan.keep(null)
            nav.home(); nav.go(Place.Dish(d.id)); s.refreshSoon(0)
            fun gone() { if ((nav.place as? Place.Dish)?.id == d.id) nav.back(); s.refreshSoon(0) }
            val name = s.data.pantries.firstOrNull { it.key == org }?.name ?: "the kitchen"
            when {
                // A dish of your own is final at once and can't be cancelled then, so that waits for Undo to go.
                org == null -> s.hold("Cooked", { s.attempt { s.api.cancelDish(d.id); gone() } }) { s.api.finalize(d) }
                p.claim -> s.undoable("Posted to $name. Nothing is split until you finalize") { s.api.cancelDish(d.id); gone() }
                goes?.status == "pending" -> s.undoable("Posted to $name. It goes to SplitEco in 10 minutes") { s.api.undoRun(org, d.id); Sending.forget(d.id); s.api.cancelDish(d.id); gone() }
                else -> s.say("Posted to $name")
            }
        } catch (e: CancellationException) { throw e } catch (e: Exception) { wrong(); if ((e as? ApiError)?.offline == true) { Haptics.error(); s.say("You’re offline. Your cooking stays on this phone", true) } else { s.say(e); if ((e as? ApiError)?.status == 409) s.refreshSoon(0) } } finally { busy = false } } }
}
/** Dishes on their way to SplitEco: until when they can be taken back. The server still calls them open meanwhile. */
object Sending { private var until by mutableStateOf<Map<String, Long>>(emptyMap())
    fun saw(id: String, r: Run?) { val t = r?.takeIf { it.status == "pending" }?.closesAt?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }; if (until[id] != t) until = if (t == null) until - id else until + (id to t) }
    fun forget(id: String) { until = until - id }
    fun has(id: String) = id in until }

class QuickCook(private val maker: Maker, val go: () -> Unit) { val busy get() = maker.busy }
/** "Cooked!": the ticked ingredients, as they are on the page, become a dish that people can say they ate from. */
@Composable fun rememberQuickCook(r: Recipe, found: List<Found>, wrong: () -> Unit): QuickCook { val s = LocalStore.current; val nav = LocalNav.current; val maker = remember(r.id) { Maker(s, nav) }
    return QuickCook(maker) { val d = Bench.draft(r.id); val p = Pan.of(r, d, found, s.kitchen).copy(claim = !s.personal); val ask = p.lines.firstOrNull { it.item?.mustAsk == true }
        when {
            p.lines.isEmpty() -> { Haptics.error(); wrong(); s.say("Select at least one ingredient", true) }
            s.offline -> { Haptics.error(); wrong(); s.say("You’re offline. Your cooking stays on this phone", true) }
            // Nothing comes from the kitchen, or someone has to be asked: that needs the page where it can be put right.
            p.lines.none { it.item != null } -> { nav.go(Place.Making(r.id)); s.say("Nothing here comes from the kitchen yet. Add what you used") }
            ask != null -> { nav.go(Place.Making(r.id)); s.say("Ask ${s.first(ask.item!!.answerer ?: ask.item.paidBy)} about the ${ask.name.lowercase()} first") }
            else -> maker.go(p, r, wrong)
        } } }

// What's in the dish

@Composable fun MakingPage(p: Place.Making) { val load = if (p.recipe.isEmpty()) null else rememberRecipe(p.recipe); val r = load?.value
    if (load != null && r == null) Page("What’s in the dish", close = true) { loaded(load) { } } else Making(p, r) }
@Composable private fun Making(p: Place.Making, r: Recipe?) {
    val s = LocalStore.current; val nav = LocalNav.current; val found = rememberFound(r); val maker = remember { Maker(s, nav) }; var wrong by remember { mutableIntStateOf(0) }; var discard by remember { mutableStateOf(false) }; var adding by remember { mutableStateOf(false) }
    fun people(kitchen: String) = s.data.members[kitchen].orEmpty().map { it.subjectId }.sortedBy { it != s.data.me.id }
    val base = r?.let { Bench.draft(it.id) } ?: Sizing()
    fun fresh(): Pan { val made = if (r != null) Pan.of(r, base, found, s.kitchen) else Pan(name = "", kitchen = s.kitchen).let { e -> s.item(p.item)?.let { e.add(lineOf(it)).copy(touched = false) } ?: e }; return made.shared(people(s.kitchen)).copy(at = System.currentTimeMillis()) }
    // Something begun here before, from the same recipe at the same size, is still there.
    var pan by remember { mutableStateOf(Pan.kept()?.takeIf { it.touched && it.recipe == p.recipe && it.draft == base && p.item.isEmpty() && System.currentTimeMillis() - it.at < 12 * 3_600_000L && s.data.pantries.any { k -> k.key == it.kitchen } } ?: fresh()) }
    // Until you change something it follows the recipe, as the server says what the kitchen has.
    LaunchedEffect(found) { if (!pan.touched) pan = fresh() }
    fun set(n: Pan) { pan = n.copy(touched = true, at = System.currentTimeMillis()); Pan.keep(pan) }
    val who = rememberLoad("members", pan.kitchen) { if (pan.kitchen == PERSONAL_KITCHEN) emptyList() else s.api.members(pan.kitchen) }.value ?: s.data.members[pan.kitchen].orEmpty(); val ids = who.map { it.subjectId }.sortedBy { it != s.data.me.id }
    LaunchedEffect(ids) { if (ids.isNotEmpty() && pan.kitchen != PERSONAL_KITCHEN && pan.who.keys.none { it in ids }) pan = pan.shared(ids) }
    // An item's amount and its owner's answer change while you cook.
    val lines = pan.lines.map { l -> l.item?.let { i -> s.item(i.id)?.let { l.copy(item = it) } } ?: l }; val now = pan.copy(lines = lines); val shared = pan.kitchen != PERSONAL_KITCHEN; val kitchen = s.data.pantries.firstOrNull { it.key == pan.kitchen }?.name ?: "Kitchen"
    val cur = lines.firstNotNullOfOrNull { it.item?.currency } ?: s.pantry?.currency ?: "INR"
    fun leave() { if (pan.touched) discard = true else nav.back() }
    if (discard) Ask("Discard this dish?", { discard = false }, "Discard", "Nothing is posted.", danger = true) { Haptics.delete(); Pan.keep(null); if (r != null) { CookTimers.stopAll(r.id); Bench.finish(r.id); if (s.cooking?.recipe == r.id) s.cook(null) }; nav.home(); null }
    val past = if (r == null && lines.isEmpty()) rememberLoad("again") { s.api.myDishes(limit = 30).dishes }.value.orEmpty().filter { it.recipeId != null && it.state != "canceled" }.distinctBy { it.recipeId }.take(3) else emptyList()
    Page("What’s in the dish", close = true, back = ::leave, footer = {
        val unasked = lines.firstOrNull { it.item?.mustAsk == true && it.ask == null }
        MainButton((if (shared) "Cook and post to $kitchen" else "Cook") + " · ${now.total.money(cur)}", Modifier.shake(wrong.takeIf { it > 0 }), busy = maker.busy) {
            fun no(t: String) { Haptics.error(); wrong++; s.say(t, true) }
            when { s.offline -> no("You’re offline. Your cooking stays on this phone"); lines.none { it.item != null || it.price != null } -> no("Add at least one ingredient"); unasked != null -> no("Ask about the ${unasked.name.lowercase()} first, or take it out")
                shared && !pan.claim && pan.who.values.sum() == 0 -> no("Someone has to have had some"); else -> maker.go(now, r) { wrong++ } }
        }
    }) {
        item("name") { Row(Modifier.padding(16.dp, 8.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            if (r != null) Photo(Catalogue.photo(r.id, r.name), Modifier.size(72.dp).clip(RoundedCornerShape(20.dp))) else Box(Modifier.size(72.dp).background(P.raised, RoundedCornerShape(20.dp)), Alignment.Center) { Glyph(R.drawable.ic_pot, size = 36.dp, tint = P.ink) }
            Field(pan.name, { set(pan.copy(name = it.take(120))) }, "What are you making?", caps = androidx.compose.ui.text.input.KeyboardCapitalization.Sentences) } }
        if (past.isNotEmpty()) item("again") { ChipRow { Small("Cook again", Modifier.align(Alignment.CenterVertically)); past.forEach { d -> Chip(d.name) { nav.swap(Place.Making(d.recipeId!!)) } } } }
        item("facts") { Facts(Triple(now.total.money(cur), "cost", null), Triple(if (pan.step == 1) "${pan.half}" else Scale.halves(pan.half), pan.word + if (pan.half == pan.step) "" else "s", null), Triple(now.each.money(cur), "each", null)) }
        val save = r == null || !r.mine; val rows = if (save) 3 else 2
        item("makes") { Cell(0, rows) { Body("Makes", Modifier.weight(1f)); Stepper(if (pan.step == 1) "${pan.half}" else Scale.halves(pan.half), pan.half.toLong(), { set(pan.makes(pan.half - pan.step)) }, { set(pan.makes(pan.half + pan.step)) }, what = "${pan.word}s", canLess = pan.half > pan.step, canMore = pan.half < 200) } }
        item("word") { var open by remember { mutableStateOf(false) }; Cell(1, rows, onClick = { open = true }, role = Role.Button) { Body("Served by", Modifier.weight(1f)); Box { Small(pan.word); Menu(open, { open = false }) { listOf("portion", "bowl", "plate", "piece").forEach { w -> MenuRow(w, chosen = w == pan.word) { open = false; if (w != pan.word) { Haptics.tick(); val n = pan.copy(word = w); set(if (n.step == 2 && n.half % 2 == 1) n.makes(n.half + 1) else n) } } } } }; Glyph(R.drawable.ic_down, size = 20.dp, tint = P.muted) } }
        if (save) item("save") { SwitchRow(2, rows, pan.save, "Save as my recipe", if (r != null) "Amounts and steps, for next time" else "What went in, for next time") { set(pan.copy(save = it)) } }
        item("in") { Section("In the dish · ${lines.size}") }
        if (lines.isEmpty()) item("none") { Cell(0, 2) { Small("Nothing yet. Add what goes in.") } }
        cells(lines, { "l${it.key}" }) { i, l -> PanRow(i, lines.size + 1, l, cur, Modifier.animateItem()) { set(it(pan)) } }
        item("add") { LinkRow(if (lines.isEmpty()) 1 else lines.size, lines.size.coerceAtLeast(1) + 1, R.drawable.ic_plus, "Add an ingredient", end = {}) { adding = true } }
        item("with") { Column { Section("Share with"); var open by remember { mutableStateOf(false) }; Cell(onClick = { open = true }, role = Role.Button) { KitchenTile(pan.kitchen.takeIf { shared }); Two(if (shared) kitchen else "Just me", if (!shared) "Nothing is split" else if (ids.size == 1) "1 member" else "${ids.size} members")
            Box { Glyph(R.drawable.ic_down, size = 20.dp, tint = P.muted); Menu(open, { open = false }) { s.data.pantries.forEach { k -> MenuRow(if (k.key == PERSONAL_KITCHEN) "Just me" else k.name, chosen = k.key == pan.kitchen, picture = { KitchenTile(k.orgId, 26.dp) }) { open = false; if (k.key != pan.kitchen) { Haptics.tick(); set(pan.copy(kitchen = k.key, who = emptyMap()).shared(people(k.key))) } } } } } } } }
        if (shared) { item("how") { Column { Section("How to split"); Segments(listOf(false, true), pan.claim, { if (it) "Let them claim" else "Split now" }, Modifier.padding(horizontal = 16.dp)) { set(pan.copy(claim = it)) }
                if (pan.claim) Body("Everyone is told it’s ready and says how much they had.", Modifier.padding(20.dp, 10.dp), P.muted, lines = 4) } }
            if (!pan.claim) { item("ate") { Section("Who ate how much", "Everyone") { Haptics.tick(); set(pan.everyone(ids)) } }
                cells(ids, { "w$it" }) { i, id -> val n = pan.who[id] ?: 0; PersonRow(i, ids.size, id, who.firstOrNull { it.subjectId == id }?.displayName, "${servings(n, pan.word)} · ${now.part(n).money(cur)}") {
                    Stepper(if (pan.step == 1) "$n" else Scale.halves(n), n.toLong(), { set(pan.had(id, n - 1)) }, { set(pan.had(id, n + 1)) }, what = "for ${s.first(id)}", canLess = n > 0, canMore = pan.left > 0) } }
                if (pan.left > 0) item("left") { Small("${servings(pan.left, pan.word)} left over · ${now.part(pan.left).money(cur)}. They stay yours", Modifier.padding(28.dp, 10.dp), lines = 3) } } }
        if (r != null && r.guidedSteps.isNotEmpty()) item("steps") { val cooking = rememberCookStart(); val n = r.guidedSteps.size; Column { Section("Steps"); LinkRow(0, 1, R.drawable.ic_list, "Steps · ${s.cooking?.takeIf { it.recipe == r.id }?.let { it.step + 1 } ?: n} of $n") { if (nav.c.previousBackStackEntry.place() is Place.Steps) nav.back() else cooking(r) } } }
    }
    if (adding) AddSheet({ adding = false }, pan.lines.mapNotNull { it.item?.id }) { set(pan.add(it)) }
}
private fun lineOf(i: KitchenItem) = PanLine(0, i.name, i, minOf(i.qtyLeftMilli, if (i.pieces) 1000 else 100_000), i.base, category = i.category)
@Composable private fun PersonRow(i: Int, n: Int, id: String, name: String?, note: String, end: @Composable () -> Unit) { val s = LocalStore.current; Cell(i, n) { Avatar(id, name ?: s.name(id)); Two(if (id == s.data.me.id) "You" else name?.substringBefore(' ') ?: s.first(id), note, lines = 2); end() } }

@Composable private fun PanRow(i: Int, n: Int, l: PanLine, cur: String, modifier: Modifier, set: ((Pan) -> Pan) -> Unit) { val s = LocalStore.current; val it = l.item; var busy by remember { mutableStateOf(false) }
    val where = it?.let { x -> "${if (x.paidBy == s.data.me.id) "yours" else "${s.first(x.paidBy)}’s"} · ${if (x.kitchen == PERSONAL_KITCHEN) "Personal" else x.pantry.name}" }
    Cell(i, n, modifier) { FoodDisc(l.name, FoodGroup.of(l.category))
        Column(Modifier.weight(1f)) { Body(l.name, lines = 2)
            Small(if (l.price != null) "${l.price.money(cur)} · bought just now" else if (it != null) (if (it.mustAsk) "" else "${Math.round(l.cost).money(cur)} · ") + where else "not from a kitchen", lines = 2)
            if (it != null && it.mustAsk) { val owner = s.first(it.answerer ?: it.paidBy); Box(Modifier.heightIn(min = 40.dp).clip(RoundedCornerShape(8.dp)).clickable(enabled = !busy, role = Role.Button) { busy = true
                s.scope.launch { try { if (l.ask == null) { val a = s.api.ask(it, l.milli ?: 0, source = "cook"); set { p -> p.copy(lines = p.lines.map { x -> if (x.key == l.key) x.copy(ask = a.id) else x }) }; Haptics.tick(); s.say("Asked $owner. Nothing comes off until they say yes") }
                    else { s.api.cancelAsk(store.cookpool.app.core.Ask(l.ask, it.kitchen)); set { p -> p.copy(lines = p.lines.map { x -> if (x.key == l.key) x.copy(ask = null) else x }) } } } catch (e: Exception) { s.say(e) } finally { busy = false } } }, Alignment.CenterStart) { Small(if (l.ask != null) "Asked $owner · Cancel" else "Ask $owner first", color = P.ink, weight = FontWeight.Medium) } } }
        val milli = l.milli
        if (milli == null) Small("to taste") else if (it == null) { Small(if (l.price != null) Qty.text(milli, l.unit) else lineAmount(milli, l.unit)); RoundButton(R.drawable.ic_close, "Take out ${l.name}") { Haptics.tick(); set { p -> p.set(l.key, 0) } } }
        else { val step = if (it.pieces) 1000L else 10_000L; Stepper(Qty.text(milli, l.unit), milli, { set { p -> p.set(l.key, milli - step) } }, { set { p -> p.set(l.key, minOf(milli + step, it.qtyLeftMilli)) } }, what = l.name, canLess = l.ask == null, canMore = l.ask == null && milli < it.qtyLeftMilli) }
    } }

@Composable private fun AddSheet(gone: () -> Unit, there: List<String>, add: (PanLine) -> Unit) { val s = LocalStore.current; var find by remember { mutableStateOf("") }; var new by remember { mutableStateOf<String?>(null) }; val q = find.trim()
    Sheet(gone, if (new != null) "Got “$new” just now" else "Add an ingredient") {
        val name = new; if (name != null) { JustBought(name) { l -> close { add(l) } }; return@Sheet }
        val seen = remember { mutableStateMapOf<String, KitchenItem>().apply { s.data.items.values.flatten().forEach { put(it.id, it) } } }
        LaunchedEffect(q) { if (q.isNotEmpty()) delay(250); try { (if (q.isEmpty()) s.api.items(usable = true).items else s.api.searchItems(q, true)).forEach { seen[it.id] = it } } catch (_: ApiError) { } }
        val all = seen.values.filter { it.canUse && it.qtyLeftMilli > 0 && it.state == "active" && it.id !in there && (q.isEmpty() || it.name.contains(q, true)) }.sortedWith(compareBy({ it.expiresOn ?: "9" }, { it.name })).take(if (q.isEmpty()) 12 else 20)
        Search(find, { find = it }, "Search every pantry")
        if (all.isNotEmpty()) Section("Use soonest first")
        all.forEachIndexed { i, x -> Cell(i, all.size, onClick = { Haptics.tick(); close { add(lineOf(x)) } }, role = Role.Button) { FoodDisc(x.name, FoodGroup.of(x.kitchenCategory)); Two(x.name, listOfNotNull(Qty.text(x.qtyLeftMilli, x.base), if (x.kitchen == PERSONAL_KITCHEN) "Personal" else x.pantry.name, Day.due(x.daysToUseBy)).joinToString(" · "), lines = 2); Glyph(R.drawable.ic_plus, size = 22.dp, tint = P.ink) } }
        if (all.isEmpty()) Small(if (q.isEmpty()) "Every pantry is empty. Type what you used." else "No pantry has that.", Modifier.padding(28.dp, 12.dp), lines = 3)
        if (q.isNotEmpty()) MainButton("Got “$q” just now", Modifier.padding(16.dp, 12.dp), quiet = true) { new = q.take(120).replaceFirstChar(Char::uppercase) }
    } }
/** Something you bought for this dish: it goes in your own kitchen and all of it into the dish. */
@Composable private fun JustBought(name: String, add: (PanLine) -> Unit) { val s = LocalStore.current; var unit by remember { mutableStateOf("pcs") }; var amount by remember { mutableStateOf("1") }; var price by remember { mutableStateOf("") }; var wrong by remember { mutableIntStateOf(0) }
    fun num(t: String) = t.replace(',', '.').toDoubleOrNull()
    Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(12.dp)) {
        Segments(listOf("pcs", "g", "ml"), unit, { it }) { unit = it }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Small("Amount in $unit", Modifier.weight(1f)); Small("Price in ₹", Modifier.weight(1f)) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Field(amount, { amount = it.take(8) }, "Amount in $unit", Modifier.weight(1f), KeyboardType.Decimal); Field(price, { price = it.take(8) }, "Price in ₹", Modifier.weight(1f), KeyboardType.Decimal) }
        Small("It goes into the dish whole, paid by you.", lines = 2)
        MainButton("Add to the dish", Modifier.shake(wrong.takeIf { it > 0 })) { val a = num(amount); val m = num(price)
            if (a == null || a <= 0) { wrong++; Haptics.error(); s.say("How much did you get?", true) } else if (m == null || m < 0) { wrong++; Haptics.error(); s.say("What did it cost?", true) }
            else { Haptics.tick(); add(PanLine(0, name, milli = Math.round(a * 1000), unit = unit, price = Math.round(m * 100), category = store.cookpool.app.core.Catalogue.foods.firstOrNull { it.name.equals(name, true) }?.category ?: "Pantry")) } }
    } }

// A cooked dish

private class Cooked(val dish: Dish, val run: Run?) {
    val pending get() = run?.status == "pending"; val waiting get() = run?.status == "waiting"
    val final get() = dish.state == "finalized"
    /** The split is made: the server finalizes it a little later. */
    val closed get() = final || pending || waiting
}
private suspend fun Api.cooked(id: String): Cooked { val d = dish(id); val r = if (d.orgId == null || d.state == "canceled") null else try { run(d.orgId, id) } catch (e: ApiError) { if (e.offline) throw e; null }; Sending.saw(id, r); return Cooked(d, r) }
private val Dish.eachMinor get() = if (servingWord == "piece") totalMinor.toDouble() / portionsHalf else totalMinor * 2.0 / portionsHalf
private fun Dish.worth(half: Int) = Math.round(totalMinor.toDouble() * half / portionsHalf)

@Composable fun DishPage(p: Place.Dish) {
    val s = LocalStore.current; val nav = LocalNav.current; val load = rememberLoad("dish", p.id) { s.api.cooked(p.id) }; val v = load.value; val d = v?.dish; val me = s.data.me.id; val mine = d?.cook == me; val org = d?.orgId
    val who = if (org == null) emptyList() else rememberLoad("members", org) { s.api.members(org) }.value ?: s.data.members[org].orEmpty()
    // What you tap counts at once and goes to the server when your finger rests.
    var typed by remember { mutableStateOf<Map<String, Int>>(emptyMap()) }; val exact = d?.shares?.any { it.exactMinor != null } == true
    fun had(id: String) = typed[id] ?: d?.shares?.firstOrNull { it.subjectId == id }?.portionsHalf ?: 0
    fun name(id: String) = if (id == me) "You" else (who.firstOrNull { it.subjectId == id }?.displayName ?: s.name(id)).substringBefore(' ')
    LaunchedEffect(typed) { if (typed.isEmpty() || d == null || org == null) return@LaunchedEffect; delay(500); val send = typed
        try { val n = if (d.state == "draft") s.api.splitPortions(org, d.id, (d.shares.associate { it.subjectId to (it.portionsHalf ?: 0) } + send)) else { var x: Dish = d; send.entries.sortedBy { (id, n) -> n - (d.shares.firstOrNull { it.subjectId == id }?.portionsHalf ?: 0) }.forEach { (id, n) -> x = if (id == me) s.api.claim(org, d.id, n) else s.api.claimFor(org, d.id, id, n) }; x }
            load.value = Cooked(n, v.run); typed = typed.filter { (id, n) -> send[id] != n } } catch (e: ApiError) { typed = emptyMap(); s.say(e.number("availableHalf")?.let { ApiError(e.code, if (it <= 0) "All of it is taken" else "Only ${servings(it.toInt(), d.servingWord)} left", e.status) } ?: e); load.refresh() } }
    // The server moves on by itself when the ten minutes are over.
    val ends = v?.takeIf { it.pending }?.run?.closesAt?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
    LaunchedEffect(ends) { if (ends != null) { delay((ends - System.currentTimeMillis()).coerceAtLeast(0) + 1500); repeat(6) { load.refresh(); delay(10_000) } } }
    var menu by remember { mutableStateOf(false) }; var ask by remember { mutableStateOf("") }; var busy by remember { mutableStateOf(false) }; var wrong by remember { mutableIntStateOf(0) }; val once = remember { Once() }; val saving = remember { Once() }
    fun takeBack() { if (busy || org == null || d == null) return; busy = true; s.scope.launch { try { s.api.undoRun(org, d.id); Sending.forget(d.id); Haptics.tick(); s.say("Taken back. Nothing went to SplitEco"); load.refresh(); s.refreshSoon() } catch (e: ApiError) { if (e.reason == "undo_too_late") s.say("It’s in SplitEco already. Edit the split instead", true) else s.say(e); load.refresh() } finally { busy = false } } }
    fun finalize() { if (busy || d == null || org == null) return; if (typed.isNotEmpty()) return
        if (d.claimedHalf == 0 && !exact) { Haptics.error(); wrong++; s.say("Someone has to have had some", true); return }
        busy = true; s.scope.launch { try { s.api.let { once.send(d.updatedAt) { k -> it.finalize(d, k) } }; Haptics.save(); load.refresh(); s.refreshSoon(); s.undoable("${d.name} goes to SplitEco in 10 minutes") { s.api.undoRun(org, d.id); Sending.forget(d.id); load.refresh(); s.refreshSoon() } } catch (e: Exception) { s.say(e) } finally { busy = false } } }
    if (ask == "correct") Ask("Correct this dish?", { ask = "" }, "Correct it", "Everyone’s share is worked out again and SplitEco is told.") { nav.sheet = SheetFor.SplitDish(p.id); null }
    if (ask == "cancel" && d != null) Ask("Cancel this dish?", { ask = "" }, "Cancel dish", "The food goes back to the kitchen and nobody owes anything.", danger = true) { Haptics.delete(); nav.back(); s.hold("${d.name} cancelled", {}) { if (v.pending && org != null) s.api.undoRun(org, d.id); Sending.forget(d.id); s.api.cancelDish(d.id) }; null }
    PhotoPage(d?.name ?: "Dish", { Photo(if (d == null) null else Catalogue.photo(d.recipeId, d.name), it) }, p.from, photoHeight(250.dp), actions = { if (d != null && mine && org != null && d.state != "canceled") Box { PhotoButton(R.drawable.ic_more2, "More") { menu = true }; Menu(menu, { menu = false }) {
        MenuRow("Set portions", R.drawable.ic_tune) { menu = false; nav.sheet = SheetFor.SplitDish(p.id) }
        if (v.final) MenuRow("Correct it", R.drawable.ic_edit) { menu = false; ask = "correct" } else MenuRow("Cancel dish", R.drawable.ic_trash, danger = true) { menu = false; ask = "cancel" } } } },
        footer = if (d == null || org == null || d.state == "canceled") null else ({ when {
            v.pending && ends != null -> SendingButton(ends, busy) { takeBack() }
            v.closed -> if (mine && v.final) MainButton("Edit the split", quiet = true) { nav.sheet = SheetFor.SplitDish(p.id) } else MainButton("Done", quiet = true) { nav.back() }
            mine -> MainButton(if (exact) "Finalize · split ${d.totalMinor.money(d.currency)}" else "Finalize · split ${d.totalMinor.money(d.currency)} by what each had", Modifier.shake(wrong.takeIf { it > 0 }), busy = busy) { finalize() }
            else -> { val n = had(me); MainButton("Done · ${servings(n, d.servingWord)} · ${d.worth(n).money(d.currency)}") { nav.back(); s.say("Thanks. The cook sees it now") } }
        } })) {
        if (load.failed?.status == 404 || d?.state == "canceled") { item("gone") { EmptyNote("This dish isn’t here", "It was cancelled or removed.", icon = R.drawable.ic_skillet) }; return@PhotoPage }
        loaded(load) { v -> val d = v.dish; val word = d.servingWord; val closed = v.closed; val total = d.portionsHalf; val eaters = (d.shares.map { it.subjectId } + typed.keys).distinct(); val sum = if (exact) total else eaters.sumOf(::had); val left = (total - sum).coerceAtLeast(0); val people = eaters.count { had(it) > 0 || d.shares.any { x -> x.subjectId == it && (x.exactMinor ?: 0) > 0 } }
            // The server's figure, until you change something.
            fun owes(id: String) = if (typed.isEmpty() && (id != d.cook || d.unclaimedMinor == 0L || exact)) d.amounts.firstOrNull { it.subjectId == id }?.owedMinor ?: 0 else if (typed.isEmpty()) (d.amounts.firstOrNull { it.subjectId == id }?.owedMinor ?: 0) - d.unclaimedMinor else d.worth(had(id))
            item("title") { Column(Modifier.padding(16.dp, 14.dp, 16.dp, 8.dp), Arrangement.spacedBy(6.dp)) {
                Tag(if (d.orgId == null) "Cooked" else if (closed) "Split" else if (d.state == "draft") "Draft" else "Open · people claim", !closed && d.state == "open")
                Text(d.name, Modifier.travelText("${p.from}/title").semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge)
                Body(listOfNotNull(if (d.orgId == null) "Personal" else s.data.pantries.firstOrNull { it.key == d.orgId }?.name, Day.label(Day.date(d.cookedAt)), d.totalMinor.money(d.currency), "${Math.round(d.eachMinor).money(d.currency)} a $word", "cooked by ${if (d.cook == me) "you" else name(d.cook)}").joinToString(" · "), color = P.muted, lines = 3) } }
            if (d.orgId != null) {
                item("bar") { Column(Modifier.padding(16.dp, 6.dp), Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth().height(22.dp).clip(RoundedCornerShape(11.dp)).background(P.raised).clearAndSetSemantics { }, Arrangement.spacedBy(2.dp)) { val w = eaters.map { it to if (exact) d.amounts.firstOrNull { a -> a.subjectId == it }?.owedMinor?.toFloat() ?: 0f else had(it).toFloat() }.filter { it.second > 0 }
                        w.forEach { (id, n) -> Box(Modifier.weight(n).fillMaxHeight().background(Tint.colors(id).second)) }; if (left > 0) Spacer(Modifier.weight(left.toFloat())) else if (w.isEmpty()) Spacer(Modifier.weight(1f)) }
                    Small((if (left > 0) "${servings(left, word).substringBefore(' ')} of ${servings(total, word)} left" else "All shared out") + " · $people ${if (people == 1) "person" else "people"}", lines = 2) } }
                run(v.run, d.totalMinor)
                val may = !closed && !exact && (d.state == "open" || mine)
                if (may) item("me") { val n = had(me); Column { Section("How much did you have?"); Row(Modifier.fillMaxWidth().padding(24.dp, 6.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    HoldButton(R.drawable.ic_minus, "Less for you", enabled = n > 0, big = true) { typed = typed + (me to (had(me) - 1).coerceAtLeast(0)) }
                    Column(Modifier.weight(1f).semantics(true) { liveRegion = LiveRegionMode.Polite }, horizontalAlignment = Alignment.CenterHorizontally) { Rolling(if (word == "piece") "$n" else Scale.halves(n), n.toLong(), MaterialTheme.typography.displayMedium.copy(fontSize = 56.dp.fixedSp(), lineHeight = 64.dp.fixedSp(), fontWeight = FontWeight.SemiBold), P.ink); Body(d.worth(n).money(d.currency), color = P.muted) }
                    HoldButton(R.drawable.ic_plus, "More for you", enabled = left > 0, big = true) { typed = typed + (me to had(me) + 1) } } } }
                val rows = (if (may) who.map { it.subjectId }.filter { it != me } else (who.map { it.subjectId } + eaters).distinct().sortedBy { it != me }); val after = if (left > 0 && (!v.final || d.unclaimedHalf > 0)) 1 else 0
                if (rows.isNotEmpty() || after > 0) item("who") { Section(if (closed || exact) "Who had how much" else "Who had some", if (exact && !closed && mine) "Change" else null) { nav.sheet = SheetFor.SplitDish(d.id) } }
                cells(rows, { "p$it" }) { i, id -> val n = had(id); PersonRow(i, rows.size + after, id, who.firstOrNull { it.subjectId == id }?.displayName, if (exact) (if (owes(id) > 0) "shares the cost" else "had none") else if (n > 0) servings(n, word) else if (closed) "had none" else "hasn’t said yet") {
                    if (may && mine) Stepper(if (word == "piece") "$n" else Scale.halves(n), n.toLong(), { typed = typed + (id to (had(id) - 1).coerceAtLeast(0)) }, { typed = typed + (id to had(id) + 1) }, what = "for ${name(id)}", canLess = n > 0, canMore = left > 0) else Body(owes(id).money(d.currency), weight = FontWeight.SemiBold) } }
                if (after > 0) item("left") { val item = d.leftoverItemId; val open = v.final && item != null && mine
                    Cell(rows.size, rows.size + 1, onClick = if (!open) null else ({ s.attempt { val x = try { s.api.item(PERSONAL_KITCHEN, item) } catch (e: ApiError) { if (e.status == 404) null else throw e }; if (x == null || x.qtyLeftMilli <= 0) s.say("The leftovers are gone") else nav.go(Place.Item(item, PERSONAL_KITCHEN)) } })) { FoodDisc("Leftovers", FoodGroup.of("Cooked")); Two("Leftovers", if (v.final) (if (mine) "${servings(left, word)} in your Personal kitchen · ${d.unclaimedMinor.money(d.currency)}" else "kept by ${name(d.cook)}") else if (closed) "${servings(left, word)}, kept by ${if (mine) "you" else name(d.cook)}" else "still up for grabs", lines = 3); if (open) Small("Open") } }
            }
            if (mine) { val known = Bench.mine?.firstOrNull { if (d.recipeId == null) it.name.equals(d.name, true) else it.id == d.recipeId }
                item("more") { Column(Modifier.padding(top = 16.dp)) {
                    if (known != null) LinkRow(0, 2, R.drawable.ic_book, "Open the recipe", known.name) { nav.go(Place.Recipe(known.id)) }
                    else LinkRow(0, 2, R.drawable.ic_book, "Save as recipe", "Keep the amounts and steps") { if (!busy) { busy = true; s.scope.launch { try { val steps = Bench.recipe(d.recipeId.orEmpty())?.guidedSteps ?: Catalogue.all.firstOrNull { it.name == d.name }?.recipe()?.guidedSteps
                        val n = saving.send { k -> s.api.recipeFromDish(d.id, steps = steps?.map { NewStep(it.text, phase = it.phase, heat = it.heat, minSeconds = it.minSeconds, maxSeconds = it.maxSeconds, whistles = it.whistles, handsOff = it.handsOff, timeRule = it.timeRule, tip = it.tip) }, key = k) }; Bench.keep(n); Bench.setMine(listOf(n) + Bench.mine.orEmpty()); Haptics.save(); s.undoable("${n.name} is in My recipes") { s.api.deleteRecipe(n.id); Bench.setMine(Bench.mine.orEmpty().filter { it.id != n.id }) } } catch (e: Exception) { s.say(e) } finally { busy = false } } } }
                    LinkRow(1, 2, R.drawable.ic_globe, "Post to Community", "Prices and balances are never shown") { nav.sheet = SheetFor.ShareCook(d.id) } } } }
        }
    }
}
/** "Goes to SplitEco in 9 min · Undo", and then a moment of sending. */
@Composable private fun SendingButton(ends: Long, busy: Boolean, undo: () -> Unit) { var now by remember { mutableLongStateOf(System.currentTimeMillis()) }; LaunchedEffect(ends) { while (true) { now = System.currentTimeMillis(); delay(500) } }; val left = ends - now
    MainButton(if (left <= 0) "Sending to SplitEco…" else "Goes to SplitEco in ${if (left > 60_000) "${(left + 30_000) / 60_000} min" else "${(left + 999) / 1000} s"} · Undo", enabled = left > 0, quiet = true, busy = busy, onClick = undo) }
/** What became of the bill, when there is something to say. */
private fun LazyListScope.run(r: Run?, total: Long) { val (title, note) = when (r?.status) { "waiting" -> "Waiting to send" to "SplitEco couldn’t be reached. CookPool keeps trying, and nothing is sent twice"; "sent" -> "Sent to SplitEco" to null; "changed" -> "Changed in SplitEco" to "CookPool leaves it as it is there"; "empty" -> "Nothing to send" to if (total > 0) "Its food came from the kitchen, and was split when it was bought" else "It didn’t cost anything"; "deleted" -> "Removed from SplitEco" to null; else -> return }
    item("run") { val c = LocalContext.current; val url = r?.splitecoUrl?.takeIf { it.startsWith("https://") }; Box(Modifier.padding(top = 6.dp)) { if (url != null) LinkRow(0, 1, R.drawable.ic_split, title, note ?: "Open it there") { runCatching { c.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } } else Cell { Glyph(R.drawable.ic_split, size = 22.dp, tint = P.ink); Two(title, note, lines = 3) } } } }

// Splitting it

@Composable fun SplitSheet(f: SheetFor.SplitDish, gone: () -> Unit) { val s = LocalStore.current; val load = rememberLoad("split", f.id) { val v = s.api.cooked(f.id); v to (v.dish.orgId?.let { s.api.members(it) }.orEmpty()) }; val v = load.value?.first; val d = v?.dish; val who = load.value?.second.orEmpty()
    val all = remember(load.value) { (who.map { it.subjectId } + d?.shares.orEmpty().map { it.subjectId }).distinct().sortedBy { it != d?.cook } }; var form by remember(d?.id) { mutableStateOf<SplitForm?>(null) }; if (form == null && d != null) form = SplitForm.of(d, all); val x = form
    var busy by remember { mutableStateOf("") }; var wrong by remember { mutableIntStateOf(0) }; val save = remember { Once() }; val end = remember { Once() }
    Sheet(gone, if (v?.closed == true) "Edit the split" else "Finalize split", footer = if (d == null || x == null || d.orgId == null) null else ({
        val bad = x.wrong(d.totalMinor, d.currency); val org = d.orgId
        fun go(final: Boolean) { if (busy.isNotEmpty()) return; if (bad != null) { Haptics.error(); wrong++; return }; busy = if (final) "final" else "draft"
            s.scope.launch { try {
                val half = x.halves(d.portionsHalf, all); val had = d.shares.any { it.exactMinor != null }
                val n = save.send(x to v.final) { k -> if (half != null) s.api.splitPortions(org, d.id, half, v.final, k) else if (v.final) s.api.correct(org, d.id, x.mode.word, x.members(all), key = k) else s.api.split(org, d.id, x.mode.word, x.members(all), k) }
                if (final && !v.closed) end.send { s.api.finalize(n, it) }.also { runCatching { Sending.saw(d.id, s.api.run(org, d.id)) } }
                Haptics.save(); s.refreshSoon(0)
                close { if (v.closed) s.say("The split is updated") else if (final) s.undoable("${d.name} goes to SplitEco in 10 minutes") { s.api.undoRun(org, d.id); Sending.forget(d.id); s.refreshSoon(0) } else s.say("Split draft saved. Finalize any time") }
            } catch (e: Exception) { s.say(e) } finally { busy = "" } } }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { if (bad != null) Body(bad, Modifier.fillMaxWidth().shake(wrong.takeIf { it > 0 }).semantics { liveRegion = LiveRegionMode.Polite }, P.owe, FontWeight.Medium, align = TextAlign.Center)
            if (v.closed) MainButton("Update split", busy = busy.isNotEmpty()) { go(true) } else Pair2 { m -> MainButton("Save draft", m, quiet = true, busy = busy == "draft") { go(false) }; MainButton("Finalize", m, busy = busy == "final") { go(true) } } }
    })) {
        if (d == null || x == null) { if (load.failed != null) Failed(load.failed) { load.again() } else Skeleton(4); return@Sheet }
        Row(Modifier.padding(20.dp, 0.dp, 20.dp, 10.dp), verticalAlignment = Alignment.CenterVertically) { Body(d.name, Modifier.weight(1f), P.muted, lines = 2); Body(d.totalMinor.money(d.currency), weight = FontWeight.SemiBold) }
        Segments(SplitMode.entries, x.mode, { it.label }, Modifier.padding(16.dp, 0.dp, 16.dp, 10.dp)) { form = x.copy(mode = it) }
        val shares = x.shares(d.totalMinor, all); val large = LocalDensity.current.fontScale > 1.4f
        all.forEachIndexed { i, id -> val on = id in x.on; val name = if (id == s.data.me.id) "You" else (who.firstOrNull { it.subjectId == id }?.displayName ?: s.name(id)).substringBefore(' '); val note = (shares[id] ?: 0).money(d.currency)
            val picture = @Composable { Avatar(id, who.firstOrNull { it.subjectId == id }?.displayName ?: s.name(id)) }
            when (x.mode) {
                SplitMode.Equal -> TickRow(i, all.size, on, name, note, picture) { form = x.toggle(id) }
                SplitMode.Servings -> Cell(i, all.size) { val n = if (on) x.servings[id] ?: 0 else 0; if (!large) picture(); Two(name, note); Stepper("$n", n.toLong(), { form = x.copy(on = if (n <= 1 && x.on.size > 1) x.on - id else x.on, servings = x.servings + (id to (n - 1).coerceAtLeast(0))) }, { form = x.copy(on = x.on + id, servings = x.servings + (id to n + 1)) }, what = "for $name", canLess = n > 1 || (n == 1 && x.on.size > 1), canMore = n < 100) }
                else -> { val money = x.mode == SplitMode.Exact; Cell(i, all.size) { if (!large) picture(); Two(name, if (money) null else note)
                    fun plain(n: Long) = java.math.BigDecimal(n).movePointLeft(2).stripTrailingZeros().toPlainString()
                    val value = if (!on) 0L else if (money) x.exact[id] ?: 0 else x.percent[id]?.toLong() ?: 0; var text by remember(x.mode, d.id) { mutableStateOf(plain(value)) }
                    if (money) Body("₹"); SmallField(text, { t -> if (t.length <= 9 && t.all { it.isDigit() || it == '.' || it == ',' }) { text = t; val n = Math.round((t.replace(',', '.').toDoubleOrNull() ?: 0.0) * 100); form = if (money) x.copy(on = x.on + id, exact = x.exact + (id to n)) else x.copy(on = x.on + id, percent = x.percent + (id to n.coerceAtMost(10_000).toInt())) } }, if (money) "$name, in ₹" else "$name, percent"); if (!money) Body("%") } }
            }
        }
        if (v.closed) Small("Everyone’s share is worked out again and SplitEco is told.", Modifier.padding(28.dp, 10.dp), lines = 3)
    }
}

@Composable fun CookedDishesSheet(gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current
    val load = rememberLoad("cooked", s.kitchen) { val all = s.api.myDishes(limit = 50).dishes.filter { it.inKitchen(s) }
        // The few that may be on their way: only their run knows.
        coroutineScope { all.filter { it.orgId != null && it.state != "finalized" }.take(6).map { d -> async { runCatching { Sending.saw(d.id, s.api.run(d.orgId!!, d.id)) } } }.awaitAll() }; all }
    val once = remember { Once() }; var busy by remember { mutableStateOf("") }
    Sheet(gone, "Cooked dishes") { Small("Post to the kitchen or finalize splits any time", Modifier.padding(start = 20.dp, end = 20.dp, bottom = 10.dp), lines = 2); val all = load.value
        if (all == null) { if (load.failed != null) Failed(load.failed) { load.again() } else Skeleton(3, 52.dp) }
        else if (all.isEmpty()) EmptyNote("No cooked dishes yet", "What you cook for ${if (s.personal) "yourself" else s.kitchenName} shows up here.", icon = R.drawable.ic_skillet)
        else all.forEachIndexed { i, d -> val split = d.orgId != null; val going = Sending.has(d.id) && d.state != "finalized"
            Cell(i, all.size + 1, onClick = { close { nav.go(Place.Dish(d.id)) } }) { Photo(Catalogue.photo(d.recipeId, d.name), Modifier.align(Alignment.Top).size(52.dp).clip(RoundedCornerShape(14.dp)))
                Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) { Body(d.name, lines = 2); Small("${Day.label(Day.date(d.cookedAt))} · ${servings(d.portionsHalf, d.servingWord)} · ${d.totalMinor.money(d.currency)}", lines = 2)
                    if (split) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (going) Pill("Goes to SplitEco soon", small = true) { close { nav.go(Place.Dish(d.id)) } } else Pill(if (d.state == "finalized") "Edit split" else "Finalize split", solid = d.state != "finalized", small = true) { close { nav.sheet = SheetFor.SplitDish(d.id) } }
                        if (!going && d.state != "finalized") Pill(if (d.state == "open") "In the kitchen" else "Post to kitchen", enabled = d.state == "draft" && busy.isEmpty(), small = true) { busy = d.id; s.scope.launch { try { once.send(d.id) { s.api.postDish(d.id, it) }; Haptics.save(); s.say("Posted. People can say what they had"); load.refresh(); s.refreshSoon() } catch (e: Exception) { s.say(e) } finally { busy = "" } } } } }
                Chevron() } }
        if (all != null) LinkRow(if (all.isEmpty()) 0 else all.size, all.size + 1, R.drawable.ic_pot, "Something without a recipe", "Write down what went in") { close { nav.go(Place.Making()) } }
    }
}
