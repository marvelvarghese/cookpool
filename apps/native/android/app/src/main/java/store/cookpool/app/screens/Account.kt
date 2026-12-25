package store.cookpool.app.screens

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import androidx.core.net.toUri
import java.time.Instant
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import store.cookpool.app.BuildConfig
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// Account and its pages.

/** The figures on the Account tab. Kept a little while: they take six reads, and coming back to the tab shouldn't. */
private object Mine { class Facts(val profile: Profile?, val counts: ProfileCounts?, val cooked: List<String>, val more: Boolean, val assistants: Int?, val blocked: Int?); var of = ""; var at by mutableLongStateOf(0L); var facts by mutableStateOf<Facts?>(null)
    /** Which side of My recipes and cooks opens. */
    var cooks by mutableStateOf(false)
    suspend fun read(s: Store) = coroutineScope { val a = s.api; val me = s.data.me.id
        val dishes = async { runCatching { a.myDishes(limit = 100) }.getOrNull() }; val bots = async { runCatching { a.assistants().size }.getOrNull() }; val blocks = async { runCatching { a.blocks().size }.getOrNull() }; val p = async { runCatching { a.myProfile() }.getOrNull() }
        val own = p.await(); val counts = own?.let { runCatching { a.profile(it.handle).counts }.getOrNull() }; val d = dishes.await()
        // Nothing came back: what was there stays.
        if (d != null || own != null) { facts = Facts(own, counts, d?.dishes.orEmpty().filter { it.state != "canceled" && it.cook == me }.map { it.cookedAt }, d?.nextCursor != null, bots.await(), blocks.await()); of = me; at = System.currentTimeMillis() } } }

