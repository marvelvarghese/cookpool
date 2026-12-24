package store.cookpool.app.core

import kotlin.math.*
import kotlinx.serialization.Serializable

// The shopping list and what you bought, ported from the website's list-run, shopping-list, receipt-adjust, receipt-run and receipt-image. No Android in here.

/** The photo of a bill, small enough to send and still readable. */
object BillPhoto {
    data class Try(val width: Int, val height: Int, val quality: Int)
    private const val LONG = 1200; private const val SHORTEST = 600; private const val MOST = 1_500_000
    fun fits(bytes: Int) = 4L * ((bytes + 2) / 3) <= MOST
    fun fit(w: Int, h: Int, long: Int): Pair<Int, Int> { val most = max(w, h); if (most <= long) return w to h; val k = long.toDouble() / most; return max(1, (w * k).roundToInt()) to max(1, (h * k).roundToInt()) }
    /** What to try, in order: 1200 on the long side at four qualities, then a fifth smaller, down to 600. */
    fun tries(w: Int, h: Int): List<Try> { val out = mutableListOf<Try>(); var long = min(LONG, max(w, h)); val floor = min(SHORTEST, long)
        while (true) { val (a, b) = fit(w, h, long); for (q in listOf(80, 70, 60, 50)) out += Try(a, b, q); val next = (long * 0.8).roundToInt(); if (long <= floor || next < floor) return out; long = next } }
}

/** What a bill adds to, and takes off, its lines. */
data class Extras(val taxes: Long = 0, val discounts: Long = 0, val round: Long = 0) {
    /** Rounding alone goes in without asking, with the taxes. */
    val asks get() = taxes > 0 || discounts < 0
    fun taken(taxesOn: Boolean, discountsOn: Boolean) = (if (taxesOn) taxes + round else 0) + (if (discountsOn) discounts else 0)
    companion object {
        fun of(r: Receipt): Extras { var t = 0L; var d = 0L; var o = 0L; for (a in r.adjustments) when (a.kind) { "discount" -> d -= abs(a.amountMinor); "roundoff" -> o += a.amountMinor; else -> t += abs(a.amountMinor) }; return Extras(t, d, o) }
        /** Spreads [by] over the lines by price; evenly when all are free. A discount never takes a line below nothing. */
        fun spread(prices: List<Long>, by: Long): List<Long> { val out = prices.map { max(0, it) }.toMutableList(); if (out.isEmpty() || by == 0L) return out
            if (by > 0) { val s = splitByWeights(by, if (out.sum() > 0) out else out.map { 1L }); return out.mapIndexed { i, p -> p + s[i] } }
            var left = min(-by, out.sum())
            while (left > 0) { val s = splitByWeights(left, out.toList()); var took = 0L; for (i in out.indices) { val t = min(s[i], out[i]); out[i] -= t; took += t }; if (took == 0L) break; left -= took }
            return out }
    }
}

/** Units as people and bills write them. */
object Units {
    /** For things you buy. */
    val all = listOf("pcs", "dozen", "g", "kg", "ml", "L", "pack")
    private val factor = mapOf("pcs" to 1.0, "dozen" to 12.0, "g" to 1.0, "kg" to 1000.0, "ml" to 1.0, "L" to 1000.0, "tsp" to 5.0, "tbsp" to 15.0, "cup" to 240.0, "pack" to 1.0)
    private val spelt = mapOf("l" to "L", "ltr" to "L", "ltrs" to "L", "litre" to "L", "litres" to "L", "liter" to "L", "liters" to "L", "ml" to "ml", "g" to "g", "gm" to "g", "gms" to "g", "gram" to "g", "grams" to "g", "gr" to "g", "kg" to "kg", "kgs" to "kg", "kilo" to "kg", "kilos" to "kg",
        "pc" to "pcs", "pcs" to "pcs", "piece" to "pcs", "pieces" to "pcs", "no" to "pcs", "nos" to "pcs", "n" to "pcs", "ea" to "pcs", "each" to "pcs", "dozen" to "dozen", "dz" to "dozen", "doz" to "dozen", "pack" to "pack", "packs" to "pack", "pkt" to "pack", "pkts" to "pack", "packet" to "pack", "packets" to "pack")
    /** "Kg" → kg, "ltr" → L, "nos" → pcs; null when it isn't a unit. */
    fun read(raw: String?): String? = raw?.trim()?.let { r -> r.takeIf { it in all } ?: spelt[r.lowercase()] }
    fun milli(n: Double, unit: String): Long = (n * 1000 * (factor[unit] ?: 1.0)).roundToLong()
    /** [milli] thousandths of the base unit, as a number of [unit]. */
    fun number(milli: Long, unit: String): String = quantity((milli / (factor[unit] ?: 1.0)).roundToLong())
    fun text(milli: Long?, unit: String?): String? { if (milli == null || milli <= 0) return null; val big = if (milli >= 1_000_000) mapOf("g" to "kg", "ml" to "L")[unit] else null; val u = big ?: unit ?: "pcs"; val n = number(milli, u); return "$n ${if (u == "pcs" && n == "1") "pc" else u}" }
    /** The units that turn into this one. */
    fun family(unit: String) = when (unit) { "g", "kg" -> listOf("g", "kg"); "ml", "L", "tsp", "tbsp", "cup" -> listOf("ml", "L"); "pack" -> listOf("pack"); else -> listOf("pcs", "dozen") }
}

