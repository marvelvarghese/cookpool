package store.cookpool.app.core

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import kotlinx.serialization.Serializable

// The community's words and small rules, as community-*.ts on the website has them, and what an assistant asks for.

object Social {
    /** Address of a profile, to copy. */
    fun profileUrl(handle: String) = "https://cookpool.store/u/$handle"
    /** "now", "5 min", "2 h", then the day. */
    fun ago(iso: String, now: Instant = Instant.now(), today: LocalDate = LocalDate.now()): String { val at = runCatching { Instant.parse(iso) }.getOrNull() ?: return ""; val s = Duration.between(at, now).seconds
        return if (s < 60) "now" else if (s < 3600) "${s / 60} min" else if (Day.date(iso) == today) "${s / 3600} h" else Day.label(Day.date(iso)) }
    /** 12.4k, 1.2m: for the four figures of a profile. */
    fun figure(n: Int): String { fun cut(by: Int, w: String) = BigDecimal(n).divide(BigDecimal(by)).setScale(if (n < by * 100) 1 else 0, RoundingMode.DOWN).stripTrailingZeros().toPlainString() + w
        return if (n < 1000) "$n" else if (n < 10_000) String.format(Locale.US, "%,d", n) else if (n < 1_000_000) cut(1000, "k") else cut(1_000_000, "m") }
    fun halves(half: Int) = if (half == 1) "½" else "${half / 2}${if (half % 2 == 1) "½" else ""}"
    fun minutes(m: Int) = if (m < 60) "$m min" else "${m / 60} h" + if (m % 60 == 0) "" else " ${m % 60} min"
    /** What the cook chose to show, as figure and label. */
    fun stats(s: PostStats): List<Pair<String, String>> = listOfNotNull(
        s.size?.let { z -> z.main?.let { Qty.text(it.qtyMilli, it.unit) to it.name.lowercase() } ?: (halves(z.portionsHalf) to if (z.portionsHalf <= 2) "portion" else "portions") },
        s.minutes?.let { minutes(it) to "cooked" }, s.ate?.let { "$it ate" to "this cook" }, s.steps?.let { "${it.done} of ${it.total}" to "steps" },
    )
    /** The same in one line, over the photo. */
    fun line(s: PostStats) = stats(s).joinToString(" · ") { (a, b) -> if (b == "cooked" || b == "this cook") a else "$a $b" }
    /** Only with what the post's own cook shared: "Steps took Anu 48 min · yours usually 55 min". */
    fun compare(p: Post): String? { val c = p.stepCompare ?: return null; val took = p.stats.minutes ?: return null; return "Steps took ${if (p.mine) "you" else p.author?.let { first(it.name, it.handle) } ?: "them"} ${minutes(took)} · yours usually ${minutes(c.usualMinutes)}" }
    fun first(name: String, handle: String) = name.trim().substringBefore(' ').ifEmpty { "@$handle" }
    fun audience(a: String) = when (a) { "public" -> "Public"; "me" -> "Just me"; else -> "Followers" }

    private fun who(n: News): String { val names = n.actors.ifEmpty { listOf(n.actor) }.map { first(it.name, it.handle) }
        return if (n.others > 0) "${names.joinToString()} and ${n.others} ${if (n.others == 1) "other" else "others"}" else if (names.size == 1) names[0] else names.dropLast(1).joinToString() + " and " + names.last() }
    fun quote(t: String): String { val one = t.replace(Regex("\\s+"), " ").trim(); return if (one.length <= 40) one else one.take(39).trimEnd() + "…" }
    fun news(n: News): String { val it = n.post?.title ?: n.recipe?.name ?: "post"; return who(n) + " " + when (n.kind) {
        "yum" -> "said Yum to your $it"; "comment" -> n.comment?.let { c -> "commented: “${quote(c.body)}”" } ?: "commented on your $it"
        "cooked_yours" -> "cooked your ${n.recipe?.name ?: it}"; "saved_yours" -> "saved your ${n.recipe?.name ?: "recipe"}"; "follow_accepted" -> "accepted your follow request"; else -> "started following you" } }
    fun group(iso: String, today: LocalDate = LocalDate.now()): String { val d = Day.date(iso); return if (!d.isBefore(today)) "Today" else if (!d.isBefore(today.minusDays(6))) "This week" else "Earlier" }
    /** Everything seen is read, even if this phone's clock is behind. */
    fun readUpTo(all: List<News>, now: Instant = Instant.now()): String = (all.mapNotNull { runCatching { Instant.parse(it.at) }.getOrNull() } + now).max().toString()

    val kinds = listOf(null to "All", "breakfast" to "Breakfast", "dal_curry" to "Dal & curry", "rice" to "Rice", "roti" to "Roti", "snack" to "Snacks", "sweet" to "Sweet", "drink" to "Drinks")
    /** Fewest things missing first, then fewest short, then as the server has them. */
    fun explore(all: List<Recipe>, canMake: Boolean) = all.filter { !canMake || it.match?.let { m -> m.missing == 0 && m.short == 0 } == true }.sortedWith(compareBy({ it.match?.missing ?: Int.MAX_VALUE }, { it.match?.short ?: 0 }))
    fun missing(m: MatchSummary?): String? = when { m == null -> null; m.missing > 0 -> { val n = m.missingNames.take(2).map { it.substringBefore('/').trim().lowercase() }; if (n.isEmpty()) "Missing ${m.missing}" else "Missing " + n.joinToString() + if (m.missing > n.size) " +${m.missing - n.size}" else "" }; m.short > 0 -> "Short of ${m.short}"; else -> "You have everything" }
    /** Dishes a week for eight weeks, the last one ending today. */
    fun weeks(cooked: List<String>, today: LocalDate = LocalDate.now()): List<Int> { val out = IntArray(8); for (c in cooked) { val days = today.toEpochDay() - Day.date(c).toEpochDay(); if (days in 0..55) out[7 - (days / 7).toInt()]++ }; return out.toList() }

