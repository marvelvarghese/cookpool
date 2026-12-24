package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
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

// The recipe page. [Place.Recipe.from] is the key of the card or row it grew out of.

@Composable fun RecipePage(p: Place.Recipe) {
    val nav = LocalNav.current; val spec = remember(p.id) { Catalogue.find(p.id) }
    PhotoPage(spec?.name ?: "Recipe", { Photo(spec?.photoUrl, it) }, p.from, actions = { PhotoButton(R.drawable.ic_share, "Who can see it") { nav.sheet = SheetFor.RecipeVisibility(p.id) } }, footer = {
        MainButton("Start step by step") { nav.go(Place.Steps) }
    }) {
        if (spec == null) { item { ToBuild(R.drawable.ic_book) }; return@PhotoPage }
        item("title") { Column(Modifier.padding(16.dp, 16.dp, 16.dp, 4.dp), Arrangement.spacedBy(6.dp)) {
            Text(spec.name, Modifier.travelText("${p.from}/title").semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge)
            Small(spec.subtitle, lines = 3); Small("by CookPool · ${spec.region}")
        } }
        item("facts") { Facts(Triple("${spec.minutes} min", "in all", null), Triple("${spec.kcal} kcal", "${spec.proteinG} g protein", null), Triple("${spec.serves}", "serves", null)) }
        item("ing") { Section("Ingredients (${spec.ingredients.size})") }
        cells(spec.ingredients, { "i" + it.name }) { i, l -> Cell(i, spec.ingredients.size) { Two(l.name, null, lines = 2); Small(if (l.toTaste) "to taste" else "${l.quantity?.let { Qty.plain((it * 1000).toLong()) } ?: ""} ${l.unit.orEmpty()}") } }
        item("steps") { Section("Steps", "See the plan") { nav.go(Place.Plan(p.id)) } }
        cells(spec.steps, { "s" + it.text }) { i, st -> Cell(i, spec.steps.size) {
            Box(Modifier.size(32.dp).background(P.raised, CircleShape), Alignment.Center) { Small("${i + 1}", color = P.ink) }
            Column(Modifier.weight(1f)) { Body(st.text, lines = 12); st.minutes?.let { Small("$it min") } }
        } }
    }
}
/** Three figures side by side: the figure, what it is, and its colour. */
@Composable fun Facts(vararg all: Triple<String, String, Color?>) = Row(Modifier.padding(16.dp, 10.dp).fillMaxWidth().height(IntrinsicSize.Max), Arrangement.spacedBy(3.dp)) { all.forEachIndexed { i, (a, b, c) ->
    val l = if (i == 0) 20.dp else 5.dp; val r = if (i == all.lastIndex) 20.dp else 5.dp
    Column(Modifier.weight(1f).fillMaxHeight().background(P.card, RoundedCornerShape(l, r, r, l)).padding(horizontal = 10.dp, vertical = 12.dp).semantics(true) { }, horizontalAlignment = Alignment.CenterHorizontally) { Body(a, color = c ?: P.ink, weight = FontWeight.SemiBold, align = TextAlign.Center); Small(b, align = TextAlign.Center, lines = 2) }
} }

@Composable fun RecipeVisibilitySheet(f: SheetFor.RecipeVisibility, gone: () -> Unit) = Sheet(gone, "Who can see it") { ToBuild(R.drawable.ic_share) }
/** A recipe someone sent a link to, before it is yours. */
@Composable fun RecipeLinkPage(p: Place.RecipeLink) = Page("Recipe") { item { ToBuild(R.drawable.ic_link) } }
