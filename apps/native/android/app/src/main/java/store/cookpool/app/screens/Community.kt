package store.cookpool.app.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import kotlinx.coroutines.delay
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// Explore, the feed, posts and people. Prices, balances and groups are never shown here.

/** What you just did, on every page at once, until the server's own answer is read. */
private object Circle {
    val follow = mutableStateMapOf<String, String>(); val busy = mutableSetOf<String>(); val yums = mutableStateMapOf<String, Yums>()
    /** Posts as last seen, so a card opens into a page that already has its words. */
    val posts = HashMap<String, Post>()
    fun seen(all: List<Post>): List<Post> { all.forEach { posts[it.id] = it; if (it.id !in busy) yums.remove(it.id) }; return all }
    fun met(ids: List<String>) = ids.forEach { if (it !in busy) follow.remove(it) }
}
/** Someone else may sign in next. */
internal fun forgetSocial() { TakenOff.ids = emptySet(); Circle.follow.clear(); Circle.busy.clear(); Circle.yums.clear(); Circle.posts.clear(); Saved.of = ""; Saved.copies = emptyMap() }
/** The recipes you saved: whose they were copied from, to the copy. */
private object Saved { var of = ""; var copies by mutableStateOf(emptyMap<String, String>()); var at = 0L }
@Composable private fun rememberSaved(): Map<String, String> { val s = LocalStore.current; val me = s.data.me.id
    LaunchedEffect(me, s.changes) { if (Saved.of == me && System.currentTimeMillis() - Saved.at < 5_000) return@LaunchedEffect
        runCatching { s.api.myRecipes() }.onSuccess { l -> Saved.of = me; Saved.at = System.currentTimeMillis(); Saved.copies = l.filter { it.source?.recipeId != null && it.id !in TakenOff.ids }.associate { it.source!!.recipeId!! to it.id } } }
    return if (Saved.of == me) Saved.copies else emptyMap() }
private fun Store.keepRecipe(id: String, code: String?, on: Boolean) { val before = Saved.copies; Haptics.yum(on)
    if (on) { Saved.copies = before + (id to ""); attempt({ Saved.copies -= id }) { val r = if (code != null) api.saveRecipeByLink(code) else api.saveRecipe(id); Saved.copies += id to r.id; Saved.at = System.currentTimeMillis(); undoable("Saved to my recipes") { Saved.copies -= id; TakenOff.ids += r.id; api.deleteRecipe(r.id); refreshSoon() }; refreshSoon() } }
    else { val copy = before[id]?.ifEmpty { null } ?: return; Saved.copies = before - id; TakenOff.ids += copy; hold("Removed from my recipes", { Saved.copies += id to copy; TakenOff.ids -= copy }) { api.deleteRecipe(copy) } } }
/** Following, commenting and posting need a handle first: it takes you there. */
private fun Store.social(nav: Nav, failed: () -> Unit = {}, block: suspend () -> Unit) = attempt(failed) { try { block() } catch (e: ApiError) { if (e.reason != "no_profile") throw e; failed(); nav.sheet = null; nav.go(Place.PublicProfile); say("Pick a handle first. It’s how cooks find you", true) } }
internal fun Context.copy(what: String, text: String, s: Store, said: String) { getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText(what, text)); Haptics.tick(); if (Build.VERSION.SDK_INT < 33) s.say(said) }

/** More pages of a list, read as you get to its end. What was read stays while the first page is read again. */
private class Tail<T> { var all by mutableStateOf(emptyList<T>()); var next by mutableStateOf<String?>(null); var begun by mutableStateOf(false); var failed by mutableStateOf(false) }
private fun <T> LazyListScope.tail(t: Tail<T>, first: String?, read: suspend (String) -> Pair<List<T>, String?>) { val next = if (t.begun) t.next else first; if (next != null) item("more") {
    LaunchedEffect(next, t.failed) { if (!t.failed) runCatching { read(next) }.onSuccess { (l, n) -> t.all += l; t.next = n; t.begun = true }.onFailure { if (it is ApiError) t.failed = true } }
    if (t.failed) Box(Modifier.fillMaxWidth(), Alignment.Center) { LinkButton("Couldn’t load more. Try again") { t.failed = false } } else Skeleton(1) } }

// Explore

