package store.cookpool.app.core

import android.content.Context
import androidx.compose.runtime.*
import java.io.File
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.serialization.Serializable
import store.cookpool.app.BuildConfig

/** The lists every screen shares, from one moment, saved on this phone for when there is no signal. A page's own data is a rememberLoad. */
@Serializable data class Data(
    val me: Me = Me(), val pantries: List<Pantry> = emptyList(),
    /** Each kitchen's items, by "org_…" or "personal", as last seen. */
    val items: Map<String, List<KitchenItem>> = emptyMap(),
    /** Who is in each shared kitchen. */
    val members: Map<String, List<Member>> = emptyMap(),
    /** What waits for an answer, for the dot on the bell. */
    val waiting: Int = 0, val loaded: Boolean = false, val savedAt: Long = 0,
)
@Serializable data class Me(val id: String = "", val name: String = "")
/** The dish being cooked, for the strip above the bar and to come back to. Times are the phone's clock, in milliseconds. */
@Serializable data class CookingNow(
    val recipe: String, val name: String, val photo: String? = null, val step: Int = 0, val steps: Int = 1, val factorMilli: Int = 1000, val startedAt: Long = 0,
    /** The timer to show: when it ends while it runs, or what is left while it is paused. */
    val timerEndsAt: Long? = null, val timerLeft: Long? = null,
)

/** A message at the bottom. [gone] runs when it leaves without Undo. */
class Notice(val text: String, val failed: Boolean = false, val undo: (() -> Unit)? = null, internal val gone: (() -> Unit)? = null)
/** What came back from the sign-in page. Never logged, so it has no toString of its own to leak. */
class SignInReturn(val code: String?, val token: String?, val error: String?) {
    override fun toString() = "SignInReturn"
    companion object {
        fun of(query: String?, fragment: String?): SignInReturn {
            val all = listOfNotNull(query, fragment).flatMap { it.split('&') }.mapNotNull { p -> p.split('=', limit = 2).takeIf { it.size == 2 }?.let { it[0] to java.net.URLDecoder.decode(it[1], "UTF-8") } }.toMap()
            return SignInReturn(all["code"], all["token"], all["error"])
        }
    }
}

/**
 * The session, the kitchen you are in, and the shared lists. It opens from the
 * last copy on this phone, so the app is never blank, then catches up.
 */
class Store(private val context: Context) {
    enum class Phase { Launching, SignedOut, Ready }
    private val file = File(context.filesDir, "last.json")
    val scope: CoroutineScope = MainScope()
    val api = Api()
    var phase by mutableStateOf(Phase.Launching); private set
    var data by mutableStateOf(Data())
    /** The last read found no network: lists show what was seen last, and writes say so at once. */
    var offline by mutableStateOf(false); private set
    /** The first load didn't work and there is nothing saved to show. */
    var failed by mutableStateOf<ApiError?>(null); private set
    /** Goes up when someone changes this kitchen, and after your own writes: every rememberLoad on screen reads again. */
    var changes by mutableIntStateOf(0); private set
    /** The kitchen on screen: "org_…" or PERSONAL_KITCHEN. Every tab follows it. */
    var kitchen by mutableStateOf(PERSONAL_KITCHEN); private set
    var cooking by mutableStateOf<CookingNow?>(null); private set
    /** A page to open once you are in: a path like /dishes/dsh_… */
    var link by mutableStateOf<String?>(null)
    val returned = MutableSharedFlow<SignInReturn>(replay = 1)
    private var live: Realtime? = null
    private var soon: Job? = null

    val pantry by derivedStateOf { data.pantries.firstOrNull { it.key == kitchen } }
    val personal get() = kitchen == PERSONAL_KITCHEN
    val kitchenName get() = if (personal) "Personal" else pantry?.name ?: "Kitchen"
    /** Taken off here while the server is still to be asked: a new read must not bring them back meanwhile. */
    private var hidden by mutableStateOf(emptySet<String>())
    val items by derivedStateOf { data.items[kitchen]?.let { l -> if (hidden.isEmpty()) l else l.filter { it.id !in hidden } } }
    fun item(id: String) = if (id in hidden) null else data.items.values.firstNotNullOfOrNull { l -> l.firstOrNull { it.id == id } }