@Composable fun AccountTab() { val nav = LocalNav.current; val s = LocalStore.current; val context = LocalContext.current; var out by remember { mutableStateOf(false) }; val me = s.data.me; val f = Mine.facts.takeIf { Mine.of == me.id }; val p = f?.profile
    LaunchedEffect(me.id, Mine.at) { if (Mine.of != me.id || System.currentTimeMillis() - Mine.at > 20_000) Mine.read(s) }
    Page("Account", root = true, grouped = true, refresh = { s.refresh(); Mine.read(s) }) {
        if (s.offline) item("offline") { OfflineNote() }
        item("me") { Spacer(Modifier.height(8.dp)); Cell(onClick = { nav.go(Place.PublicProfile) }, role = Role.Button) { Avatar(me.id, p?.name ?: me.name, 60.dp); Column(Modifier.weight(1f)) { Text(p?.name ?: me.name, color = P.ink, style = MaterialTheme.typography.titleLarge, maxLines = 2)
            Small(if (p != null) listOfNotNull("@${p.handle}", f.counts?.let { "${count(it.followers, "follower")} · ${Social.figure(it.following)} following" }).joinToString(" · ") else if (f != null) "Pick a handle, so cooks can find you" else "Your public profile", lines = 3) }; Glyph(R.drawable.ic_edit, "Edit", size = 22.dp) } }
        item("cooked") { val weeks = Social.weeks(f?.cooked.orEmpty()); Spacer(Modifier.height(10.dp)); CellFrame(0, 1) { Column(Modifier.fillMaxWidth().clickable(role = Role.Button) { Mine.cooks = true; nav.go(Place.MyRecipes) }.padding(16.dp, 14.dp).semantics(true) { }, Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) { val n = f?.cooked?.size ?: 0; Body(if (f == null) "Your cooks" else if (f.more) "$n+ dishes cooked" else if (n == 1) "1 dish cooked" else "$n dishes cooked", Modifier.weight(1f), weight = FontWeight.SemiBold, lines = 2); if (f != null) Small("${weeks.last()} this week") }
            Row(Modifier.fillMaxWidth().height(48.dp).semantics { contentDescription = "Cooks a week, oldest first: ${weeks.joinToString()}" }, Arrangement.spacedBy(6.dp), Alignment.Bottom) { val top = weeks.max().coerceAtLeast(1); weeks.forEachIndexed { i, n -> Box(Modifier.weight(1f).fillMaxHeight((n.toFloat() / top).coerceAtLeast(0.08f)).background(if (i == 7) P.action else P.strong, RoundedCornerShape(5.dp))) } }
            Small("Cooks a week, last 8 weeks") } } }
        item("kitchen") { Section("Kitchen"); links(nav, Triple(R.drawable.ic_groups, "Kitchens and members", Place.Kitchens), Triple(R.drawable.ic_book, "My recipes and cooks", Place.MyRecipes), Triple(R.drawable.ic_bag, "Shopping list", Place.Shopping)) }
        item("community") { Section("Community"); links(nav, Triple(R.drawable.ic_heart, "Community", Place.Community), Triple(R.drawable.ic_compass, "Explore recipes", Place.Explore), Triple(R.drawable.ic_person, "Public profile", p?.let { Place.Person(it.handle) } ?: Place.PublicProfile)) }
        item("app") { Section("App"); With(0, 3, R.drawable.ic_bell, "Notifications", if (s.data.waiting > 0) "${s.data.waiting} new" else null) { nav.go(Place.Notifications) }; With(1, 3, R.drawable.ic_palette, "Appearance", looks.first { it.first == Prefs.appearance }.second) { nav.go(Place.Appearance) }; With(2, 3, R.drawable.ic_bot, "Assistants", f?.assistants?.let { if (it > 0) "$it connected" else "None" }) { nav.go(Place.Assistants) } }
        item("privacy") { Section("Privacy and money"); With(0, 5, R.drawable.ic_badge, "Name your groups see", me.name) { nav.go(Place.YourName) }; With(1, 5, R.drawable.ic_block, "Blocked people", f?.blocked?.let { if (it > 0) "$it" else "None" }) { nav.go(Place.Blocked) }; With(2, 5, R.drawable.ic_help, "Help, privacy and terms", null) { nav.go(Place.Help) }
            LinkRow(3, 5, R.drawable.ic_out, "Open SplitEco", end = {}) { openSpliteco(context, s, if (BuildConfig.TEST_PEOPLE) "http://10.0.2.2:8789" else "https://spliteco.app") }; LinkRow(4, 5, R.drawable.ic_trash, "Delete your account", "Not possible in the app yet") { nav.go(Place.Help) } }
        item("out") { Spacer(Modifier.height(18.dp)); Cell(onClick = { out = true }, role = Role.Button) { Body("Sign out", Modifier.weight(1f), P.owe, align = TextAlign.Center) } }
    }
    if (out) AskTwo("Sign out?", "You can sign back in with SplitEco.", "Cancel", "Sign out", { out = false }, true) { s.signOut() }
}
@Composable private fun links(nav: Nav, vararg rows: Triple<Int, String, Place>) = Column { rows.forEachIndexed { i, (icon, title, to) -> LinkRow(i, rows.size, icon, title) { if (to == Place.MyRecipes) Mine.cooks = false; nav.go(to) } } }
/** A row that says how it stands at its end; under it when the letters are big. */
@Composable private fun With(i: Int, n: Int, icon: Int, title: String, value: String?, go: () -> Unit) = LinkRow(i, n, icon, title, value.takeIf { bigText() }, end = if (value == null || bigText()) null else ({ Small(value, Modifier.widthIn(max = 130.dp)) }), onClick = go)

private val looks = listOf("system" to "System", "light" to "Light", "gray" to "Gray", "black" to "Black")
@Composable fun AppearancePage() = Page("Appearance", grouped = true) {
    item { Spacer(Modifier.height(8.dp)); Column { looks.forEachIndexed { i, (id, name) -> RadioRow(i, looks.size, Prefs.appearance == id, name, if (id == "system") "Follows the phone’s own setting" else null) { Prefs.appear(id) } } } }
}

// Recipes and cooks