@Composable fun ExplorePage() { val s = LocalStore.current; val nav = LocalNav.current; val saved = rememberSaved()
    var find by rememberSaveable { mutableStateOf("") }; var q by rememberSaveable { mutableStateOf("") }; var source by rememberSaveable { mutableStateOf("cookpool") }; var kind by rememberSaveable { mutableStateOf<String?>(null) }; var mine by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(find) { if (find.trim() != q) { delay(250); q = find.trim() } }
    val load = rememberLoad(source, q, kind) { s.api.exploreRecipes(source, q, kind) }
    Page("Explore", refresh = { load.refresh() }) {
        item("find") { Search(find, { find = it }, "Dal, rice, eggs") }
        item("source") { Segments(listOf("cookpool" to "CookPool", "groups" to "Your groups", "public" to "Public"), listOf("cookpool" to "CookPool", "groups" to "Your groups", "public" to "Public").first { it.first == source }, { it.second }, Modifier.padding(16.dp, 8.dp, 16.dp, 0.dp)) { source = it.first } }
        item("kinds") { ChipRow { Social.kinds.forEach { (k, t) -> Chip(t, kind == k, chosen = kind == k) { if (kind != k) { Haptics.tick(); kind = k } } } } }
        item("can") { SwitchRow(0, 1, mine, "Only what I can make") { mine = it }; Spacer(Modifier.height(10.dp)) }
        loaded(load) { all -> val l = Social.explore(all.filter { it.id !in TakenOff.ids }, mine)
            if (l.isEmpty()) item("none") { EmptyNote("Nothing here yet", "Try another kind, or turn off the filter.", icon = R.drawable.ic_compass) }
            cells(l, { it.id }) { i, r -> FoundRow(r, i, l.size, saved, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) }
        }
    }
}
@Composable private fun FoundRow(r: Recipe, i: Int, n: Int, saved: Map<String, String>, modifier: Modifier = Modifier) { val s = LocalStore.current; val nav = LocalNav.current; val key = "recipe/${r.id}/explore"; val on = r.id in saved
    CellFrame(i, n, modifier) { Row(Modifier.morph(key, 8.dp).background(LocalCell.current ?: P.card), verticalAlignment = Alignment.CenterVertically) {
        CellRow(Modifier.weight(1f).clickable(role = Role.Button) { nav.go(Place.Recipe(r.id, key)) }) { RecipePhoto(r, key)
            Column(Modifier.weight(1f)) { Box(Modifier.travelText("$key/title")) { Body(r.name, lines = 2) }
                Small(listOfNotNull("by " + if (r.mine) "you" else if (r.isSystem) "CookPool" else r.ownerName?.substringBefore(' ') ?: "someone", "serves ${Social.halves(r.servesHalf)}", r.minutes?.let(Social::minutes)).joinToString(" · "), lines = 2); Social.missing(r.match)?.let { Small(it, lines = 2) } } }
        if (!r.mine) RoundButton(if (on) R.drawable.ic_mark_fill else R.drawable.ic_mark, if (on) "Saved: ${r.name}" else "Save ${r.name}", Modifier.semantics { selected = on }) { s.keepRecipe(r.id, r.linkCode, !on) }
    } }
}
@Composable internal fun RecipePhoto(r: Recipe, key: String) = Photo(Catalogue.photo(r.id, r.name), Modifier.travel("$key/photo", RoundedCornerShape(16.dp)).size(60.dp).clip(RoundedCornerShape(16.dp)))

// The feed

@Composable fun CommunityPage() { val s = LocalStore.current; val nav = LocalNav.current; var tab by rememberSaveable { mutableStateOf("following") }; val saved = rememberSaved()
    val load = rememberLoad(tab) { s.api.feed(tab).let { it.copy(posts = Circle.seen(it.posts)) } }; val tail = remember(tab) { Tail<Post>() }; val news = rememberLoad(Unit) { s.api.unreadNews() }.value ?: 0
    Page("Community", refresh = { load.refresh() }, actions = {
        CountButton(R.drawable.ic_bell, if (news > 0) "Community activity, $news new" else "Community activity", dot = news > 0) { nav.go(Place.CommunityActivity) }
        RoundButton(R.drawable.ic_padd, "Find people") { nav.go(Place.FindPeople) }
    }) {
        item("tabs") { ChipRow { listOf("following" to "People you follow", "discover" to "Popular today").forEach { (k, t) -> Chip(t, tab == k, chosen = tab == k) { if (tab != k) { Haptics.tick(); tab = k } } } } }
        if (load.value == null && load.failed == null) { item("wait") { Column { SkeletonBlock(300.dp); SkeletonBlock(300.dp) } }; return@Page }
        loaded(load) { f -> val l = shown(f.posts + tail.all)
            if (l.isEmpty() && f.nextCursor == null) item("none") { if (tab == "following") EmptyNote("Follow cooks to see their cooks here", "Their dishes, stats and recipes show up in this feed.", "Find cooks", R.drawable.ic_heart) { nav.go(Place.FindPeople) } else EmptyNote("Nothing popular yet today", "Cooks people share with everyone show here.", "Share a cook", R.drawable.ic_heart) { nav.sheet = SheetFor.ShareCook() } }
            items(l, { it.id }) { PostCard(it, "feed", saved, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) }
            tail(tail, f.nextCursor) { c -> s.api.feed(tab, c).let { Circle.seen(it.posts) to it.nextCursor } }
        }
    }
}
private fun shown(all: List<Post>) = all.distinctBy { it.id }.filter { it.id !in TakenOff.ids && it.author?.userId !in TakenOff.ids }
@Composable private fun author(p: Post) = p.author?.name ?: LocalStore.current.data.me.name.ifEmpty { "You" }
@Composable private fun AuthorRow(p: Post, size: Dp, modifier: Modifier = Modifier) { val nav = LocalNav.current; val s = LocalStore.current; val a = p.author
    Row(modifier.fillMaxWidth().then(if (a != null) Modifier.clickable(role = Role.Button) { nav.go(Place.Person(a.handle)) } else Modifier).heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 6.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Avatar(a?.userId ?: s.data.me.id, author(p), size); Column(Modifier.weight(1f)) { Body(author(p), weight = FontWeight.Medium); Small(listOfNotNull(a?.let { "@${it.handle}" }, Social.ago(p.createdAt), if (p.mine) Social.audience(p.audience) else null).joinToString(" · "), lines = 2) } } }
