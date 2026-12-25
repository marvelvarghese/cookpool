package store.cookpool.app

import org.junit.Assert.*
import org.junit.Test
import store.cookpool.app.core.*

/** The website's own cases: kitchen-recipes.test.ts, ks-cook.test.ts and ks-cooked.test.ts. */
class CookSumsTest {
    @Test fun amountsFollowTheirUnit() {
        val f = Scale.forMain(1_000_000, 450_000); assertEquals(450, f)
        fun at(m: Long, u: String, by: Int = f) = Scale.line(m, u, by)
        assertEquals(450_000L, at(1_000_000, "kg")); assertEquals(230_000L, at(500_000, "g")); assertEquals(90_000L, at(200_000, "g")); assertEquals(1_000L, at(2_000, "onion")); assertEquals(1_000L, at(2_000, "pcs"))
        assertEquals(2_500L, at(5_000, "tsp")); assertEquals(7_500L, at(15_000, "tbsp")); assertEquals(360_000L, at(720_000, "cup"))
        assertEquals(2_000_000L, at(2_000_000, "ml", 1000)); assertEquals(2_350_000L, at(2_345_000, "g", 1000)); assertEquals(1_230_000L, at(1_234_000, "L", 1000))
        assertEquals(100_000L, at(97_500, "g", 1000)); assertEquals(95_000L, at(97_499, "g", 1000)); assertEquals(1_000_000L, at(995_000, "g", 1000)); assertEquals(1_000_000L, at(1_024_999, "g", 1000)); assertEquals(1_050_000L, at(1_025_000, "g", 1000))
        assertEquals(5_000L, at(1_000, "g", 10)); assertEquals(500L, at(500, "pcs", 10)); assertEquals(10_000L, at(1_000, "kg", 10))
    }
    @Test fun portionsInHalves() {
        fun p(s: Int, f: Int) = Scale.portions(s, f).let { Triple(it.portionsHalf, it.about, it.label) }
        assertEquals(Triple(8, false, "4"), p(8, 1000)); assertEquals(Triple(4, false, "2"), p(8, 500)); assertEquals(Triple(5, true, "about 2½"), p(6, 750)); assertEquals(Triple(4, true, "about 2"), p(8, 450)); assertEquals(Triple(3, false, "1½"), p(3, 1000)); assertEquals(Triple(1, true, "about ½"), p(1, 10))
        assertEquals("1 portion", servings(2)); assertEquals("½ bowl", servings(1, "bowl")); assertEquals("2½ plates", servings(5, "plate")); assertEquals("0 portions", servings(0)); assertEquals("3 pieces", servings(3, "piece")); assertEquals("100 g", servings(2, "g"))
    }
    @Test fun times() { assertEquals(600, Scale.seconds(600, "fixed", 2000)); assertEquals(1200, Scale.seconds(600, "linear", 2000)); assertEquals(840, Scale.seconds(600, "partly", 2000)); assertEquals(60, Scale.seconds(20, "linear", 500)); assertEquals("8:00", clock(480_000)); assertEquals("1:02:04", clock(3_724_000)); assertEquals("0:01", clock(1)); assertEquals("1 h 30 min", span(5400)) }

    private val eggs = RecipeLine(0, "egg", "Eggs", 6000, 6.0, "pcs", isMain = true); private val onion = RecipeLine(1, "onion", "Red onions", 200_000, 200.0, "g"); private val salt = RecipeLine(2, name = "Salt", toTaste = true)
    private val curry = Recipe("r", name = "Curry", servesHalf = 8, lines = listOf(eggs, onion, salt))
    private fun item(id: String, name: String, left: Long, dim: String = "mass", price: Long = 0, bought: Long = left) = KitchenItem(id, name = name, dimension = dim, qtyLeftMilli = left, qtyBoughtMilli = bought, priceMinor = price)
    @Test fun theMainIngredientScalesTheRest() {
        val d = Sizing().set(curry, eggs, 9000); assertEquals(1500, d.factor); assertEquals(300_000L, d.need(onion)); assertNull(d.need(salt))
        val e = d.set(curry, onion, 250_000); assertEquals(1500, e.factor); assertEquals(250_000L, e.need(onion)); assertEquals(200_000L, e.size(1000).need(onion))
        for (n in 1..40) assertEquals(n * 1000L, Sizing().set(curry, eggs, n * 1000L).need(eggs)); assertEquals(500, Scale.near(520)); assertNull(Scale.near(700))
        assertEquals(1000L, Scale.mainStep(6000, "pcs")); assertEquals(50_000L, Scale.mainStep(300_000, "g")); assertEquals(1_000_000L, Scale.mainStep(1_000_000, "kg"))
    }
    @Test fun whatTheKitchenHas() {
        val items = listOf(item("a", "Eggs", 4000, "count", 9600, 12_000), item("b", "Red onions", 150_000, price = 6000, bought = 1_000_000), item("c", "Red onions", 500_000, price = 5000, bought = 500_000))
        val m = RecipeMatch(lines = listOf(LineMatch(0, "short", 120_000, availableMilli = 4000, items = listOf(MatchItem("a", takeMilli = 4000))), LineMatch(1, "short", 4_000_000, availableMilli = 650_000, items = listOf(MatchItem("b", takeMilli = 150_000), MatchItem("c", takeMilli = 500_000))), LineMatch(2, "always")))
        val f = Match.find(curry, items, m.links("")); assertEquals(listOf("short", "have", "always"), f.map { it.status(Sizing().need(it.line)) }); assertEquals(0, Match.missing(f))
        assertEquals(listOf(150_000L, 50_000L), f[1].take(200_000).map { it.second }); assertEquals(900.0 + 500, f[1].cost(200_000), 0.001); assertEquals(4800.0, f[0].cost(6000), 0.001)
        assertEquals(6200L, Sizing().cost(f)); assertEquals(1400L, Sizing(off = setOf(0)).cost(f))
    }
    @Test fun countedAgainstWeighed() { // Two onions of 150 g each: the server says 300 g covers 2.
        val l = RecipeLine(0, name = "Onion", qtyMilli = 2000, quantity = 2.0, unit = "pcs"); val f = Match.find(Recipe(lines = listOf(l)), listOf(item("a", "Onion", 600_000)), RecipeMatch(lines = listOf(LineMatch(0, "short", 40_000, availableMilli = 4000, items = listOf(MatchItem("a", takeMilli = 600_000))))).links(""))[0]
        assertEquals("have", f.status(2000)); assertEquals(300_000L, f.take(2000)[0].second); assertEquals("short", f.status(5000)) }
    @Test fun byNameWithoutTheServer() {
        assertTrue(Match.same("Curd / Yogurt", "Curd")); assertTrue(Match.same("Onion", "Red onions")); assertFalse(Match.same("Eggs", "Milk")); assertFalse(Match.same("Eggs", ""))
        val f = Match.find(curry, listOf(item("a", "Eggs", 12_000, "count"), item("z", "Red onions", 0))); assertEquals(1, Match.missing(f)); assertEquals("missing", f[1].status(1)) }