    val members by derivedStateOf { data.members[kitchen].orEmpty() }
    fun name(id: String) = if (id == data.me.id) data.me.name.ifEmpty { "You" } else data.members.values.firstNotNullOfOrNull { l -> l.firstOrNull { it.subjectId == id }?.displayName } ?: "Someone"
    fun first(id: String) = if (id == data.me.id) "You" else name(id).trim().substringBefore(' ')

    // Session

    private var launched = false
    fun launch() { if (launched) return; launched = true; scope.launch {
        val token = withContext(Dispatchers.IO) { Prefs.token } ?: run { phase = Phase.SignedOut; return@launch }
        withContext(Dispatchers.IO) { runCatching { json.decodeFromString<Data>(file.readText()) }.getOrNull() }?.let { data = it }
        cooking = Prefs.cooking?.let { runCatching { json.decodeFromString<CookingNow>(it) }.getOrNull() }
        kitchen = Prefs.kitchen ?: PERSONAL_KITCHEN
        api.token = token
        phase = Phase.Ready
        refresh(); connect()
    } }
    /** Only an answer to a sign-in this phone started counts: a link from anywhere else could sign you in as someone else. */
    suspend fun finishSignIn(back: SignInReturn) {
        val verifier = Prefs.verifier ?: return
        Prefs.verifier = null
        if (back.error != null) throw ApiError(back.error, "SplitEco sign-in didn't finish. Try again.", 0)
        signedIn(back.token ?: throw ApiError("sign_in", if (back.code != null && verifier.isNotEmpty()) "This version can't finish that sign-in yet. Update CookPool." else "SplitEco sign-in didn't finish. Try again.", 0))
    }
    /** Local servers only: a made-up person from apps/native/dev, by name. */
    suspend fun testSignIn(person: String) { check(BuildConfig.TEST_PEOPLE); signedIn(api.localSession(person)) }
    suspend fun signedIn(token: String) {
        api.token = token
        try { read() } catch (e: Exception) { api.token = null; throw e }
        withContext(Dispatchers.IO) { Prefs.token = token }
        nameless = runCatching { api.session().user }.getOrNull()?.takeIf { it.displayName.isNullOrBlank() }?.let { Names.guess(it.email) }
        if (nameless == null) begin()
    }
    /** Signed in, but with no name yet: SignIn asks for one before the app opens. The text is a first guess. */
    var nameless by mutableStateOf<String?>(null); private set
    /** Your name was saved: it shows at once. */
    fun renamed(name: String) { data = data.copy(me = data.me.copy(name = name)); persist() }
    /** Opens the app, once signed in. */
    fun begin() {
        nameless = null
        // The first shared kitchen, as the website picks, else your own.
        val to = data.pantries.firstOrNull { it.key == Prefs.kitchen }?.key ?: data.pantries.firstOrNull { it.key != PERSONAL_KITCHEN }?.key ?: PERSONAL_KITCHEN
        phase = Phase.Ready
        if (to != kitchen) enter(to) else connect()
    }
    fun signOut(remote: Boolean = true) { scope.launch {
        rest(); live?.stop(); live = null; soon?.cancel()
        // Never wait long on a slow server to leave.
        if (remote) withTimeoutOrNull(2_500) { runCatching { api.signOut() } }
        api.token = null; nameless = null; phase = Phase.SignedOut
        CookTimers.clear(); Bench.clear()
        withContext(Dispatchers.IO) { Prefs.token = null; Prefs.forget(); file.delete() }
        data = Data(); kitchen = PERSONAL_KITCHEN; cooking = null; offline = false; failed = null; link = null
    } }

    // Loading