@Composable private fun yums(p: Post) = Circle.yums[p.id] ?: p.yums
private fun Store.yum(p: Post, nav: Nav) { val was = Circle.yums[p.id] ?: p.yums; val on = !was.mine; if (!Circle.busy.add(p.id)) return; Haptics.yum(on); Circle.yums[p.id] = was.copy(count = (was.count + if (on) 1 else -1).coerceAtLeast(0), mine = on)
    social(nav, { Circle.busy.remove(p.id); Circle.yums[p.id] = was }) { Circle.yums[p.id] = api.yum(p.id, on); Circle.busy.remove(p.id) } }
@OptIn(ExperimentalLayoutApi::class)
@Composable private fun PostChips(p: Post, saved: Map<String, String>, comments: (() -> Unit)?) { val s = LocalStore.current; val nav = LocalNav.current; val y = yums(p); val r = p.recipe
    FlowRow(Modifier.padding(horizontal = 16.dp, vertical = 4.dp), Arrangement.spacedBy(8.dp)) {
        Box(Modifier.semantics(true) { toggleableState = if (y.mine) ToggleableState.On else ToggleableState.Off }) { Chip(if (comments != null) "${y.count}" else "Yum · ${y.count}", y.mine, if (y.mine) R.drawable.ic_heart_fill else R.drawable.ic_heart, says = "Yum, ${y.count}") { s.yum(p, nav) } }
        if (comments != null) Chip("${p.comments.count}", icon = R.drawable.ic_message, says = count(p.comments.count, "comment"), onClick = comments)
        if (r != null && !p.mine) { val on = r.id in saved; Chip(if (on) "Saved" else "Save recipe", icon = if (on) R.drawable.ic_mark_fill else R.drawable.ic_mark) { s.keepRecipe(r.id, r.linkCode, !on) } }
    } }
/** The kit's chip, saying more to TalkBack than it shows. */
@Composable private fun Chip(text: String, on: Boolean = false, icon: Int, says: String, onClick: () -> Unit) = Box(Modifier.semantics(true) { contentDescription = says }) { Chip(text, on, icon, onClick = onClick) }

@Composable private fun PostCard(p: Post, where: String, saved: Map<String, String>, modifier: Modifier = Modifier) { val nav = LocalNav.current; val key = "post/${p.id}/$where"; val big = bigText(); val line = Social.line(p.stats)
    Column(modifier.padding(bottom = 14.dp)) { AuthorRow(p, 40.dp)
        Box(Modifier.padding(horizontal = 12.dp).fillMaxWidth().heightIn(min = 236.dp).morph(key, 24.dp).clip(RoundedCornerShape(24.dp)).background(P.raised).clickable(role = Role.Button) { nav.go(Place.Post(p.id, key)) }.semantics(true) { }, Alignment.BottomStart) {
            Photo(Catalogue.photo(p.recipe?.id, p.title), Modifier.matchParentSize()); Box(Modifier.matchParentSize().background(Brush.verticalGradient(0.35f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.78f))))
            Column(Modifier.padding(16.dp, if (big) 90.dp else 16.dp, 16.dp, 14.dp)) { Text(p.title, color = Color.White, style = MaterialTheme.typography.titleLarge, maxLines = 3); if (line.isNotEmpty()) Text(line, color = Color.White, style = MaterialTheme.typography.bodyMedium, maxLines = 3) }
        }
        p.caption?.ifBlank { null }?.let { Body(it, Modifier.padding(16.dp, 8.dp, 16.dp, 0.dp), lines = 3) }
        PostChips(p, saved) { nav.go(Place.Post(p.id, key)) }
    }
}

// A post

