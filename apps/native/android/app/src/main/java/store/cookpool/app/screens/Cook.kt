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

// The Cook tab. Tapping a card or row grows it into the recipe: see RecipeCard and RecipeRow for the shared keys.

/** What a card or row needs. [missing] is null until it is known. */
data class RecipeBrief(val id: String, val name: String, val about: String, val more: String, val photo: String?, val missing: Int?)

private enum class Sort(val label: String) { All("All recipes"), Ready("Ready now"), Fast("Under 20 min") }

/** The built-in recipes, matched by name against the kitchen on screen, as the website does it. */
@Composable private fun builtIn(s: Store): List<Pair<Catalogue.Spec, RecipeBrief>> = remember(s.items) {
    val have = s.items.orEmpty().filter { it.canUse && it.qtyLeftMilli > 0 }.map { it.name.trim().lowercase() }
    Catalogue.all.map { r ->
        val missing = r.ingredients.count { l -> !l.toTaste && l.name.lowercase().split(Regex("[/,&()]+")).map(String::trim).filter { it.length >= 3 }.none { t -> have.any { t in it || it in t } } }
        r to RecipeBrief(r.id, r.name, "${r.region} · ${r.minutes} min", "${r.kcal} kcal · ${r.proteinG} g protein", r.photoUrl, missing)
    }.sortedBy { it.second.missing }
}

@Composable fun CookTab() {
    val s = LocalStore.current; val nav = LocalNav.current
    var find by rememberSaveable { mutableStateOf("") }; var sort by rememberSaveable { mutableStateOf(Sort.All) }
    val all = builtIn(s); val q = find.trim().lowercase(); val plain = q.isEmpty() && sort == Sort.All
    val shown = all.filter { (r, b) -> (q.isEmpty() || q in r.name.lowercase() || q in r.region.lowercase()) && when (sort) { Sort.All -> true; Sort.Ready -> b.missing == 0; Sort.Fast -> r.minutes < 20 } }.map { it.second }
    val cards = if (plain) shown.take(4) else emptyList(); val rows = if (plain) shown.drop(4) else shown
    Page("CookPool", root = true, refresh = { s.refresh() }, head = { Row(Modifier.semantics(true) { heading() }, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) { Logo(34.dp); Text("CookPool", fontWeight = FontWeight.Medium) } }, actions = {
        CountButton(R.drawable.ic_skillet, "Cooked dishes") { nav.sheet = SheetFor.CookedDishes }
        CountButton(R.drawable.ic_bell, if (s.data.waiting > 0) "Notifications, ${s.data.waiting} waiting" else "Notifications", dot = s.data.waiting > 0) { nav.go(Place.Notifications) }
    }) {
        item("line") { Text("Learn new dishes with us", Modifier.padding(16.dp, 8.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge) }
        item("find") { Search(find, { find = it }, "Search recipes") }
        item("sort") { ChipRow { Sort.entries.forEach { Chip(it.label, sort == it, chosen = sort == it) { if (sort != it) { Haptics.tick(); sort = it } } } } }
        gate(s, s.items != null, if (s.items.isNullOrEmpty()) ({ EmptyNote("Stock your kitchen first", "CookPool ranks recipes by what you already have.", "Add items") { nav.add() } }) else null, photos = true) {
            if (cards.isNotEmpty()) item("cards") { LazyRow(Modifier.padding(top = 6.dp), contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) { items(cards, { it.id }) { b -> RecipeCard(b) } } }
            item("head") { Section(if (plain) "All recipes" else "${shown.size} ${if (shown.size == 1) "recipe" else "recipes"}", if (plain) "Explore" else null) { nav.go(Place.Explore) } }
            if (shown.isEmpty()) item("none") { EmptyNote("No recipes match", "Try another word, or clear the filter.", "Clear", R.drawable.ic_search) { find = ""; sort = Sort.All } }
            cells(rows, { it.id }) { i, b -> RecipeRow(b, i, rows.size, "cook", Modifier.animateItem()) }
        }
    }
}

/** A photo card. The card shares its bounds, its photo and its title with the recipe page. */
@Composable fun RecipeCard(b: RecipeBrief, where: String = "card") { val nav = LocalNav.current; val key = "recipe/${b.id}/$where"
    Box(Modifier.width(268.dp).height(262.dp).morph(key, 28.dp).clip(RoundedCornerShape(28.dp)).background(P.card).clickable(role = Role.Button) { nav.go(Place.Recipe(b.id, key)) }.semantics(true) { }) {
        Column {
            Photo(b.photo, Modifier.travel("$key/photo", RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).fillMaxWidth().height(190.dp))
            Column(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) { Box(Modifier.travelText("$key/title")) { Body(b.name, weight = FontWeight.SemiBold) }; Small(b.about) }
        }
        if (b.missing != null) Tag(if (b.missing == 0) "Cook now" else "${b.missing} missing", b.missing == 0, Modifier.padding(12.dp))
    }
}
/** A recipe in a list; the row grows into the page. [where] tells two rows of one recipe apart. */
@Composable fun RecipeRow(b: RecipeBrief, i: Int, n: Int, where: String, modifier: Modifier = Modifier) { val nav = LocalNav.current; val key = "recipe/${b.id}/$where"
    CellFrame(i, n, modifier) { CellRow(Modifier.morph(key, 8.dp).background(LocalCell.current ?: P.card).clickable(role = Role.Button) { nav.go(Place.Recipe(b.id, key)) }) {
        Photo(b.photo, Modifier.travel("$key/photo", RoundedCornerShape(16.dp)).size(60.dp).clip(RoundedCornerShape(16.dp)))
        Column(Modifier.weight(1f)) { Box(Modifier.travelText("$key/title")) { Body(b.name) }; Small(b.about); Small(b.more) }
        if (b.missing != null) Tag(if (b.missing == 0) "Cook now" else "${b.missing} missing", b.missing == 0)
    } }
}