@Composable fun MyRecipesPage() { val s = LocalStore.current; val nav = LocalNav.current; val load = rememberLoad(Unit) { s.api.myRecipes() }; val cooks = rememberLoad(Mine.cooks) { if (Mine.cooks) s.api.myDishes(limit = 50) else null }
    var more by remember { mutableStateOf(emptyList<Dish>()) }; var next by remember { mutableStateOf<String?>(null) }; var begun by remember { mutableStateOf(false) }; var busy by remember { mutableStateOf(false) }
    val draft = remember(s.changes, nav.place) { Prefs.text("editor.draft.new")?.let { runCatching { json.decodeFromString<RecipeDraft>(it) }.getOrNull() } }
    Page("My recipes and cooks", refresh = { if (Mine.cooks) cooks.refresh() else load.refresh() }) {
        item("side") { Segments(listOf(false, true), Mine.cooks, { if (it) "Cooks" else "Recipes" }, Modifier.padding(16.dp, 8.dp, 16.dp, 12.dp)) { Mine.cooks = it } }
        if (!Mine.cooks) { if (draft != null) item("draft") { LinkRow(0, 1, R.drawable.ic_edit, draft.name.ifBlank { "New recipe" }, "Not saved yet. Carry on writing it") { nav.go(Place.EditRecipe()) }; Spacer(Modifier.height(10.dp)) }
            loaded(load) { all -> val l = all.filter { it.id !in TakenOff.ids }
                if (l.isEmpty()) item("none") { EmptyNote("No recipes yet", "Recipes you write or save live here.", "New recipe", R.drawable.ic_book) { nav.go(Place.EditRecipe()) } }
                cells(l, { it.id }) { i, r -> val key = "recipe/${r.id}/mine"; CellFrame(i, l.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { CellRow(Modifier.morph(key, 8.dp).background(LocalCell.current ?: P.card).clickable(role = Role.Button) { nav.go(Place.Recipe(r.id, key)) }) { RecipePhoto(r, key); Column(Modifier.weight(1f)) { Box(Modifier.travelText("$key/title")) { Body(r.name, lines = 2) }; Small(Social.who(r), lines = 2) } } } } }
        } else loaded(cooks) { v -> val all = (v?.dishes.orEmpty() + more).distinctBy { it.id }.filter { it.state != "canceled" }; val after = if (begun) next else v?.nextCursor
            if (all.isEmpty() && after == null) item("nocooks") { EmptyNote("Nothing cooked yet", "Dishes you cook show here, with who had how much.", icon = R.drawable.ic_pot) }
            cells(all, { it.id }) { i, d -> val key = "dish/${d.id}/mine"; CellFrame(i, all.size, Modifier) { CellRow(Modifier.morph(key, 8.dp).background(LocalCell.current ?: P.card).clickable(role = Role.Button) { nav.go(Place.Dish(d.id, key)) }) { Photo(Catalogue.photo(d.recipeId, d.name), Modifier.travel("$key/photo", RoundedCornerShape(14.dp)).size(52.dp).clip(RoundedCornerShape(14.dp)))
                Two(d.name, listOfNotNull(Day.label(Day.date(d.cookedAt)), "${Social.halves(d.portionsHalf)} ${if (d.portionsHalf <= 2) "serving" else "servings"}", d.totalMinor.takeIf { it > 0 }?.money(d.currency)).joinToString(" · "), lines = 2); if (d.orgId != null && d.state != "draft") Tag(if (d.state == "finalized") "Split" else "To split", d.state != "finalized") } } }
            if (after != null) item("older") { Box(Modifier.fillMaxWidth().padding(8.dp), Alignment.Center) { LinkButton("Show older", enabled = !busy) { busy = true; s.attempt({ busy = false }) { val r = s.api.myDishes(cursor = after, limit = 50); more = more + r.dishes; next = r.nextCursor; begun = true; busy = false } } } }
        }
    }
}

// Your profile and your name

@Composable fun PublicProfilePage() { val s = LocalStore.current; val nav = LocalNav.current; val load = rememberLoad(Unit) { listOf(s.api.myProfile()) }
    var was by remember { mutableStateOf<Profile?>(null) }; var ready by rememberSaveable { mutableStateOf(false) }; var name by rememberSaveable { mutableStateOf("") }; var handle by rememberSaveable { mutableStateOf("") }; var about by rememberSaveable { mutableStateOf("") }; var privacy by rememberSaveable { mutableStateOf("public") }
    LaunchedEffect(load.value) { val v = load.value ?: return@LaunchedEffect; val p = v.first(); was = p; if (!ready) { name = p?.name ?: s.data.me.name.take(40); handle = p?.handle.orEmpty(); about = p?.about.orEmpty(); privacy = p?.privacy ?: "public"; ready = true } }
    val h = Handles.clean(handle); val old = was?.handle; val fixed = was?.nextHandleChangeAt?.takeIf { runCatching { Instant.parse(it) > Instant.now() }.getOrDefault(false) }
    var check by remember { mutableStateOf<HandleCheck?>(null) }; var asking by remember { mutableStateOf(false) }; var wrong by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }; var ask by remember { mutableStateOf(false) }; val once = remember { Once() }
    LaunchedEffect(h, old) { check = null; asking = false; wrong = null; if (h.isEmpty() || h == old) return@LaunchedEffect; Handles.problem(h)?.let { check = HandleCheck(h, false, it); return@LaunchedEffect }; asking = true; delay(350); check = runCatching { s.api.checkHandle(h) }.getOrNull(); asking = false }
    val free = h == old || check?.available != false; val dirty = ready && load.value != null && (name != (was?.name ?: s.data.me.name.take(40)) || h != old.orEmpty() || about != was?.about.orEmpty() || privacy != (was?.privacy ?: "public"))
    BackHandler(dirty) { ask = true }
    fun save() { busy = true; s.attempt({ busy = false }) { val body = listOf(h, Names.clean(name), Names.clean(about), privacy)
        try { val p = once.send(body) { s.api.saveProfile(h, Names.clean(name), about.trim().ifEmpty { null }, privacy, it) }; was = p; handle = p?.handle ?: h; name = p?.name ?: name; about = p?.about.orEmpty(); busy = false; Mine.at = 0; Haptics.save(); s.say("Profile saved") }
        catch (e: ApiError) { val r = e.reason; if (r == null || !r.startsWith("handle_")) throw e; busy = false; Haptics.error(); wrong = if (r == "handle_too_soon") e.text("nextChangeAt")?.let { "You can change your handle again on ${Day.label(Day.date(it))}" } ?: e.message else Handles.words(h, r) } } }
    Page("Public profile", back = { if (dirty) ask = true else nav.back() }, footer = if (!ready) null else ({ MainButton("Save", Modifier.shake(wrong), enabled = dirty && free && !asking && h.isNotEmpty() && name.isNotBlank(), busy = busy) { save() } })) {
        if (!ready) { loaded(load, 3) { }; return@Page }
        item("form") { Column(Modifier.padding(horizontal = 16.dp)) { Small("How cooks find and follow you.", Modifier.padding(start = 4.dp, bottom = 6.dp), lines = 2)
            Label("Name"); Field(name, { name = it.take(40) }, "Name", caps = KeyboardCapitalization.Words); Label("Handle")
            Field(handle, { v -> if (fixed == null) handle = v.filter { !it.isWhitespace() }.take(24).lowercase() }, "Handle", caps = KeyboardCapitalization.None)
            val good = h.isNotEmpty() && free && !asking && wrong == null && (h == old || check?.available == true)
            Small(when { wrong != null -> wrong!!; fixed != null -> "You can change your handle again on ${Day.label(Day.date(fixed))}"; h.isEmpty() -> Handles.words(h, null); asking -> "Checking @$h…"; h == old -> "@$h is yours. You can change it once a month"; check?.available == true -> "@$h is free"; check != null -> Handles.words(h, check?.reason); else -> "Couldn’t check @$h. It’s checked again when you save" },
                Modifier.padding(start = 4.dp, top = 6.dp).semantics { liveRegion = LiveRegionMode.Polite }, if (good) P.owed else if (wrong != null || check?.available == false) P.owe else P.muted, lines = 3)
            Label("About, optional"); Field(about, { about = it.take(160) }, "About, optional", "What do you cook?", lines = 2, caps = KeyboardCapitalization.Sentences) } }
        item("who") { Section("Who can follow you"); RadioRow(0, 2, privacy == "public", "Anyone", "They follow at once. Each post still picks its own audience.") { privacy = "public" }; RadioRow(1, 2, privacy == "private", "People I approve", "Follows wait for you; only followers see your cooks and recipes.") { privacy = "private" } }
        if (old != null) item("see") { Spacer(Modifier.height(16.dp)); LinkRow(0, 1, R.drawable.ic_eye, "See your public profile") { nav.go(Place.Person(old)) } }
    }
    if (ask) AskTwo("Leave without saving?", "Your changes are lost.", "Keep editing", "Leave", { ask = false }, true) { nav.back() }
}
/** Shared with the first sign-in: the face, the field, and how the name reads on a split. */
@Composable internal fun NameForm(id: String, name: String, wrong: String?, set: (String) -> Unit, done: () -> Unit) = Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
    Column(Modifier.fillMaxWidth()) { Label("Your name"); Field(name, { set(it.take(Names.MAX + 1)) }, "Your name", caps = KeyboardCapitalization.Words) { done() }; Wrong(wrong) }
    Text("“${Names.clean(name).ifEmpty { "You" }} paid ₹60.00”", Modifier.padding(top = 14.dp), P.muted, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
}
@Composable fun YourNamePage() { val s = LocalStore.current; val nav = LocalNav.current; var name by rememberSaveable { mutableStateOf(s.data.me.name) }; var wrong by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }; val once = remember { Once() }
    fun save() { if (busy) return; val n = Names.clean(name); wrong = Names.problem(name); if (wrong != null) { Haptics.error(); return }; busy = true; s.attempt({ busy = false }) { once.send(n) { s.api.rename(n, it) }; s.renamed(n); name = n; busy = false; Haptics.save(); s.refreshSoon(); s.say("Saved · $n"); if (nav.place == Place.YourName) nav.back() } }
    Page("Name your groups see", footer = { MainButton("Save", Modifier.shake(wrong), enabled = Names.clean(name) != s.data.me.name, busy = busy) { save() } }) {
        item { Column(horizontalAlignment = Alignment.CenterHorizontally) { Small("Shown on dishes, splits and members.", Modifier.padding(20.dp, 0.dp).fillMaxWidth(), lines = 2); Avatar(s.data.me.id, Names.clean(name).ifEmpty { "You" }, 84.dp, Modifier.padding(vertical = 18.dp)); NameForm(s.data.me.id, name, wrong, { name = it; wrong = null }, ::save) } }
    }
}