    private val all = listOf("me", "anu", "manu"); private val dish = Dish(portionsHalf = 8, totalMinor = 10_000)
    @Test fun toTheLastPaisa() { assertEquals(listOf(334L, 333L, 333L), parts(1000, listOf(1, 1, 1))); assertEquals(listOf(334L, 334L, 333L), parts(1001, listOf(1, 1, 1))); assertEquals(listOf(667L, 333L), parts(1000, listOf(2, 1))); assertEquals(listOf(0L, 500L), parts(500, listOf(0, 1)))
        for (t in listOf(1L, 99, 12_345)) for (n in 1..7) assertEquals(t, parts(t, (1L..n).toList()).sum()) }
    @Test fun aSplit() {
        val e = SplitForm.of(dish, all); assertEquals(SplitMode.Equal, e.mode); assertEquals(listOf(3334L, 3333L, 3333L), e.shares(10_000, all).values.toList())
        val u = SplitForm.of(dish.copy(shares = listOf(DishShare(subjectId = "me", exactMinor = 7000), DishShare(subjectId = "anu", exactMinor = 3000))), all); assertEquals(SplitMode.Exact, u.mode); assertEquals(setOf("me", "anu"), u.on)
        val s = e.copy(mode = SplitMode.Servings, servings = mapOf("me" to 2, "anu" to 1, "manu" to 1)); assertEquals(listOf(5000L, 2500L, 2500L), s.shares(10_000, all).values.toList()); assertNull(s.wrong(10_000)); assertEquals(mapOf("me" to 4, "anu" to 2, "manu" to 2), s.halves(8, all)); assertNull(s.halves(10, all))
        val x = SplitForm.of(dish, listOf("me", "anu")).copy(mode = SplitMode.Exact, exact = mapOf("me" to 6000, "anu" to 3000)); assertEquals("₹10 left", x.wrong(10_000)); assertEquals("₹0.50 over", x.copy(exact = mapOf("me" to 6000, "anu" to 4050)).wrong(10_000)); assertNull(x.copy(exact = mapOf("me" to 6000, "anu" to 4000)).wrong(10_000))
        val p = e.copy(mode = SplitMode.Percent); assertNull(p.wrong(10_000)); assertEquals(10_000L, p.shares(10_000, all).values.sum()); assertEquals("0.1% left", p.copy(percent = all.associateWith { 3330 }).wrong(10_000))
        assertEquals(setOf("me"), e.toggle("anu").toggle("manu").toggle("me").on)
    }
    @Test fun wordsOfAStep() {
        assertEquals(Phase.Wait, StepWords.phase("Marinate chicken")); assertEquals(Phase.Off, StepWords.phase("Pressure cook the dal")); assertEquals(Phase.On, StepWords.phase("Fry the onions")); assertEquals(3, StepWords.heat("Stir-fry on high flame")); assertEquals(0, StepWords.heat("Soak the rice")); assertNull(StepWords.heat("Chop the onions"))
        assertEquals("Fry the onions", StepWords.first("Fry the onions (thin), then add")); assertEquals("Fry the onion, garlic and tomato in ghee", StepWords.first("Fry the onion, garlic and tomato in ghee.")); assertEquals("Soak now, ping me", StepWords.startNow("Soak the rice")); assertEquals("Start now, ping me", StepWords.startNow("Leave the dough"))
    }
}