    /** Reads the shared lists again and waits for them; also everything the open page loaded itself. For a pull. */
    suspend fun refresh() {
        try { read(); changes++ } catch (e: ApiError) {
            if (e.status == 401) { signOut(false); say("You were signed out. Sign in again.") } else { if (!data.loaded) failed = e; if (e.status == 0) offline = true else if (data.loaded) say(e) }
        }
    }
    private suspend fun read() = coroutineScope {
        val at = kitchen
        val me = async { if (data.me.id.isEmpty()) api.me() else data.me }; val pantries = async { api.pantries().pantries }; val items = async { api.allItems(at) }; val who = async { if (at == PERSONAL_KITCHEN) null else runCatching { api.members(at) }.getOrNull() }; val inbox = async { runCatching { api.inboxCount() }.getOrNull() }
        val list = pantries.await(); val got = items.await()
        // What changed on this phone while the lists were on their way stays as it is.
        data = data.copy(me = me.await(), pantries = list, items = data.items.filterKeys { k -> list.any { it.key == k } } + (at to got), members = who.await()?.let { data.members + (at to it) } ?: data.members, waiting = inbox.await() ?: data.waiting, loaded = true, savedAt = System.currentTimeMillis())
        offline = false; failed = null
        if (phase == Phase.Ready && list.none { it.key == kitchen }) enter(PERSONAL_KITCHEN)
        persist()
    }
    fun retry() { failed = null; refreshSoon(0) }
    /** Several changes in a burst become one read. Call it after a write. */
    fun refreshSoon(after: Long = 300) { soon?.cancel(); soon = scope.launch { delay(after); refresh() } }
    private fun persist() { val copy = data; scope.launch(Dispatchers.IO) { runCatching { File(file.path + ".new").run { writeText(json.encodeToString(copy)); renameTo(file) } } } }
    private fun connect() { live?.stop(); live = null; if (!personal && api.token != null) live = Realtime(api, kitchen, scope) { refreshSoon() }.also { it.start() } }
    fun wake() { if (phase == Phase.Ready) { live?.start(); refreshSoon() } }
    /** The app leaves the screen: held requests go now, and the live connection closes. */
    fun rest() { notice?.let(::dismiss); live?.stop() }

    /** Change kitchen, everywhere at once. What was last seen of it shows until the new read is in. */
    fun enter(key: String) { if (key == kitchen && data.items[key] != null) return; kitchen = key; Prefs.kitchen = key; if (phase == Phase.Ready) { connect(); refreshSoon(0) } }
    /** Start, move on, or (null) stop cooking. Kept on the phone. */
    fun cook(now: CookingNow?) { cooking = now; Prefs.cooking = now?.let { json.encodeToString(it) } }

    /** Puts a changed item on every list that has it, before the next read. */
    fun put(i: KitchenItem) { data = data.copy(items = data.items.mapValues { (_, l) -> l.map { if (it.id == i.id) i.copy(canUse = it.canUse) else it } }) }

    // Using things

    /** One per item: a use whose answer was lost and that is swiped again counts once. */
    private val once = HashMap<String, Once>()

    /**
     * Uses [milli] thousandths of the item's base unit. The level drops at once and comes back if the server says no. In a shared kitchen
     * [consumers] had it; you alone when left out. [count] of one of the item's own [word]s is sent, and said, in that word.
     */
    fun use(i: KitchenItem, milli: Long, consumers: List<String>? = null, count: Double? = null, word: ItemMeasure? = null) {
        val before = item(i.id) ?: i; val left = (before.qtyLeftMilli - milli).coerceAtLeast(0); val amount = if (count != null && word != null) Using.said(count, word) else Qty.text(milli, i.base)
        put(before.copy(qtyLeftMilli = left))
        attempt({ put(before) }) {
            val r = refusals(i) { once.getOrPut(i.id) { Once() }.send(listOf(milli, consumers, count, word?.one)) { if (count != null && word != null) api.useWord(i, count, word.one, consumers, it) else api.use(i, milli, consumers, key = it) } }; put(r.item)
            val cost = r.txn?.let { r.move.costMinor }?.takeIf { it > 0 && i.paidBy != data.me.id && consumers.orEmpty().size < 2 }
            undoable((if (left == 0L) "Finished ${i.name}" else "Used $amount ${if (word != null) "of " else ""}${i.name}") + (cost?.let { " · ${it.money(i.currency)}" } ?: "") + if (r.addedToShopping) " · on the shopping list" else "") { put(api.undoMove(i, r.move.id).item); refreshSoon() }
            refreshSoon()
        }
    }
    /** Runs [send], and puts a refusal in words that fit this item. */
    suspend fun <T> refusals(i: KitchenItem, send: suspend () -> T): T = try { send() } catch (e: ApiError) { if (e.status == 409) { refreshSoon(0); throw ApiError(e.code, e.about(i), e.status, e.details) }; throw e }
    /** Takes an item off its lists here, or puts it back; the server is asked by the caller. */
    fun drop(id: String) { hidden = hidden + id }
    fun undrop(id: String) { hidden = hidden - id }

