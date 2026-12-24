package store.cookpool.app.core

import java.math.BigInteger
import kotlin.math.*

// The kitchen's sums, ported from the website's components/kitchen (ks-pantry, item-use, quick-use, stock-check, measures) with no Android in them.
// They preview; what is logged is the server's.

/** What the Kitchen tab shows, and in which order. */
object Shelf {
    enum class Zone(val label: String) { First("Use first"), Fridge("Fridge"), Dry("Dry pantry") }
    /** The chips after All and Low. */
    val categories = listOf("Produce", "Dairy & Eggs", "Grains", "Proteins", "Pantry")
    const val LOW = "Low"
    /** Under a quarter left, as the website's kitchen tab counts it. */
    fun low(i: KitchenItem) = i.qtyBoughtMilli > 0 && (i.qtyLeftMilli * 100.0 / i.qtyBoughtMilli).roundToInt() < 25
    fun soon(i: KitchenItem) = (i.daysToUseBy ?: 99) <= 1
    fun inside(z: Zone, i: KitchenItem) = when (z) { Zone.First -> low(i) || soon(i); Zone.Fridge -> i.kitchenCategory in listOf("Produce", "Dairy & Eggs", "Proteins", "Cooked"); Zone.Dry -> i.kitchenCategory in listOf("Grains", "Pantry") }
    /** [chip] is null for all, LOW or a category. Soonest use-by first; what keeps comes last. */
    fun show(all: List<KitchenItem>, q: String, zone: Zone?, chip: String?, buyer: (String) -> String): List<KitchenItem> { val find = q.trim().lowercase()
        return all.filter { i -> i.qtyLeftMilli > 0 && (zone == null || inside(zone, i)) && (chip == null || (if (chip == LOW) low(i) else i.kitchenCategory == chip)) &&
            (find.isEmpty() || find in "${i.name} ${i.category} ${i.kitchenCategory} ${i.tag ?: ""} ${i.note ?: ""} ${buyer(i.paidBy)}".lowercase()) }.sortedBy { it.daysToUseBy ?: Int.MAX_VALUE }
    }
}

/** round(a × b / c), halves up, however big a × b is. */
private fun share(a: Long, b: Long, c: Long): Long = BigInteger.valueOf(a).multiply(BigInteger.valueOf(b)).shiftLeft(1).add(BigInteger.valueOf(c)).divide(BigInteger.valueOf(c).shiftLeft(1)).toLong()
/** What [milli] of it cost, however much is left. */
fun KitchenItem.rate(milli: Long): Long = if (qtyBoughtMilli <= 0) 0 else share(priceMinor, milli, qtyBoughtMilli)
/** What using [milli] of it costs (the engine's costOfUse): the last of it costs whatever is left of the price. */
fun KitchenItem.cost(milli: Long): Long = when { milli <= 0 || qtyBoughtMilli <= 0 -> 0; milli >= qtyLeftMilli -> worthMinor; else -> min(share(priceMinor, milli, qtyBoughtMilli), worthMinor) }

/** Splits [total] by [weights]: each share is floored, and the paise left over go to the largest remainders, the earlier first (splitByWeights in the kitchen engine). */
fun splitByWeights(total: Long, weights: List<Long>): List<Long> {
    val sum = weights.sum(); if (sum <= 0) return weights.map { 0L }
    val all = weights.map { BigInteger.valueOf(total).multiply(BigInteger.valueOf(it)).divideAndRemainder(BigInteger.valueOf(sum)) }
    val out = all.map { it[0].toLong() }.toMutableList(); var left = total - out.sum()
    for (i in all.indices.sortedByDescending { all[it][1] }) { if (left <= 0) break; if (weights[i] > 0) { out[i]++; left-- } }
    return out
}

/** Choosing how much to use. */
object Using {
    /** A unit to count in: [milli] thousandths of the item's base unit make one. [measure] is one of the item's own words. */
    data class In(val word: String, val milli: Double, val measure: ItemMeasure? = null)
    data class Pick(val count: Double, val unit: String)