@OptIn(ExperimentalFoundationApi::class)
@Composable fun PostPage(p: Place.Post) { val s = LocalStore.current; val nav = LocalNav.current; val saved = rememberSaved()
    val load = rememberLoad(p.id) { s.api.post(p.id).also { Circle.seen(listOf(it)) } }; val talk = rememberLoad(p.id) { s.api.comments(p.id) }; val tail = remember(p.id) { Tail<Comment>() }; val x = load.value ?: Circle.posts[p.id].takeIf { load.failed == null || load.failed?.offline == true }
    var menu by remember { mutableStateOf(false) }; var who by remember { mutableStateOf(false) }; var said by rememberSaveable { mutableStateOf("") }; var sending by remember { mutableStateOf(false) }; val once = remember { Once() }; var added by remember(p.id) { mutableStateOf(emptyList<Comment>()) }
    if (x == null) { Page("", back = { nav.back() }) { val f = load.failed; if (f?.status == 404 || f?.status == 403) item("gone") { EmptyNote("This post is gone", "It was taken down, or it isn’t shared with you.", icon = R.drawable.ic_message) } else if (f != null) item("failed") { Failed(f) { load.again() } } else item("wait") { Column { SkeletonBlock(); Skeleton(3) } } }; return }
    val a = x.author; val name = a?.let { Social.first(it.name, it.handle) } ?: "You"
    fun send() { val t = said.trim(); if (t.isEmpty() || sending) return; sending = true; s.social(nav, { sending = false }) { val c = try { once.send(t) { s.api.addComment(p.id, t, it) } } catch (e: ApiError) { throw if (e.status == 429) ApiError(e.code, "That’s 30 comments this hour. Try again later.", 429) else e }; Haptics.save(); added += c; said = ""; sending = false } }
    PhotoPage(x.title, { Photo(Catalogue.photo(x.recipe?.id, x.title), it) }, p.from, actions = { Box { PhotoButton(R.drawable.ic_more2, "More") { menu = true }
        Menu(menu, { menu = false }) { if (x.mine) { MenuRow("Who sees it", R.drawable.ic_eye) { menu = false; who = true }
            MenuRow("Delete post", R.drawable.ic_trash, danger = true) { menu = false; TakenOff.ids += p.id; Haptics.delete(); nav.back(); s.attempt({ TakenOff.ids -= p.id }) { s.api.deletePost(p.id); s.undoable("Post deleted") { s.api.restorePost(p.id); TakenOff.ids -= p.id; s.refreshSoon(0) }; s.refreshSoon() } } }
        else { MenuRow("Report this post", R.drawable.ic_flag) { menu = false; nav.sheet = SheetFor.Report("post", p.id) }; if (a != null) { MenuRow("Mute $name", R.drawable.ic_bell) { menu = false; nav.back(); s.muted(a.userId, name) }; MenuRow("Block $name", R.drawable.ic_block, danger = true) { menu = false; nav.back(); s.blocked(a.userId) } } } } } }, footer = {
        Field(said, { said = it.take(500) }, "Add a comment", action = ImeAction.Send, caps = KeyboardCapitalization.Sentences, end = { RoundButton(R.drawable.ic_send, "Send", enabled = said.isNotBlank() && !sending) { send() } }) { send() }
    }) {
        item("title") { Text(x.title, Modifier.padding(16.dp, 16.dp, 16.dp, 4.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge) }
        if (load.stale || load.failed?.offline == true) item("offline") { OfflineNote() }
        item("author") { AuthorRow(x, 42.dp) }
        val f = Social.stats(x.stats); if (f.isNotEmpty()) item("stats") { if (bigText()) f.forEachIndexed { i, (v, l) -> Cell(i, f.size) { Two(v, l, FontWeight.SemiBold) } } else Facts(*f.map { (v, l) -> Triple(v, l, null as Color?) }.toTypedArray()) }
        Social.compare(x)?.let { item("compare") { Small(it, Modifier.padding(16.dp, 4.dp), lines = 3) } }
        x.caption?.ifBlank { null }?.let { item("caption") { Text(it, Modifier.padding(16.dp, 8.dp), P.ink, style = MaterialTheme.typography.bodyLarge.copy(fontSize = 19.sp, lineHeight = 27.sp)) } }
        item("chips") { PostChips(x, saved, null) }
        val c = talk.value; val all = (c?.comments.orEmpty() + tail.all + added).distinctBy { it.id }.filter { it.id !in TakenOff.ids && it.author.userId !in TakenOff.ids }; val fresh = added.count { n -> c?.comments.orEmpty().none { it.id == n.id } && tail.all.none { it.id == n.id } }
        item("talk") { Section("Comments · ${if (c == null) x.comments.count else (c.count + fresh - TakenOff.ids.count { id -> (c.comments + added).any { it.id == id } }).coerceAtLeast(all.size)}") }
        loaded(talk, 2) { t -> if (all.isEmpty()) item("quiet") { Cell { Small("Follows, Yums and comments make it a kitchen. Say something.", lines = 4) } }
            cells(all, { it.id }) { i, m -> CommentRow(m, i, all.size, x.mine, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) }
            tail(tail, t.nextCursor) { s.api.comments(p.id, it).let { n -> n.comments to n.nextCursor } } }
    }
    if (who) AudienceSheet(x, { who = false }) { load.value = it; Circle.seen(listOf(it)); s.refreshSoon() }
}
@OptIn(ExperimentalFoundationApi::class)
@Composable private fun CommentRow(c: Comment, i: Int, n: Int, myPost: Boolean, modifier: Modifier) { val s = LocalStore.current; val nav = LocalNav.current; var menu by remember { mutableStateOf(false) }; val who = c.author; val name = if (c.mine) "You" else who.name.ifBlank { "@${who.handle}" }
    CellFrame(i, n, modifier) { Row(Modifier.fillMaxWidth().combinedClickable(onLongClickLabel = "More", onLongClick = { Haptics.menu(); menu = true }, onClickLabel = if (c.mine) "More" else "Open their profile") { if (c.mine) menu = true else nav.go(Place.Person(who.handle)) }.padding(16.dp, 12.dp), Arrangement.spacedBy(12.dp)) {
        Avatar(who.userId, who.name, 36.dp); Column(Modifier.weight(1f)) { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Body(name, Modifier.weight(1f, false), weight = FontWeight.SemiBold); Small(Social.ago(c.createdAt)) }; Body(c.body, lines = 20) } }
        Menu(menu, { menu = false }) {
            if (c.mine || c.canRemove) MenuRow("Remove comment", R.drawable.ic_trash, danger = true) { menu = false; Haptics.delete(); TakenOff.ids += c.id; s.hold("Comment removed", { TakenOff.ids -= c.id }) { s.api.deleteComment(c.id) } }
            if (!c.mine) { MenuRow("Report this comment", R.drawable.ic_flag) { menu = false; nav.sheet = SheetFor.Report("comment", c.id) }; MenuRow("Block ${Social.first(who.name, who.handle)}", R.drawable.ic_block, danger = true) { menu = false; s.blocked(who.userId) } }
        } }
}
@Composable private fun Audiences(chosen: String, canShare: Boolean, private: Boolean, pick: (String) -> Unit) = Column { listOf("followers" to "People who follow you", "public" to if (private) "Your profile is private, so still only followers" else "Anyone on CookPool", "me" to "Only you").forEachIndexed { i, (k, note) -> if (canShare || k == "me") RadioRow(if (canShare) i else 0, if (canShare) 3 else 1, chosen == k, Social.audience(k), note) { pick(k) } } }
@Composable private fun AudienceSheet(p: Post, gone: () -> Unit, done: (Post) -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; var to by remember { mutableStateOf(p.audience) }; var busy by remember { mutableStateOf(false) }; val once = remember { Once() }; val mine = rememberLoad(Unit) { listOf(s.api.myProfile()) }.value?.first()
    Sheet(gone, "Who sees it", footer = { MainButton("Save", busy = busy, enabled = to != p.audience) { busy = true; s.social(nav, { busy = false }) { val r = once.send(to) { s.api.changePost(p.id, p.caption, to, p.show, it) }; busy = false; Haptics.save(); done(r); close { s.say("Now shown to: ${Social.audience(to).lowercase()}") } } } }) { Audiences(to, true, mine?.privacy == "private") { to = it } } }

