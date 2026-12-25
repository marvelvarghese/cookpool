package store.cookpool.app.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.*
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import kotlinx.coroutines.delay
import kotlinx.serialization.Serializable
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The shopping list, and what you bought from it or from a bill.

/** What this phone keeps about the list: what is ticked, and the prices typed on it. The server has no place for either. */
internal object Got {
    private var who = ""; private var all by mutableStateOf(emptySet<String>()); private var paid by mutableStateOf(emptyMap<String, Long>())
    private fun of(s: Store) { if (who != s.data.me.id) { who = s.data.me.id; all = Shop.ticks(Prefs.text("ticks")); paid = Prefs.text("prices")?.let { runCatching { json.decodeFromString<Map<String, Long>>(it) }.getOrNull() } ?: emptyMap() } }
    fun has(s: Store, key: String): Boolean { of(s); return key in all }
    fun set(s: Store, key: String, on: Boolean) { of(s); all = if (on) all + key else all - key; Prefs.text("ticks", Shop.save(all)) }
    fun price(s: Store, key: String, l: ShoppingLine): Long? { of(s); return paid[key] ?: l.lastPriceMinor?.takeIf { it > 0 } }
    fun price(s: Store, key: String, minor: Long?) { of(s); paid = if (minor == null || minor <= 0) paid - key else paid + (key to minor); Prefs.text("prices", json.encodeToString(paid)) }
    fun used(s: Store, keys: Collection<String>) { of(s); all = all - keys.toSet(); paid = paid - keys.toSet(); Prefs.text("ticks", Shop.save(all)); Prefs.text("prices", json.encodeToString(paid)) }
}
private fun Store.kitchenCalled(key: String) = if (key == PERSONAL_KITCHEN) "Personal" else data.pantries.firstOrNull { it.key == key }?.name ?: "Kitchen"

/** The lists of all your kitchens. The last ones are kept on the phone: a shop is where there is no signal. */
@Composable internal fun rememberLists(): Load<List<StaplePantry>> { val s = LocalStore.current; val l = rememberLoad { s.api.staples().also { Prefs.text("lists", json.encodeToString(it)) } }
    LaunchedEffect(l.failed) { if (l.failed?.offline == true && l.value == null) Prefs.text("lists")?.let { k -> runCatching { json.decodeFromString<List<StaplePantry>>(k) }.getOrNull() }?.let { l.value = it; l.stale = true; l.failed = null } }
    return l }

// Saving what was bought