    fun units(i: KitchenItem): List<In> = when (i.base) {
        "ml" -> listOf(In("ml", 1e3), In("L", 1e6), In("tbsp", 15e3), In("tsp", 5e3), In("cup", 240e3))
        "g" -> listOf(In("g", 1e3), In("kg", 1e6), In("tbsp", 15e3), In("tsp", 5e3), In("cup", 150e3))
        else -> listOf(In(i.base, 1e3))
    }.filter { u -> i.measures.none { it.one.equals(u.word, true) } } + i.measures.filter { it.count > 0 && it.amountMilli > 0 }.map { In(it.one, it.amountMilli.toDouble() / it.count, it) }
    fun presets(i: KitchenItem): List<Pick> = when {
        i.base == "ml" -> listOf(Pick(1.0, "tbsp"), Pick(100.0, "ml"), Pick(1.0, "cup"), Pick(500.0, "ml"))
        i.base == "g" && i.qtyBoughtMilli > 10_000 -> listOf(Pick(50.0, "g"), Pick(100.0, "g"), Pick(1.0, "cup"), Pick(250.0, "g"))
        else -> listOf(Pick(1.0, i.base), Pick(2.0, i.base), Pick(3.0, i.base))
    }
    fun step(i: KitchenItem, u: In): Double = when {
        u.measure != null || u.word in listOf("tbsp", "tsp", "cup") || i.pieces -> 1.0
        u.word == "kg" || u.word == "L" -> 0.1
        i.qtyBoughtMilli >= 500_000 -> 50.0
        i.qtyBoughtMilli > 10_000 -> 10.0
        i.base == "g" -> 0.1
        else -> 1.0
    }
    /** What [count] of [u] takes. Within rounding of all that is left, it is all that is left. */
    fun milli(i: KitchenItem, count: Double, u: In): Long { val m = (count * u.milli).roundToLong(); return if (abs(m - i.qtyLeftMilli) <= 1) i.qtyLeftMilli else m }
    /** One step up or down, never under the smallest nor past what is left. The item's own words go by halves below one. */
    fun step(i: KitchenItem, count: Double, u: In, up: Boolean): Double {
        val s = step(i, u); val most = i.qtyLeftMilli / u.milli
        if (u.measure != null) { val top = floor(most * 2 + 1e-6) / 2; val to = if (up) (if (count < 1) count + 0.5 else count + 1) else if (count <= 1) 0.5 else count - 1; return to.coerceIn(min(0.5, top), max(0.5, top)) }
        val to = if (up) count + s else if (count - s <= 0) min(s, count) else count - s
        return tidy(if (to * u.milli > i.qtyLeftMilli) most else to)
    }
    /** The same amount in another unit. */
    fun turn(count: Double, from: In, to: In): Double { val c = count * from.milli / to.milli; return if (to.measure != null) (c * 2).roundToLong().coerceAtLeast(1) / 2.0 else tidy(c).let { if (it <= 0) 0.1 else it } }
    fun tidy(v: Double) = (v * 1000).roundToLong() / 1000.0
    fun parse(text: String): Double? = text.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 && it < 1e7 }
    fun text(v: Double): String = quantity((v * 1000).roundToLong())
    /** "2 onions", "½ cup". */
    fun said(count: Double, m: ItemMeasure): String { val h = (count * 2).roundToLong(); val whole = h / 2; return "${if (whole == 0L) "½" else "$whole" + if (h % 2 == 1L) "½" else ""} ${if (h <= 2) m.one else m.many}" }
    /** The page's three quick amounts: half the usual, the usual, twice it; never more than is left. */
    fun quick(i: KitchenItem, usual: Long?): List<Long> { val u = usual?.takeIf { it > 0 } ?: guess(i)
        return listOf(u / 2, u, u * 2).map { val x = if (i.pieces) ((it / 1000.0).roundToLong() * 1000).coerceAtLeast(1000) else it; min(x, i.qtyLeftMilli) }.filter { it > 0 }.distinct() }
    /** Before there is a usual: one piece, or about a tenth of what was bought in round figures. */
    fun guess(i: KitchenItem): Long { if (i.pieces) return 1_000; val tenth = i.qtyBoughtMilli / 10; return listOf(500_000L, 250_000, 200_000, 100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000).firstOrNull { it <= tenth } ?: 1_000 }
}

