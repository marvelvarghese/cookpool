package store.cookpool.app.core

import java.math.BigDecimal
import java.net.URLEncoder
import java.time.Duration
import java.time.Instant
import java.time.LocalDate

// What happened in a kitchen, what stands between its people, and what waits for an answer:
// the sums and words behind Activity, SplitEco and Notifications. No screen code here.

/** SplitEco can't be asked. Kitchen routes then answer 404 as well as 503, so a 404 is no proof that a kitchen is gone. */
val ApiError.splitecoDown get() = status in listOf(404, 502, 503, 504)

enum class Did(val word: String) { Use("used"), Add("added"), Cook("cooked"), Waste("wasted"), Pay("recorded") }

/** One line of the log. [who] did it, [by] wrote it down. [mine] above zero is what you get back, below what you owe. [fixed] is why it can't be deleted here, null when it can. */
data class Entry(val id: String, val who: List<String>, val by: String, val did: Did, val what: String, val amount: String, val at: String, val minor: Long, val currency: String, val mine: Long = 0, val dish: String? = null, val item: String? = null, val fixed: String? = null)

data class LogFilter(val type: Type = Type.All, val who: String? = null, val day: When = When.Any) {
    enum class Type(val label: String) { All("All"), Usage("Usage"), Added("Added") }
    enum class When(val label: String) { Any("Any"), Today("Today"), Yesterday("Yesterday"), Earlier("Earlier") }
    val count get() = listOf(type != Type.All, who != null, day != When.Any).count { it }
}

object Ledger {
    const val FROM_DISH = "This came from a dish. Open the dish to cancel it"
    const val ADDED = "Remove it from the item’s own page"
    const val NOT_YOURS = "Only whoever logged this, or an admin, can delete it"
    const val PAYMENT = "Payments are corrected in SplitEco"
    private val part = Regex("""(.+?) \(([^()]*)\)(?:, |$)""")

    /** The server writes "Milk (250 ml)", "Wasted: Milk (250 ml)" and, for a dish, "Tomato Rice: Basmati rice (200 g), Ghee (15 ml)". Null for a correction and what it corrected. */
    fun entry(t: Txn, me: String, manages: Boolean): Entry? {
        if (t.kind == "reversal" || t.reverses != null || t.reversed) return null
        val dish = t.sourceId.takeIf { t.sourceKind == "dish" }; val item = t.sourceId.takeIf { t.sourceKind == "item" }
        val mine = t.splits.filter { it.subjectId == me }.sumOf { it.paidMinor - it.owedMinor }
        val fixed = when { t.kind == "settlement" -> PAYMENT; dish != null || t.kind == "dish" -> FROM_DISH; t.createdBy != me && !manages -> NOT_YOURS; else -> null }
        fun of(who: List<String>, did: Did, what: String, amount: String) = Entry(t.id, who.ifEmpty { listOf(t.createdBy) }, t.createdBy, did, what, amount, t.occurredAt, t.totalMinor, t.currency, mine, dish, item, fixed)
        val logger = listOf(t.createdBy)
        return when {
            t.kind == "dish" -> of(logger, Did.Cook, t.title, "")
            t.kind == "use" && dish != null -> { val name = t.title.substringBefore(": "); val rest = t.title.substringAfter(": ", t.title); val parts = part.findAll(rest).toList()
                of(logger, Did.Use, if (parts.isEmpty()) rest else parts.joinToString(", ") { it.groupValues[1] }, listOfNotNull(parts.singleOrNull()?.groupValues?.get(2), "for $name").joinToString(" ")) }
            t.kind == "use" -> { val (n, q) = named(t.title); of(t.splits.filter { it.owedMinor > 0 }.map { it.subjectId }.sortedByDescending { it == me }, Did.Use, n, q) }
            t.kind == "waste" -> { val (n, q) = named(t.title.removePrefix("Wasted: ")); of(logger, Did.Waste, n, q) }
            t.kind == "settlement" -> of(logger, Did.Pay, "a payment", t.title)
            else -> of(logger, Did.Add, t.title, "")
        }
    }
    /** "Milk (250 ml) · stock check" as the item and how much. */
    private fun named(title: String): Pair<String, String> { val m = Regex("""^(.*) \(([^()]*)\)(.*)$""").find(title) ?: return title to ""; return m.groupValues[1] to m.groupValues[2] + m.groupValues[3] }
    fun entry(i: KitchenItem) = Entry("add-" + i.id, listOf(i.paidBy), i.createdBy, Did.Add, i.name, Qty.text(i.qtyBoughtMilli, i.base), i.createdAt, i.priceMinor, i.currency, item = i.id, fixed = ADDED)

