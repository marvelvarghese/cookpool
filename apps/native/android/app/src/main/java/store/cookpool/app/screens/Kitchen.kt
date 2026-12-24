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

// The Kitchen tab: the kitchen's name as a switch, and its items. Swipe one right to use some.

/** The name of the kitchen on screen; tap to change it, everywhere at once. */
@Composable fun KitchenSwitch() { val s = LocalStore.current; val nav = LocalNav.current
    Row(Modifier.clip(RoundedCornerShape(16.dp)).clickable { nav.sheet = SheetFor.PickKitchen }.heightIn(min = 48.dp).padding(end = 8.dp).clearAndSetSemantics { contentDescription = "Kitchen: ${s.kitchenName}. Change kitchen"; role = Role.Button; onClick { nav.sheet = SheetFor.PickKitchen; true } }, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        KitchenTile(s.kitchen.takeIf { !s.personal }, 40.dp)
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) { Text(s.kitchenName, Modifier.weight(1f, false), P.ink, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis); Glyph(R.drawable.ic_down, size = 20.dp, tint = P.ink) }
            Text((if (s.personal) "Private · " else "${s.members.size} members · ") + "${s.items.orEmpty().count { it.qtyLeftMilli > 0 }} items", color = P.muted, style = MaterialTheme.typography.bodySmall, maxLines = 1)
        }
    }
}

@Composable fun KitchenTab() {
    val s = LocalStore.current; val nav = LocalNav.current; var find by rememberSaveable { mutableStateOf("") }
    val q = find.trim().lowercase(); val all = s.items.orEmpty().filter { it.qtyLeftMilli > 0 }
    val shown = if (q.isEmpty()) all else all.filter { q in "${it.name} ${it.category} ${it.tag ?: ""} ${it.note ?: ""} ${s.name(it.paidBy)}".lowercase() }
    Page("Kitchen", root = true, head = { KitchenSwitch() }, refresh = { s.refresh() }, actions = {
        RoundButton(R.drawable.ic_bag, "Shopping list") { nav.go(Place.Shopping) }
        RoundButton(R.drawable.ic_groups, "This kitchen’s page") { nav.go(Place.Kitchen(s.kitchen)) }
    }) {
        item("find") { Search(find, { find = it }, "Search items, tags or buyer") }
        gate(s, s.items != null, if (all.isEmpty()) ({ EmptyNote("No items here yet", if (s.personal) "Add what you bought. Only you see this kitchen." else "Add what you bought to stock this shared kitchen.", "Add items", R.drawable.ic_kitchen) { nav.add() } }) else null) {
            cells(shown, { it.id }) { i, x -> ItemRow(x, i, shown.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) }
            if (shown.isEmpty()) item("none") { EmptyNote("Nothing called that", "Try another word.", "Clear", R.drawable.ic_search) { find = "" } }
            else item("hint") { Small("Swipe an item right to use some", Modifier.fillMaxWidth().padding(16.dp), align = TextAlign.Center) }
        }
    }
}

/** An item: swipe right to use some, tap for its page, hold for its menu. */
@Composable fun ItemRow(it: KitchenItem, i: Int, n: Int, modifier: Modifier = Modifier) {
    val s = LocalStore.current; val nav = LocalNav.current; val x = it; val key = "item/${x.id}/kitchen"; val group = FoodGroup.of(x.kitchenCategory ?: x.category); val at = x.kitchen
    var menu by remember { mutableStateOf(false) }; val mine = at == PERSONAL_KITCHEN || x.paidBy == s.data.me.id; val owner = s.first(x.paidBy); val ask = x.mustAsk == true
    fun use() { nav.sheet = SheetFor.UseItem(x.id, at) }
    CellFrame(i, n, modifier) {
        SwipeToUse(x.qtyLeftMilli, x.qtyBoughtMilli, x.pieces, { Qty.text(it, x.base) }, { a -> if (mine) "yours" else x.worth(a).money(x.currency) }, { a -> if (ask) s.ask(x, a) else s.use(x, a) }, enabled = x.canUse, askFirst = if (ask) "Ask $owner first" else null,
            blocked = { if (s.offline) "You’re offline. Nothing was logged." else null }, openUse = ::use) { left ->
            CellRow(Modifier.morph(key, 8.dp).combinedClickable(onLongClickLabel = "More", onLongClick = { menu = true }, onClickLabel = "Open") { nav.go(Place.Item(x.id, at, key)) }) {
                FoodDisc(x.name, group, 42.dp, Modifier.travel("$key/icon"))
                Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                    FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.CenterVertically) { Box(Modifier.travelText("$key/title")) { Body(x.name) }; Day.due(x.daysToUseBy)?.let { Small(it, color = if ((x.daysToUseBy ?: 9) <= 1) P.owe else P.muted) } }
                    Small("${Qty.text(x.qtyLeftMilli, x.base)} left" + (if (at == PERSONAL_KITCHEN) "" else " · ${if (mine) "yours" else owner}") + (if (ask) " · ask first" else ""), lines = 2)
                    LevelBar(left.toFloat() / x.qtyBoughtMilli.coerceAtLeast(1), (x.daysToUseBy ?: 9) <= 1, Modifier.widthIn(max = 190.dp))
                }
                if (x.canUse) FilledTonalButton(::use, Modifier.heightIn(min = 48.dp).semantics { contentDescription = "Use some ${x.name}" }, colors = ButtonDefaults.filledTonalButtonColors(P.raised, P.ink), contentPadding = PaddingValues(horizontal = 16.dp)) { Text(if (ask) "Ask" else "Use") }
            }
        }
        LaunchedEffect(menu) { if (menu) Haptics.menu() }
        Menu(menu, { menu = false }, DpOffset(64.dp, (-8).dp)) {
            if (x.canUse) MenuRow("Use some", R.drawable.ic_minus) { menu = false; use() }
            MenuRow("Open", R.drawable.ic_right) { menu = false; nav.go(Place.Item(x.id, at, key)) }
            MenuRow("Fix how much is left", R.drawable.ic_ruler) { menu = false; nav.go(Place.LevelCheck(x.id, at)) }
        }
    }
}
