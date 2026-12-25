package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.*
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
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
            Text((if (s.personal) "Private · " else "${count(s.members.size, "member")} · ") + count(s.items.orEmpty().count { it.qtyLeftMilli > 0 }, "item"), color = P.muted, style = MaterialTheme.typography.bodySmall, maxLines = 1)
        }
    }
}

internal fun count(n: Int, word: String) = "$n $word${if (n == 1) "" else "s"}"

@Composable fun KitchenTab() {
    val s = LocalStore.current; val nav = LocalNav.current; var find by rememberSaveable { mutableStateOf("") }; var zone by rememberSaveable(s.kitchen) { mutableStateOf<Shelf.Zone?>(null) }; var chip by rememberSaveable(s.kitchen) { mutableStateOf<String?>(null) }
    val all = s.items.orEmpty().filter { it.qtyLeftMilli > 0 }; val low = all.count(Shelf::low); val toBuy = rememberLists().value?.firstOrNull { it.owner.key == s.kitchen }?.lines?.size ?: 0
    val shown = remember(all, find, zone, chip, s.data.members) { Shelf.show(all, find, zone, chip, s::name) }; val narrowed = find.isNotBlank() || zone != null || chip != null
    Page("Kitchen", root = true, head = { KitchenSwitch() }, refresh = { s.refresh() }, actions = {
        CountButton(R.drawable.ic_bag, "Shopping list, ${count(toBuy, "item")}", toBuy) { nav.go(Place.Shopping) }
        RoundButton(R.drawable.ic_groups, "This kitchen’s page") { nav.go(Place.Kitchen(s.kitchen)) }
    }) {
        item("find") { Search(find, { find = it }, "Search items, tags or buyer") }
        gate(s, s.items != null, if (all.isEmpty()) ({ EmptyNote("No items here yet", if (s.personal) "Add what you bought. Only you see this kitchen." else "Add what you bought to stock this shared kitchen.", "Add items", R.drawable.ic_kitchen) { nav.add() } }) else null) {
            item("zones") { Row(Modifier.padding(horizontal = 12.dp, vertical = 6.dp).height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { Shelf.Zone.entries.forEach { z -> ZoneTile(z, all.count { Shelf.inside(z, it) }, zone == z, Modifier.weight(1f)) { Haptics.tick(); zone = if (zone == z) null else z } } } }
            item("chips") { ChipRow(Modifier.semantics { isTraversalGroup = true }) {
                fun pick(c: String?) { Haptics.tick(); chip = c }
                Chip("All", chip == null, chosen = chip == null) { pick(null) }; Chip("Low ($low)", chip == Shelf.LOW, chosen = chip == Shelf.LOW) { pick(Shelf.LOW) }
                Shelf.categories.forEach { c -> Chip(c, chip == c, chosen = chip == c) { pick(c) } }
            } }
            cells(shown, { it.id }) { i, x -> ItemRow(x, i, shown.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) }
            if (shown.isEmpty()) item("none") { if (narrowed) EmptyNote("Nothing here", if (find.isNotBlank()) "No item, tag or buyer matches “${find.trim()}”" + if (zone != null || chip != null) " on this shelf." else "." else "No items on this shelf right now.", "Show everything", R.drawable.ic_search) { find = ""; zone = null; chip = null } }
            else item("hint") { Row(Modifier.fillMaxWidth().padding(16.dp), Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { Glyph(R.drawable.ic_right, size = 18.dp, tint = P.muted); Small("Swipe an item right to use some", lines = 2) } }
        }
    }
}

/** A shelf of the kitchen: how much is on it, and only it when pressed. */
@Composable private fun ZoneTile(z: Shelf.Zone, n: Int, on: Boolean, modifier: Modifier, press: () -> Unit) {
    val corner by animateDpAsState(if (on) 34.dp else 22.dp, Motion.snap(), label = "corner"); val bg by animateColorAsState(if (on) P.action else P.card, Motion.fade(), label = "bg"); val fg = if (on) P.onAction else P.ink; val shape = RoundedCornerShape(corner.coerceAtLeast(0.dp))
    Column(modifier.fillMaxHeight().heightIn(min = 92.dp).clip(shape).background(bg).selectable(on, role = Role.Button, onClick = press).padding(14.dp, 12.dp).clearAndSetSemantics { contentDescription = "${z.label}, ${count(n, "item")}"; selected = on; role = Role.Button; onClick { press(); true } }, Arrangement.SpaceBetween) {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Glyph(when (z) { Shelf.Zone.First -> R.drawable.ic_timer; Shelf.Zone.Fridge -> R.drawable.ic_fridge; Shelf.Zone.Dry -> R.drawable.ic_jar }, tint = fg); Text("$n", color = fg, style = MaterialTheme.typography.titleLarge.merge(Digits), fontWeight = FontWeight.SemiBold) }
        Text(z.label, Modifier.padding(top = 8.dp), fg, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/** An item: swipe right to use some, tap for its page, hold for its menu. */
@Composable fun ItemRow(it: KitchenItem, i: Int, n: Int, modifier: Modifier = Modifier) {
    val s = LocalStore.current; val nav = LocalNav.current; val x = it; val key = "item/${x.id}/kitchen"; val at = x.kitchen
    var menu by remember { mutableStateOf(false) }; var waste by remember { mutableStateOf(false) }; val mine = at == PERSONAL_KITCHEN || x.paidBy == s.data.me.id; val owner = s.first(x.paidBy); val ask = x.mustAsk; val due = Day.due(x.daysToUseBy)
    fun use() { nav.sheet = SheetFor.UseItem(x.id, at) }; fun open() = nav.go(Place.Item(x.id, at, key))
    CellFrame(i, n, modifier) {
        SwipeToUse(x.qtyLeftMilli, x.qtyBoughtMilli, x.pieces, { Qty.text(it, x.base) }, { a -> if (mine) "yours" else x.cost(a).money(x.currency) }, { a -> if (ask) s.ask(x, a) else s.use(x, a) }, enabled = x.canUse, askFirst = if (ask) "Ask ${s.first(x.answerer ?: x.paidBy)} first" else null, action = if (ask) "Ask to use it" else "Use some",
            blocked = { if (s.offline) "You’re offline. Nothing was logged" else null }, openUse = ::use) { left ->
            CellRow(Modifier.morph(key, 8.dp).combinedClickable(onLongClickLabel = "More", onLongClick = { menu = true }, onClickLabel = "Open") { open() }) {
                FoodDisc(x.name, FoodGroup.of(x.kitchenCategory), 42.dp, Modifier.travel("$key/icon"))
                Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                    FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) { Box(Modifier.travelText("$key/title")) { Body(x.name) }; x.tag?.let { Tag(it) }; if (x.askFirst) Tag("Ask first") }
                    val hot = P.owe; Text(buildAnnotatedString { append(Qty.text(left, x.base)); if (at != PERSONAL_KITCHEN) append(" · ${if (mine) "yours" else owner}"); due?.let { append(" · "); withStyle(SpanStyle(if (Shelf.soon(x)) hot else Color.Unspecified)) { append(it.lowercase()) } } }, color = P.muted, style = MaterialTheme.typography.bodyMedium.merge(Digits), maxLines = 2, overflow = TextOverflow.Ellipsis)
                    LevelBar(left.toFloat() / x.qtyBoughtMilli.coerceAtLeast(1), Shelf.low(x), Modifier.widthIn(max = 190.dp))
                }
                if (x.canUse) FilledTonalButton(::use, Modifier.heightIn(min = 48.dp).semantics { contentDescription = if (ask) "Ask to use ${x.name}" else "Use some ${x.name}" }, colors = ButtonDefaults.filledTonalButtonColors(P.raised, P.ink), contentPadding = PaddingValues(horizontal = 16.dp)) { Text(if (ask) "Ask" else "Use") }
            }
        }
        LaunchedEffect(menu) { if (menu) Haptics.menu() }
        Menu(menu, { menu = false }, DpOffset(64.dp, (-8).dp)) {
            fun pick(run: () -> Unit) { menu = false; run() }
            if (x.canUse) { MenuRow(if (ask) "Ask to use it" else "Use some…", R.drawable.ic_cook) { pick(::use) }
                if (!ask) { MenuRow("Cook with it", R.drawable.ic_skillet) { pick { nav.go(Place.Making(item = x.id)) } }; MenuRow("Finished", R.drawable.ic_check) { pick { finish(s, x) } }; MenuRow("Wasted", R.drawable.ic_trash) { pick { waste = true } } } }
            MenuRow("Open", R.drawable.ic_right) { pick(::open) }
        }
    }
    if (waste) WasteAsk(x) { waste = false }
}
