package store.cookpool.app.screens

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import androidx.navigation.*
import androidx.navigation.compose.*
import androidx.compose.ui.unit.IntOffset
import kotlin.math.abs
import kotlin.math.sqrt
import kotlinx.coroutines.delay
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The shell: tabs, the bar, the floating button, the cooking strip, how pages move,
// and which composable shows which place. Screens live in their own files.

@Composable private fun Show(tab: Tab) = when (tab) { Tab.Cook -> CookTab(); Tab.Kitchen -> KitchenTab(); Tab.Activity -> ActivityTab(); Tab.Money -> MoneyTab(); Tab.Account -> AccountTab() }
@Composable private fun Show(p: Place) = when (p) {
    is Place.AddItems -> AddItemsPage(p); is Place.Recipe -> RecipePage(p); is Place.Plan -> PlanPage(p); is Place.Steps -> StepsPage(); is Place.Making -> MakingPage(p); is Place.Dish -> DishPage(p)
    is Place.EditRecipe -> RecipeEditor(p); is Place.Item -> ItemPage(p); is Place.LevelCheck -> LevelCheckPage(p); is Place.Bought -> BoughtPage(p); is Place.Post -> PostPage(p); is Place.Person -> PersonPage(p)
    is Place.RecipeLink -> RecipeLinkPage(p); is Place.AllowAssistant -> AllowAssistantPage(p); is Place.Shopping -> ShoppingPage(); is Place.Notifications -> NotificationsPage(); is Place.PushSettings -> PushSettingsPage()
    is Place.Kitchens -> KitchensPage(); is Place.Kitchen -> KitchenPage(p); is Place.KitchenSettings -> KitchenSettingsPage(p); is Place.Explore -> ExplorePage(); is Place.Community -> CommunityPage(); is Place.CommunityActivity -> CommunityActivityPage()
    is Place.FindPeople -> FindPeoplePage(); is Place.MyRecipes -> MyRecipesPage(); is Place.PublicProfile -> PublicProfilePage(); is Place.YourName -> YourNamePage(); is Place.Blocked -> BlockedPage(); is Place.Assistants -> AssistantsPage()
    is Place.Help -> HelpPage(); is Place.Appearance -> AppearancePage()
}
@Composable private fun Show(f: SheetFor, gone: () -> Unit) = when (f) {
    is SheetFor.UseItem -> UseSheet(f, gone); is SheetFor.SplitDish -> SplitSheet(f, gone); is SheetFor.RecipeVisibility -> RecipeVisibilitySheet(f, gone); is SheetFor.WhoCanUse -> WhoCanUseSheet(f, gone); is SheetFor.Measures -> MeasuresSheet(f, gone)
    is SheetFor.ItemNote -> ItemNoteSheet(f, gone); is SheetFor.MoveItem -> MoveItemSheet(f, gone); is SheetFor.ActivityFilter -> ActivityFilterSheet(gone); is SheetFor.PickKitchen -> PickKitchenSheet(gone); is SheetFor.StartKitchen -> StartKitchenSheet(gone)
    is SheetFor.CookedDishes -> CookedDishesSheet(gone); is SheetFor.ShareCook -> ShareCookSheet(f, gone); is SheetFor.Report -> ReportSheet(f, gone)
}

