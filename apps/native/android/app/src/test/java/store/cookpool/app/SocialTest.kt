package store.cookpool.app

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.*
import org.junit.Test
import store.cookpool.app.core.*

class SocialTest {
    private val today = LocalDate.of(2026, 12, 25); private fun noon(d: LocalDate) = d.atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant()
    private fun who(n: String) = Person(n, n.lowercase(), "$n Nair")

    @Test fun ago() { val now = noon(today);
        fun a(s: Long) = Social.ago(now.minusSeconds(s).toString(), now, today)
        assertEquals("now", a(20)); assertEquals("5 min", a(300)); assertEquals("2 h", a(7300)); assertEquals("", Social.ago("?", now, today)); assertFalse(a(86_400).endsWith(" h")) }
    @Test fun figures() { assertEquals(listOf("0", "999", "1,250", "12.4k", "128k", "1.2m"), listOf(0, 999, 1250, 12_449, 128_900, 1_250_000).map(Social::figure)) }
    @Test fun stats() { val s = PostStats(PostSize(1000, PostMain("Onions", 450_000, "g"), 6), 95, 3, PostSteps(8, 9)); assertEquals(listOf("450 g" to "onions", "1 h 35 min" to "cooked", "3 ate" to "this cook", "8 of 9" to "steps"), Social.stats(s)); assertEquals("450 g onions · 1 h 35 min · 3 ate · 8 of 9 steps", Social.line(s)); assertEquals("2½ portions", Social.line(PostStats(PostSize(portionsHalf = 5)))); assertEquals("", Social.line(PostStats())) }
    @Test fun news() {
        fun n(kind: String, vararg w: String, others: Int = 0) = News(kind = kind, actor = who(w[0]), actors = w.map(::who), others = others, post = NewsPost("p", "Egg curry"), recipe = NewsRecipe("r", "Dal"), comment = NewsComment("c", "Roast the spices first, then grind them very finely"))

                assertEquals("Meera, Dev and 10 others said Yum to your Egg curry", Social.news(n("yum", "Meera", "Dev", others = 10))); assertEquals("Meera and Dev said Yum to your Egg curry", Social.news(n("yum", "Meera", "Dev"))); assertEquals("Dev cooked your Dal", Social.news(n("cooked_yours", "Dev"))); assertEquals("Anu commented: “Roast the spices first, then grind them…”", Social.news(n("comment", "Anu"))); assertEquals("Anu started following you", Social.news(n("followed", "Anu"))); assertEquals("Anu accepted your follow request", Social.news(n("follow_accepted", "Anu"))) }
    @Test fun groupsAndRead() {
        fun g(d: Long) = Social.group(noon(today.minusDays(d)).toString(), today)
        assertEquals(listOf("Today", "This week", "This week", "Earlier"), listOf(0L, 1, 6, 7).map(::g)); val now = noon(today); val late = now.plusSeconds(60); assertEquals(late.toString(), Social.readUpTo(listOf(News(at = late.toString()), News(at = "?")), now)); assertEquals(now.toString(), Social.readUpTo(emptyList(), now)) }
    @Test fun exploring() {
        fun r(id: String, miss: Int, short: Int = 0) = Recipe(id, match = MatchSummary(5, missing = miss, short = short))
        val all = listOf(r("a", 2), r("b", 0, 1), r("c", 0), Recipe("d")); assertEquals("cbad", Social.explore(all, false).joinToString("") { it.id }); assertEquals("c", Social.explore(all, true).joinToString("") { it.id })
        assertEquals("Missing curd, onions +1", Social.missing(MatchSummary(missing = 3, missingNames = listOf("Curd / yoghurt", "Onions", "Oil")))); assertEquals("Short of 1", Social.missing(MatchSummary(short = 1))); assertEquals("You have everything", Social.missing(MatchSummary())); assertNull(Social.missing(null)) }
    @Test fun cooksAWeek() {
        fun d(n: Long) = noon(today.minusDays(n)).toString()
        assertEquals(listOf(1, 0, 0, 0, 0, 0, 1, 2), Social.weeks(listOf(d(0), d(6), d(7), d(55), d(56)), today)) }
    @Test fun savedOrMine() { assertEquals("Only me", Social.who(Recipe(visibility = "only_me"))); assertEquals("Public · saved by 3", Social.who(Recipe(visibility = "link", listed = true, savedBy = 3))); assertEquals("Saved from Anu", Social.who(Recipe(source = RecipeSource("r", "u", "Anu")))); assertEquals("Saved from CookPool", Social.who(Recipe(source = RecipeSource("r")))) }

    @Test fun handles() { assertEquals("nila.cooks", Handles.clean(" @Nila.Cooks ")); assertNull(Handles.problem("nila.cooks_1")); for (h in listOf("ab", ".nila", "nila.", "ni..la", "nila-m", "x".repeat(21))) assertEquals(h, "handle_shape", Handles.problem(h)); for (h in listOf("me", "admin", "cookpool.team")) assertEquals("handle_reserved", Handles.problem(h)); assertEquals("@anu is taken", Handles.words("anu", "handle_taken")) }
    @Test fun names() { assertEquals("Nila Menon", Names.clean("  Nila \n Menon ")); assertNotNull(Names.problem("  ")); assertNotNull(Names.problem("x".repeat(81))); assertNull(Names.problem("Nila")); assertEquals("Test Person", Names.guess("test.person+x@example.com")); assertEquals("", Names.guess("42@example.com")) }
    @Test fun connecting() { val id = "a".repeat(43); assertEquals(id, Connect.req("https://cookpool.store/connect?x=1&req=$id#y")); assertNull(Connect.req("/connect?req=short")); assertNull(Connect.req("/connect")); assertTrue(Connect.safe("https://claude.ai/back?code=1")); assertTrue(Connect.safe("claude://back")); for (u in listOf("javascript:alert(1)", "Data:text/html,x", "file:///x", "intent://x", "content://x", "nothing", "")) assertFalse(u, Connect.safe(u))
        assertEquals("An assistant", ConnectAsk().name); assertEquals("Returns to claude.ai", ConnectAsk(redirectHost = "claude.ai").back); assertFalse("sps" in NewAssistant(token = "sps_dlg_x").toString()) }
}