    fun who(r: Recipe) = when { r.source?.recipeId != null -> "Saved from ${r.source.ownerName?.ifBlank { null } ?: "CookPool"}"; r.listed -> "Public"; r.visibility == "only_me" -> "Only me"; r.visibility == "link" -> "Anyone with the link"; else -> "My groups" } + if (r.savedBy > 0) " · saved by ${r.savedBy}" else ""
}

object Handles {
    private val reserved = setOf("admin", "support", "help", "about", "settings", "me", "you", "explore", "search", "api", "www")
    fun clean(t: String) = t.trim().removePrefix("@").lowercase()
    /** handle_shape, handle_reserved or null, before the server is asked. */
    fun problem(h: String) = if (h in reserved || h.startsWith("cookpool")) "handle_reserved" else if (!h.matches(Regex("[a-z0-9_.]{3,20}")) || h.startsWith('.') || h.endsWith('.') || ".." in h) "handle_shape" else null
    fun words(h: String, reason: String?) = when (reason) { "handle_reserved" -> "@$h is reserved"; "handle_taken" -> "@$h is taken"; else -> "3 to 20 small letters, numbers, dots" }
}
object Names {
    const val MAX = 80
    fun clean(t: String) = t.replace(Regex("\\s+"), " ").trim()
    fun problem(t: String) = clean(t).let { if (it.isEmpty()) "Type a name first" else if (it.length > MAX) "Keep it to $MAX characters" else null }
    /** A first guess from an address: "nila.menon@…" is Nila Menon. */
    fun guess(email: String) = email.substringBefore('@').substringBefore('+').split('.', '_', '-').map { it.filter(Char::isLetter) }.filter { it.isNotEmpty() }.joinToString(" ") { it.replaceFirstChar(Char::uppercase) }
}

/** An assistant asking to be let in: what cookpool-mcp-worker keeps for ten minutes. Everything but [req] is the assistant's own word. */
@Serializable data class ConnectAsk(val req: String = "", val clientId: String = "", val clientName: String = "", val clientDomain: String? = null, val redirectHost: String = "", val redirectIsLoopback: Boolean = false, val requestedScopes: List<String> = emptyList(), val expiresAt: String = "") {
    val name get() = Names.clean(clientName).ifEmpty { clientId.trim() }.ifEmpty { "An assistant" }.take(80)
    val back get() = if (redirectIsLoopback) "Returns to an app on this computer ($redirectHost)" else "Returns to $redirectHost"
}
@Serializable data class ConnectBack(val redirectTo: String = "")
@Serializable data class NewAssistant(val delegation: Assistant = Assistant(), val token: String = "") { override fun toString() = "NewAssistant" }
object Connect {
    /** Where assistants connect. A build for a server on this machine has none of its own unless one is running there: it never reaches for the real one. */
    const val LIVE = "https://cookpool-mcp-worker-prod.cookpool.workers.dev"
    const val LOCAL = "http://10.0.2.2:8790"
    data class Scope(val id: String, val title: String, val note: String, val on: Boolean)
    val scopes = listOf(Scope("kitchen.read", "Read your kitchen", "Items, recipes and your shopping list", true), Scope("money.read", "See your balances", "Who owes whom", false), Scope("timers.write", "Set cooking timers", "They ring on this phone", true), Scope("suggest.write", "Suggest uses and purchases", "You confirm each one", true))
    /** The request's id in the address someone was sent here with, or null when there can't be one. */
    fun req(url: String) = Regex("[?&]req=([^&#]*)").find(url)?.groupValues?.get(1)?.takeIf { it.matches(Regex("[A-Za-z0-9_-]{32,64}")) }
    /** An assistant's own app may use its own scheme; nothing that runs or reads here. */
    fun safe(to: String) = Regex("^([a-z][a-z0-9+.-]*):", RegexOption.IGNORE_CASE).find(to)?.groupValues?.get(1)?.lowercase()?.let { it !in setOf("javascript", "data", "vbscript", "blob", "file", "content", "intent", "android-app") } ?: false
    fun used(a: Assistant): String { val d = Day.date(a.createdAt); val days = LocalDate.now().toEpochDay() - d.toEpochDay()
        return "Connected " + (if (days in 2..6) "$days days ago" else if (days in 0..1) Day.label(d).lowercase() else "on ${Day.label(d)}") + " · " + (a.lastUsedAt?.let { "last used " + Social.ago(it).let { w -> if (w == "now") "just now" else if (w.endsWith(" min") || w.endsWith(" h")) "$w ago" else w.replaceFirstChar(Char::lowercase) } } ?: "not used yet") }
}

suspend fun Api.connectAsk(req: String): ConnectAsk = get("/connect/request", "req" to req)
suspend fun Api.connectDone(req: String, a: NewAssistant): ConnectBack = send("POST", "/connect/complete", fields("req" to req, "delegationId" to a.delegation.id, "token" to a.token), null)
suspend fun Api.connectNo(req: String) { call("POST", "/connect/deny", emptyList(), fields("req" to req), null) }
suspend fun Api.letIn(a: ConnectAsk, scopes: List<String>, key: String): NewAssistant = send("POST", "/v1/auth/delegations", fields("scopes" to scopes, "clientName" to a.name, "clientId" to a.clientId, "requestId" to a.req), key)