private class Fab(val label: String, val run: (Nav) -> Unit)
/** The floating button of a page; null where there is none. */
private fun fab(p: Place?): Fab? = when (p) {
    null, Place.Notifications, Place.PushSettings, Place.Appearance -> Fab("Add items") { it.add() }
    Place.Community -> Fab("Share a cook") { it.sheet = SheetFor.ShareCook() }
    Place.MyRecipes -> Fab("New recipe") { it.go(Place.EditRecipe()) }
    Place.Kitchens -> Fab("Start a kitchen") { it.sheet = SheetFor.StartKitchen }
    else -> null
}

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable fun Main() {
    val c = rememberNavController(); val nav = remember(c) { Nav(c) }; val s = LocalStore.current
    val entry by c.currentBackStackEntryAsState(); val here = entry.place()
    val covered = here?.over == true; val typing = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    val step = with(LocalDensity.current) { 7.dp.toPx() }
    // 7 dp one way or the other decides, so a resting thumb doesn't flicker it.
    val watch = remember { object : NestedScrollConnection {
        var run = 0f
        override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
            if (nav.place?.over == true) return Offset.Zero
            if (consumed.y == 0f) { if (available.y > 0) nav.mini = false; return Offset.Zero }
            if (run * consumed.y < 0) run = 0f
            run += consumed.y
            if (abs(run) > step) nav.mini = run < 0
            return Offset.Zero
        }
    } }
    // A link or a tapped notification waits while a form is open, so nothing half typed is lost.
    val busy = here is Place.AddItems || here is Place.EditRecipe || here is Place.Bought || here is Place.Making
    LaunchedEffect(s.link, busy) { val l = s.link; if (l != null && !busy) { s.link = null; placeOf(l)?.let { (t, p) -> nav.open(t, p) } } }
    // Slow to get ready, so it is done while nothing moves: Add items then opens at once.
    val app = LocalContext.current; LaunchedEffect(Unit) { delay(2500); Lens.warm(app) }
    val cooking = s.cooking != null; val strip = if (cooking) 68.dp else 0.dp
    CompositionLocalProvider(LocalNav provides nav, LocalStrip provides strip) { SharedTransitionLayout(Modifier.fillMaxSize().background(P.page)) { val shared = this; CompositionLocalProvider(LocalShared provides shared) { Box(Modifier.fillMaxSize()) {
        // A card's way home starts slowly under the finger: about a tenth of it at the most, whatever the finger does. Springs start with the square of time, hence the root.
        ShapedBack({ if (here?.over == true && here.from.isNotEmpty()) 0.075f * sqrt(it) else 0.66f * it }) { NavHost(c, "tab-${Tab.Cook.name}", Modifier.fillMaxSize().nestedScroll(watch), enterTransition = { enter(false) }, exitTransition = { leave(false) }, popEnterTransition = { enter(true) }, popExitTransition = { leave(true) },
            predictivePopEnterTransition = { EnterTransition.None }, predictivePopExitTransition = { drag() }) {
            for (t in Tab.entries) navigation("${t.name}/$ROOT", "tab-${t.name}") {
                composable("${t.name}/$ROOT") { e -> Frame(false, false, { entry?.id != e.id }) { Show(t) } }
                composable("${t.name}/$PLACE", listOf(navArgument("at") { type = NavType.StringType; defaultValue = "" })) { e -> val p = remember(e) { e.place() }; if (p != null) Frame(p.from.isEmpty(), p.over, { entry?.id != e.id }) { Show(p) } }
            }
        } }
        AnimatedVisibility(!covered, with(shared) { Modifier.align(Alignment.BottomCenter).renderInSharedTransitionScopeOverlay(zIndexInOverlay = 1f) }, enter = slideInVertically(Motion.page()) { it } + fadeIn(Motion.fade()), exit = slideOutVertically(Motion.page()) { it } + fadeOut(Motion.fade())) {
            Column { AnimatedVisibility(cooking) { CookingStrip() }; Bar(nav, entry.tab()) }
        }
        val add = fab(here); val lift by animateDpAsState(80.dp + strip, Motion.page(), label = "lift")
        AnimatedVisibility(!covered && !typing && !nav.quiet && add != null, Modifier.align(Alignment.BottomEnd).navigationBarsPadding().padding(end = 16.dp).graphicsLayer { translationY = -lift.toPx() }, enter = fadeIn(Motion.fade()), exit = fadeOut(Motion.fade())) {
            // Keeps its last label while it fades.
            val f = remember { mutableStateOf(add) }; if (add != null) f.value = add
            CompositionLocalProvider(LocalVisible provides this) { f.value?.let { AddButton(it, nav) } }
        }
        if (here !is Place.AddItems) Snackbars(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().imePadding().padding(bottom = if (typing) 12.dp else if (covered) 84.dp else if (add == null || nav.quiet) 88.dp + strip else 146.dp + strip))
        nav.sheet?.let { f -> key(f) { Show(f) { if (nav.sheet == f) nav.sheet = null } } }
    } } } }
}

