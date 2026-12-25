package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// Shared kitchens: the list, one's page, its settings, and starting one.

/** Who is in a kitchen, kept with the shared lists so names are known everywhere. */
private fun Store.keep(org: String, people: List<Member>) { data = data.copy(members = data.members + (org to people)) }

@Composable fun KitchensPage() { val s = LocalStore.current; val nav = LocalNav.current; var find by rememberSaveable { mutableStateOf("") }; val all = s.data.pantries.filter { it.key != PERSONAL_KITCHEN }
    // The faces: only of kitchens not opened yet, the open one is kept fresh.
    val who = rememberLoad(all.map { it.key }) { coroutineScope { all.filter { it.key !in s.data.members }.map { k -> async { try { s.keep(k.key, s.api.members(k.key)) } catch (e: ApiError) { } } }.awaitAll() }; true }
    val q = find.trim().lowercase(); val shown = all.filter { k -> q.isEmpty() || q in "${k.name} ${s.data.members[k.key].orEmpty().joinToString(" ") { it.displayName.orEmpty() }}".lowercase() }
    Page("Kitchens", refresh = { s.refresh(); who.refresh() }) {
        item("find") { Search(find, { find = it }, "Search kitchens or people") }
        gate(s, s.data.loaded, if (all.isEmpty()) ({ EmptyNote("No shared kitchens yet", "Start one with your flat, family or office. What each person uses is split with SplitEco.", "Start a kitchen", R.drawable.ic_groups) { nav.sheet = SheetFor.StartKitchen } }) else null) {
            item("gap") { Spacer(Modifier.height(8.dp)) }
            cells(shown, { it.key }) { i, k -> val people = s.data.members[k.key]
                Cell(i, shown.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade()), { nav.go(Place.Kitchen(k.key)) }, Role.Button) { KitchenTile(k.key, 48.dp); Two(k.name, people?.let { if (it.size == 1) "Just you" else "${it.size} people" } ?: count(k.itemCount, "item"), lines = 2); people?.let { Faces(it) } }
            }
            if (shown.isEmpty()) item("none") { Cell { Small("No match") } }
        }
    }
}
@Composable private fun Faces(people: List<Member>) { val ring = LocalCell.current ?: P.card; Row(Modifier.clearAndSetSemantics { }, Arrangement.spacedBy((-8).dp)) { people.take(3).forEach { Box(Modifier.background(ring, CircleShape).padding(2.dp)) { Avatar(it.subjectId, it.displayName.orEmpty(), 28.dp) } } } }

/** Not in the list any more, though the list is fresh: left, or taken out. */
private fun Store.lost(id: String) = data.loaded && !offline && data.pantries.none { it.key == id }