/** The level check: how full it really is. */
object Level {
    val marks = listOf("Full" to 1f, "¾" to 0.75f, "½" to 0.5f, "¼" to 0.25f, "Empty" to 0f)
    /** One step: at least 20 to Full for what is weighed, at least 4 for what is counted. */
    fun step(i: KitchenItem): Long { val steps = if (i.pieces) listOf(1_000L, 500, 250) else listOf(50_000L, 25_000, 10_000, 5_000, 1_000); return steps.firstOrNull { i.qtyBoughtMilli / it >= (if (i.pieces) 4 else 20) } ?: steps.last() }
    private fun points(i: KitchenItem) = marks.map { (i.qtyBoughtMilli * it.second.toDouble()).roundToLong() }
    /** At a share of the height: on the steps, or on a mark or the books' own level when near one. */
    fun at(i: KitchenItem, part: Float): Long { val raw = (part.coerceIn(0f, 1f).toDouble() * i.qtyBoughtMilli).roundToLong(); val s = step(i)
        (points(i) + i.qtyLeftMilli).map { it to abs(it - raw) }.filter { it.second <= s / 2 }.minByOrNull { it.second }?.let { return it.first }
        return ((raw.toDouble() / s).roundToLong() * s).coerceIn(0, i.qtyBoughtMilli) }
    /** A step on, stopping at the books' level on the way. */
    fun next(i: KitchenItem, now: Long, up: Boolean): Long { val s = step(i); val books = i.qtyLeftMilli
        val to = (if (up) Math.floorDiv(now, s) * s + s else Math.floorDiv(now + s - 1, s) * s - s).coerceIn(0, i.qtyBoughtMilli)
        return if (up && books > now && books < to || !up && books < now && books > to) books else to }
    fun mark(i: KitchenItem, now: Long) = now in points(i)
    /** Where the missing part went, in the page's order; the first is chosen. Someone who must ask can only say it went bad. */
    fun gone(i: KitchenItem): List<String> = when { i.pantry.orgId == null -> listOf("me", "waste"); i.mustAsk -> listOf("waste"); else -> listOf("split", "me", "waste") }
}

/** The words an item is counted in. */
object Words {
    const val MOST = 3; const val LONGEST = 24
    data class Kind(val one: String, val many: String, val size: Long)
    /** What to offer first, by dimension: a size in the base unit, or for a pack how many are in it. */
    fun kinds(dimension: String): List<Kind> = when (dimension) {
        "mass" -> listOf(Kind("katori", "katoris", 150), Kind("cup", "cups", 200), Kind("handful", "handfuls", 50))
        "volume" -> listOf(Kind("cup", "cups", 200), Kind("bottle", "bottles", 500), Kind("katori", "katoris", 150))
        "pack" -> listOf(Kind("slice", "slices", 16), Kind("piece", "pieces", 16), Kind("packet", "packets", 10))
        else -> listOf(Kind("tray", "trays", 12), Kind("box", "boxes", 6))
    }
    private val same = setOf("atta", "besan", "bread", "butter", "cereal", "cheese", "chicken", "chutney", "coffee", "coriander", "cream", "curd", "dal", "fish", "flour", "garlic", "ghee", "ginger", "honey", "jaggery", "jam", "juice", "ketchup", "maida", "masala", "meat", "milk", "mint", "mutton", "oats", "oil", "pasta", "paneer", "pickle", "poha", "powder", "rava", "rice", "salt", "sauce", "semolina", "sooji", "spinach", "sugar", "tea", "water", "yogurt", "yoghurt")
    private val odd = mapOf("brownie" to "brownies", "chili" to "chilies", "chilli" to "chillies", "cookie" to "cookies", "half" to "halves", "leaf" to "leaves", "loaf" to "loaves", "pie" to "pies")
    /** onion → onions, berry → berries, peach → peaches, tomato → tomatoes, loaf → loaves. */
    fun plural(one: String): String { val w = one.trim(); val last = w.lowercase().substringAfterLast(' '); val head = w.dropLast(last.length)
        return when { w.isEmpty() || last in same -> w; last in odd -> head + odd[last]; Regex("[^aeiou]y$").containsMatchIn(last) -> w.dropLast(1) + "ies"; Regex("(s|x|z|ch|sh)$").containsMatchIn(last) || last in setOf("tomato", "potato", "mango") -> w + "es"; else -> w + "s" } }
    /** What is wrong with a new word, or null. */
    fun problem(word: String, has: List<ItemMeasure>): String? { val w = word.trim(); return when { w.isEmpty() -> "Type a word"; w.length > LONGEST -> "At most $LONGEST letters"; else -> has.firstOrNull { it.one.equals(w, true) || it.many.equals(w, true) }?.let { "Already counted in ${it.many}" } } }
    fun make(dimension: String, one: String, size: Long): ItemMeasure { val w = one.trim().replace(Regex("\\s+"), " "); val many = plural(w).take(LONGEST); return if (dimension == "pack") ItemMeasure(null, w, many, size.toInt(), 1_000) else ItemMeasure(null, w, many, 1, size * 1_000) }
    /** The number a stepper changes: grams for one, or how many in a pack. */
    fun size(dimension: String, m: ItemMeasure): Long = if (dimension == "pack") m.count.toLong() else (m.amountMilli.toDouble() / m.count.coerceAtLeast(1) / 1000).roundToLong()
    fun resize(dimension: String, m: ItemMeasure, size: Long) = if (dimension == "pack") m.copy(count = size.toInt(), amountMilli = 1_000) else m.copy(count = 1, amountMilli = size * 1_000)
    /** 10 at a time for grams and ml, as the design has it; pieces and slices go one by one. */
    fun step(dimension: String) = if (dimension == "mass" || dimension == "volume") 10L else 1L
    /** "1 onion ≈ 150 g", "20 slices in a pack". */
    fun row(dimension: String, m: ItemMeasure): String = if (dimension == "pack" && m.amountMilli == 1_000L) "${m.count} ${m.many} in a pack" else "1 ${m.one} ${if (dimension == "mass" || dimension == "volume") "≈" else "="} ${Qty.text((m.amountMilli.toDouble() / m.count.coerceAtLeast(1)).roundToLong(), baseUnit(dimension))}"
}