    /** Newest first. The log has no line for buying, so what is in the kitchen tells when it came. While older lines are still to load ([more]), nothing older than the last one shows. */
    fun all(txns: List<Txn>, items: List<KitchenItem>, me: String, manages: Boolean, more: Boolean = false): List<Entry> {
        val since = if (more) txns.minOfOrNull { it.occurredAt }.orEmpty() else ""
        return (txns.distinctBy { it.id }.mapNotNull { entry(it, me, manages) } + items.filter { it.createdAt.isNotEmpty() && it.createdAt >= since }.map(::entry)).sortedByDescending { it.at }
    }
    fun day(at: String, today: LocalDate = LocalDate.now()) = when (Day.date(at)) { today -> LogFilter.When.Today; today.minusDays(1) -> LogFilter.When.Yesterday; else -> LogFilter.When.Earlier }
    fun show(all: List<Entry>, find: String, f: LogFilter, today: LocalDate = LocalDate.now(), name: (String) -> String): List<Entry> { val q = find.trim().lowercase()
        return all.filter { e -> (when (f.type) { LogFilter.Type.All -> true; LogFilter.Type.Added -> e.did == Did.Add; LogFilter.Type.Usage -> e.did in listOf(Did.Use, Did.Cook, Did.Waste) }) && (f.who == null || f.who in e.who) &&
            (f.day == LogFilter.When.Any || day(e.at, today) == f.day) && (q.isEmpty() || q in "${e.what} ${e.amount} ${e.who.joinToString(" ", transform = name)}".lowercase()) } }
    /** "You", "You and Dev", "You and 2 others". */
    fun people(names: List<String>) = when (names.size) { 0 -> "Someone"; 1 -> names[0]; 2 -> "${names[0]} and ${names[1]}"; else -> "${names[0]} and ${names.size - 1} others" }
}

/** You and one other person in a kitchen. [minor] above zero is what they owe you. */
data class Standing(val id: String, val person: String?, val name: String, val minor: Long, val currency: String)

object Settling {
    enum class How { Settled, GotIt, Upi, Spliteco }
    /** Everyone else in the group; those with nothing between you come last. */
    fun rows(b: Balances): List<Standing> {
        val open = b.withYou.filter { it.amountMinor != 0L }.map { Standing(it.splitecoUserId, it.subjectId, it.displayName, if (it.direction == "you_owe") -it.amountMinor else it.amountMinor, it.currency) }
        return open + b.people.filter { p -> !p.isMe && open.none { it.id == p.splitecoUserId } }.map { Standing(it.splitecoUserId, it.subjectId, it.displayName, 0, "INR") }
    }
    /** What you stand at in all, one line for each currency; the server's own sums. */
    fun net(b: Balances): List<Amount> = b.youAreOwed + b.youOwe.map { it.copy(amountMinor = -it.amountMinor) }
    fun how(s: Standing, upi: String?) = when { s.minor == 0L -> How.Settled; s.minor > 0 -> How.GotIt; upi.isNullOrBlank() || s.currency != "INR" -> How.Spliteco; else -> How.Upi }
    /** What a UPI app opens with: who, how much, and what for. */
    fun upi(id: String, name: String, minor: Long): String { fun e(v: String) = URLEncoder.encode(v, "UTF-8").replace("+", "%20")
        return "upi://pay?pa=${e(id)}&pn=${e(name)}&am=${BigDecimal(kotlin.math.abs(minor)).movePointLeft(2).setScale(2)}&cu=INR&tn=Cookpool" }