/** A block can't be fully taken back (the follows between you are gone), so it waits for the message to leave. */
private fun Store.blocked(id: String) { Haptics.delete(); TakenOff.ids += id; hold("Blocked. They aren’t told", { TakenOff.ids -= id }) { api.block(id) } }
private fun Store.muted(id: String, name: String) { TakenOff.ids += id; attempt({ TakenOff.ids -= id }) { api.mute(id); undoable("Muted. You won’t see $name’s posts") { api.unmute(id); TakenOff.ids -= id; refreshSoon(0) }; refreshSoon(0); delay(3_000); TakenOff.ids -= id } }

// What happened

@Composable fun CommunityActivityPage() { val s = LocalStore.current; val nav = LocalNav.current; val load = rememberLoad(Unit) { s.api.communityNews() }; val tail = remember { Tail<News>() }; var fresh by remember { mutableStateOf(emptySet<String>()) }; var done by remember { mutableStateOf(emptySet<String>()) }; var rest by remember { mutableStateOf<List<Person>?>(null) }
    // Seen is read; the dots stay for this visit.
    LaunchedEffect(load.value) { val v = load.value ?: return@LaunchedEffect; val new = v.items.filter { it.unread }.map { it.id }; if (new.any { it !in fresh }) { fresh = fresh + new; runCatching { s.api.readNews(Social.readUpTo(v.items)) } } }
    Page("Community activity", refresh = { load.refresh() }) { loaded(load) { v -> val asks = (rest ?: v.requests.people).filter { it.userId !in done }; val all = (v.items + tail.all).distinctBy { it.id }
        if (asks.isNotEmpty()) { item("asks") { Section("Wants to follow you") }; val more = if (rest == null) v.requests.count - v.requests.people.size else 0
            cells(asks, { "ask" + it.userId }) { i, p -> val name = Social.first(p.name, p.handle)
                fun answer(yes: Boolean) { done = done + p.userId; if (yes) Haptics.yum(true) else Haptics.delete(); s.hold(if (yes) "$name follows you now" else "Declined $name", { done = done - p.userId }) { if (yes) s.api.acceptFollow(p.userId) else s.api.declineFollow(p.userId) } }
                Cell(i, asks.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { Wrapped({ Row(Modifier.clickable { nav.go(Place.Person(p.handle)) }, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Avatar(p.userId, p.name); Column { Body(p.name, lines = 2); Small("@${p.handle}") } } }) { LinkButton("No", Modifier.semantics { contentDescription = "Decline $name" }) { answer(false) }; Pill("Accept", "Accept $name", true) { answer(true) } } } }
            if (more > 0) item("restasks") { LinkButton("and $more more", Modifier.padding(start = 16.dp)) { s.attempt { rest = s.api.followRequests().people } } } }
        if (all.isEmpty() && asks.isEmpty()) item("none") { EmptyNote("Nothing new", "Follows, Yums and comments show here.", icon = R.drawable.ic_heart) }
        all.groupBy { Social.group(it.at) }.forEach { (day, l) -> item(day) { Section(day) }; cells(l, { it.id }) { i, n -> val new = n.id in fresh
            Cell(i, l.size, Modifier.semantics { if (new) stateDescription = "New" }, { nav.go(n.post?.let { Place.Post(it.id) } ?: n.recipe?.takeIf { n.kind == "saved_yours" }?.let { Place.Recipe(it.id) } ?: Place.Person(n.actor.handle)) }, Role.Button) { Avatar(n.actor.userId, n.actor.name); Column(Modifier.weight(1f)) { Body(Social.news(n), weight = if (new) FontWeight.SemiBold else null, lines = 4); Small(Social.ago(n.at).let { if (it.endsWith(" h") || it.endsWith(" min")) "$it ago" else it }) }; if (new) Box(Modifier.size(8.dp).background(P.owe, CircleShape)) } } }
        tail(tail, v.nextCursor) { s.api.communityNews(it).let { n -> n.items to n.nextCursor } }
    } }
}
/** Words and buttons in one row; the buttons go under the words when the letters are big. */
@OptIn(ExperimentalLayoutApi::class)
@Composable private fun RowScope.Wrapped(words: @Composable () -> Unit, buttons: @Composable () -> Unit) { if (bigText()) Column(Modifier.weight(1f)) { words(); FlowRow(Modifier.padding(top = 6.dp), Arrangement.spacedBy(8.dp)) { buttons() } } else { Box(Modifier.weight(1f)) { words() }; buttons() } }

// People

@Composable fun FindPeoplePage() { val s = LocalStore.current; var find by rememberSaveable { mutableStateOf("") }; var q by rememberSaveable { mutableStateOf("") }; LaunchedEffect(find) { val t = find.trim().removePrefix("@"); if (t != q) { delay(300); q = t } }
    val load = rememberLoad(q) { if (q.isEmpty()) s.api.suggestedPeople().let { listOf("From your groups" to it.fromGroups, "From recipes" to it.fromRecipes, "Popular" to it.popular) } else listOf("" to s.api.searchPeople(q)) }
    LaunchedEffect(load.value) { load.value?.let { l -> Circle.met(l.flatMap { it.second }.map { it.userId }) } }
    Page("Find people", refresh = { load.refresh() }) { item("find") { Search(find, { find = it }, "Name or @handle") }
        loaded(load) { all -> val seen = mutableSetOf<String>(); val l = all.map { (t, p) -> t to p.filter { it.userId !in TakenOff.ids && seen.add(it.userId) } }.filter { it.second.isNotEmpty() }
            if (l.isEmpty()) item("none") { if (q.isEmpty()) EmptyNote("Nobody to suggest yet", "Search by name, or ask a friend for their handle.", icon = R.drawable.ic_person) else EmptyNote("No one by that name", "Check the spelling, or ask them for their handle.", icon = R.drawable.ic_person) }
            l.forEach { (t, p) -> if (t.isNotEmpty()) item(t) { Section(t) } else item("gap") { Spacer(Modifier.height(8.dp)) }; cells(p, { it.userId }) { i, x -> PersonRow(x, i, p.size) } }
        } }
}
@Composable private fun PersonRow(p: Person, i: Int, n: Int) { val nav = LocalNav.current
    Cell(i, n) { Wrapped({ Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(role = Role.Button) { nav.go(Place.Person(p.handle)) }, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Avatar(p.userId, p.name); Column { Body(p.name, lines = 2); Small(listOfNotNull("@${p.handle}", p.why).joinToString(" · "), lines = 2) } } }) { FollowButton(p.userId, p.handle, p.name, p.following, p.privacy == "private") } } }