@Composable fun KitchenPage(p: Place.Kitchen) { val s = LocalStore.current; val nav = LocalNav.current; val org = p.id
    if (org == PERSONAL_KITCHEN) { Page("Personal") { item { EmptyNote("This one is only yours", "Nothing here is shared or split.", "Start a shared kitchen", R.drawable.ic_person) { nav.sheet = SheetFor.StartKitchen } } }; return }
    val k = s.data.pantries.firstOrNull { it.key == org }
    if (k == null && s.lost(org)) { Page("Kitchen") { item { EmptyNote("You’re not in this kitchen now", "You left it, or someone took you out in SplitEco.", "Your kitchens", R.drawable.ic_house) { nav.swap(Place.Kitchens) } } }; return }
    val balances = rememberLoad(org) { s.api.balances(org) }; val dishes = rememberLoad(org) { s.api.dishes(org, limit = 6).dishes.filter { it.state != "canceled" } }; val log = rememberLoad(org) { s.api.activity(org, limit = 40).items }
    LaunchedEffect(org) { if (org !in s.data.members) try { s.keep(org, s.api.members(org)) } catch (e: ApiError) { } }
    // The tabs follow the kitchen on screen, so going to one from here changes it.
    fun there(run: () -> Unit) { s.enter(org); run() }
    val name = k?.name ?: "Kitchen"; val net = balances.value?.let(Settling::net)
    val list = rememberLazyListState(); val past by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
    // The name is big on the page; the bar takes it over once that has scrolled away.
    Page(name, refresh = { s.refresh() }, list = list, head = { if (past) Text(name, maxLines = 1, overflow = TextOverflow.Ellipsis) }, actions = { RoundButton(R.drawable.ic_gear, "Kitchen settings") { nav.go(Place.KitchenSettings(org)) } }) {
        item("head") { Row(Modifier.fillMaxWidth().padding(20.dp, 8.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) { KitchenTile(org, 56.dp); Column(Modifier.weight(1f)) {
            Text(name, Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineMedium, maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (net != null) { if (net.isEmpty()) Small("You’re settled up") else net.forEach { a -> Row { Small(if (a.amountMinor > 0) "You’re owed " else "You owe "); Small(a.amountMinor.money(a.currency), color = P.money(a.amountMinor), weight = FontWeight.SemiBold) } } }
        } } }
        if (s.offline) item("offline") { OfflineNote() }
        // All of it goes through SplitEco: when that is down one message says so.
        val down = listOf(balances, dishes, log).all { it.value == null && it.failed?.splitecoDown == true }
        if (down) item("down") { SplitecoDown { balances.again(); dishes.again(); log.again() } } else {
            item("b") { Section("Balances", "Open") { there { nav.show(Tab.Money) } } }
            part(balances, "b") { b -> val rows = Settling.rows(b); if (rows.isEmpty()) item("b0") { Cell { Small("Nobody else is in this kitchen yet", lines = 2) } }
                itemsIndexed(rows, { _, r -> "b${r.id}${r.currency}" }) { i, r -> Cell(i, rows.size) { Avatar(r.person ?: r.id, r.name); Column(Modifier.weight(1f)) { Body(r.name, lines = 2) }; Owing(r.minor, r.minor.money(r.currency)) } } }
            item("d") { Section("Dishes", if (dishes.value.isNullOrEmpty()) null else "See all") { there { nav.sheet = SheetFor.CookedDishes } } }
            part(dishes, "d") { l -> val some = l.take(3); if (some.isEmpty()) item("d0") { Cell { Small("No dishes yet") } }; itemsIndexed(some, { _, d -> d.id }) { i, d -> DishLine(d, i, some.size) } }
            item("a") { Section("Activity", "See all") { there { nav.open(Tab.Activity) } } }
            part(log, "a") { l -> val some = Ledger.all(l, emptyList(), s.data.me.id, false).take(4); if (some.isEmpty()) item("a0") { Cell { Small("Nothing used yet") } }
                itemsIndexed(some, { _, e -> e.id }) { i, e -> CellFrame(i, some.size) { LogRow(e, modifier = if (e.dish != null || e.item != null) Modifier.clickable(role = Role.Button) { nav.openEntry(e, org) } else Modifier) } } }
        }
        item("items") { Spacer(Modifier.height(16.dp)); LinkRow(0, 1, R.drawable.ic_kitchen, "Items", k?.let { "${it.itemCount} in stock" }) { there { nav.show(Tab.Kitchen); nav.home() } } }
    }
}
/** One section's own data: a few rows' shapes, one line when it fails, or its rows. */
private fun <T> LazyListScope.part(l: Load<T>, key: String, content: LazyListScope.(T) -> Unit) { val v = l.value
    if (v != null) content(v) else if (l.failed != null) item("$key-failed") { Cell(onClick = { l.again() }, role = Role.Button) { Glyph(R.drawable.ic_cloud, size = 22.dp, tint = P.muted); Column(Modifier.weight(1f)) { Body(if (l.failed?.splitecoDown == true) "Can’t reach SplitEco" else if (l.failed?.offline == true) "You’re offline" else "Couldn’t load this", lines = 2); Small("Try again") } } } else item("$key-wait") { Skeleton(2) } }
@Composable private fun DishLine(d: Dish, i: Int, n: Int) { val nav = LocalNav.current; val key = "dish/${d.id}/kitchen"
    Cell(i, n, onClick = { nav.go(Place.Dish(d.id)) }, role = Role.Button) { Photo(Catalogue.photo(d.recipeId, d.name), Modifier.size(52.dp).clip(RoundedCornerShape(14.dp)))
        val big = bigText(); val tag = @Composable { Tag(if (d.state == "finalized") "Split" else "To split", go = false) }
        Column(Modifier.weight(1f)) { Body(d.name, lines = 2); Small("${Day.label(Day.date(d.cookedAt))} · ${Needs.half(d.portionsHalf)} ${if (d.portionsHalf <= 2) "serving" else "servings"} · ${d.totalMinor.money(d.currency)}", lines = 2); if (big) tag() }; if (!big) tag() }
}

private fun role(r: String) = when (r) { "owner" -> "Owner"; "admin" -> "Admin"; else -> "Member" }
private val WASTE = listOf(Triple("split_equally", "Split equally", "Food that goes off is shared by everyone."), Triple("buyer_absorbs", "The buyer absorbs it", "Whoever added it pays for what goes to waste."))

@Composable fun KitchenSettingsPage(p: Place.KitchenSettings) { val s = LocalStore.current; val nav = LocalNav.current; val org = p.id; val me = s.data.me.id; val k = s.data.pantries.firstOrNull { it.key == org }; val kitchen = k?.name ?: "this kitchen"
    val rules = rememberLoad(org) { s.api.settings(org) }; val people = rememberLoad(org) { s.api.members(org).also { s.keep(org, it) } }
    val who = people.value; val runs = who?.firstOrNull { it.subjectId == me }?.role in listOf("owner", "admin")
    var name by rememberSaveable(k?.name) { mutableStateOf(k?.name.orEmpty()) }; var renaming by remember { mutableStateOf(false) }
    var newName by rememberSaveable { mutableStateOf("") }; var email by rememberSaveable { mutableStateOf("") }; var wrong by remember { mutableStateOf<String?>(null) }; var adding by remember { mutableStateOf(false) }
    var out by remember { mutableStateOf<Member?>(null) }; var leave by remember { mutableStateOf(false) }; var busy by remember { mutableStateOf(false) }; val once = remember { Once() }; val rename = remember { Once() }
    fun rename() { val to = name.trim(); if (renaming || to.isEmpty() || to == k?.name) return; renaming = true
        s.attempt({ renaming = false }) { rename.send(to) { s.api.renameKitchen(org, to, it) }; renaming = false; Haptics.save(); s.say("Now called $to, in SplitEco too"); s.refreshSoon(0) } }
    fun add() { val n = newName.trim(); val e = email.trim(); if (adding) return
        if (n.isEmpty() || !Regex("""[^\s@]+@[^\s@]+\.[^\s@]+""").matches(e)) { Haptics.error(); wrong = "A name and an email, please"; return }
        adding = true; wrong = null; s.scope.launch { try { val l = once.send(n to e) { s.api.addMember(org, n, e, it) }; people.value = l; s.keep(org, l); newName = ""; email = ""; Haptics.save()
            // Someone new to CookPool isn't on this list until they sign in.
            s.say(if (l.size > (who?.size ?: 0)) "$n was added, in SplitEco too" else "$n was added in SplitEco. They show here once they sign in to CookPool") } catch (x: ApiError) { Haptics.error(); wrong = x.message } finally { adding = false } } }
    fun remove(m: Member) { val n = m.displayName ?: "They"; s.attempt { val l = refused("Settle up with $n in SplitEco first") { s.api.removeMember(org, m.subjectId) }; people.value = l; s.keep(org, l); Haptics.delete()
        // Putting back makes them a member; an admin would lose that, so there it isn't offered.
        if (role(m.role) == "Member") s.undoable("$n was removed") { val b = s.api.addMember(org, m.subjectId); people.value = b; s.keep(org, b) } else s.say("$n was removed") } }
    fun leave() { if (busy) return; busy = true; s.attempt({ busy = false }) { refused("Settle up in SplitEco before you leave") { s.api.removeMember(org, me) }; busy = false; Haptics.delete()
        s.data = s.data.copy(pantries = s.data.pantries.filter { it.key != org }, members = s.data.members - org); if (s.kitchen == org) s.enter(s.data.pantries.firstOrNull { it.key != PERSONAL_KITCHEN }?.key ?: PERSONAL_KITCHEN) else s.refreshSoon(0)
        nav.home(); s.say("You left $kitchen") } }
    fun waste(to: String) { val was = rules.value ?: return; rules.value = was.copy(wastePolicy = to); s.attempt({ rules.value = was }) { rules.value = s.api.setWaste(org, to); s.refreshSoon() } }

    Page("Kitchen settings", grouped = true, refresh = { rules.refresh(); people.refresh() }) {
        fromSpliteco(people, 4) { l ->
            if (runs) {
                item("name") { Column(Modifier.padding(16.dp, 8.dp)) { Heading2("Kitchen name"); Field(name, { name = it.take(100) }, "Kitchen name", bg = P.cell, caps = KeyboardCapitalization.Sentences, done = ::rename,
                    end = if (name.trim() != k?.name && name.isNotBlank()) ({ LinkButton(if (renaming) "Saving…" else "Save", enabled = !renaming) { rename() } }) else null) } }
                item("add") { Section("Add people"); Column(Modifier.padding(horizontal = 12.dp).background(P.cell, RoundedCornerShape(20.dp)).padding(14.dp).shake(wrong), Arrangement.spacedBy(10.dp)) {
                    Field(newName, { newName = it; wrong = null }, "Name", action = ImeAction.Next, caps = KeyboardCapitalization.Words); Field(email, { email = it; wrong = null }, "Email", type = KeyboardType.Email, done = ::add)
                    wrong?.let { Small(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, P.owe, lines = 3) }; MainButton("Add", busy = adding) { add() } } }
            }
            item("people") { Section("People · ${l.size}") }
            cells(l, { it.subjectId }) { i, m -> var menu by remember { mutableStateOf(false) }; val n = m.displayName ?: "Someone"
                Cell(i, l.size) { Avatar(m.subjectId, n); Two(if (m.subjectId == me) "$n (you)" else n, role(m.role), lines = 2)
                    if (runs && m.subjectId != me) Box { RoundButton(R.drawable.ic_more2, "More for ${n.substringBefore(' ')}") { menu = true }; Menu(menu, { menu = false }) { MenuRow("Remove from kitchen", R.drawable.ic_trash, danger = true) { menu = false; out = m } } } } }
            item("waste") { Section("Food that goes off") }
            val r = rules.value
            if (r == null) item("rules") { if (rules.failed != null) Cell(onClick = { rules.again() }, role = Role.Button) { Two("Couldn’t load this", "Try again") } else Skeleton(2) } else {
                if (runs) item("w") { Column { WASTE.forEachIndexed { i, (id, t, note) -> RadioRow(i, 2, r.wastePolicy == id, t, note) { waste(id) } } } }
                else item("w") { val (_, t, note) = WASTE.firstOrNull { it.first == r.wastePolicy } ?: WASTE[0]; Cell { Two(t, "$note An admin can change this.", lines = 4) } }
            }
            item("end") { Spacer(Modifier.height(16.dp)); if (r != null) Cell(0, 2) { Glyph(R.drawable.ic_cash, size = 22.dp, tint = P.ink); Two("Currency", "Fixed once saved", lines = 2); Small(r.currency) }
                LinkRow(if (r != null) 1 else 0, if (r != null) 2 else 1, R.drawable.ic_logout, "Leave $kitchen", danger = true) { leave = true } }
        }
    }
    out?.let { m -> AskTwo("Remove ${(m.displayName ?: "them").substringBefore(' ')} from $kitchen?", "They’re taken out of the SplitEco group too.", "Keep", "Remove", { out = null }, danger = true) { remove(m) } }
    if (leave) AskTwo("Leave $kitchen?", "You leave its SplitEco group too.", "Stay", "Leave kitchen", { leave = false }, danger = true) { leave() }
}
/** SplitEco keeps people in a group while money is open between them; [why] says that plainly. */
private suspend fun <T> refused(why: String, send: suspend () -> T): T = try { send() } catch (e: ApiError) { throw if (e.reason == "spliteco_refused") ApiError(e.code, why, e.status, e.details) else e }
@Composable private fun Heading2(text: String) = Small(text, Modifier.padding(start = 12.dp, bottom = 6.dp).clearAndSetSemantics { })

private val CURRENCIES = listOf("INR" to "Indian rupee", "USD" to "US dollar", "EUR" to "Euro", "GBP" to "British pound", "AED" to "UAE dirham", "SGD" to "Singapore dollar", "AUD" to "Australian dollar", "CAD" to "Canadian dollar")
private enum class From(val label: String) { Import("Import from SplitEco"), New("Create new") }

/** A kitchen is a SplitEco group: one you have, or a new one. */
@Composable fun StartKitchenSheet(gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; val groups = rememberLoad(Unit) { s.api.splitecoGroups() }
    var from by rememberSaveable { mutableStateOf(From.New) }; var name by rememberSaveable { mutableStateOf("") }; var group by rememberSaveable { mutableStateOf<String?>(null) }; var waste by rememberSaveable { mutableStateOf(WASTE[0].first) }; var currency by rememberSaveable { mutableStateOf("INR") }
    var wrong by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }; var menu by remember { mutableStateOf(false) }; val once = remember { Once() }
    val pick = groups.value?.firstOrNull { it.id == group && it.admin }
    Sheet(gone, "Start a kitchen", footer = {
        MainButton(if (from == From.New) "Create kitchen" else "Import", enabled = from == From.New || pick != null, busy = busy) { val n = name.trim()
            if (from == From.New && n.isEmpty()) { Haptics.error(); wrong = "Enter a name"; return@MainButton }
            busy = true; wrong = null; s.scope.launch { try {
                val k = once.send(if (from == From.New) n else pick!!.id) { if (from == From.New) s.api.startKitchen(n, it) else s.api.startKitchenFrom(pick!!.id, it) }
                // It exists from here on, whatever happens to its rules.
                val kept = try { s.api.setRules(k.id, currency, waste); true } catch (e: ApiError) { false }
                s.refresh(); s.enter(k.id); Haptics.save(); s.say(if (kept) "${k.name} is ready" else "${k.name} is ready, but its rules weren’t saved. Set them in its settings", !kept); close { nav.go(Place.Kitchen(k.id)) }
            } catch (e: ApiError) { Haptics.error(); wrong = if (e.reason == "already_a_kitchen") "That SplitEco group is already a kitchen." else if (e.splitecoDown) "Can’t reach SplitEco. Try again in a moment." else e.message; if (e.status == 409) groups.again() } finally { busy = false } } }
    }) {
        Small("A kitchen is a SplitEco group. Its people come from there.", Modifier.padding(start = 20.dp, end = 20.dp, bottom = 12.dp), lines = 3)
        val big = bigText(); Segments(From.entries, from, { if (big && it == From.Import) "Import" else it.label }, Modifier.padding(horizontal = 16.dp)) { from = it; wrong = null }; Spacer(Modifier.height(14.dp))
        if (from == From.New) Box(Modifier.padding(horizontal = 16.dp).shake(wrong)) { Field(name, { name = it.take(100); wrong = null }, "Name, like Goa beach house", bg = LocalCell.current ?: P.raised, caps = KeyboardCapitalization.Sentences) }
        else { val l = groups.value; val f = groups.failed
            if (l == null) { if (f == null) Skeleton(2) else Cell(onClick = { groups.again() }, role = Role.Button) { Two(if (f.splitecoDown) "Can’t reach SplitEco" else if (f.offline) "You’re offline" else "Couldn’t load your groups", "Try again", lines = 2) } }
            else if (l.isEmpty()) Cell { Small("Every SplitEco group you’re in is a kitchen already. Create a new one instead.", lines = 4) }
            else l.forEachIndexed { i, g -> val people = if (g.memberCount == 1) "Just you" else "${g.memberCount} people"
                if (g.admin) RadioRow(i, l.size, group == g.id, g.name, "$people · you’re an admin") { group = g.id } else Cell(i, l.size) { Glyph(R.drawable.ic_lock, size = 22.dp, tint = P.muted); Column(Modifier.weight(1f)) { Body(g.name, color = P.muted, lines = 2); Small("$people · only its admin can import it", lines = 3) } } } }
        wrong?.let { Small(it, Modifier.padding(28.dp, 10.dp).semantics { liveRegion = LiveRegionMode.Polite }, P.owe, lines = 3) }
        Spacer(Modifier.height(14.dp)); Box { Cell(onClick = { menu = true }, role = Role.DropdownList) { Two("Currency", "Fixed after the first item or use", lines = 2); Small(currency, color = P.ink); Glyph(R.drawable.ic_down, size = 20.dp, tint = P.muted) }
            Menu(menu, { menu = false }, DpOffset(24.dp, 0.dp)) { CURRENCIES.forEach { (c, n) -> MenuRow("$n ($c)", chosen = c == currency) { menu = false; Haptics.tick(); currency = c } } } }
        Heading("When food goes to waste"); WASTE.forEachIndexed { i, (id, t, note) -> RadioRow(i, 2, waste == id, t, note) { waste = id } }
    }
}

/** Shared kitchens and Personal, one tap apart. */
@Composable fun PickKitchenSheet(gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; var find by rememberSaveable { mutableStateOf("") }; val all = s.data.pantries.sortedBy { it.key == PERSONAL_KITCHEN }
    fun name(k: Pantry) = if (k.key == PERSONAL_KITCHEN) "Personal" else k.name
    val shown = all.filter { find.trim().lowercase() in name(it).lowercase() }; val n = shown.size.coerceAtLeast(1) + 1
    Sheet(gone, "Select a kitchen") {
        Search(find, { find = it }, "Search for your flat, villa or office"); Spacer(Modifier.height(8.dp))
        shown.forEachIndexed { i, k -> val mine = k.key == PERSONAL_KITCHEN; val on = k.key == s.kitchen; CellFrame(i, n) { CellRow(Modifier.selectable(on, role = Role.RadioButton) { if (!on) Haptics.tick(); close { s.enter(k.key) } }) {
            KitchenTile(k.key.takeIf { !mine }, 48.dp); Two(name(k), (if (mine) "Personal · nothing is split" else (s.data.members[k.key]?.let { count(it.size, "member") + " · " } ?: "") + "shared") + " · ${count(k.itemCount, "item")}", lines = 2); if (on) Glyph(R.drawable.ic_check)
        } } }
        if (shown.isEmpty()) Cell(0, n) { Small("No matching kitchens") }
        LinkRow(n - 1, n, R.drawable.ic_plus, "Start a kitchen", end = {}) { close { nav.sheet = SheetFor.StartKitchen } }
    }
}
