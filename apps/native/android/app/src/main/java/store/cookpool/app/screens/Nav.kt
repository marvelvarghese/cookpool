package store.cookpool.app.screens

import android.net.Uri
import androidx.compose.runtime.*
import androidx.navigation.*
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import kotlinx.serialization.Serializable
import store.cookpool.app.R
import store.cookpool.app.core.*

enum class Tab(val label: String, val icon: Int, val fill: Int) {
    Cook("Cook", R.drawable.ic_cook, R.drawable.ic_cook_fill), Kitchen("Kitchen", R.drawable.ic_kitchen, R.drawable.ic_kitchen_fill), Activity("Activity", R.drawable.ic_history, R.drawable.ic_history_fill),
    Money("SplitEco", R.drawable.ic_split, R.drawable.ic_split_fill), Account("Account", R.drawable.ic_account, R.drawable.ic_account_fill),
}

/**
 * Every place in the app, with what it needs to open. Each one can open in any
 * tab, on top of what is there. [over] covers everything, bar included; the
 * rest slide in beside the bar.
 *
 * `from` is the morph key of the card or row it opened from (Shared.kt), so it
 * can fold back into it; "" slides in instead. Kitchens are "org_…", or
 * PERSONAL_KITCHEN for your own.
 */
@Serializable sealed interface Place {
    val over: Boolean get() = false
    val from: String get() = ""

    // Over everything
    /** Add items: the camera above, the list of items below. */
    @Serializable data class AddItems(val receipt: Boolean = false, val name: String = "", override val from: String = "add") : Place { override val over get() = true }
    @Serializable data class Recipe(val id: String, override val from: String = "") : Place { override val over get() = true }
    @Serializable data class Plan(val recipe: String) : Place { override val over get() = true }
    /** The step you are on, of the dish being cooked (Store.cooking). */
    @Serializable data object Steps : Place { override val over get() = true }
    /** What's in the dish: from a recipe, or an empty one, with [item] of the kitchen on screen already in it ("Cook with it"). */
    @Serializable data class Making(val recipe: String = "", override val from: String = "", val item: String = "") : Place { override val over get() = true }
    @Serializable data class Dish(val id: String, override val from: String = "") : Place { override val over get() = true }
    /** "" is a new recipe. */
    @Serializable data class EditRecipe(val id: String = "") : Place { override val over get() = true }
    @Serializable data class Item(val id: String, val kitchen: String, override val from: String = "") : Place { override val over get() = true }
    @Serializable data class LevelCheck(val id: String, val kitchen: String) : Place { override val over get() = true }
    /** What did you buy: from the shopping list, or from a receipt that was read. */
    @Serializable data class Bought(val receipt: Boolean = false) : Place { override val over get() = true }
    @Serializable data class Post(val id: String, override val from: String = "") : Place { override val over get() = true }
    /** Someone in the community, by their handle. */
    @Serializable data class Person(val handle: String) : Place { override val over get() = true }
    @Serializable data class RecipeLink(val code: String) : Place { override val over get() = true }
    /** The address an assistant sent you here with. */
    @Serializable data class AllowAssistant(val url: String) : Place { override val over get() = true }

    // Pushed inside a tab; the bar stays
    @Serializable data object Shopping : Place { override val over get() = true }
    @Serializable data object Notifications : Place
    @Serializable data object PushSettings : Place
    @Serializable data object Kitchens : Place
    @Serializable data class Kitchen(val id: String) : Place
    @Serializable data class KitchenSettings(val id: String) : Place
    @Serializable data object Explore : Place
    @Serializable data object Community : Place
    @Serializable data object CommunityActivity : Place
    @Serializable data object FindPeople : Place
    @Serializable data object MyRecipes : Place
    @Serializable data object PublicProfile : Place { override val over get() = true }
    @Serializable data object YourName : Place { override val over get() = true }
    @Serializable data object Blocked : Place
    @Serializable data object Assistants : Place
    @Serializable data object Help : Place
    @Serializable data object Appearance : Place
}


/** Sheets that open from more than one place, or from a menu. One that only its own page needs can be a Sheet {} in that page. */
sealed interface SheetFor {
    data class UseItem(val id: String, val kitchen: String) : SheetFor
    data class SplitDish(val id: String) : SheetFor
    data class RecipeVisibility(val id: String) : SheetFor
    data class WhoCanUse(val id: String, val kitchen: String) : SheetFor
    data class Measures(val id: String, val kitchen: String) : SheetFor
    data class ItemNote(val id: String, val kitchen: String) : SheetFor
    data class MoveItem(val id: String) : SheetFor
    data object ActivityFilter : SheetFor
    data object PickKitchen : SheetFor
    data object StartKitchen : SheetFor
    data object CookedDishes : SheetFor
    data class ShareCook(val dish: String = "") : SheetFor
    /** [kind]: post, comment, profile or recipe. */
    data class Report(val kind: String, val id: String) : SheetFor
}