/** What happened to an item, in words. [who] gives a first name, or "You". */
object Past {
    data class Row(val what: String, val by: String? = null)
    fun join(names: List<String>) = when (names.size) { 0 -> ""; 1 -> names[0]; else -> names.dropLast(1).joinToString(", ") + " and " + names.last() }
    fun people(ids: List<String>, who: (String) -> String): String = join(ids.map(who).sortedByDescending { it == "You" }.mapIndexed { i, n -> if (i > 0 && n == "You") "you" else n })
    private fun low(name: String) = if (name == "You") "you" else name
    fun row(m: StockMove, all: List<StockMove>, i: KitchenItem, who: (String) -> String): Row {
        val by = who(m.actor); val qty = m.label ?: Qty.text(m.qtyMilli, i.base); val had = m.consumers.orEmpty().ifEmpty { listOf(m.actor) }; val from = m.reverses?.let { id -> all.firstOrNull { it.id == id } }; val alone = had == listOf(m.actor)
        return when {
            m.kind == "reversal" && from?.via == "check" -> Row("$by undid a stock check: $qty ${if (from.kind == "adjust") "off" else "back"}")
            m.kind == "reversal" -> Row("$by undid ${if (from?.kind == "waste") "a waste" else "a use"}: $qty back")
            m.via == "check" && m.kind == "use" -> if (had.size > 1) Row("Stock check · $qty split with ${i.pantry.name}", by) else Row("Stock check · $qty used by ${people(had, who).let { if (it == "You") "you" else it }}", by.takeIf { !alone })
            m.via == "check" && m.kind == "waste" -> Row("Stock check · $qty went bad", by)
            m.kind == "adjust" -> Row("Stock check · $qty more than thought", by)
            m.via == "ask" -> Row("${people(had, who)} · $qty", "Asked · approved by ${low(who(i.paidBy))}")
            m.kind == "dish" -> Row("$by cooked with $qty")
            m.kind == "waste" -> Row("$by marked $qty wasted")
            m.kind == "transfer" -> if (by == "You") Row("You moved it here from your kitchen") else Row("$by moved it here from their kitchen")
            else -> Row("${people(had, who)} · $qty", if (alone) null else "Logged by ${low(by)}")
        }
    }
    /** A use, a waste or a correction still in effect, yours or as an owner. One that moved no money only while it is the latest. */
    fun canUndo(m: StockMove, all: List<StockMove>, me: String, manages: Boolean) = m.kind in listOf("use", "waste", "adjust") && !m.undone && (manages || m.actor == me) && (m.txnId != null || all.firstOrNull { !it.undone && it.kind != "reversal" }?.id == m.id)
}

/** Refusals that need the item to make sense; everything else is the server's own words. */
fun ApiError.about(i: KitchenItem): String = when (reason) {
    "insufficient_stock" -> { val left = number("qtyLeftMilli") ?: 0; if (left > 0) "Only ${Qty.text(left, i.base)} left now. Someone used some meanwhile." else "None left now. Someone used the last of it." }
    "stale", "version_conflict" -> "It changed meanwhile. Look again, then try once more."
    "unchanged" -> "That’s what CookPool has now. Someone fixed it meanwhile."
    "more_than_bought" -> "That’s more than was bought."
    "item_used" -> "Some of it was used, so it can’t be removed. Mark the rest as finished or wasted."
    else -> message
}
