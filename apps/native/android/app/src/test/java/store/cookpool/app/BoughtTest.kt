package store.cookpool.app

import org.junit.Assert.*
import org.junit.Test
import store.cookpool.app.core.*

class BoughtTest {
    @Test fun aPhotoIsTriedSmallerAndSmaller() { val t = BillPhoto.tries(3000, 4000); assertEquals(BillPhoto.Try(900, 1200, 80), t[0]); assertEquals(50, t[3].quality); assertEquals(960, t[4].height); assertTrue(t.all { maxOf(it.width, it.height) >= 600 }); assertEquals(BillPhoto.Try(300, 400, 80), BillPhoto.tries(300, 400)[0]); assertEquals(4, BillPhoto.tries(300, 400).size) }
    @Test fun theLimitIsInBase64() { assertTrue(BillPhoto.fits(1_125_000)); assertFalse(BillPhoto.fits(1_125_001)) }

    @Test fun extras() { val e = Extras.of(Receipt(adjustments = listOf(ReceiptAdjustment("tax", "GST", 1800), ReceiptAdjustment("charge", "Bag", 500), ReceiptAdjustment("discount", "Off", 1000), ReceiptAdjustment("roundoff", "", -20)))); assertEquals(Extras(2300, -1000, -20), e); assertTrue(e.asks); assertEquals(1280L, e.taken(true, true)); assertEquals(-1000L, e.taken(false, true)); assertFalse(Extras(round = 30).asks) }
    @Test fun spreadByPrice() { assertEquals(listOf(110L, 220L), Extras.spread(listOf(100, 200), 30)); assertEquals(listOf(2L, 1L), Extras.spread(listOf(0, 0), 3)); assertEquals(listOf(90L, 180L), Extras.spread(listOf(100, 200), -30)); assertEquals(listOf(0L, 0L), Extras.spread(listOf(100, 200), -900)); assertEquals(listOf(100L), Extras.spread(listOf(100), 0)) }
    @Test fun spreadLosesNothing() { val p = listOf(6600L, 4500, 4500, 1500, 9600); for (by in listOf(1840L, 1, -777, -26_699)) assertEquals(p.sum() + by, Extras.spread(p, by).sum()) }

    @Test fun units() { assertEquals("kg", Units.read("Kgs")); assertEquals("L", Units.read("ltr")); assertEquals("pcs", Units.read("Nos")); assertNull(Units.read("bunch")); assertEquals("1.5", Units.number(1_500_000, "kg")); assertEquals("1 pc", Units.text(1_000, "pcs")); assertEquals("1 dozen", Units.text(12_000, "dozen")); assertNull(Units.text(null, "g")); assertEquals(1_500_000L, Units.milli(1.5, "L")) }
    @Test fun moneyAsTyped() { assertEquals(4750L, paise("47,5")); assertNull(paise("4a")); assertNull(paise("-1")); assertEquals("47.50", typed(4750)); assertEquals("60", typed(6000)); assertEquals("0.05", typed(5)) }

    private fun low(p: Long?) = ShoppingLine("s1", "Coconut oil", 1_000_000, "ml", p, staple = Staple("s1", "Coconut oil", status = "low")); private val hand = ShoppingLine("h1", "Ginger", null, null, null, item = ShoppingItem("h1", "Ginger", addedBy = "me"))
    @Test fun reasons() { val who = { id: String -> if (id == "me") "You" else "Meera" }; assertEquals("Running low", Shop.reason(low(1), who)); assertEquals("Added by You", Shop.reason(hand, who)); assertEquals("Expired", Shop.reason(ShoppingLine("h", "Milk", null, null, null, item = ShoppingItem(reason = "Expired")), who)) }
    @Test fun anAlwaysHaveThingNeedsItsPrice() { assertEquals("Coconut oil", Shop.unpriced(listOf(hand, low(null)), true)?.name); assertNull(Shop.unpriced(listOf(low(null)), false)); assertNull(Shop.unpriced(listOf(hand, low(5)), true)) }
    @Test fun ticksAreKept() { val t = setOf(Shop.tick("org_1", low(1)), Shop.tick("personal", hand)); assertEquals(t, Shop.ticks(Shop.save(t))); assertTrue(Shop.ticks(null).isEmpty()) }

    private val list = listOf(BoughtLine.of("org_1", low(31_000)), BoughtLine.of("org_1", hand))
    private fun bill(vararg l: ReceiptLine) = l.mapIndexed { i, x -> BoughtLine.of(x, i, listOf("org_1", "personal")) }
    @Test fun aBillFillsInTheList() { val r = Buying.read(list, bill(ReceiptLine("GINGER 100G", "Ginger fresh", quantity = 100.0, unit = "gm", priceMinor = 2000, confidence = "sure"), ReceiptLine("SOAP", "Dish soap", priceMinor = 4400, confidence = "check", reason = "not_food"), ReceiptLine("PNR", null, confidence = "check", reason = "unclear")))
        assertEquals(4, r.size); assertEquals("100", r[1].quantity); assertEquals("g", r[1].unit); assertEquals("20", r[1].price); assertTrue(r[1].on); assertEquals("Not food", r[2].check); assertFalse(r[2].on); assertEquals("Name it", r[3].check)
        // Another photo takes the first one's lines away again.
        assertEquals(3, Buying.read(r, bill(ReceiptLine("Milk", "Milk", confidence = "sure"))).size) }
    @Test fun onlyTheBillsOwnLinesCarryItsTax() { val r = Buying.read(list, bill(ReceiptLine("Ginger", "Ginger", priceMinor = 1000, confidence = "sure"))); assertEquals(listOf(31_000L, 1_100L), Buying.prices(r, 100)) }
    @Test fun whatStopsASave() { val g = "org_1"; assertNotNull(Buying.problem(emptyList(), emptyList(), g, "use")); val free = listOf(list[0].copy(price = "")); assertEquals("Coconut oil needs a price. It’s split equally", Buying.problem(free, listOf(0), g, "eq")); assertNull(Buying.problem(free, listOf(0), g, "use")); assertNotNull(Buying.problem(listOf(list[1].copy(quantity = "x")), listOf(0), g, "use")) }
    @Test fun whereLinesGo() { assertEquals("personal", Buying.goes(list[0].copy(kitchen = "org_1"), "org_1", "me")); assertEquals("org_2", Buying.goes(list[0].copy(kitchen = "org_2"), "org_1", "use")); assertFalse(Buying.equally(list[0].copy(kitchen = "org_2"), "org_1", "eq")); assertFalse(Buying.equally(list[1], "org_1", "eq")) }
    @Test fun undoSaysWhatStayed() { assertEquals("Undone. 2 items are taken off", Buying.undone(listOf("a", "b"), emptyList())); assertEquals("Milk was used already, so it stays. Curd is taken off", Buying.undone(listOf("Curd"), listOf("Milk"))) }
}