fun nameKey(name: String) = name.trim().lowercase().replace(Regex("\\s+"), " ")
/** Money as typed, in paise: "47.5" is 4750, nothing is null. */
fun paise(text: String): Long? = text.trim().replace(',', '.').ifEmpty { null }?.toBigDecimalOrNull()?.takeIf { it.signum() >= 0 && it < java.math.BigDecimal(10_000_000) }?.movePointRight(2)?.setScale(0, java.math.RoundingMode.HALF_UP)?.toLong()
/** Paise as a person types them: "47.50", "60". */
fun typed(minor: Long): String = if (minor % 100 == 0L) "${minor / 100}" else "%d.%02d".format(java.util.Locale.ROOT, minor / 100, minor % 100)

/** The shopping list's own words. */
object Shop {
    /** A tick is this phone's: it holds by kitchen, kind and name, so it survives a new read. */
    fun tick(kitchen: String, l: ShoppingLine) = "$kitchen|${if (l.staple != null) "staple" else "item"}|${nameKey(l.name)}"
    fun reason(l: ShoppingLine, who: (String) -> String): String = l.staple?.let { if (it.status == "out") "Out of stock" else "Running low" } ?: l.item?.reason?.trim()?.ifEmpty { null } ?: "Added by ${who(l.item?.addedBy.orEmpty())}"
    /** A price it can't do without: a shared kitchen splits an always-have thing at once. */
    fun unpriced(ticked: List<ShoppingLine>, shared: Boolean) = if (!shared) null else ticked.firstOrNull { it.staple != null && (it.lastPriceMinor ?: 0) <= 0 }
    fun ticks(raw: String?): Set<String> = raw?.split('\n')?.filter { it.isNotEmpty() }?.toSet() ?: emptySet()
    fun save(ticks: Set<String>) = ticks.toList().takeLast(200).joinToString("\n")
}

/** A line of "What did you buy?", as typed. [kitchen] is where it goes; null follows the page's. */
@Serializable data class BoughtLine(
    val id: String, val name: String, val quantity: String = "1", val unit: String = "pcs", val price: String = "", val category: String? = null, val kitchen: String? = null,
    /** From the list: where it stands, and its row there. */
    val home: String? = null, val staple: String? = null, val item: String? = null, val note: String? = null,
    /** From the bill: what it says, what to look at, and what it buys again. */
    val bill: Boolean = false, val printed: String? = null, val check: String? = null, val again: String? = null, val foodKey: String? = null,
    val expiresOn: String? = null, val on: Boolean = true,
    /** Its name on the list, when it was changed here. */
    val was: String? = null,
) {
    val count get() = quantity.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 && it < 1e6 }
    val minor get() = if (price.isBlank()) 0L else paise(price)
    val ok get() = count != null && minor != null && name.isNotBlank()
    val listed get() = home != null
    companion object {
        fun of(kitchen: String, l: ShoppingLine): BoughtLine { val u = l.unit.takeIf { it in Units.all } ?: l.unit?.let { Units.family(it).first() } ?: "pcs"
            return BoughtLine("list|" + l.id, l.name, l.qtyMilli?.takeIf { it > 0 }?.let { Units.number(it, u) } ?: "1", u, l.lastPriceMinor?.takeIf { it > 0 }?.let(::typed) ?: "", home = kitchen, staple = l.staple?.id, item = l.item?.id, foodKey = l.staple?.foodKey) }
        fun of(r: ReceiptLine, i: Int, kitchens: List<String>): BoughtLine { val why = when { r.name.isNullOrBlank() -> "Name it"; r.confidence == "sure" -> null; r.reason == NOT_FOOD -> "Not food"; else -> "Check this" }
            return BoughtLine("bill|$i", (r.name ?: r.text).trim().ifEmpty { "Something" }, r.quantity?.takeIf { it > 0 }?.let { quantity((it * 1000).roundToLong()) } ?: "1", Units.read(r.unit) ?: "pcs", r.priceMinor?.takeIf { it >= 0 }?.let(::typed) ?: "", kitchen = r.pantry?.key?.takeIf { it in kitchens },
                bill = true, printed = r.text.trim().ifEmpty { null }, check = why, again = r.fromItemId, foodKey = r.foodId, on = why == null) }
        const val NOT_FOOD = "not_food"
    }
}

