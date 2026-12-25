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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.*
import kotlinx.coroutines.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The Cook tab. Tapping a card or row grows it into the recipe: see RecipeCard and RecipeRow for the shared keys.

/** What a card or row needs. [missing] is null until it is known. */
data class RecipeBrief(val id: String, val name: String, val about: String, val more: String, val photo: String?, val missing: Int?)

private enum class Sort(val label: String) { All("All recipes"), Ready("Ready now"), Fast("Under 20 min") }

/** What is in the kitchen on screen, as a word: when it changes, the server is asked again what a recipe finds there. */
@Composable fun stockWord(): String { val s = LocalStore.current; val i = s.items; return remember(i, s.kitchen) { s.kitchen + i.orEmpty().filter { it.qtyLeftMilli > 0 }.map { it.id }.sorted().hashCode() } }
/** A recipe in a list: where it is from, and what it takes. [missing] is null while nobody knows. */
fun brief(r: Recipe, missing: Int?): RecipeBrief { val spec = Catalogue.find(r.id); val by = if (spec != null) spec.region else if (!r.mine) "by ${r.ownerName?.substringBefore(' ') ?: "someone"}" else if (r.source?.ownerName != null) "yours, from ${r.source.ownerName.substringBefore(' ')}" else "yours"
    return RecipeBrief(r.id, r.name, listOfNotNull(by, r.minutes?.let { "$it min" }).joinToString(" · "), if (spec != null) "${spec.kcal} kcal · ${spec.proteinG} g protein" else "serves ${Scale.halves(r.servesHalf)}", Catalogue.photo(r.id, r.name), missing) }

