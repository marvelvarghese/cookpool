package store.cookpool.app

import org.junit.Assert.*
import org.junit.Test
import store.cookpool.app.core.*

class PanTest {
    private val pan = Pan(half = 8, lines = listOf(PanLine(1, "Rice", price = 10_000, milli = 1000)), kitchen = "org_a").shared(listOf("a", "b", "c"))
    @Test fun sharesOneEach() { assertEquals(mapOf("a" to 2, "b" to 2, "c" to 2), pan.who); assertEquals(2, pan.left); assertEquals(2500, pan.each); assertEquals(1250, pan.part(1)) }
    @Test fun neverMoreThanThereIs() { assertEquals(4, pan.had("a", 9).who["a"]); assertEquals(0, pan.had("a", -1).who["a"]); assertEquals(mapOf("a" to 2, "b" to 1, "c" to 0), pan.makes(3).who); assertEquals(0, pan.makes(3).left) }
    @Test fun everyoneTheSame() { assertEquals(mapOf("a" to 2, "b" to 2, "c" to 2), pan.everyone(listOf("a", "b", "c")).who); assertEquals(mapOf("a" to 4, "b" to 4), pan.everyone(listOf("a", "b")).who); assertEquals(2, pan.makes(2).everyone(listOf("a", "b", "c")).who.values.sum()) }
    @Test fun pieces() { val p = pan.copy(word = "piece"); assertEquals(1250, p.each); assertEquals(mapOf("a" to 1, "b" to 1), p.shared(listOf("a", "b")).who) }
    @Test fun whatIsSent() { val d = pan.copy(name = " ", recipe = "r", claim = true).dish(false, null); assertEquals("Untitled dish", d.name); assertEquals("claims", d.splitMode); assertNull(d.recipeId); assertEquals("1", d.newItems!!.single().quantity); assertEquals("0.25", Pan.decimal(250)); assertEquals("100", Pan.decimal(100_000)); assertEquals("assign", pan.copy(kitchen = PERSONAL_KITCHEN, claim = true).dish(true, null).splitMode) }
    @Test fun takingOut() { assertTrue(pan.set(1, 0).lines.isEmpty()); assertEquals(2, pan.add(PanLine(0, "Salt")).lines.last().key) }
}
