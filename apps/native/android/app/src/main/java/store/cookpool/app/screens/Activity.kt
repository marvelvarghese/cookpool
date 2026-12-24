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
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The Activity tab. Swipe a row left to delete it; the request waits until the snackbar leaves.

@Composable fun ActivityTab() { val s = LocalStore.current; val nav = LocalNav.current; val org = s.kitchen
    var find by rememberSaveable { mutableStateOf("") }; var gone by remember(org) { mutableStateOf(setOf<String>()) }
    val feed = rememberLoad(org) { if (org == PERSONAL_KITCHEN) emptyList() else s.api.activity(org).items.filter { it.reverses == null && !it.reversed } }
    fun remove(t: Txn) { gone = gone + t.id; s.hold("Removed activity entry", { gone = gone - t.id }) { s.api.reverseTxn(org, t.id) } }
    Page("Activity", root = true, refresh = { s.refresh(); feed.refresh() }, actions = { CountButton(R.drawable.ic_tune, "Filter") { nav.sheet = SheetFor.ActivityFilter } }) {
        item("find") { Search(find, { find = it }, "Search item or person") }
        loaded(feed) { all ->
            val q = find.trim().lowercase(); val shown = all.filter { it.id !in gone && (q.isEmpty() || q in "${it.title} ${s.name(it.createdBy)}".lowercase()) }
            if (shown.isEmpty()) item("none") { if (all.isEmpty()) EmptyNote("Nothing yet", "What people add, use and cook shows up here.", "Add items", R.drawable.ic_history) { nav.add() } else EmptyNote("No matching activity", "Try another word.", "Clear", R.drawable.ic_history) { find = "" } }
            shown.groupBy { Day.date(it.occurredAt) }.forEach { (day, l) ->
                item("d$day") { Section(Day.label(day)) }
                cells(l, { it.id }) { i, t -> CellFrame(i, l.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { SwipeToDelete({ remove(t) }) { CellRow {
                    Avatar(t.createdBy, s.name(t.createdBy)); Two(t.title, "${s.first(t.createdBy)} · ${Day.time(t.occurredAt)}"); Small(t.totalMinor.money(t.currency), color = P.ink, weight = FontWeight.SemiBold)
                } } } }
            }
        }
    }
}
@Composable fun ActivityFilterSheet(gone: () -> Unit) = Sheet(gone, "Filter") { ToBuild(R.drawable.ic_tune) }