@Composable fun BlockedPage() { val s = LocalStore.current; val load = rememberLoad(Unit) { s.api.blocks() }; var done by remember { mutableStateOf(emptySet<String>()) }
    Page("Blocked people", grouped = true, refresh = { load.refresh() }) {
        item("line") { Small("You don’t see each other anywhere. They aren’t told.", Modifier.padding(20.dp, 0.dp, 20.dp, 14.dp), lines = 3) }
        loaded(load, 2) { all -> val l = all.filter { it.userId !in done }; if (l.isEmpty()) item("none") { EmptyNote("Nobody is blocked", "", icon = R.drawable.ic_shield) }
            cells(l, { it.userId }) { i, b -> val name = b.name?.ifBlank { null } ?: b.handle?.let { "@$it" } ?: "Someone"; Cell(i, l.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { Avatar(b.userId, name); Two(name, b.handle?.let { "@$it" }, lines = 2); Pill("Unblock", "Unblock $name") { done = done + b.userId; s.attempt({ done = done - b.userId }) { s.api.unblock(b.userId); TakenOff.ids -= b.userId; Mine.at = 0; s.say("${name.substringBefore(' ')} is unblocked") } } } } }
    }
}

// Assistants

private val connector = if (BuildConfig.TEST_PEOPLE) Connect.LOCAL else Connect.LIVE
@Composable fun AssistantsPage() { val s = LocalStore.current; val context = LocalContext.current; val load = rememberLoad(Unit) { s.api.assistants() }; var which by rememberSaveable { mutableStateOf("Claude") }; var off by remember { mutableStateOf<Assistant?>(null) }; var gone by remember { mutableStateOf(emptySet<String>()) }
    val steps = mapOf("Claude" to listOf("Open Claude, then Settings, then Connectors", "Add a custom connector and paste the address"), "ChatGPT" to listOf("Open ChatGPT settings, then Apps", "Add a new app and paste the address"), "Gemini" to listOf("Open Gemini settings, then Extensions", "Add a connector and paste the address"))
    Page("Assistants", grouped = true, refresh = { load.refresh() }) {
        item("how") { Column { Small("Connect Claude, ChatGPT or Gemini to your kitchen.", Modifier.padding(20.dp, 0.dp, 20.dp, 14.dp), lines = 3)
            CellFrame(0, 1) { Column(Modifier.padding(16.dp), Arrangement.spacedBy(10.dp)) { Body("Your CookPool connector", weight = FontWeight.SemiBold, lines = 2); MainButton("Copy the address", quiet = true, icon = R.drawable.ic_copy) { context.copy("Address", "$connector/mcp", s, "Address copied") }
                Segments(listOf("Gemini", "Claude", "ChatGPT"), which, { it }) { which = it }; (steps.getValue(which) + "Allow CookPool when it asks. That page opens in your browser").forEachIndexed { i, t -> Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Body("${i + 1}."); Body(t, Modifier.weight(1f), lines = 4) } } } } } }
        item("connected") { Section("Connected") }
        loaded(load, 1) { all -> val l = all.filter { it.id !in gone }; if (l.isEmpty()) item("none") { Cell { Small("No assistants connected", lines = 2) } }
            cells(l, { it.id }) { i, a -> Cell(i, l.size) { Glyph(R.drawable.ic_bot, size = 22.dp); Column(Modifier.weight(1f)) { Body(a.clientName, lines = 2); Small(Connect.used(a), lines = 3); if (bigText()) LinkButton("Disconnect", color = P.owe) { off = a } }; if (!bigText()) LinkButton("Disconnect", Modifier.semantics { contentDescription = "Disconnect ${a.clientName}" }, color = P.owe) { off = a } } } }
        item("can") { Section("What they can do"); val can = listOf(R.drawable.ic_check to "Read your kitchen, recipes, shopping list and balances", R.drawable.ic_check to "Set cooking timers that ring on your phone", R.drawable.ic_check to "Suggest uses and purchases. You confirm them here", R.drawable.ic_close to "Never move money, post, or change groups and settings"); can.forEachIndexed { i, (icon, t) -> Cell(i, 4) { Glyph(icon, size = 22.dp); Body(t, Modifier.weight(1f), lines = 5) } } }
    }
    off?.let { a -> AskTwo("Disconnect ${a.clientName}?", "It can’t read or suggest anything from then on. To use it again, connect it again.", "Cancel", "Disconnect", { off = null }, true) { gone = gone + a.id; Haptics.delete(); s.attempt({ gone = gone - a.id }) { s.api.disconnectAssistant(a.id); Mine.at = 0; s.say("${a.clientName} is disconnected") } } }
}

