package store.cookpool.app

import org.junit.Assert.*
import org.junit.Test
import store.cookpool.app.core.*

class PantryTest {
    private fun item(name: String = "Milk", dim: String = "volume", bought: Long = 1_000_000, left: Long = bought, price: Long = 6600, worth: Long = price, days: Int? = null, cat: String = "Dairy & Eggs", by: String = "a", m: List<ItemMeasure> = emptyList(), org: String? = "org_1", must: Boolean = false) =
        KitchenItem(name, PantryRef(orgId = org), name, cat, dim, qtyBoughtMilli = bought, qtyLeftMilli = left, priceMinor = price, worthMinor = worth, daysToUseBy = days, kitchenCategory = cat, paidBy = by, measures = m, mustAsk = must)

    @Test fun lowIsUnderAQuarterRounded() { assertTrue(Shelf.low(item(left = 240_000))); assertFalse(Shelf.low(item(left = 245_000))); assertFalse(Shelf.low(item(left = 250_000))) }
    @Test fun zones() { assertTrue(Shelf.inside(Shelf.Zone.First, item(days = 1))); assertTrue(Shelf.inside(Shelf.Zone.First, item(left = 1000))); assertFalse(Shelf.inside(Shelf.Zone.First, item(days = 2))); assertTrue(Shelf.inside(Shelf.Zone.Fridge, item())); assertTrue(Shelf.inside(Shelf.Zone.Dry, item(cat = "Grains"))); assertFalse(Shelf.inside(Shelf.Zone.Dry, item())) }
    @Test fun soonestFirstAndWhatKeepsLast() { val l = listOf(item("Rice", cat = "Grains"), item("Curd", days = 5), item("Milk", days = 1), item("Gone", left = 0))
        assertEquals(listOf("Milk", "Curd", "Rice"), Shelf.show(l, "", null, null) { "" }.map { it.name }); assertEquals(listOf("Rice"), Shelf.show(l, "", null, "Grains") { "" }.map { it.name }); assertEquals(3, Shelf.show(l, "MEERA", null, null) { "Meera" }.size); assertEquals(1, Shelf.show(l, "", Shelf.Zone.First, null) { "" }.size) }

    @Test fun rateIsOfWhatWasBought() { assertEquals(900L, item(price = 4_500, bought = 500_000, left = 20_000, dim = "mass").rate(100_000)) }
    @Test fun costIsTheEngines() { val i = item(price = 1000, bought = 3_000, left = 3_000, dim = "count"); assertEquals(333L, i.cost(1_000)); assertEquals(667L, i.cost(2_000)); assertEquals(1000L, i.cost(3_000)); assertEquals(334L, i.copy(qtyLeftMilli = 1_000, worthMinor = 334).cost(1_000)); assertEquals(0L, i.cost(0)) }
    @Test fun paiseLeftOverGoToTheLargestRemainders() { assertEquals(listOf(34L, 33L, 33L), splitByWeights(100, listOf(1, 1, 1))); assertEquals(listOf(17L, 0L, 83L), splitByWeights(100, listOf(1, 0, 5))); assertEquals(listOf(0L, 0L), splitByWeights(5, listOf(0, 0))) }

    @Test fun unitsAndSteps() { val i = item(); val u = Using.units(i); assertEquals(listOf("ml", "L", "tbsp", "tsp", "cup"), u.map { it.word }); assertEquals(50.0, Using.step(i, u[0]), 0.0); assertEquals(240_000L, Using.milli(i, 1.0, u[4]))
        assertEquals(1000.0, Using.step(i, 980.0, u[0], true), 0.0); assertEquals(50.0, Using.step(i, 100.0, u[0], false), 0.0); assertEquals(50.0, Using.step(i, 50.0, u[0], false), 0.0); assertEquals(0.1, Using.turn(100.0, u[0], u[1]), 0.0) }
    @Test fun aWordOfItsOwnGoesByHalvesThenWholes() { val m = ItemMeasure("m", "onion", "onions", 1, 150_000); val i = item("Onions", "mass", 500_000, m = listOf(m)); val u = Using.units(i).last(); assertEquals("onion", u.word)
        assertEquals(1.0, Using.step(i, 0.5, u, true), 0.0); assertEquals(0.5, Using.step(i, 1.0, u, false), 0.0); assertEquals(3.0, Using.step(i, 3.0, u, true), 0.0); assertEquals("½ onion", Using.said(0.5, m)); assertEquals("1½ onions", Using.said(1.5, m)); assertEquals("1 onion", Using.said(1.0, m)) }
    @Test fun presets() { assertEquals(listOf("tbsp", "ml", "cup", "ml"), Using.presets(item()).map { it.unit }); assertEquals(3, Using.presets(item(dim = "count", bought = 6_000)).size); assertEquals("g", Using.presets(item(dim = "mass", bought = 5_000))[0].unit) }
    @Test fun quickAmountsNeverPassWhatIsLeft() { val i = item(left = 300_000); assertEquals(listOf(100_000L, 200_000L, 300_000L), Using.quick(i, 200_000)); assertEquals(listOf(1_000L, 2_000L), Using.quick(item(dim = "count", bought = 12_000), 1_000)); assertEquals(listOf(50_000L, 100_000L, 200_000L), Using.quick(item(), null)) }
    @Test fun typedAmounts() { assertEquals(1.5, Using.parse("1,5")!!, 0.0); assertNull(Using.parse("0")); assertNull(Using.parse("x")); assertEquals("0.1", Using.text(0.1)) }