/**
 * Every page: it knows whether it is coming or going, for shared bounds, and gets round corners as the back gesture shrinks it.
 * A page on its way out lets touches through to the one behind, so you can tap on at once. An empty clip does that: a page
 * closing into its card is drawn above everything once that movement has begun, clip or not; any other has faded before it is cut.
 */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable private fun AnimatedVisibilityScope.Frame(rounds: Boolean, over: Boolean, left: () -> Boolean, content: @Composable () -> Unit) {
    val corner by transition.animateDp({ tween(200, easing = LinearEasing) }, label = "corner") { if (it == EnterExitState.PostExit && rounds) 39.dp else 0.dp }
    val shared = LocalShared.current
    val gone by transition.animateFloat({ tween(300, easing = LinearEasing) }, label = "gone") { if (it == EnterExitState.Visible) 0f else 1f }
    CompositionLocalProvider(LocalVisible provides this) { Box(Modifier.fillMaxSize().graphicsLayer {
        // Asked of the back stack: going back while a page still opens only plays it backwards, and it would keep the touches till the end.
        val leaving = left()
        if (leaving && (gone >= 1f || (!rounds && over && shared?.isTransitionActive == true))) { clip = true; shape = Nowhere } else if (corner > 0.5.dp) { clip = true; shape = RoundedCornerShape(corner) }
    }) { content() } }
}
private object Nowhere : androidx.compose.ui.graphics.Shape { override fun createOutline(size: androidx.compose.ui.geometry.Size, layoutDirection: androidx.compose.ui.unit.LayoutDirection, density: androidx.compose.ui.unit.Density) = androidx.compose.ui.graphics.Outline.Rectangle(androidx.compose.ui.geometry.Rect.Zero) }

// Same tab, new page: 96 dp in from the side, and the page behind shifts 48. Another tab: one fades through the other. Opened from a card or button: that grows by itself (Shared.kt).
private fun NavBackStackEntry.morphs() = place().let { it != null && it.over && it.from.isNotEmpty() } && !Motion.still
private fun AnimatedContentTransitionScope<NavBackStackEntry>.dp(v: Int) = (v * density).toInt()
private val AnimatedContentTransitionScope<NavBackStackEntry>.density get() = android.content.res.Resources.getSystem().displayMetrics.density
private fun AnimatedContentTransitionScope<NavBackStackEntry>.enter(pop: Boolean): EnterTransition { val a = initialState; val b = targetState; return when {
    !pop && b.morphs() -> fadeIn(Motion.fade())
    pop && a.morphs() -> EnterTransition.None
    Motion.still -> fadeIn(Motion.fade())
    a.tab() != b.tab() -> fadeIn(tween(150, 60)) + scaleIn(Motion.tab(), 0.97f)
    pop -> fadeIn(Motion.fade()) + slideInHorizontally(Motion.page(IntOffset(1, 1))) { -dp(48) }
    else -> fadeIn(Motion.fade()) + slideInHorizontally(Motion.page(IntOffset(1, 1))) { dp(96) }
} }
private fun AnimatedContentTransitionScope<NavBackStackEntry>.leave(pop: Boolean): ExitTransition { val a = initialState; val b = targetState; return when {
    !pop && b.morphs() -> ExitTransition.KeepUntilTransitionsFinished
    pop && a.morphs() -> fadeOut(Motion.fade())
    Motion.still -> fadeOut(Motion.fade())
    a.tab() != b.tab() -> fadeOut(tween(60))
    pop -> fadeOut(Motion.fade()) + slideOutHorizontally(Motion.page(IntOffset(1, 1))) { dp(96) } + scaleOut(Motion.page(), 0.9f)
    else -> fadeOut(Motion.fade()) + slideOutHorizontally(Motion.page(IntOffset(1, 1))) { -dp(48) }
} }

// Under the back gesture: 90 % with round corners over the first 200 of 300 ms, which is as far as the finger can take it. The rest plays when you let go.
private fun AnimatedContentTransitionScope<NavBackStackEntry>.drag(): ExitTransition = if (initialState.morphs()) fadeOut(tween(150, 80)) else
    scaleOut(tween(200, easing = LinearEasing), 0.9f) + slideOutHorizontally(tween(100, 200)) { dp(96) } + fadeOut(tween(100, 200))

@Composable private fun Bar(nav: Nav, here: Tab) = ShortNavigationBar(containerColor = P.card) { Tab.entries.forEach { t ->
    val on = here == t; val d = LocalDensity.current
    ShortNavigationBarItem(on, { if (!on) Haptics.tab(); nav.show(t) }, { Glyph(if (on) t.fill else t.icon) }, { CompositionLocalProvider(LocalDensity provides Density(d.density, d.fontScale.coerceAtMost(1.25f))) { Text(t.label, maxLines = 1, softWrap = false) } },
        colors = ShortNavigationBarItemDefaults.colors(P.ink, P.ink, P.raised, P.muted, P.muted))
} }

@Composable private fun AddButton(f: Fab, nav: Nav) = ExtendedFloatingActionButton({ Text(f.label, style = MaterialTheme.typography.titleMedium, maxLines = 1) }, { Glyph(R.drawable.ic_plus) }, { f.run(nav) },
    Modifier.morph("add", 18.dp).semantics { contentDescription = f.label }, !nav.mini, RoundedCornerShape(18.dp), P.action, P.onAction)