/** Someone's assistant asks to be let in. The name and address are the assistant's own words, so where the answer goes is always shown. */
@Composable fun AllowAssistantPage(p: Place.AllowAssistant) { val s = LocalStore.current; val nav = LocalNav.current; val context = LocalContext.current; val req = remember(p) { Connect.req(p.url) }; val old = ApiError("not_found", "This request has expired.", 404)
    val load = rememberLoad(p) { if (req == null) throw old; Api(connector).connectAsk(req) }; val x = load.value; var on by rememberSaveable { mutableStateOf(Connect.scopes.filter { it.on }.map { it.id }) }; var busy by remember { mutableStateOf(false) }; var wrong by remember { mutableStateOf<String?>(null) }; val once = remember { Once() }
    val asked = Connect.scopes.filter { x == null || x.requestedScopes.isEmpty() || it.id in x.requestedScopes }; val scopes = asked.map { it.id }.filter { it in on }
    fun fail(e: Throwable) { busy = false; Haptics.error(); val a = e as? ApiError; if (a?.status == 404 || a?.status == 412) load.apply { value = null; failed = a } else wrong = if (a?.status == 0) a.message else "Couldn’t connect. Try again." }
    fun allow() { val v = x ?: return; if (busy) return; busy = true; wrong = null; s.scope.launchSafe(::fail) { val a = once.send(scopes) { s.api.letIn(v, scopes, it) }
        // The assistant never got it, so what was just allowed is taken back.
        val to = try { mcp(s).connectDone(v.req, a).redirectTo } catch (e: Exception) { runCatching { s.api.disconnectAssistant(a.delegation.id) }; throw e }
        busy = false; Mine.at = 0; Haptics.save(); nav.back(); val went = Connect.safe(to) && runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, to.toUri()).addCategory(Intent.CATEGORY_BROWSABLE)) }.isSuccess; s.say(if (went) "Allowed. Going back to your assistant" else "Allowed. Go back to ${v.name} to carry on") } }
    fun deny() { val v = x; nav.back(); if (v != null) { s.attempt { runCatching { mcp(s).connectNo(v.req) } }; s.say("Cancelled. ${v.name} was not let in") } }
    Page("", close = true, back = ::deny, footer = if (x == null) null else ({ Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { wrong?.let { Small(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, P.owe, lines = 3) }; Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { MainButton("Cancel", Modifier.weight(1f), quiet = true) { deny() }; MainButton("Allow", Modifier.weight(1f).shake(wrong), enabled = scopes.isNotEmpty(), busy = busy) { allow() } } } })) {
        if (load.failed?.status.let { it == 404 || it == 412 }) { item("old") { EmptyNote("This request has expired", "Start again from your assistant.", "Close", R.drawable.ic_bot) { nav.back() } }; return@Page }
        loaded(load, 4) { v -> item("who") { Column(Modifier.fillMaxWidth().padding(24.dp, 8.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) { Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { Logo(56.dp); Disc(R.drawable.ic_bot, 56.dp) }
                Text("Allow ${v.name} to use CookPool?", Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center); Text("Requested by ${v.clientDomain?.ifBlank { null } ?: v.name}, signed in as ${s.data.me.name}", color = P.muted, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center) } }
            cells(asked, { it.id }) { i, c -> SwitchRow(i, asked.size, c.id in on, c.title, c.note) { o -> on = if (o) on + c.id else on - c.id } }
            item("never") { Column(Modifier.padding(28.dp, 12.dp), Arrangement.spacedBy(4.dp)) { Small("It can never move money, post, or change groups and settings.", lines = 4); Small(v.back, lines = 3) } } }
    }
}
private fun mcp(s: Store) = Api(connector).also { it.token = s.api.token }
private fun kotlinx.coroutines.CoroutineScope.launchSafe(failed: (Throwable) -> Unit, block: suspend () -> Unit) = launch { try { block() } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { failed(e) } }

