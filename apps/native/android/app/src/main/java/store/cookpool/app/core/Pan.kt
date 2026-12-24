package store.cookpool.app.core

import java.math.BigDecimal
import kotlin.math.*
import kotlinx.serialization.Serializable

/** Something in the dish. With [item] it comes from a kitchen; with [price] it was bought just now; with neither it is only written down. [milli] null is to taste. [ask] is the question its owner still has to answer. */
@Serializable data class PanLine(val key: Int, val name: String, val item: KitchenItem? = null, val milli: Long? = null, val unit: String = "pcs", val line: Int? = null, val ask: String? = null, val price: Long? = null, val category: String = "Pantry") {
    val cost get() = price?.toDouble() ?: if (item == null || item.mustAsk || milli == null) 0.0 else item.costOf(milli)
}
/** What's in the dish, before it is one: kept on the phone until it is posted or discarded. [draft] is the recipe's size it was made from. [who] is in half portions, as [half] is. */
@Serializable data class Pan(val name: String = "", val recipe: String = "", val draft: Sizing = Sizing(), val half: Int = 4, val word: String = "portion", val kitchen: String = PERSONAL_KITCHEN, val lines: List<PanLine> = emptyList(), val claim: Boolean = false, val who: Map<String, Int> = emptyMap(), val save: Boolean = false, val touched: Boolean = false, val at: Long = 0) {
    val total get() = lines.sumOf { it.cost }.roundToLong()
    /** Whole servings, or pieces, which the server counts one by one. */
    val step get() = if (word == "piece") 1 else 2
    val each get() = (total.toDouble() * step / half).roundToLong()
    fun part(half: Int) = (total.toDouble() * half / this.half).roundToLong()
    val left get() = half - who.values.sum()
    fun add(l: PanLine) = copy(lines = lines + l.copy(key = (lines.maxOfOrNull { it.key } ?: 0) + 1), touched = true)
    fun set(key: Int, milli: Long) = copy(lines = if (milli <= 0) lines.filter { it.key != key } else lines.map { if (it.key == key) it.copy(milli = milli) else it }, touched = true)
    fun makes(n: Int): Pan { var over = who.values.sum() - n; return copy(half = n, touched = true, who = if (over <= 0) who else who.entries.reversed().associate { (k, v) -> val off = min(v, max(0, over)); over -= off; k to v - off }.entries.reversed().associate { it.key to it.value }) }
    /** One each while there is enough, the first people first. */
    fun shared(people: List<String>): Pan { var rest = half; return copy(who = people.associateWith { val n = min(step, rest); rest -= n; n }) }
    /** Everyone the same, as far as halves go. */
    fun everyone(people: List<String>) = if (people.isEmpty()) this else copy(who = people.associateWith { half / people.size }.let { w -> if (half >= people.size) w else shared(people).who }, touched = true)
    fun had(id: String, n: Int) = copy(who = who + (id to n.coerceIn(0, (who[id] ?: 0) + left)), touched = true)

    fun dish(own: Boolean, log: List<StepLog>?) = NewDish(name.trim().ifEmpty { "Untitled dish" }.take(120), kitchen.takeIf { it != PERSONAL_KITCHEN }, half, if (claim && kitchen != PERSONAL_KITCHEN) "claims" else "assign",
        ingredients = lines.filter { it.item != null && !it.item.mustAsk && (it.milli ?: 0) > 0 }.map { UseInDish(it.item!!.id, decimal(it.milli!!), it.item.base, recipeLine = it.line.takeIf { own }) }.take(30),
        newItems = lines.filter { it.price != null }.map { BuyForDish(it.name, decimal(it.milli ?: 1000), it.unit, it.price!!, it.category) }.ifEmpty { null },
        recipeId = recipe.takeIf { own }, recipeFactorMilli = draft.factor.takeIf { own }, servingWord = word.takeIf { it != "portion" }, stepLog = log.takeIf { own })

    companion object {
        fun decimal(milli: Long): String = BigDecimal(milli).movePointLeft(3).stripTrailingZeros().toPlainString()
        /** A recipe at its size: each ticked line out of the items that have it. One item is never promised twice. */
        fun of(r: Recipe, d: Sizing, found: List<Found>, kitchen: String): Pan {
            val left = HashMap<String, Long>(); var key = 0; val lines = found.filter { it.line.position !in d.off }.flatMap { f ->
                val need = d.need(f.line); var want = if (need == null) 0 else (need * f.ratio).roundToLong()
                val took = f.items.mapNotNull { i -> val n = min(want, left[i.id] ?: i.qtyLeftMilli); if (n <= 0) null else { want -= n; left[i.id] = (left[i.id] ?: i.qtyLeftMilli) - n; PanLine(++key, i.name, i, n, i.base, f.line.position, category = i.category) } }
                took.ifEmpty { listOf(PanLine(++key, f.line.name, milli = need, unit = f.line.unit ?: "pcs", line = f.line.position)) } }
            return Pan(r.name, r.id, d, Scale.portions(r.servesHalf, d.factor).portionsHalf.let { max(2, (it + 1) / 2 * 2) }.coerceAtMost(200), kitchen = kitchen, lines = lines)
        }
        fun kept(): Pan? = Prefs.text("cook.pan")?.let { runCatching { json.decodeFromString<Pan>(it) }.getOrNull() }
        fun keep(p: Pan?) = Prefs.text("cook.pan", p?.let { json.encodeToString(it) })
    }
}