    /** Adds what was bought to the kitchen on screen, in one request. Keep [once] with the form, so trying again never adds it twice. */
    suspend fun buy(lines: List<PurchaseLine>, once: Once, paidBy: String? = null): Purchase {
        val r = once.send(listOf(lines, paidBy)) { api.buy(lines, paidBy, it) }
        data = data.copy(items = data.items + r.items.groupBy { it.kitchen }.mapValues { (k, l) -> l + data.items[k].orEmpty().filter { o -> l.none { it.id == o.id } } }); refreshSoon(); return r
    }
    /** Says it, with an Undo that takes the purchase back and tells what stayed. [also] puts back what else changed. */
    fun boughtNotice(text: String, purchase: String, also: suspend () -> Unit = {}) = undoable(text) { val u = api.undoPurchase(purchase); u.removed.forEach { drop(it.id) }; also(); refreshSoon(0); say(Buying.undone(u.removed.map { it.name }, u.kept.map { it.name })) }
    /** For an ask-first item: asks whoever answers for it; nothing is logged until they say yes. */
    fun ask(i: KitchenItem, milli: Long, consumers: List<String>? = null) { attempt { refusals(i) { once.getOrPut("ask" + i.id) { Once() }.send(listOf(milli, consumers)) { api.ask(i, milli, consumers, key = it) } }; say("Asked ${first(i.answerer ?: i.paidBy)}. Nothing comes off until they say yes"); refreshSoon() } }

    // Messages, and holding things back

    var notice by mutableStateOf<Notice?>(null); private set
    private fun show(n: Notice) { val old = notice; notice = n; old?.gone?.invoke() }
    fun say(text: String, failed: Boolean = false) = show(Notice(text, failed))
    fun say(e: Throwable) { if (e is CancellationException) return; Haptics.error(); if ((e as? ApiError)?.status == 0) offline = true; say((e as? ApiError)?.message ?: "Something went wrong. Try again.", true) }
    /** Already done on the server; Undo asks it to go back. */
    fun undoable(text: String, undo: suspend () -> Unit) = show(Notice(text, undo = { attempt { undo() } }))
    /**
     * For what the server can't undo: change the screen first, then call this. [send] goes when the message
     * leaves, or when the app does; Undo runs [back] and nothing is sent. If sending fails, [back] runs too.
     */
    fun hold(text: String, back: () -> Unit, send: suspend () -> Unit) = show(Notice(text, undo = back, gone = { attempt(back) { send(); refreshSoon() } }))
    /** It leaves by itself, or makes room for the next. */
    fun dismiss(n: Notice) { if (notice === n) { notice = null; n.gone?.invoke() } }
    fun undo(n: Notice) { if (notice === n) { notice = null; n.undo?.invoke() } }
    /** For buttons: run it, and say so if it fails. */
    fun attempt(failed: () -> Unit = {}, block: suspend () -> Unit) = scope.launch { try { block() } catch (e: CancellationException) { throw e } catch (e: Exception) { failed(); say(e) } }
}
/** Your own things, as the server names them. */
const val PERSONAL_KITCHEN = "personal"