// Help

private val ANSWERS = listOf("Sign-in didn’t finish" to "Close the browser tab, come back here and press Continue with SplitEco again.", "I’m not sure which account I used" to "Open SplitEco. The account that is signed in there is the one CookPool uses.", "I can’t get into my SplitEco account" to "Reset it in SplitEco. CookPool never holds a password.")
/** Questions that open one at a time. Also in the sign-in page's sheet. */
@Composable internal fun HelpAnswers() { var open by rememberSaveable { mutableIntStateOf(-1) }
    Column { ANSWERS.forEachIndexed { i, (q, a) -> val on = open == i; Cell(i, ANSWERS.size, Modifier.semantics(true) { stateDescription = if (on) "Open" else "Closed" }, { open = if (on) -1 else i }, Role.Button) { Column(Modifier.weight(1f)) { Body(q, lines = 3); if (on) Small(a, Modifier.padding(top = 4.dp), lines = 8) }; Glyph(if (on) R.drawable.ic_up else R.drawable.ic_down, size = 22.dp) } } } }
@Composable internal fun Terms() = Column { Cell(0, 2) { Small("Your kitchen is seen by the people in it. Prices and balances never appear in Community.", Modifier.weight(1f), lines = 8) }; Cell(1, 2) { Small("The full Terms and Privacy notice aren’t published yet.", Modifier.weight(1f), lines = 5) } }
@Composable fun HelpPage() = Page("Help", grouped = true) {
    item("signin") { Section("Can’t sign in?"); HelpAnswers() }
    item("terms") { Section("Privacy and terms"); Terms() }
    item("delete") { Section("Your account and data"); Cell(0, 2) { Column(Modifier.weight(1f)) { Body("Deleting your account", lines = 2); Small("CookPool can’t do this yet, in the app or on the website. Signing out removes what is on this phone. Your account, and what your kitchens recorded, stay on the server.", lines = 10) } }
        Cell(1, 2) { Column(Modifier.weight(1f)) { Body("A copy of your data", lines = 2); Small("There’s no export yet either.", lines = 4) } } }
}