    enum class Show(val label: String) { All("All activity"), You("You used"), Others("Others used") }
    /** What a bill does to you: what you paid less what you had. */
    fun mine(b: Bill, me: String?) = b.paidBy.filter { it.splitecoUserId == me }.sumOf { it.amountMinor } - b.usedBy.filter { it.splitecoUserId == me }.sumOf { it.amountMinor }
    /** The bills between you and someone else. */
    fun bills(b: Bills, show: Show = Show.All) = b.activity.filter { val m = mine(it, b.me); when (show) { Show.All -> m != 0L; Show.You -> m < 0; Show.Others -> m > 0 } }
    /** "Dev used · paid by you" */
    fun words(b: Bill, me: String?): String { fun n(p: BillPerson) = if (p.splitecoUserId == me) "You" else p.displayName.trim().substringBefore(' ').ifEmpty { "Someone" }
        return "${Ledger.people(b.usedBy.sortedByDescending { it.splitecoUserId == me }.map(::n))} used · paid by ${Ledger.people(b.paidBy.map(::n)).replaceFirst(Regex("^You"), "you")}" }
}

/** One thing in the inbox. [key] names it for the read marks. */
sealed interface Need { val key: String; val at: String?
    data class Answer(val ask: Ask) : Need { override val key get() = "ask:${ask.id}"; override val at get() = ask.createdAt }
    data class Claim(val dish: InboxDish) : Need { override val key get() = "claim:${dish.id}"; override val at get() = dish.cookedAt }
    /** About today, whenever it was bought. */
    data class Food(val item: InboxStock) : Need { override val key get() = "soon:${item.id}:${item.expiresOn}"; override val at get() = null }
    data class Split(val dish: InboxDish) : Need { override val key get() = "split:${dish.id}"; override val at get() = dish.cookedAt }
    data class Waiting(val ask: Ask) : Need { override val key get() = "mine:${ask.id}"; override val at get() = ask.createdAt }
}
object Needs {
    fun all(inbox: Inbox, mine: List<Ask>): List<Need> = inbox.asks.map { it.ask }.filter { it.state == "pending" }.map { Need.Answer(it) } + inbox.items.mapNotNull { e -> e.dish?.takeIf { e.kind == "claim_dish" }?.let { Need.Claim(it) } } +
        inbox.items.mapNotNull { e -> e.item?.takeIf { e.kind == "use_soon" }?.let { Need.Food(it) } } + inbox.items.mapNotNull { e -> e.dish?.takeIf { e.kind == "finalize_dish" }?.let { Need.Split(it) } } + mine.filter { it.state == "pending" }.map { Need.Waiting(it) }
    fun today(n: Need, today: LocalDate = LocalDate.now()) = n.at?.let { !Day.date(it).isBefore(today) } ?: true
    /** The half portions a claim offers, no more than are left. */
    fun portions(left: Int) = (1..4).filter { it <= left }
    fun half(n: Int) = when { n == 1 -> "½"; n % 2 == 0 -> "${n / 2}"; else -> "${n / 2}½" }
    /** An ask ends by itself after a day: "23 h left", "40 min left". */
    fun left(expiresAt: String, now: Instant = Instant.now()): String { val min = runCatching { Duration.between(now, Instant.parse(expiresAt)) }.getOrNull()?.toMinutes()?.coerceAtLeast(0) ?: return ""; return if (min >= 60) "${minOf(24, (min + 59) / 60)} h left" else "$min min left" }
    /** Read marks stay on this phone, the last 300 of them. */
    fun read(saved: String?) = saved.orEmpty().split('\n').filter { it.isNotEmpty() }.toSet()
    fun mark(read: Set<String>, keys: List<String>) = (read - keys.toSet() + keys).toList().takeLast(300).joinToString("\n")
}
