package store.cookpool.app

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.*
import org.junit.Test
import store.cookpool.app.core.*

class LedgerTest {
    private inline fun <reified T> read(name: String): T = json.decodeFromJsonElement(json.parseToJsonElement(javaClass.getResource("/$name.json")!!.readText()).jsonObject.getValue("data"))
    private val log = read<Txns>("activity").items; private val nila = "usr_9328fb9f092f4863b149a0c1e8affc76"; private val dev = "usr_2cd9776345584a5eba37bbc488e31cf6"
    private fun one(t: Txn, me: String = nila, manages: Boolean = false) = Ledger.entry(t, me, manages)!!
    private fun txn(kind: String, title: String, vararg splits: TxnSplit, source: String? = "item", by: String = nila) = Txn("t", kind = kind, title = title, createdBy = by, sourceKind = source, sourceId = source?.let { "x" }, splits = splits.toList(), occurredAt = "2026-12-24T10:00:00Z")

    @Test fun aDishsFoodSaysWhatItWasFor() { val a = one(log[0]); assertEquals("Basmati rice", a.what); assertEquals("200 g for Tomato Rice", a.amount); assertEquals(-2560L, a.mine); assertTrue(a.dish!!.startsWith("dsh_")); assertEquals(Ledger.FROM_DISH, a.fixed)
        val b = one(log[1]); assertEquals("Eggs, Red onions", b.what); assertEquals("for Nadan Egg Curry", b.amount) }
    @Test fun aUseIsByWhoeverHadIt() { val shared = one(log.first { it.title == "Basmati rice (1300 g)" }); assertEquals(3, shared.who.size); assertEquals(nila, shared.who[0]); assertEquals("1300 g", shared.amount); assertEquals(-5547L, shared.mine)
        val toor = one(log.first { it.title == "Toor dal (200 g)" }); assertEquals(listOf(dev), toor.who); assertEquals(3300L, toor.mine) }
    @Test fun namesWithBracketsAndNotes() { val e = one(txn("use", "Rice (old) (2 cups) · stock check")); assertEquals("Rice (old)", e.what); assertEquals("2 cups · stock check", e.amount); assertEquals(listOf(nila), e.who); assertEquals("Milk", one(txn("waste", "Wasted: Milk (50 ml)")).what); assertEquals("Odd", one(txn("use", "Odd")).what) }
    @Test fun onlyYoursOrAnAdminsAndNeverADishs() { assertNull(one(txn("use", "Milk (1 L)")).fixed); assertEquals(Ledger.NOT_YOURS, one(txn("use", "Milk (1 L)", by = dev)).fixed); assertNull(one(txn("use", "Milk (1 L)", by = dev), manages = true).fixed); assertEquals(Ledger.FROM_DISH, one(txn("dish", "Dal", source = "dish"), manages = true).fixed); assertEquals(Ledger.PAYMENT, one(txn("settlement", "Paid", source = null), manages = true).fixed) }
    @Test fun correctionsAndWhatTheyCorrectedAreOut() { assertNull(Ledger.entry(log[0].copy(reversed = true), nila, true)); assertNull(Ledger.entry(log[0].copy(kind = "reversal"), nila, true)); assertNull(Ledger.entry(log[0].copy(reverses = "x"), nila, true)) }
    @Test fun addedItemsWaitForOlderLines() { val old = KitchenItem("a", name = "Milk", paidBy = dev, createdAt = "2020-01-01T00:00:00.000Z"); assertEquals(log.size + 1, Ledger.all(log, listOf(old), nila, false).size); assertEquals(log.size, Ledger.all(log, listOf(old), nila, false, more = true).size); assertEquals("add-a", Ledger.all(log, listOf(old), nila, false).last().id); assertEquals(log.size, Ledger.all(log + log, emptyList(), nila, false).size) }
    @Test fun filters() { val today = LocalDate.of(2026, 12, 25)
        fun at(d: LocalDate) = d.atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant().toString()
        fun e(id: String, did: Did, who: String, d: Long) = Entry(id, listOf(who), who, did, "Milk $id", "", at(today.minusDays(d)), 1, "INR")
        val all = listOf(e("a", Did.Use, "n", 0), e("b", Did.Add, "d", 1), e("c", Did.Cook, "d", 5))
        fun ids(q: String = "", f: LogFilter = LogFilter()) = Ledger.show(all, q, f, today) { if (it == "d") "Dev Iyer" else "Nila" }.map { it.id }.joinToString("")
        assertEquals("abc", ids()); assertEquals("bc", ids("IYER")); assertEquals("a", ids("milk a")); assertEquals("ac", ids(f = LogFilter(LogFilter.Type.Usage))); assertEquals("b", ids(f = LogFilter(LogFilter.Type.Added))); assertEquals("bc", ids(f = LogFilter(who = "d"))); assertEquals("b", ids(f = LogFilter(day = LogFilter.When.Yesterday))); assertEquals("c", ids(f = LogFilter(day = LogFilter.When.Earlier)))
        assertEquals(0, LogFilter().count); assertEquals(3, LogFilter(LogFilter.Type.Added, "d", LogFilter.When.Today).count) }
    @Test fun people() { assertEquals("You", Ledger.people(listOf("You"))); assertEquals("You and Dev", Ledger.people(listOf("You", "Dev"))); assertEquals("You and 2 others", Ledger.people(listOf("You", "Dev", "Meera"))) }