/** Lines still to take off one kitchen's list. */
@Serializable data class Off(val kitchen: String, val items: List<String>, val staples: List<String>)
/** What a run has done so far. Kept with its page: what is done is never sent again, and only what is missing is tried again. */
@Serializable data class RunState(val purchase: String? = null, val txns: List<Pair<String, String>> = emptyList(), val saved: List<BoughtLine> = emptyList(), val off: List<Off> = emptyList(), val made: List<String> = emptyList()) { val any get() = saved.isNotEmpty() }
/** Sends a run in order: the items, then what is split at once, then the list. [state] is always how far it got. */
internal class RunSaver(private val s: Store) {
    private val buy = Once(); private val each = HashMap<String, Once>(); private val clear = HashMap<String, Once>()
    suspend fun go(lines: List<BoughtLine>, prices: List<Long>, goesTo: String, split: String, payer: String?, now: RunState, state: (RunState) -> Unit): RunState {
        var r = now; fun step(n: RunState) { r = n; state(n) }
        fun offs(l: List<BoughtLine>) = l.filter { it.listed }.groupBy { it.home!! }.map { (k, x) -> Off(k, x.mapNotNull { it.item }, x.mapNotNull { it.staple }) }
        val at = lines.indices.filter { lines[it].id !in r.saved.map { x -> x.id } }; val (eq, items) = at.partition { Buying.equally(lines[it], goesTo, split) }
        if (items.isNotEmpty()) { val to = items.map { Buying.goes(lines[it], goesTo, split) }
            val p = s.buy(items.mapIndexed { n, i -> val l = lines[i]; PurchaseLine(to[n], l.name.trim(), l.category ?: "Other", l.quantity.trim().replace(',', '.'), l.unit, prices[i], expiresOn = l.expiresOn, fromItemId = l.again) }, buy, payer?.takeIf { it != s.data.me.id && to.any { k -> k != PERSONAL_KITCHEN } })
            step(r.copy(purchase = p.purchaseId, saved = r.saved + items.map { lines[it] }, off = r.off + offs(items.map { lines[it] }))) }
        for (i in eq) { val l = lines[i]; val milli = Units.milli(l.count!!, l.unit); val a = each.getOrPut(l.id) { Once() }.send(listOf(prices[i], milli, l.unit, payer)) { s.api.boughtStaple(goesTo, l.staple!!, prices[i], milli, l.unit, payer?.takeIf { it != s.data.me.id }, it) }
            step(r.copy(saved = r.saved + l, txns = r.txns + listOfNotNull(a.txn?.let { goesTo to it.id }))) }
        return clear(r, state)
    }
    /** Takes what was stocked off the list; the only part tried again when just this failed. */
    suspend fun clear(now: RunState, state: (RunState) -> Unit): RunState { var r = now
        for (o in now.off) { if (o.items.isNotEmpty() || o.staples.isNotEmpty()) clear.getOrPut(o.kitchen) { Once() }.send(o) { s.api.clearShopping(o.kitchen, o.items, o.staples, it) }; r = r.copy(off = r.off - o); state(r) }
        Got.used(s, r.saved.filter { it.listed }.map { "${it.home}|${if (it.staple != null) "staple" else "item"}|${nameKey(it.was ?: it.name)}" }); s.refreshSoon(0); return r }
    /** Takes a run back: the items nobody used, the shared costs, and the list as it was. */
    fun notice(text: String, r: RunState) { val back: suspend () -> Unit = {
        val kept = r.purchase?.let { id -> val u = s.api.undoPurchase(id); u.removed.forEach { s.drop(it.id) }; u } ?: PurchaseUndone(); r.txns.forEach { (k, t) -> s.api.reverseTxn(k, t) }
        val stays = kept.kept.map { nameKey(it.name) }
        for (l in r.saved.filter { it.listed && nameKey(it.name) !in stays }) runCatching { if (l.staple != null) s.api.setStaple(l.home!!, l.staple, "low") else s.api.addToShopping(l.home!!, l.was ?: l.name, l.count?.let { Units.milli(it, l.unit) }, l.unit) }
        s.refreshSoon(0); val gone = if (r.purchase == null) r.saved.map { it.name } else kept.removed.map { it.name } + r.saved.filter { x -> x.staple != null && r.txns.isNotEmpty() && kept.removed.none { it.name == x.name } && nameKey(x.name) !in stays }.map { it.name }
        s.say(Buying.undone(gone, kept.kept.map { it.name })) }
        s.undoable(text) { back() } }
}
private val RunKeeper = Saver<MutableState<RunState>, String>({ json.encodeToString(it.value) }, { mutableStateOf(json.decodeFromString(it)) })

// The list