@Composable private fun FollowButton(id: String, handle: String, name: String, state: String, private: Boolean, back: Boolean = false, big: Boolean = false) { val s = LocalStore.current; val nav = LocalNav.current; val now = Circle.follow[id] ?: state; val who = Social.first(name, handle)
    if (id == s.data.me.id) return
    fun tap() { if (!Circle.busy.add(id)) return; val on = now == "none"; Haptics.yum(on)
        if (on) { Circle.follow[id] = if (private) "requested" else "accepted"; s.social(nav, { Circle.busy.remove(id); Circle.follow.remove(id) }) { val r = s.api.follow(handle); Circle.follow[id] = r; Circle.busy.remove(id); s.undoable(if (r == "requested") "Asked to follow $who" else "Following $who") { Circle.follow[id] = s.api.unfollow(handle) } } }
        // Someone private would have to say yes again, so it waits for the message to leave.
        else { Circle.follow[id] = "none"; s.hold(if (now == "requested") "Request taken back" else "Unfollowed $who", { Circle.busy.remove(id); Circle.follow[id] = now }) { try { s.api.unfollow(handle) } finally { Circle.busy.remove(id) } } } }
    val text = when (now) { "accepted" -> "Following"; "requested" -> "Requested"; else -> if (private) "Ask to follow" else if (back) "Follow back" else "Follow" }
    if (big) MainButton(text, quiet = now != "none") { tap() } else Pill(text, "$text, $who", now == "none") { tap() } }