    private val balances = read<BalancesAnswer>("balances").balances; private val bills = read<Bills>("bills")
    @Test fun whoStandsWhere() { val r = Settling.rows(balances); assertEquals(listOf("Dev Iyer" to -22227L, "Meera Nair" to 0L), r.map { it.name to it.minor }); assertEquals(listOf(Amount("INR", -22227)), Settling.net(balances)) }
    @Test fun settling() { val s = Standing("a", null, "Dev", -5, "INR"); assertEquals(Settling.How.Upi, Settling.how(s, "dev@upi")); assertEquals(Settling.How.Spliteco, Settling.how(s, null)); assertEquals(Settling.How.Spliteco, Settling.how(s.copy(currency = "USD"), "dev@upi")); assertEquals(Settling.How.GotIt, Settling.how(s.copy(minor = 5), "x")); assertEquals(Settling.How.Settled, Settling.how(s.copy(minor = 0), "x")) }
    @Test fun theUpiLink() { assertEquals("upi://pay?pa=dev%40upi&pn=Dev%20%26%20Co&am=222.27&cu=INR&tn=Cookpool", Settling.upi("dev@upi", "Dev & Co", -22227)); assertTrue("&am=5.00&" in Settling.upi("a@b", "A", 500)) }
    @Test fun billsAreYoursWhenTheyMoveYourMoney() { val b = bills.activity; assertEquals(-15500L, Settling.mine(b[0], bills.me)); assertEquals("You used · paid by Dev", Settling.words(b[0], bills.me)); assertEquals("Dev used · paid by you", Settling.words(b[3], bills.me)); assertEquals(0L, Settling.mine(b[1], bills.me))
        val all = Settling.bills(bills); assertFalse(b[1] in all); assertEquals(all.size, Settling.bills(bills, Settling.Show.You).size + Settling.bills(bills, Settling.Show.Others).size) }

    private val now = Instant.parse("2026-12-25T10:00:00Z")
    @Test fun inboxInOrder() { val n = Needs.all(read("inbox"), read<Asks>("asks").mine); val rank = n.map { when (it) { is Need.Answer -> 0; is Need.Claim -> 1; is Need.Food -> 2; is Need.Split -> 3; is Need.Waiting -> 4 } }; assertEquals(rank.sorted(), rank); assertTrue(rank.containsAll(listOf(1, 2, 3))); assertEquals(n.size, n.map { it.key }.toSet().size) }
    @Test fun daysInTheInbox() { val today = LocalDate.of(2026, 12, 25)
        fun a(d: LocalDate) = Need.Answer(Ask("a", createdAt = d.atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant().toString()))
        assertTrue(Needs.today(a(today), today)); assertFalse(Needs.today(a(today.minusDays(1)), today)); assertTrue(Needs.today(Need.Food(InboxStock()), today)) }
    @Test fun halvesAndTimeLeft() { assertEquals(listOf("½", "1", "1½", "2"), Needs.portions(9).map(Needs::half)); assertEquals(listOf(1), Needs.portions(1)); assertEquals("2½", Needs.half(5)); assertEquals("24 h left", Needs.left("2026-12-26T10:00:00Z", now)); assertEquals("2 h left", Needs.left("2026-12-25T11:01:00Z", now)); assertEquals("59 min left", Needs.left("2026-12-25T10:59:00Z", now)); assertEquals("0 min left", Needs.left("2026-12-25T09:00:00Z", now)); assertEquals("", Needs.left("soon", now)) }
    @Test fun readMarks() { assertEquals(setOf("a", "b"), Needs.read(Needs.mark(setOf("a"), listOf("b")))); assertEquals(emptySet<String>(), Needs.read(null)); val many = Needs.read(Needs.mark((1..300).map { "$it" }.toSet(), listOf("new"))); assertEquals(300, many.size); assertTrue("new" in many); assertFalse("1" in many) }
    @Test fun spliteco() { assertTrue(ApiError("x", "", 503).splitecoDown); assertTrue(ApiError("x", "", 404).splitecoDown); assertFalse(ApiError("x", "", 0).splitecoDown); assertFalse(ApiError("x", "", 429).splitecoDown) }
}