    @Test fun theLevelKeepsToItsStepsAndMarks() { val i = item(left = 730_000); assertEquals(50_000L, Level.step(i)); assertEquals(730_000L, Level.at(i, 0.735f)); assertEquals(750_000L, Level.at(i, 0.751f)); assertEquals(1_000_000L, Level.at(i, 1.4f)); assertEquals(0L, Level.at(i, -1f)); assertEquals(600_000L, Level.at(i, 0.61f))
        assertEquals(750_000L, Level.next(i, 730_000, true)); assertEquals(700_000L, Level.next(i, 730_000, false)); assertEquals(730_000L, Level.next(i, 700_000, true)); assertEquals(0L, Level.next(i, 0, false)); assertTrue(Level.mark(i, 250_000)); assertFalse(Level.mark(i, 300_000)) }
    @Test fun countedThingsStepByOne() { assertEquals(1_000L, Level.step(item(dim = "count", bought = 12_000))); assertEquals(500L, Level.step(item(dim = "pack", bought = 2_000))); assertEquals(250L, Level.step(item(dim = "pack", bought = 1_000))) }
    @Test fun whereItWent() { assertEquals("split", Level.gone(item())[0]); assertEquals(listOf("waste"), Level.gone(item(must = true))); assertEquals(listOf("me", "waste"), Level.gone(item(org = null))) }

    @Test fun plurals() { for ((a, b) in listOf("onion" to "onions", "berry" to "berries", "peach" to "peaches", "tomato" to "tomatoes", "Bay leaf" to "Bay leaves", "rice" to "rice", "tray" to "trays", "box" to "boxes")) assertEquals(b, Words.plural(a)) }
    @Test fun wordsAreCheckedAndMade() { val has = listOf(ItemMeasure("m", "cup", "cups", 1, 200_000)); assertEquals("Type a word", Words.problem(" ", has)); assertEquals("Already counted in cups", Words.problem("Cups", has)); assertNotNull(Words.problem("x".repeat(25), has)); assertNull(Words.problem("katori", has))
        assertEquals(1, Words.make("mass", "onion", 150).count); assertEquals(150_000L, Words.make("mass", "onion", 150).amountMilli); val s = Words.make("pack", "slice", 20); assertEquals(20, s.count); assertEquals("20 slices in a pack", Words.row("pack", s)); assertEquals("1 onion ≈ 150 g", Words.row("mass", Words.make("mass", "onion", 150))); assertEquals("1 tray = 12 pcs", Words.row("count", Words.make("count", "tray", 12))) }

    private val who = { id: String -> when (id) { "me" -> "You"; "m" -> "Meera"; else -> "Dev" } }
    private fun said(m: StockMove, vararg more: StockMove) = Past.row(m, listOf(m) + more, item(by = "m"), who).let { it.what to it.by }
    @Test fun historyInWords() {
        assertEquals("You · 100 ml" to null, said(StockMove("1", kind = "use", qtyMilli = 100_000, actor = "me", consumers = listOf("me"))))
        assertEquals("You and Dev · 2 glasses" to "Logged by Dev", said(StockMove("1", kind = "use", label = "2 glasses", actor = "d", consumers = listOf("d", "me"))))
        assertEquals("Meera marked 100 ml wasted" to null, said(StockMove("1", kind = "waste", qtyMilli = 100_000, actor = "m")))
        assertEquals("Stock check · 100 ml used by you" to null, said(StockMove("1", kind = "use", via = "check", qtyMilli = 100_000, actor = "me")))
        assertEquals("You undid a stock check: 50 ml off" to null, said(StockMove("2", kind = "reversal", reverses = "1", qtyMilli = 50_000, actor = "me"), StockMove("1", kind = "adjust", via = "check")))
        assertEquals("Dev · 1 L" to "Asked · approved by Meera", said(StockMove("1", kind = "use", via = "ask", qtyMilli = 1_000_000, actor = "d")))
    }
    @Test fun onlySomeMovesCanBeUndone() { val a = StockMove("a", kind = "use", actor = "me"); val b = StockMove("b", kind = "use", actor = "me"); val paid = StockMove("c", kind = "use", actor = "d", txnId = "t"); val all = listOf(a, b, paid)
        assertTrue(Past.canUndo(a, all, "me", false)); assertFalse(Past.canUndo(b, all, "me", false)); assertFalse(Past.canUndo(paid, all, "me", false)); assertTrue(Past.canUndo(paid, all, "me", true)); assertFalse(Past.canUndo(a.copy(undone = true), all, "me", true)); assertFalse(Past.canUndo(a.copy(kind = "dish"), all, "me", true)) }
}