private const val AT = "at"
/** Where a place lives in a tab's graph, and back again. */
internal const val ROOT = "root"; internal const val PLACE = "place?$AT={$AT}"
fun NavBackStackEntry?.place(): Place? = this?.arguments?.getString(AT)?.let { runCatching { json.decodeFromString<Place>(it) }.getOrNull() }
fun NavBackStackEntry?.tab(): Tab = this?.destination?.hierarchy?.mapNotNull { it.route }?.firstOrNull { it.startsWith("tab-") }?.let { r -> Tab.entries.firstOrNull { "tab-${it.name}" == r } } ?: Tab.Cook

/** Where you are, and how to get elsewhere. Each tab keeps its own pages. */
class Nav(val c: NavHostController) {
    /** The Add button is just its plus while you scroll down. */
    var mini by mutableStateOf(false)
    var sheet by mutableStateOf<SheetFor?>(null)
    /** A page shows its own top bar and hides the floating button (selecting rows in Activity). */
    var quiet by mutableStateOf(false)
    private var last: Place? = null; private var at = 0L

    val tab get() = c.currentBackStackEntry.tab()
    val place get() = c.currentBackStackEntry.place()
    fun go(to: Place) {
        val now = System.currentTimeMillis()
        if (last == to && now - at < 400) return // Two quick taps open one page.
        last = to; at = now; mini = false; sheet = null
        c.navigate("${tab.name}/place?$AT=${Uri.encode(json.encodeToString(Place.serializer(), to))}")
    }
    fun back() { c.popBackStack() }
    /** Back, and on to somewhere else: a form that ends on what it made. */
    fun swap(to: Place) { val t = tab; c.popBackStack(); last = to; at = System.currentTimeMillis(); c.navigate("${t.name}/place?$AT=${Uri.encode(json.encodeToString(Place.serializer(), to))}") }
    /** Down to the tab's first page. */
    fun home() { c.popBackStack("${tab.name}/$ROOT", false) }
    fun show(t: Tab) {
        mini = false; sheet = null; quiet = false
        // Tapping the tab you are on goes back to its first page.
        if (t == tab) { home(); return }
        c.navigate("tab-${t.name}") { popUpTo(c.graph.findStartDestination().id) { saveState = true }; launchSingleTop = true; restoreState = true }
    }
    /** A tab with one page open on it, from anywhere: a link, or a tapped notification. */
    fun open(t: Tab, to: Place? = null) {
        mini = false; sheet = null; quiet = false
        // The first page is there already on this tab, and always on Cook. Navigating to it again would swap its entry for a
        // copy with the same ID, while a page still moving may show the old one: once that is destroyed, the app crashes.
        if (t == tab || t == Tab.Cook) c.popBackStack("${t.name}/$ROOT", false) else c.navigate("tab-${t.name}") { popUpTo(c.graph.findStartDestination().id) }
        if (to != null) go(to)
    }
    fun add(receipt: Boolean = false, name: String = "") { Haptics.add(); go(Place.AddItems(receipt, name)) }
}
val LocalNav = compositionLocalOf<Nav> { error("no nav") }

/** What an address on cookpool.store opens: /r/{code}, /p/{post}, /u/{handle}, /dishes/…, and the pages a push names. */
fun placeOf(path: String): Pair<Tab, Place?>? {
    val u = path.substringBefore('?').trim('/').split('/'); val id = u.getOrNull(1).orEmpty()
    return when (u[0]) {
        "r" -> if (id.isEmpty()) null else Tab.Cook to Place.RecipeLink(id)
        "p" -> if (id.isEmpty()) null else Tab.Cook to Place.Post(id)
        "u" -> if (id.isEmpty()) null else Tab.Cook to Place.Person(id)
        "dishes" -> Tab.Cook to id.ifEmpty { null }?.let { Place.Dish(it) }
        "recipes" -> if (id == "new") Tab.Cook to Place.EditRecipe() else if (u.getOrNull(2) == "edit") Tab.Cook to Place.EditRecipe(id) else Tab.Cook to id.ifEmpty { null }?.let { Place.Recipe(it) }
        "cook" -> Tab.Cook to if (id == "session") Place.Steps else null
        "pantry" -> Tab.Kitchen to null
        "shop", "grocery", "shopping" -> Tab.Kitchen to Place.Shopping
        "activity" -> Tab.Activity to null
        "inbox", "notifications" -> Tab.Cook to Place.Notifications
        "balances", "settle" -> Tab.Money to null
        // An assistant asking to be let in: /connect?req=…
        "connect" -> Tab.Account to Place.AllowAssistant(path)
        else -> null
    }
}