@Composable fun ShoppingPage() { val s = LocalStore.current; val nav = LocalNav.current; val lists = rememberLists()
    var need by rememberSaveable { mutableStateOf("") }; var edit by remember { mutableStateOf<Pair<String, String>?>(null) }; var hidden by remember { mutableStateOf(emptySet<String>()) }; var busy by remember { mutableStateOf(false) }; var more by remember { mutableStateOf(emptyList<PastItem>()) }
    val saver = remember { RunSaver(s) }; var run by rememberSaveable(saver = RunKeeper) { mutableStateOf(RunState()) }; val adding = remember { Once() }
    LaunchedEffect(need) { val q = need.trim(); if (q.length < 2) { more = emptyList(); return@LaunchedEffect }; delay(200); more = runCatching { s.api.pastItems(q) }.getOrNull().orEmpty() }

    val all = lists.value.orEmpty().sortedBy { if (it.owner.key == s.kitchen) 0 else if (it.owner.key == PERSONAL_KITCHEN) 2 else 1 }
    fun shown(p: StaplePantry) = p.lines.filter { it.id !in hidden }
    fun key(p: StaplePantry, l: ShoppingLine) = Shop.tick(p.owner.key, l)
    val here = all.firstOrNull { it.owner.key == s.kitchen }; val got = here?.let { p -> shown(p).filter { Got.has(s, key(p, it)) } }.orEmpty(); val total = got.sumOf { Got.price(s, key(here!!, it), it) ?: 0 }

    fun off(p: StaplePantry, l: ShoppingLine) { hidden = hidden + l.id; Got.set(s, key(p, l), false); s.hold("${l.name} is off the list", { hidden = hidden - l.id }) { if (l.staple != null) s.api.setStaple(p.owner.key, l.id, "ok") else s.api.removeFromShopping(p.owner.key, l.id); lists.refresh(); hidden = hidden - l.id } }
    fun add(name: String, milli: Long? = null, unit: String? = null) { val n = name.trim().replaceFirstChar(Char::uppercase); if (n.isEmpty()) return; val typed = need; need = ""
        s.attempt({ if (need.isEmpty()) need = typed }) { try { adding.send(listOf(s.kitchen, n, milli, unit)) { s.api.addToShopping(s.kitchen, n, milli, unit, it) }; Haptics.tick() } catch (e: ApiError) { if (e.reason == "already_listed") s.say("$n is on the list already") else throw e }; lists.refresh(); s.refreshSoon() } }
    fun stock() { if (busy) return
        if (run.off.isNotEmpty()) { busy = true; s.attempt({ busy = false }) { val r = saver.clear(run) { run = it }; done(s, saver, r); run = RunState(); busy = false }; return }
        val short = here?.let { p -> Shop.unpriced(got.map { it.copy(lastPriceMinor = Got.price(s, key(p, it), it)) }, !s.personal) }
        if (got.isEmpty() || short != null) { Haptics.error(); s.say(if (short == null) "Tick what you bought first" else "${short.name} needs a price. It’s split equally", true); return }
        busy = true; val lines = got.map { boughtLine(s, s.kitchen, it) }; s.attempt({ busy = false }) { val r = saver.go(lines, lines.map { it.minor ?: 0 }, s.kitchen, "eq", null, run) { run = it }; done(s, saver, r); run = RunState(); busy = false } }

    Page("Shopping list", refresh = { lists.refresh() }, actions = { RoundButton(R.drawable.ic_receipt, "Scan a receipt") { nav.go(Place.AddItems(true, from = "")) } }, footer = {
        val details = @Composable { m: Modifier -> MainButton("Details", m, quiet = true) { nav.go(Place.Bought()) } }; val stock = @Composable { m: Modifier -> MainButton(if (run.off.isNotEmpty()) "Clear them from the list" else "Bought and stock", m, icon = R.drawable.ic_box, busy = busy, onClick = ::stock) }
        if (LocalDensity.current.fontScale > 1.4f) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { stock(Modifier.fillMaxWidth()); details(Modifier.fillMaxWidth()) } else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { details(Modifier.weight(0.7f)); stock(Modifier.weight(1.3f)) } }) {
        item("add") { Search(need, { need = it.take(60) }, "Add what you need", icon = R.drawable.ic_plus, done = { add(need) }) }
        val q = nameKey(need); val picks = if (q.length < 2) emptyList() else (more.map { Triple(it.name, it.qtyMilli.takeIf { m -> m > 0 }, it.unit as String?) } + Catalogue.foods.filter { q in nameKey(it.name) }.map { Triple(it.name, Units.milli(it.quantity, it.unit), it.unit as String?) }).distinctBy { nameKey(it.first) }.take(3)
        if (picks.isNotEmpty()) item("picks") { ChipRow { picks.forEach { (n, m, u) -> Chip(n + (Units.text(m, u)?.let { " · $it" } ?: "")) { add(n, m, u) } } } }
        if (s.offline && lists.value != null && !lists.stale) item("off") { OfflineNote() }
        loaded(lists) { _ ->
            if (run.off.isNotEmpty()) item("left") { Cell { Two("Stocked, but still on the list", "The items are in the kitchen. Only the list has to be cleared.", lines = 3) } }
            if (all.none { shown(it).isNotEmpty() }) { item("none") { EmptyNote("Nothing on the list", "Items running low join by themselves.", icon = R.drawable.ic_bag) }; return@loaded }
            item("sum") { Column(Modifier.padding(12.dp, 6.dp).fillMaxWidth().background(P.card, RoundedCornerShape(20.dp)).padding(16.dp)) { Small("Restock and share")
                FlowRow { Rolling("${got.size}", got.size.toLong(), MaterialTheme.typography.headlineSmall, P.ink); Text(" ${if (got.size == 1) "item" else "items"} · ", color = P.ink, style = MaterialTheme.typography.headlineSmall); Rolling(total.money(here?.currency ?: "INR"), total, MaterialTheme.typography.headlineSmall, P.ink) }
                Small("Adds to ${s.kitchenName}") } }
            for (p in all) { val l = shown(p); if (l.isEmpty()) continue; val k = p.owner.key
                item("h$k") { Row(Modifier.fillMaxWidth().padding(28.dp, 16.dp, 28.dp, 8.dp), Arrangement.SpaceBetween) { Text(s.kitchenCalled(k), Modifier.weight(1f).semantics { heading() }, P.muted, style = MaterialTheme.typography.labelLarge); Small("${l.count { Got.has(s, key(p, it)) }} of ${l.size} got") } }
                cells(l, { "$k/${it.id}" }) { i, x -> val t = key(p, x); val on = Got.has(s, t); val price = Got.price(s, t, x)
                    CellFrame(i, l.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { SwipeToDelete({ off(p, x) }) { Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(end = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(56.dp).toggleable(on, role = Role.Checkbox) { Haptics.tick(); Got.set(s, t, it) }.semantics { contentDescription = "Got ${x.name}" }, Alignment.Center) { Tick(on) }
                        Column(Modifier.weight(1f).heightIn(min = 56.dp).clickable(onClickLabel = "Change it", role = Role.Button) { edit = k to x.id }.padding(vertical = 8.dp), Arrangement.Center) { Body(x.name, lines = 2); Small(listOfNotNull(Units.text(x.qtyMilli, x.unit), Shop.reason(x) { if (it == s.data.me.id) "you" else s.first(it).let { n -> if (n == "Someone") "someone else" else n } }, "always have".takeIf { x.staple != null }).joinToString(" · "), lines = 2) }
                        if (price != null) Body(price.money(p.currency)) else Small("no price")
                    } } } }
            }
        }
    }
    edit?.let { (k, id) -> val p = all.firstOrNull { it.owner.key == k }; val l = p?.lines?.firstOrNull { it.id == id }; if (p == null || l == null) LaunchedEffect(Unit) { edit = null } else key(id) { OnListSheet(p, l, { edit = null }, { off(p, l) }) { lists.refresh() } } }
}
private fun done(s: Store, saver: RunSaver, r: RunState) { Haptics.save(); saver.notice("Stocked ${count(r.saved.size, "item")} into ${s.kitchenName}", r) }
private fun boughtLine(s: Store, kitchen: String, l: ShoppingLine) = BoughtLine.of(kitchen, l.copy(lastPriceMinor = Got.price(s, Shop.tick(kitchen, l), l)))