@Composable fun PersonPage(p: Place.Person) { val s = LocalStore.current; val nav = LocalNav.current; val context = LocalContext.current; val saved = rememberSaved(); var side by rememberSaveable { mutableStateOf("Cooks") }; var menu by remember { mutableStateOf(false) }
    val load = rememberLoad(p.handle) { s.api.profile(p.handle).also { Circle.met(listOf(it.profile.userId)) } }; val x = load.value; val see = x?.canSee == true && !x.relationship.blocked
    val posts = rememberLoad(p.handle, see) { if (see) s.api.postsOf(p.handle).let { it.copy(posts = Circle.seen(it.posts)) } else null }; val recipes = rememberLoad(p.handle, see, side) { if (see && side == "Recipes") s.api.publicRecipesOf(p.handle) else null }; val tail = remember(p.handle) { Tail<Post>() }; val more = remember(p.handle) { Tail<Recipe>() }
    Page("@${p.handle}", refresh = { load.refresh(); posts.refresh(); recipes.refresh() }, actions = {
        RoundButton(R.drawable.ic_share, "Copy the link to this profile") { context.copy("Profile", Social.profileUrl(p.handle), s, "Link copied") }
        if (x != null && !x.relationship.isYou) Box { RoundButton(R.drawable.ic_more2, "More") { menu = true }; val id = x.profile.userId; val name = Social.first(x.profile.name, p.handle)
            Menu(menu, { menu = false }) { MenuRow("Report", R.drawable.ic_flag) { menu = false; nav.sheet = SheetFor.Report("profile", id) }
                if (x.relationship.muted) MenuRow("Unmute", R.drawable.ic_bell) { menu = false; s.attempt { s.api.unmute(id); s.say("You’ll see $name’s posts again"); load.refresh() } } else MenuRow("Mute", R.drawable.ic_bell) { menu = false; s.attempt { s.api.mute(id); s.undoable("Muted. You won’t see $name’s posts") { s.api.unmute(id); load.refresh() }; load.refresh() } }
                if (x.relationship.blocked) MenuRow("Unblock", R.drawable.ic_block) { menu = false; s.attempt { s.api.unblock(id); TakenOff.ids -= id; s.say("$name is unblocked"); load.refresh() } } else MenuRow("Block", R.drawable.ic_block, danger = true) { menu = false; nav.back(); s.blocked(id) } } }
    }) {
        if (load.failed?.status == 404) { item("nobody") { EmptyNote("No one here", "This handle isn’t anyone’s, or you can’t see them.", icon = R.drawable.ic_person) }; return@Page }
        // Its own key: the lists below have a loading row too, and the page would scroll after it.
        if (load.value == null && load.failed == null) { item("wait") { Skeleton(4) }; return@Page }
        loaded(load, 4) { v -> val u = v.profile; val name = Social.first(u.name, u.handle)
            item("who") { Column(Modifier.fillMaxWidth().padding(24.dp, 12.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) { Avatar(u.userId, u.name, 84.dp); Text(u.name, Modifier.padding(top = 6.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center); u.about?.ifBlank { null }?.let { Text(it, color = P.muted, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center) }
                if (v.followedBy.isNotEmpty()) Small("Followed by " + Ledger.people(v.followedBy.map { Social.first(it.name, it.handle) }), lines = 3, align = TextAlign.Center) } }
            item("figures") { val f = listOf(v.counts.posts to "posts", v.counts.recipes to "recipes", v.counts.followers to "followers", v.counts.following to "following").map { (n, w) -> Triple(Social.figure(n), if (n.toInt() == 1) w.removeSuffix("s") else w, null as Color?) }; if (bigText()) Column { Facts(*f.take(2).toTypedArray()); Facts(*f.drop(2).toTypedArray()) } else Facts(*f.toTypedArray()) }
            item("do") { Box(Modifier.padding(16.dp, 6.dp)) { if (v.relationship.isYou) MainButton("Edit profile", quiet = true) { nav.go(Place.PublicProfile) } else if (v.relationship.blocked) MainButton("Unblock", quiet = true) { s.attempt { s.api.unblock(u.userId); TakenOff.ids -= u.userId; s.say("$name is unblocked"); load.refresh() } } else FollowButton(u.userId, u.handle, u.name, v.relationship.following, u.privacy == "private", v.relationship.followsYou, true) } }
            if (v.relationship.blocked) { item("blocked") { EmptyNote("You blocked $name", "You don’t see each other anywhere.", icon = R.drawable.ic_block) }; return@loaded }
            if (!v.canSee) { item("locked") { EmptyNote("Only followers see $name’s cooks", if ((Circle.follow[u.userId] ?: v.relationship.following) == "requested") "You asked to follow. $name decides." else "Ask to follow, and $name decides.", icon = R.drawable.ic_lock) }; return@loaded }
            item("side") { Segments(listOf("Cooks", "Recipes"), side, { it }, Modifier.padding(16.dp, 10.dp)) { side = it } }
            if (side == "Cooks") loaded(posts, 3) { f -> val l = shown(f?.posts.orEmpty() + tail.all); if (l.isEmpty()) item("nocooks") { EmptyNote("No cooks shared yet", if (v.relationship.isYou) "Share one from Community." else "", icon = R.drawable.ic_heart) }; items(l, { it.id }) { PostCard(it, "person", saved) }; tail(tail, f?.nextCursor) { c -> s.api.postsOf(p.handle, c).let { Circle.seen(it.posts) to it.nextCursor } } }
            else loaded(recipes, 3) { f -> val l = (f?.recipes.orEmpty() + more.all).distinctBy { it.id }; if (l.isEmpty()) item("norecipes") { EmptyNote("No public recipes yet", "", icon = R.drawable.ic_book) }; cells(l, { it.id }) { i, r -> FoundRow(r, i, l.size, saved) }; tail(more, f?.nextCursor) { c -> s.api.publicRecipesOf(p.handle, c).let { it.recipes to it.nextCursor } } }
        }
    }
}

// Sheets

@OptIn(ExperimentalLayoutApi::class)
@Composable fun ShareCookSheet(f: SheetFor.ShareCook, gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; val once = remember { Once() }
    val load = rememberLoad(f.dish) { val d = if (f.dish.isEmpty()) s.api.myDishes(limit = 20).dishes.filter { it.state != "canceled" } else listOf(s.api.dish(f.dish)); d.filter { it.cook == s.data.me.id } to s.api.myProfile() }; val (dishes, me) = load.value ?: (emptyList<Dish>() to null)
    var pick by rememberSaveable { mutableStateOf(f.dish) }; val d = dishes.firstOrNull { it.id == pick } ?: dishes.firstOrNull(); var words by rememberSaveable { mutableStateOf("") }; var size by rememberSaveable { mutableStateOf(true) }; var time by rememberSaveable { mutableStateOf(true) }; var ate by rememberSaveable { mutableStateOf(true) }; var steps by rememberSaveable { mutableStateOf(false) }; var to by rememberSaveable { mutableStateOf("followers") }; var busy by remember { mutableStateOf(false) }
    val audience = if (me == null) "me" else to; val show = PostShow(size, time, ate, steps)
    Sheet(gone, "Share this cook?", footer = if (d == null) null else ({ MainButton("Post", busy = busy) { busy = true; val it = d; s.social(nav, { busy = false }) {
        val post = try { once.send(listOf(it.id, words.trim(), audience, show)) { k -> s.api.addPost(it.id, words.trim().ifEmpty { null }, audience, show, k) } } catch (e: ApiError) { val old = e.text("postId"); if (e.reason != "already_posted" || old == null) throw e; busy = false; close { nav.go(Place.Post(old)); s.say("You already shared this one") }; return@social }
        busy = false; Haptics.save(); s.refreshSoon(); close { s.say(if (audience == "me") "Posted, for you only" else "Posted to Community"); if (nav.place != Place.Community) nav.go(Place.Post(post.id)) } } } })) {
        if (load.value == null) { if (load.failed != null) Failed(load.failed) { load.again() } else Skeleton(3); return@Sheet }
        if (d == null) { EmptyNote("Cook something first.", "Then you can share how it went.", icon = R.drawable.ic_pot); return@Sheet }
        Column {
            if (f.dish.isEmpty()) ChipRow { dishes.forEach { x -> Chip(x.name, x.id == d.id, chosen = x.id == d.id) { if (x.id != d.id) { Haptics.tick(); pick = x.id } } } }
            Photo(Catalogue.photo(d.recipeId, d.name), Modifier.padding(16.dp, 8.dp).fillMaxWidth().height(170.dp).clip(RoundedCornerShape(20.dp)), d.name)
            Column(Modifier.padding(horizontal = 16.dp)) { Label("Say something"); Field(words, { words = it.take(500) }, "Say something", "How did it go?", lines = 2, caps = KeyboardCapitalization.Sentences); Label("What it shows") }
            FlowRow(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) { listOf(Triple("Size", size) { v: Boolean -> size = v }, Triple("Time", time) { v: Boolean -> time = v }, Triple("How many ate", ate) { v: Boolean -> ate = v }, Triple("Steps done", steps) { v: Boolean -> steps = v }).forEach { (t, on, set) -> Box(Modifier.semantics(true) { toggleableState = if (on) ToggleableState.On else ToggleableState.Off }) { Chip(t, on) { Haptics.tick(); set(!on) } } } }
            Label("Who sees it", Modifier.padding(start = 16.dp, top = 8.dp)); Audiences(audience, me != null, me?.privacy == "private") { to = it }
            if (me == null) LinkRow(0, 1, R.drawable.ic_person, "Pick a handle to share it", "Then followers, or everyone, can see it") { close { nav.go(Place.PublicProfile) } }
            Small("Never shown: prices, balances, your groups, who owes whom.", Modifier.padding(16.dp, 10.dp), lines = 3)
        }
    }
}
@Composable fun ReportSheet(f: SheetFor.Report, gone: () -> Unit) { val s = LocalStore.current; var why by rememberSaveable { mutableStateOf("spam") }; var note by rememberSaveable { mutableStateOf("") }; var busy by remember { mutableStateOf(false) }; val once = remember { Once() }; val all = listOf("spam" to "Spam", "abuse" to "Abuse", "unsafe" to "Unsafe", "other" to "Something else")
    // The server takes reports on posts, comments and profiles, not on recipes.
    if (f.kind == "recipe") { Sheet(gone, "Report") { Small("CookPool can’t take a report on a recipe yet. Report the profile of whoever shared it instead.", Modifier.padding(20.dp, 0.dp), lines = 5) }; return }
    Sheet(gone, "Report", footer = { MainButton("Send report", busy = busy) { busy = true; s.attempt({ busy = false }) { once.send(why to note.trim()) { s.api.report(f.kind, f.id, why, note.trim().ifEmpty { null }, it) }; busy = false; Haptics.save(); close { s.say("Reported. Thank you") } } } }) {
        Column { Small("They aren’t told who reported it.", Modifier.padding(20.dp, 0.dp, 20.dp, 10.dp), lines = 2); all.forEachIndexed { i, (k, t) -> RadioRow(i, 4, why == k, t) { why = k } }; Column(Modifier.padding(horizontal = 16.dp)) { Label("Note, optional"); Field(note, { note = it.take(300) }, "Note, optional", "", lines = 2, caps = KeyboardCapitalization.Sentences) } }
    }
}