/** The page's lines, its bill and where it all goes, turned into what the server is asked. */
object Buying {
    private fun words(name: String) = nameKey(name).split(Regex("[^a-z0-9]+")).filter { it.length > 2 }
    private fun same(l: BoughtLine, r: BoughtLine): Boolean { if (l.foodKey != null && l.foodKey == r.foodKey) return true; if (nameKey(l.name) == nameKey(r.name)) return true; val a = words(l.name); val b = words(r.name); return a.isNotEmpty() && b.containsAll(a) }
    /** Puts a bill's lines on the page. One that is on the list already gives it its amount and price; an older bill's lines go. */
    fun read(has: List<BoughtLine>, bill: List<BoughtLine>): List<BoughtLine> { val rows = has.filter { !it.bill || it.listed }.map { it.copy(bill = false) }.toMutableList(); val more = mutableListOf<BoughtLine>()
        for (b in bill) { val i = if (b.check == "Not food") -1 else rows.indexOfFirst { it.listed && !it.bill && same(it, b) }
            if (i < 0) more += b else rows[i] = rows[i].copy(quantity = b.quantity, unit = b.unit, price = b.price.ifEmpty { rows[i].price }, bill = true, printed = b.printed, again = b.again) }
        return rows + more }
    /** What each line costs once the bill's taxes and discounts are in it: spread over the bill's own priced lines. */
    fun prices(lines: List<BoughtLine>, extra: Long): List<Long> { val out = lines.map { it.minor ?: 0 }.toMutableList(); if (extra == 0L) return out; val at = lines.indices.filter { lines[it].bill && out[it] > 0 }
        Extras.spread(at.map { out[it] }, extra).forEachIndexed { n, p -> out[at[n]] = p }; return out }
    /** An always-have line of the kitchen the run goes to, split equally at once. */
    fun equally(l: BoughtLine, goesTo: String, split: String) = split == "eq" && l.staple != null && l.home == goesTo && goesTo != PERSONAL_KITCHEN && (l.kitchen ?: goesTo) == goesTo
    fun goes(l: BoughtLine, goesTo: String, split: String) = if (split == "me") PERSONAL_KITCHEN else l.kitchen ?: goesTo
    /** Why it can't be saved yet, or null. */
    fun problem(lines: List<BoughtLine>, prices: List<Long>, goesTo: String, split: String): String? = when {
        lines.isEmpty() -> "Scan or add what you bought"
        else -> lines.firstOrNull { it.name.isBlank() }?.let { "Name every item" } ?: lines.firstOrNull { it.count == null }?.let { "${it.name} needs an amount" } ?: lines.firstOrNull { it.minor == null }?.let { "${it.name}: the price isn’t a number" }
            ?: lines.indices.firstOrNull { equally(lines[it], goesTo, split) && prices[it] <= 0 }?.let { "${lines[it].name} needs a price. It’s split equally" } ?: if (lines.count { !equally(it, goesTo, split) } > 30) "At most 30 items at once" else null
    }
    fun split(total: Long, people: Int) = if (people <= 0) 0 else (total.toDouble() / people).roundToLong()
    /** What an undone purchase came to, in words. */
    fun undone(removed: List<String>, kept: List<String>): String { val off = when (removed.size) { 0 -> ""; 1 -> "${removed[0]} is taken off"; else -> "${removed.size} items are taken off" }
        if (kept.isEmpty()) return "Undone. $off"; val stay = if (kept.size == 1) "${kept[0]} was used already, so it stays" else "${kept.dropLast(1).joinToString(", ")} and ${kept.last()} were used already, so they stay"
        return if (removed.isEmpty()) stay else "$stay. $off" }
}