/** A line of the list: how much, for how much, and whether the kitchen always has it. */
@Composable private fun OnListSheet(p: StaplePantry, l: ShoppingLine, gone: () -> Unit, off: () -> Unit, read: suspend () -> Unit) { val s = LocalStore.current; val k = p.owner.key; val key = Shop.tick(k, l); val u0 = l.unit?.let { it.takeIf { u -> u in Units.all } ?: Units.family(it).first() } ?: "pcs"
    var qty by rememberSaveable { mutableStateOf(l.qtyMilli?.takeIf { it > 0 }?.let { Units.number(it, u0) } ?: "") }; var unit by rememberSaveable { mutableStateOf(u0) }; var price by rememberSaveable { mutableStateOf(Got.price(s, key, l)?.let(::typed) ?: "") }; var always by rememberSaveable { mutableStateOf(l.staple != null) }; var wrong by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }; val shared = k != PERSONAL_KITCHEN
    Sheet(gone, "On the list", footer = { MainButton("Done", busy = busy) { val n = Using.parse(qty); val m = if (price.isBlank()) null else paise(price); wrong = if (qty.isNotBlank() && n == null) "The amount isn’t a number" else if (price.isNotBlank() && m == null) "The price isn’t a number" else null; if (wrong != null) { Haptics.error(); return@MainButton }
        val milli = n?.let { Units.milli(it, unit) }; val amount = milli != l.qtyMilli || milli != null && unit != l.unit; val turned = always != (l.staple != null); val u = unit.takeIf { milli != null }
        if (!amount && !turned) { Got.price(s, key, m); close { }; return@MainButton }
        busy = true; s.attempt({ busy = false }) { val ticked = Got.has(s, key)
            if (!turned) { if (l.staple != null) s.api.wantStaple(k, l.id, milli, u) else s.api.changeShopping(k, l.id, milli, u) }
            // The new line first, then the old one goes: a failure in between leaves one too many, never none.
            else if (always) { val st = try { s.api.addStaple(k, l.name) } catch (e: ApiError) { if (e.reason != "already_listed") throw e; s.api.staples().first { it.owner.key == k }.staples.first { nameKey(it.name) == nameKey(l.name) } }; s.api.setStaple(k, st.id, "low"); if (milli != null) s.api.wantStaple(k, st.id, milli, u); s.api.removeFromShopping(k, l.id) }
            else { s.api.setStaple(k, l.id, "ok"); s.api.addToShopping(k, l.name, milli, u); s.api.removeStaple(k, l.id) }
            val to = if (turned) "$k|${if (always) "staple" else "item"}|${nameKey(l.name)}" else key; if (turned) { Got.used(s, listOf(key)); if (ticked) Got.set(s, to, true) }; Got.price(s, to, m); Haptics.save(); read(); busy = false; close { }; s.refreshSoon() }
    } }) {
        Text(l.name, Modifier.padding(20.dp, 0.dp, 20.dp, 12.dp), P.ink, style = MaterialTheme.typography.titleLarge)
        Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Labelled("Amount", Modifier.weight(1f)) { Field(qty, { qty = it.take(7); wrong = null }, "Any", type = KeyboardType.Decimal) }; Labelled("Price", Modifier.weight(1f)) { Field(price, { price = it.take(9); wrong = null }, "0", type = KeyboardType.Decimal) } }
            wrong?.let { Small(it, color = P.owe) } }
        ChipRow { Units.all.forEach { u -> Chip(u, u == unit, chosen = u == unit) { Haptics.tick(); unit = u } } }
        Small("The price stays on this phone until you stock it.", Modifier.padding(20.dp, 0.dp, 20.dp, 12.dp), lines = 2)
        SwitchRow(0, 2, always, "Always have", if (shared) "Joins the list by itself, and is split equally" else "Joins the list by itself") { always = it }
        LinkRow(1, 2, R.drawable.ic_trash, "Take off the list", danger = true) { close { Haptics.delete(); off() } }
    }
}

