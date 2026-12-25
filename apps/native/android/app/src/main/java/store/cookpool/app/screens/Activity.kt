package store.cookpool.app.screens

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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The Activity tab. Swipe a row left to delete it, or hold to pick several; the request waits until the snackbar leaves.

/** What the tab and its filter sheet share. [gone] is off the list while the server is still to be asked. */
internal object LogView { var filter by mutableStateOf(LogFilter()); var gone by mutableStateOf(emptySet<String>()) }

internal fun Store.manages(org: String) = data.members[org]?.firstOrNull { it.subjectId == data.me.id }?.role in listOf("owner", "admin")
/** At large text sizes what sits at the end of a row goes under it. */
@Composable internal fun bigText() = LocalDensity.current.fontScale > 1.4f

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun ActivityTab() { val s = LocalStore.current; val nav = LocalNav.current; val org = s.kitchen; val f = LogView.filter
    var find by rememberSaveable { mutableStateOf("") }; var picked by remember(org) { mutableStateOf(emptySet<String>()) }
    val feed = rememberLoad(org) { if (org == PERSONAL_KITCHEN) Txns() else s.api.activity(org, limit = 100) }
    // Older lines, read as you get to them.
    var older by remember(org) { mutableStateOf<Txns?>(null) }; val cursor = (older ?: feed.value)?.nextCursor
    LaunchedEffect(org, s.members) { val w = f.who; if (w != null && s.members.none { it.subjectId == w }) LogView.filter = f.copy(who = null) }
    val picking = picked.isNotEmpty(); BackHandler(picking) { picked = emptySet() }
    DisposableEffect(picking) { nav.quiet = picking; onDispose { nav.quiet = false } }

    fun remove(ids: List<String>) { if (s.offline) { Haptics.error(); s.say("You’re offline. Nothing was deleted", true); return }
        LogView.gone += ids; picked = picked - ids.toSet()
        s.hold("Removed ${if (ids.size == 1) "activity entry" else "${ids.size} activity entries"}", { LogView.gone -= ids.toSet() }) {
            // One that was corrected meanwhile is as gone as it should be.
            try { ids.forEach { id -> try { s.api.reverseTxn(org, id) } catch (e: ApiError) { if (e.reason != "already_reversed") throw e } } } catch (e: ApiError) { s.refreshSoon(); throw e }
        } }
    fun pick(e: Entry) { if (e.fixed != null) { Haptics.error(); s.say(e.fixed) } else { if (picking) Haptics.tick() else Haptics.menu(); picked = if (e.id in picked) picked - e.id else picked + e.id } }

    val lines = remember(feed.value, older, s.items, s.data.me.id, s.manages(org), LogView.gone) { feed.value?.let { Ledger.all(it.items + older?.items.orEmpty(), s.items.orEmpty(), s.data.me.id, s.manages(org), cursor != null).filter { e -> e.id !in LogView.gone } } }
    Page("Activity", root = true, refresh = { s.refresh(); older = null; feed.refresh() }, actions = { CountButton(R.drawable.ic_tune, if (f.count == 0) "Filter" else "Filter, ${f.count} on", f.count) { nav.sheet = SheetFor.ActivityFilter } },
        bar = if (picking) ({ TopAppBar({ Text("${picked.size} selected", Modifier.semantics { heading(); liveRegion = LiveRegionMode.Polite }) }, navigationIcon = { RoundButton(R.drawable.ic_close, "Stop selecting") { picked = emptySet() } },
            actions = { RoundButton(R.drawable.ic_trash, "Delete selected") { Haptics.delete(); remove(picked.toList()) } }, colors = TopAppBarDefaults.topAppBarColors(containerColor = P.card, titleContentColor = P.ink)) }) else null) {
        item("find") { Search(find, { find = it }, "Search item or person") }
        fromSpliteco(feed, 7) {
            val all = lines.orEmpty(); val shown = Ledger.show(all, find, f, name = s::name); val narrowed = find.isNotBlank() || f.count > 0
            item("count") { Small("${s.kitchenName} · ${shown.size} ${if (shown.size == 1) "entry" else "entries"}", Modifier.padding(start = 28.dp, end = 16.dp, top = 6.dp), lines = 2) }
            if (shown.isEmpty() && cursor == null) item("none") {
                if (all.isEmpty() && !narrowed) EmptyNote("Nothing yet", if (s.personal) "What you add shows up here. Personal keeps no log of what you use." else "What people add, use and cook shows up here.", "Add items", R.drawable.ic_history) { nav.add() }
                else EmptyNote("No matching activity", "Try adjusting your filters or search.", "Clear filters", R.drawable.ic_history) { find = ""; LogView.filter = LogFilter() }
            }
            shown.groupBy { Ledger.day(it.at) }.forEach { (day, l) ->
                item("d$day") { Section(day.label) }
                cells(l, { it.id }) { i, e -> CellFrame(i, l.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { SwipeToDelete({ remove(listOf(e.id)) }, enabled = e.fixed == null && !picking) {
                    LogRow(e, e.id in picked, Modifier.combinedClickable(onClickLabel = if (picking) "Select" else "Open", onLongClickLabel = "Select", onLongClick = { pick(e) }) { if (picking) pick(e) else if (!nav.openEntry(e, org)) pick(e) }.semantics { if (picking) selected = e.id in picked })
                } } }
            }
            if (cursor != null) item("more") { var failed by remember(cursor) { mutableStateOf(false) }; var tries by remember(cursor) { mutableIntStateOf(0) }
                LaunchedEffect(cursor, tries) { failed = false; try { val next = s.api.activity(org, cursor, 100); older = Txns(older?.items.orEmpty() + next.items, next.nextCursor) } catch (e: ApiError) { failed = true } }
                Box(Modifier.fillMaxWidth().padding(16.dp), Alignment.Center) { if (failed) LinkButton("Couldn’t load older entries. Try again") { tries++ } else CircularProgressIndicator(Modifier.size(26.dp).semantics { contentDescription = "Loading older entries" }, P.muted, 2.5.dp) }
            }
            if (s.personal && shown.isNotEmpty()) item("note") { Small("Personal keeps no log of what you use, only what you added.", Modifier.padding(28.dp, 12.dp), lines = 3) }
        }
    }
}

/** To the dish or the item a line is about; false when it is about neither. */
internal fun Nav.openEntry(e: Entry, org: String): Boolean { go(when { e.dish != null -> Place.Dish(e.dish); e.item != null -> Place.Item(e.item, org); else -> return false }); return true }

/** Who did what, how much, when, and what it is to you. */
@Composable internal fun LogRow(e: Entry, picked: Boolean = false, modifier: Modifier = Modifier) { val s = LocalStore.current; val me = s.data.me.id; val who = e.who.first(); val big = bigText()
    val bg = if (picked) P.raised else Color.Transparent
    CellRow(modifier.background(bg)) {
        if (picked) Box(Modifier.size(42.dp).background(P.action, CircleShape), Alignment.Center) { Glyph(R.drawable.ic_check, tint = P.onAction) } else Avatar(who, s.name(who))
        val end = @Composable { if (e.mine != 0L && e.did != Did.Add) Owing(e.mine, e.mine.money(e.currency), "you get", "you owe") else if (e.minor > 0) Small(e.minor.money(e.currency)) }
        Column(Modifier.weight(1f)) {
            Body("${Ledger.people(e.who.map { if (it == me) "You" else s.first(it) })} ${e.did.word} ${e.what}", lines = 2)
            Small(listOf(e.amount, (if (Ledger.day(e.at) == LogFilter.When.Earlier) Day.label(Day.date(e.at)) + ", " else "") + Day.time(e.at)).filter { it.isNotEmpty() }.joinToString(" · "), lines = 2)
            if (big) end()
        }
        if (!big) end()
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable fun ActivityFilterSheet(gone: () -> Unit) { val s = LocalStore.current; val f = LogView.filter; fun set(n: LogFilter) { if (n != f) { Haptics.tick(); LogView.filter = n } }
    Sheet(gone, "Filter activity", footer = { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { MainButton("Reset", Modifier.weight(1f), f.count > 0, quiet = true) { set(LogFilter()) }; MainButton("Done", Modifier.weight(1f)) { close() } } }) {
        @Composable fun <T> choices(title: String, all: List<Pair<T, String>>, on: T, pick: (T) -> Unit) { Heading(title); FlowRow(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) { all.forEach { (v, label) -> Chip(label, v == on, chosen = v == on) { pick(v) } } } }
        choices("Type", LogFilter.Type.entries.map { it to it.label }, f.type) { set(f.copy(type = it)) }
        if (!s.personal) choices("Person", listOf<Pair<String?, String>>(null to "Everyone") + s.members.map { it.subjectId to s.first(it.subjectId) }, f.who) { set(f.copy(who = it)) }
        choices("Date", LogFilter.When.entries.map { it to it.label }, f.day) { set(f.copy(day = it)) }
    }
}
