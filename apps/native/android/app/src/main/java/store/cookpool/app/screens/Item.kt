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

// An item's page, the Use sheet, the level check, and its small sheets.

@Composable fun ItemPage(p: Place.Item) { val s = LocalStore.current; val nav = LocalNav.current; val x = s.item(p.id); val key = p.from.ifEmpty { null }
    Box(Modifier.fillMaxSize().morph(key, 28.dp, page = true)) { Page(x?.name ?: "Item") {
        if (x == null) { item { EmptyNote("This item isn’t here", "It was finished, moved or removed.", icon = R.drawable.ic_kitchen) }; return@Page }
        item("head") { Row(Modifier.padding(16.dp, 8.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) { FoodDisc(x.name, FoodGroup.of(x.kitchenCategory ?: x.category), 64.dp, Modifier.travel("$key/icon"))
            Column { Text(x.name, Modifier.travelText("$key/title").semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineSmall); Small("${if (p.kitchen == PERSONAL_KITCHEN || x.paidBy == s.data.me.id) "Yours" else s.first(x.paidBy) + "’s"} · ${x.pantry.name}") } } }
        item("level") { Column(Modifier.padding(12.dp, 6.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(P.card).clickable(onClickLabel = "Fix how much is left") { nav.go(Place.LevelCheck(p.id, p.kitchen)) }.padding(16.dp), Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) { Rolling(Qty.text(x.qtyLeftMilli, x.base), x.qtyLeftMilli, MaterialTheme.typography.headlineMedium, P.ink); Small("of ${Qty.text(x.qtyBoughtMilli, x.base)}", Modifier.padding(bottom = 4.dp)) }
            LevelBar(x.qtyLeftMilli.toFloat() / x.qtyBoughtMilli.coerceAtLeast(1), (x.daysToUseBy ?: 9) <= 1, height = 14.dp)
            Small((Day.due(x.daysToUseBy)?.let { if (it == "Expired") it else "Use ${it.lowercase()}" } ?: "Keeps") + " · bought for ${x.priceMinor.money(x.currency)}", lines = 2)
        } }
        item("use") { if (x.canUse && x.qtyLeftMilli > 0) MainButton("Use some", Modifier.padding(16.dp, 10.dp)) { nav.sheet = SheetFor.UseItem(p.id, p.kitchen) } }
        item("more") { ToBuild(R.drawable.ic_kitchen) }
    } }
}

@Composable fun UseSheet(f: SheetFor.UseItem, gone: () -> Unit) { val s = LocalStore.current; val x = s.item(f.id)
    if (x == null) { LaunchedEffect(Unit) { gone() }; return }
    val step = Measure.step(x.qtyBoughtMilli, x.pieces); var a by remember { mutableLongStateOf((x.qtyLeftMilli / 4 / step * step).coerceIn(minOf(step, x.qtyLeftMilli), x.qtyLeftMilli)) }
    Sheet(gone, "Use ${x.name}", footer = { MainButton("Use ${Qty.text(a, x.base)}") { if (s.offline) { Haptics.error(); s.say("You’re offline. Nothing was logged.", true) } else { Haptics.used(); close { s.use(x, a) } } } }) {
        Cell { Two("How much", "${Qty.text(x.qtyLeftMilli, x.base)} left"); Stepper(Qty.text(a, x.base), a, { a = (a - step).coerceAtLeast(minOf(step, x.qtyLeftMilli)) }, { a = (a + step).coerceAtMost(x.qtyLeftMilli) }, what = x.name, canLess = a > step, canMore = a < x.qtyLeftMilli) }
    }
}

@Composable fun LevelCheckPage(p: Place.LevelCheck) = Page("How much is really left?") { item { ToBuild(R.drawable.ic_ruler) } }
@Composable fun WhoCanUseSheet(f: SheetFor.WhoCanUse, gone: () -> Unit) = Sheet(gone, "Who can use it") { ToBuild(R.drawable.ic_shield) }
@Composable fun MeasuresSheet(f: SheetFor.Measures, gone: () -> Unit) = Sheet(gone, "Measures") { ToBuild(R.drawable.ic_scale) }
@Composable fun ItemNoteSheet(f: SheetFor.ItemNote, gone: () -> Unit) = Sheet(gone, "Note") { ToBuild(R.drawable.ic_note) }
@Composable fun MoveItemSheet(f: SheetFor.MoveItem, gone: () -> Unit) = Sheet(gone, "Move to a group") { ToBuild(R.drawable.ic_swap) }