// What did you buy?

/** The page as it stands, kept through a rotation and a trip to the camera. */
@Serializable data class BoughtForm(val lines: List<BoughtLine> = emptyList(), val seeded: Boolean = false, val goesTo: String, val payer: String? = null, val split: String = "use", val store: String? = null, val date: String? = null, val read: Int = 0, val total: Long? = null,
    val taxes: Long = 0, val discounts: Long = 0, val round: Long = 0, val taxesOn: Boolean = true, val discountsOn: Boolean = true, val leftOut: List<BoughtLine> = emptyList(), val next: Int = 0) {
    val extras get() = Extras(taxes, discounts, round)
}
private val FormKeeper = Saver<MutableState<BoughtForm>, String>({ json.encodeToString(it.value) }, { mutableStateOf(json.decodeFromString(it)) })

@Composable fun BoughtPage(p: Place.Bought) { val s = LocalStore.current; val nav = LocalNav.current; val lists = rememberLists()
    var f by rememberSaveable(saver = FormKeeper) { mutableStateOf(BoughtForm(goesTo = s.kitchen)) }; val saver = remember { RunSaver(s) }; var run by rememberSaveable(saver = RunKeeper) { mutableStateOf(RunState()) }
    var busy by remember { mutableStateOf(false) }; var leave by remember { mutableStateOf(false) }; var cell by remember { mutableStateOf<String?>(null) }; var edit by rememberSaveable { mutableStateOf<String?>(null) }; val me = s.data.me.id
    // What is ticked on the list comes first; a bill then fills in those lines and adds its own.
    LaunchedEffect(lists.value, lists.failed) { if (!f.seeded && (lists.value != null || lists.failed != null)) { val l = lists.value?.firstOrNull { it.owner.key == s.kitchen }; val rows = l?.lines.orEmpty().filter { Got.has(s, Shop.tick(s.kitchen, it)) }.map { boughtLine(s, s.kitchen, it) }
        f = f.copy(lines = rows, seeded = true, split = if (!s.personal && rows.any { it.staple != null }) "eq" else "use") } }
    val bill = Handed.bill; LaunchedEffect(bill, f.seeded) { if (bill != null && f.seeded) { Handed.bill = null; val mine = Handed.lines; Handed.lines = emptyList(); val x = Extras.of(bill); val read = bill.lines.mapIndexed { i, l -> BoughtLine.of(l, i, s.data.pantries.map { it.key }) }; val (no, yes) = read.partition { it.check == "Not food" }
        f = f.copy(lines = Buying.read(f.lines + mine.filter { m -> f.lines.none { it.id == m.id } }, yes), leftOut = no, store = bill.store, date = bill.date, read = bill.lines.size, total = bill.total, taxes = x.taxes, discounts = x.discounts, round = x.round, taxesOn = true, discountsOn = true) } }

    val on = f.lines.filter { it.on }; val ask = f.lines.filter { !it.on }; val extra = f.extras.taken(f.taxesOn, f.discountsOn); val prices = Buying.prices(on, extra); val total = prices.sum(); val personal = f.goesTo == PERSONAL_KITCHEN; val targets = on.map { Buying.goes(it, f.goesTo, f.split) }.filter { it != PERSONAL_KITCHEN }.distinct()
    val people = rememberPeople(f.goesTo); val payer = f.payer?.takeIf { id -> people.any { it.subjectId == id } } ?: me; val canEqual = !personal && on.any { it.staple != null && it.home == f.goesTo }; val split = if (f.split == "eq" && !canEqual) "use" else f.split
    fun change(id: String, to: (BoughtLine) -> BoughtLine) { f = f.copy(lines = f.lines.map { if (it.id == id) to(it) else it }) }
    fun remove(l: BoughtLine) { Haptics.delete(); f = f.copy(lines = f.lines.filter { it.id != l.id }) }
    fun out() { if (f.lines.isEmpty() || run.any) nav.back() else leave = true }
    fun finish(r: RunState) { Haptics.save(); val where = if (split == "me") "Personal" else s.kitchenCalled(f.goesTo); nav.back(); saver.notice("Added ${count(r.saved.size, "item")} to $where", r) }
    fun save() { if (busy) return
        if (run.off.isNotEmpty() && run.saved.size >= on.size) { busy = true; s.attempt({ busy = false }) { finish(saver.clear(run) { run = it }) }; return }
        val why = if (on.isEmpty()) "Check what the bill says first" else Buying.problem(on, prices, f.goesTo, split); if (why != null) { Haptics.error(); s.say(why, true); return }
        busy = true; s.attempt({ busy = false }) { finish(saver.go(on, prices, f.goesTo, split, payer, run) { run = it }) } }
    BackHandler(!busy && f.lines.isNotEmpty() && !run.any) { leave = true }

    // Once something is stocked, its lines are done; what is left to do is all the button does.
    val done = run.saved.map { it.id }; val clearing = run.off.isNotEmpty() && done.size >= on.size
    Page("What did you buy?", close = true, back = ::out, footer = { MainButton(if (clearing) "Clear them from the list" else if (f.lines.isEmpty()) "Scan or add what you bought" else if (run.any) "Add the other ${count(on.size - done.size, "item")}" else "Add ${count(on.size, "item")} · ${total.money()}", enabled = f.lines.isNotEmpty(), busy = busy, onClick = ::save) }) {
        if (s.offline) item("offline") { OfflineNote() }
        if (!f.seeded) { item("wait") { Skeleton(4) }; return@Page }
        if (run.any) item("part") { Cell { Two(if (clearing) "Stocked, but still on the list" else "${count(done.size, "item")} stocked already", if (clearing) "The items are in the kitchen. Only the list has to be cleared." else "Try again for the rest. Nothing is added twice.", lines = 3) } }
        val x = f.extras; val rows = 1 + (if (x.taxes > 0) 1 else 0) + if (x.discounts < 0) 1 else 0
        item("scan") { Spacer(Modifier.height(8.dp)); LinkRow(0, rows, R.drawable.ic_receipt, if (f.read > 0) "Read ${count(f.read, "line")}" else "Scan the receipt", if (f.read > 0) listOfNotNull(f.store, f.date?.let { Day.label(Day.date(it)) }).joinToString(" · ").ifEmpty { "From your photo" } else "Items, amounts and prices fill in", end = if (f.read > 0) ({ Small("Retake") }) else null) { if (!run.any) nav.go(Place.AddItems(true, from = "")) } }
        if (x.taxes > 0) item("tax") { SwitchRow(1, rows, f.taxesOn, "Include taxes and charges", "Spread over the items: ${x.taxes.money()}") { f = f.copy(taxesOn = it) } }
        if (x.discounts < 0) item("less") { SwitchRow(rows - 1, rows, f.discountsOn, "Include discounts", "Taken off the items: ${(-x.discounts).money()}") { f = f.copy(discountsOn = it) } }
        if (ask.isNotEmpty()) { item("askh") { Heading("Check ${if (ask.size == 1) "this one" else "these ${ask.size}"}") }
            cells(ask, { it.id }) { i, l -> Cell(i, ask.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { Column(Modifier.weight(1f).clickable(onClickLabel = "Change it") { edit = l.id }) { Body(if (l.check == "Name it") "What is this?" else "Is this ${l.name}?", lines = 2); Small(listOfNotNull("${l.quantity} ${l.unit}", l.minor?.takeIf { it > 0 }?.money(), l.printed?.let { "“$it”" }).joinToString(" · "), lines = 2) }
                if (l.check == "Name it") LinkButton("Name it") { edit = l.id } else LinkButton("Yes") { Haptics.tick(); change(l.id) { it.copy(on = true, check = null) } }; RoundButton(R.drawable.ic_close, "Leave out ${l.name}") { remove(l) } } } }
        item("items") { Section(count(on.size, "item")) }
        cells(on, { it.id }) { i, l -> Cell(i, on.size + 1, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { val fixed = l.id in done
            Column(Modifier.weight(1f).heightIn(min = 48.dp).clickable(!fixed, "Change it", Role.Button) { edit = l.id }, Arrangement.Center) { Body(l.name, lines = 2); Small("${l.quantity} ${l.unit} · goes to ${s.kitchenCalled(Buying.goes(l, f.goesTo, split))}" + if (Buying.equally(l, f.goesTo, split)) " · split now" else "", lines = 2) }
            if (fixed) Small("Added") else { Small("₹"); Cellet(l.price, "Price of ${l.name}", l.minor == null, cell == l.id, { cell = l.id }, null, { cell = null }, 72.dp) { v -> change(l.id) { it.copy(price = v) } }; RoundButton(R.drawable.ic_close, "Remove ${l.name}") { remove(l) } } } }
        if (!run.any) item("new") { LinkRow(on.size, on.size + 1, R.drawable.ic_plus, "Add an item", end = {}) { val id = "new|${f.next}"; f = f.copy(lines = f.lines + BoughtLine(id, ""), next = f.next + 1); edit = id } }
        if (f.read > 0) item("adds") { val bills = on.indices.filter { on[it].bill }.sumOf { prices[it] }; val by = f.total?.let { it - bills }; Column(Modifier.padding(28.dp, 10.dp), Arrangement.spacedBy(4.dp)) {
            if (by != null) Small(if (by == 0L) "Lines add up to the bill" else if (by > 0) "${by.money()} of the bill isn’t here" else "${(-by).money()} more than the bill", lines = 2, color = if (by == 0L) P.owed else P.muted)
            if (f.leftOut.isNotEmpty()) Row(verticalAlignment = Alignment.CenterVertically) { Small("${count(f.leftOut.size, "non-food line")} left out · " + f.leftOut.joinToString(", ") { l -> l.name + (l.minor?.takeIf { it > 0 }?.let { " " + it.money() } ?: "") }, Modifier.weight(1f), lines = 3); LinkButton("Add") { Haptics.tick(); f = f.copy(lines = f.lines + f.leftOut.map { it.copy(on = true, check = null) }, leftOut = emptyList()) } } } }
        if (!run.any) { item("goes") { Spacer(Modifier.height(16.dp)); GoesRow(f.goesTo, 0, if (personal) 1 else 2) { f = f.copy(goesTo = it, payer = null) } }
            if (!personal) { item("by") { var open by remember { mutableStateOf(false) }; Box { Cell(1, 2, onClick = { open = true }, role = Role.Button) { Avatar(payer, s.name(payer)); Column(Modifier.weight(1f)) { Small("Paid by"); Body(s.first(payer)) }; Glyph(R.drawable.ic_down, size = 20.dp, tint = P.muted) }
                    Menu(open, { open = false }, DpOffset(24.dp, 0.dp)) { people.sortedByDescending { it.subjectId == me }.forEach { m -> MenuRow(if (m.subjectId == me) "You" else m.displayName ?: "Someone", chosen = m.subjectId == payer, picture = { Avatar(m.subjectId, m.displayName.orEmpty(), 26.dp) }) { open = false; Haptics.tick(); f = f.copy(payer = m.subjectId) } } } } }
                item("how") { Heading("How to split"); val n = if (canEqual) 3 else 2; RadioRow(0, n, split == "use", "By who uses it", "Each person pays for what they log or cook with") { f = f.copy(split = "use") }
                    if (canEqual) RadioRow(1, n, split == "eq", "Equally now", "For what this kitchen always has, like soap or oil. The rest goes by use") { f = f.copy(split = "eq") }
                    RadioRow(n - 1, n, split == "me", "Just me", "It’s yours, in your own kitchen") { f = f.copy(split = "me") } } } }
    }
    edit?.let { id -> val l = f.lines.firstOrNull { it.id == id }; if (l == null) LaunchedEffect(Unit) { edit = null } else key(id) { LineSheet(l, f.goesTo, split != "me", { edit = null; if (f.lines.any { it.id == id && it.name.isBlank() && !it.bill }) f = f.copy(lines = f.lines.filter { it.id != id }) }) { n -> change(id) { n } } } }
    if (leave) AskTwo("Leave without adding?", "What you bought isn’t in the kitchen yet.", "Stay", "Leave", { leave = false }, danger = true) { nav.back() }
}
/** The kitchen things go to. */
@Composable private fun GoesRow(at: String, i: Int, n: Int, pick: (String) -> Unit) { val s = LocalStore.current; var open by remember { mutableStateOf(false) }
    Box { Cell(i, n, onClick = { open = true }, role = Role.Button) { KitchenTile(at.takeIf { it != PERSONAL_KITCHEN }); Column(Modifier.weight(1f)) { Small("Goes to"); Body(s.kitchenCalled(at)) }; Glyph(R.drawable.ic_down, size = 20.dp, tint = P.muted) }
        Menu(open, { open = false }, DpOffset(24.dp, 0.dp)) { s.data.pantries.sortedBy { it.key == PERSONAL_KITCHEN }.forEach { k -> MenuRow(s.kitchenCalled(k.key), chosen = k.key == at, picture = { KitchenTile(k.key.takeIf { it != PERSONAL_KITCHEN }, 26.dp) }) { open = false; Haptics.tick(); pick(k.key) } } } } }
/** One line: its name, how much, and where it goes. */
@Composable private fun LineSheet(l: BoughtLine, goesTo: String, canGo: Boolean, gone: () -> Unit, put: (BoughtLine) -> Unit) { var name by rememberSaveable { mutableStateOf(l.name.takeIf { l.check != "Name it" } ?: "") }; var qty by rememberSaveable { mutableStateOf(l.quantity) }; var unit by rememberSaveable { mutableStateOf(l.unit) }; var price by rememberSaveable { mutableStateOf(l.price) }; var to by rememberSaveable { mutableStateOf(l.kitchen ?: goesTo) }; var wrong by remember { mutableStateOf<String?>(null) }
    Sheet(gone, if (l.name.isBlank()) "Add an item" else "Change ${l.name}", footer = { MainButton("Done") { wrong = if (name.isBlank()) "Give it a name" else if (Using.parse(qty) == null) "The amount isn’t a number" else if (price.isNotBlank() && paise(price) == null) "The price isn’t a number" else null
        if (wrong != null) Haptics.error() else { put(l.copy(name = name.trim().replaceFirstChar(Char::uppercase), quantity = qty.trim(), unit = unit, price = price.trim(), kitchen = to.takeIf { it != goesTo }, on = true, check = null, was = l.was ?: l.name.takeIf { l.listed })); close { } } } }) {
        l.printed?.let { Small("On the bill: “$it”", Modifier.padding(20.dp, 0.dp, 20.dp, 10.dp), lines = 2) }
        Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp)) { Field(name, { name = it.take(80); wrong = null }, "Name", caps = KeyboardCapitalization.Sentences)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Labelled("Amount", Modifier.weight(1f)) { Field(qty, { qty = it.take(7); wrong = null }, "1", type = KeyboardType.Decimal) }; Labelled("Price", Modifier.weight(1f)) { Field(price, { price = it.take(9); wrong = null }, "0", type = KeyboardType.Decimal) } }; wrong?.let { Small(it, color = P.owe) } }
        ChipRow { Units.all.forEach { u -> Chip(u, u == unit, chosen = u == unit) { Haptics.tick(); unit = u } } }
        if (canGo) GoesRow(to, 0, 1) { to = it }
    }
}