@Composable fun CookTab() {
    val s = LocalStore.current; val nav = LocalNav.current; val stock = stockWord()
    var find by rememberSaveable { mutableStateOf("") }; var sort by rememberSaveable { mutableStateOf(Sort.All) }
    // Yours, your kitchens' and the built-in ones; both lists stay on the phone.
    rememberLoad("mine") { Bench.readMine(s.api) }; rememberLoad("groups") { Bench.readGroups(s.api) }
    val dishes = rememberLoad(s.kitchen) { s.api.myDishes(limit = 50).dishes }
    val mine = Bench.mine.orEmpty(); val theirs = (mine + Bench.groups.orEmpty()).distinctBy { it.id }
    // A few at a time: the server answers sixty questions a minute.
    LaunchedEffect(stock, theirs.map { it.id }, s.offline) { if (s.items == null || s.offline) return@LaunchedEffect
        for (four in theirs.take(20).filter { Bench.links(it.id)?.stock != stock }.chunked(4)) if (four.map { r -> async { runCatching { Bench.readLinks(s.api, r.id, stock) }.isSuccess } }.awaitAll().none { it }) break }
    val built = remember(s.items) { Catalogue.all.map { val r = it.recipe(); r to Match.missing(Match.find(r, s.items.orEmpty())) } }
    val all = remember(built, mine, theirs, s.items, theirs.map { Bench.links(it.id) }) {
        // The lists come without ingredients, so a recipe's lines are the ones the server matched.
        (theirs.map { r -> r to Bench.links(r.id)?.let { l -> Match.missing(Match.find(r.copy(lines = Bench.recipe(r.id)?.lines?.ifEmpty { null } ?: l.lines.map { RecipeLine(it.position, qtyMilli = 1, toTaste = it.always) }), s.items.orEmpty(), l)) } } +
            built.filter { (r, _) -> mine.none { it.name.equals(r.name, true) } }).sortedBy { it.second ?: Int.MAX_VALUE }
    }
    val q = find.trim().lowercase(); val plain = q.isEmpty() && sort == Sort.All
    val shown = all.filter { (r, m) -> (q.isEmpty() || q in r.name.lowercase() || q in Catalogue.find(r.id)?.region.orEmpty().lowercase()) && when (sort) { Sort.All -> true; Sort.Ready -> m == 0; Sort.Fast -> (r.minutes ?: 99) < 20 } }.map { (r, m) -> brief(r, m) }
    val cards = if (plain) shown.take(4) else emptyList(); val rows = if (plain) shown.drop(4) else shown
    val toSplit = dishes.value.orEmpty().count { it.inKitchen(s) && it.orgId != null && it.state != "finalized" && !Sending.has(it.id) }
    Page("CookPool", root = true, refresh = { s.refresh() }, head = { Row(Modifier.semantics(true) { heading() }, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) { Logo(34.dp); Text("CookPool", fontWeight = FontWeight.Medium) } }, actions = {
        CountButton(R.drawable.ic_skillet, if (toSplit > 0) "Cooked dishes, $toSplit to split" else "Cooked dishes", toSplit) { nav.sheet = SheetFor.CookedDishes }
        CountButton(R.drawable.ic_bell, if (s.data.waiting > 0) "Notifications, ${s.data.waiting} waiting" else "Notifications", dot = s.data.waiting > 0) { nav.go(Place.Notifications) }
    }) {
        item("line") { Text("Learn new dishes with us", Modifier.padding(16.dp, 8.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge) }
        item("find") { Search(find, { find = it }, "Search recipes") }
        item("sort") { ChipRow { Sort.entries.forEach { Chip(it.label, sort == it, chosen = sort == it) { if (sort != it) { Haptics.tick(); sort = it } } } } }
        gate(s, s.items != null, if (s.items.isNullOrEmpty()) ({ EmptyNote("Stock your kitchen first", "CookPool ranks recipes by what you already have.", "Add items") { nav.add() } }) else null, photos = true) {
            if (cards.isNotEmpty()) item("cards") { key(cards.first().id) { LazyRow(Modifier.padding(top = 6.dp), contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) { items(cards, { it.id }) { b -> RecipeCard(b) } } } }
            item("head") { Section(if (plain) "All recipes" else "${shown.size} ${if (shown.size == 1) "recipe" else "recipes"}", if (plain) "Explore" else null) { nav.go(Place.Explore) } }
            if (shown.isEmpty()) item("none") { EmptyNote("No recipes match", "Try another word, or clear the filter.", "Clear", R.drawable.ic_search) { find = ""; sort = Sort.All } }
            cells(rows, { it.id }) { i, b -> RecipeRow(b, i, rows.size, "cook", Modifier.animateItem()) }
        }
    }
}
/** One of your own dishes, cooked for the kitchen on screen. */
fun Dish.inKitchen(s: Store) = cook == s.data.me.id && state != "canceled" && (orgId ?: PERSONAL_KITCHEN) == s.kitchen

/** A photo card. The card shares its bounds with the recipe page. */
@Composable fun RecipeCard(b: RecipeBrief, where: String = "card") { val nav = LocalNav.current; val key = "recipe/${b.id}/$where"
    Box(Modifier.width(268.dp).heightIn(min = 262.dp).morph(key, 28.dp).clip(RoundedCornerShape(28.dp)).background(P.card).clickable(role = Role.Button) { nav.go(Place.Recipe(b.id, key)) }.semantics(true) { }) {
        Column {
            // No shared keys inside: photo and title already lie where the page has them, shrunk, so they travel with the card.
            Photo(b.photo, Modifier.fillMaxWidth().height(190.dp))
            Column(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) { Body(b.name, weight = FontWeight.SemiBold); Small(b.about) }
        }
        if (b.missing != null) Tag(if (b.missing == 0) "Cook now" else "${b.missing} missing", b.missing == 0, Modifier.padding(12.dp))
    }
}
/** A recipe in a list; the row grows into the page. [where] tells two rows of one recipe apart. */
@Composable fun RecipeRow(b: RecipeBrief, i: Int, n: Int, where: String, modifier: Modifier = Modifier) { val nav = LocalNav.current; val key = "recipe/${b.id}/$where"
    // Beside large words there is no room for the tag.
    val large = LocalDensity.current.fontScale > 1.4f; val tag = @Composable { if (b.missing != null) Tag(if (b.missing == 0) "Cook now" else "${b.missing} missing", b.missing == 0) }
    CellFrame(i, n, modifier) { CellRow(Modifier.morph(key, 8.dp).background(LocalCell.current ?: P.card).clickable(role = Role.Button) { nav.go(Place.Recipe(b.id, key)) }) {
        Photo(b.photo, Modifier.travel("$key/photo", RoundedCornerShape(16.dp)).size(60.dp).clip(RoundedCornerShape(16.dp)))
        Column(Modifier.weight(1f)) { Box(Modifier.travelText("$key/title")) { Body(b.name) }; Small(b.about); Small(b.more); if (large) tag() }
        if (!large) tag()
    } }
}
