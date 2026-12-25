package store.cookpool.app.core

import kotlin.math.*
import kotlinx.serialization.Serializable

// The sums the cooking screens show while you choose, as the website does them (kitchen-recipes.ts, ks/cook.ts, ks/cooked.ts).
// What is saved and what anyone owes is always the server's own figure.

/** Amounts of a recipe at another size. A factor is in thousandths: 1500 is one and a half times. */
object Scale {
    val sizes = listOf(500, 1000, 1500, 2000)
    /** Thousandths of the base unit in one [unit]; a word such as "clove" counts pieces. */
    fun unit(unit: String?): Long = when (unit) { "kg", "L" -> 1_000_000; "tsp" -> 5_000; "tbsp" -> 15_000; "cup" -> 240_000; else -> 1_000 }
    fun base(unit: String?): String = when (unit) { "g", "kg" -> "g"; "ml", "L", "tsp", "tbsp", "cup" -> "ml"; else -> "pcs" }
    private fun round(n: Long, d: Long) = (2 * n + d) / (2 * d)
    /** [milli] at [factor], to what a kitchen can measure in its unit, and never nothing. */
    fun line(milli: Long, unit: String?, factor: Int): Long {
        val raw = milli * factor; val whole = raw / 1_000_000
        val step = when (unit) { "g", "ml" -> if (whole < 100) 5_000L else if (whole < 1000) 10_000L else 50_000L; "kg", "L" -> 10_000L; else -> unit(unit) / 2 }
        return round(raw, step * 1000).coerceAtLeast(1) * step
    }
    fun halves(half: Int) = "${if (half >= 2) half / 2 else ""}${if (half % 2 == 1) "½" else ""}".ifEmpty { "0" }
    fun portions(servesHalf: Int, factor: Int): ScaledPortions { val raw = servesHalf.toLong() * factor; val about = raw % 1000 != 0L; val h = round(raw, 1000).coerceAtLeast(1).toInt(); return ScaledPortions(h, about, (if (about) "about " else "") + halves(h)) }
    fun clamp(factor: Long) = factor.coerceIn(10, 20_000).toInt()
    /** The factor that makes the main ingredient [now]. */
    fun forMain(written: Long, now: Long) = clamp(round(now * 1000, written.coerceAtLeast(1)))
    /** One tap on the main ingredient's plus, in thousandths of its base unit. */
    fun mainStep(written: Long, unit: String?): Long { val n = written.toDouble() / unit(unit); return (if (n >= 100) 50 else if (n >= 20) 10 else 1) * unit(unit) }
    /** A size button is lit when the recipe is as good as that size. */
    fun near(factor: Int) = sizes.firstOrNull { abs(factor - it) < 50 }
    /** A step's seconds at a size: some don't change, some follow it, some follow its root. */
    fun seconds(s: Int, rule: String, factor: Int): Int { val f = factor / 1000.0; return max(60, ((s * when (rule) { "linear" -> f; "partly" -> sqrt(f); else -> 1.0 }) / 60).roundToInt() * 60) }
}

/** An ingredient of a recipe against the kitchen: what to take it from, soonest to spoil first. [ratio] is how much of the item's unit one of the line's is. */
class Found(val line: RecipeLine, val always: Boolean, val items: List<KitchenItem>, val ratio: Double = 1.0) {
    val available get() = (items.sumOf { it.qtyLeftMilli } / ratio).roundToLong()
    /** have, short, missing or always, for [need] thousandths of the line's base unit. */
    fun status(need: Long?) = when { always || need == null -> "always"; items.isEmpty() -> "missing"; available >= need -> "have"; else -> "short" }
    /** What to take of each item. */
    fun take(need: Long): List<Pair<KitchenItem, Long>> { var want = (need * ratio).roundToLong(); return items.mapNotNull { i -> min(want, i.qtyLeftMilli).takeIf { it > 0 }?.let { want -= it; i to it } } }
    /** What [need] costs; what the kitchen is short of is priced like the rest. */
    fun cost(need: Long): Double {
        val t = take(need).filter { it.first.qtyBoughtMilli > 0 }; val got = t.sumOf { it.second }; if (got == 0L) return 0.0
        return t.sumOf { (i, m) -> i.costOf(m) } * max(1.0, need * ratio / got)
    }
}
fun KitchenItem.costOf(milli: Long): Double = if (qtyBoughtMilli <= 0) 0.0 else priceMinor.toDouble() * milli / qtyBoughtMilli

/** What the server said a recipe's lines mean: item IDs over all your kitchens, kept so that a recipe still knows them offline. */
@Serializable data class LineLink(val position: Int, val always: Boolean = false, val items: List<String> = emptyList(), val ratio: Double = 1.0)
@Serializable data class Links(val lines: List<LineLink> = emptyList(), val unlinked: List<UnlinkedItem> = emptyList(), val stock: String = "")
fun RecipeMatch.links(stock: String) = Links(lines.map { l ->
    val took = l.items.sumOf { it.takeMilli }; val covers = min(l.needMilli ?: 0, l.availableMilli)
    LineLink(l.position, l.status == "always", l.items.map { it.itemId }, if (took > 0 && covers > 0) took.toDouble() / covers else 1.0)
}, unlinked, stock)

object Match {
    /** A recipe's name for something, and a pantry's: "Curd / Yogurt" is "Curd". As the website matches the built-in recipes. */
    fun same(line: String, item: String): Boolean { val have = item.trim().lowercase(); return have.isNotEmpty() && line.lowercase().split(Regex("[/,&()]+")).map(String::trim).filter { it.length >= 3 }.any { it in have || have in it } }
    /** [items] is the kitchen on screen. Without [links] (a built-in recipe, or none seen yet) names decide. */
    fun find(r: Recipe, items: List<KitchenItem>, links: Links? = null): List<Found> {
        val usable = items.filter { it.canUse && it.qtyLeftMilli > 0 && it.state == "active" }; val byId = usable.associateBy { it.id }
        return r.lines.map { l ->
            val link = links?.lines?.firstOrNull { it.position == l.position }
            when {
                l.toTaste || l.qtyMilli == null || link?.always == true -> Found(l, true, emptyList())
                link != null && link.items.isEmpty() -> Found(l, false, emptyList())
                link?.items?.any { it in byId } == true -> Found(l, false, link.items.mapNotNull(byId::get), link.ratio)
                // Another kitchen may have been enough for the server; this one can still have it.
                else -> { val base = Scale.base(l.unit); val same = usable.filter { same(l.name, it.name) }.sortedBy { it.expiresOn ?: "9" }
                    val fits = same.filter { it.base == base || (it.base != "pcs" && it.base != "pack" && base != "pcs") }
                    if (fits.isNotEmpty() || links != null) Found(l, false, fits)
                    // Weighed on one side and counted on the other: it is there, but how much is a guess of one.
                    else Found(l, false, same.take(1), same.firstOrNull()?.let { min(if (it.pieces) 1000L else it.qtyLeftMilli, it.qtyLeftMilli).toDouble() / l.qtyMilli } ?: 1.0) }
            }
        }
    }
    fun missing(found: List<Found>) = found.count { !it.always && it.items.isEmpty() }
}

/** Splits [total] by [weights] to the last paisa: the largest remainders round up, the earlier one on a tie. */
fun parts(total: Long, weights: List<Long>): List<Long> {
    val sum = weights.sum(); if (sum <= 0 || total <= 0) return weights.map { 0 }
    val out = weights.map { total * it / sum }.toMutableList(); val rest = (total - out.sum()).toInt()
    weights.indices.filter { weights[it] > 0 }.sortedByDescending { total * weights[it] % sum }.take(rest).forEach { out[it]++ }
    return out
}

enum class SplitMode(val label: String, val word: String) { Equal("Equal", "equal"), Servings("Servings", "servings"), Exact("Exact ₹", "exact"), Percent("%", "percent") }
/** The split sheet's form. Someone is in it when they are in [on]; the last one can't leave. */
@Serializable data class SplitForm(val mode: SplitMode, val on: Set<String>, val servings: Map<String, Int>, val exact: Map<String, Long>, val percent: Map<String, Int>) {
    fun weights(all: List<String>) = all.map { id -> if (id !in on) 0L else when (mode) { SplitMode.Equal -> 1L; SplitMode.Servings -> servings[id]?.toLong() ?: 0; SplitMode.Exact -> exact[id] ?: 0; SplitMode.Percent -> percent[id]?.toLong() ?: 0 } }
    fun shares(total: Long, all: List<String>): Map<String, Long> { val w = weights(all)
        return all.zip(when (mode) { SplitMode.Exact -> w; SplitMode.Percent -> if (w.sum() == 10_000L) parts(total, w) else w.map { total * it / 10_000 }; else -> parts(total, w) }).toMap() }
    /** What keeps it from being a split of [total], or null. */
    fun wrong(total: Long, currency: String = "INR"): String? { val e = on.sumOf { exact[it] ?: 0 }; val p = on.sumOf { percent[it] ?: 0 }
        return when { mode == SplitMode.Exact && e != total -> "${(total - e).money(currency)} ${if (e < total) "left" else "over"}"; mode == SplitMode.Percent && p != 10_000 -> "${Qty.plain(abs(10_000L - p) * 10)}% ${if (p < 10_000) "left" else "over"}"
            mode == SplitMode.Servings && on.sumOf { servings[it] ?: 0 } == 0 -> "Someone has to have had some"; else -> null } }
    fun toggle(id: String) = if (id !in on) copy(on = on + id) else if (on.size > 1) copy(on = on - id) else this
    fun members(all: List<String>) = all.filter { id -> id in on && (mode != SplitMode.Servings || (servings[id] ?: 0) > 0) && (mode != SplitMode.Exact || (exact[id] ?: 0) > 0) && (mode != SplitMode.Percent || (percent[id] ?: 0) > 0) }.map { id ->
        when (mode) { SplitMode.Equal -> SplitMember(id); SplitMode.Servings -> SplitMember(id, servings = servings[id]); SplitMode.Exact -> SplitMember(id, exactMinor = exact[id]); SplitMode.Percent -> SplitMember(id, percentBp = percent[id]) } }
    /** The same split in half portions, when it uses up the dish exactly: the server then knows nothing was left over. */
    fun halves(portionsHalf: Int, all: List<String>): Map<String, Int>? { val who = all.filter { it in on }; return when (mode) {
        SplitMode.Equal -> if (who.isNotEmpty() && portionsHalf % who.size == 0) who.associateWith { portionsHalf / who.size } else null
        SplitMode.Servings -> who.associateWith { (servings[it] ?: 0) * 2 }.filterValues { it > 0 }.takeIf { it.values.sum() == portionsHalf }
        else -> null } }
    companion object {
        /** Equal among everyone, or what was already said or saved. */
        fun of(d: Dish, all: List<String>): SplitForm {
            val saved = d.shares.filter { (it.exactMinor ?: 0) > 0 }; val had = d.shares.filter { (it.portionsHalf ?: 0) > 0 }
            val on = (if (saved.isNotEmpty()) saved.map { it.subjectId } else if (had.isNotEmpty()) had.map { it.subjectId } else all).filter { it in all }.toSet().ifEmpty { all.toSet() }
            val even = parts(d.totalMinor, all.map { if (it in on) 1L else 0L })
            val exact = if (saved.isNotEmpty()) saved.associate { it.subjectId to it.exactMinor!! } else all.zip(even).toMap()
            val mode = when { saved.isNotEmpty() -> if (saved.maxOf { it.exactMinor!! } - saved.minOf { it.exactMinor!! } <= 1) SplitMode.Equal else SplitMode.Exact; had.isNotEmpty() -> SplitMode.Servings; else -> SplitMode.Equal }
            return SplitForm(mode, on, all.associateWith { id -> had.firstOrNull { it.subjectId == id }?.portionsHalf?.let { max(1, (it + 1) / 2) } ?: 1 }, all.associateWith { exact[it] ?: 0 }, all.zip(parts(10_000, all.map { if (it in on) 1L else 0L })).associate { it.first to it.second.toInt() })
        }
    }
}

enum class Phase { On, Off, Wait }
/** What the words of a step say, for the built-in recipes, which have nothing else. */
object StepWords {
    private val wait = Regex("marinate|soak|rest ", RegexOption.IGNORE_CASE); private val off = Regex("simmer|pressure|steam|cook on low|dum|slow-roast|boil", RegexOption.IGNORE_CASE)
    private val stove = Regex("fry|saut|roast|boil|simmer|cook|heat|steam|brown|temper|caramel|sear|flame|poach|blanch|warm|golden|melt|toast|swirl|splutter", RegexOption.IGNORE_CASE)
    fun phase(text: String) = if (wait.containsMatchIn(text)) Phase.Wait else if (off.containsMatchIn(text)) Phase.Off else Phase.On
    /** 0 off, 1 low, 2 medium, 3 high; null when it isn't on the stove at all. */
    fun heat(text: String) = when { phase(text) == Phase.Wait -> 0; !stove.containsMatchIn(text) -> null; text.contains("high", true) -> 3; text.contains("low", true) || text.contains("gentle", true) -> 1; else -> 2 }
    /** "Fry the onions" of "Fry the onions, then add the garlic", and all of "Fry the onion, garlic and tomato". */
    fun first(text: String) = text.replace(Regex("\\s*\\([^)]*\\)?"), "").split(Regex("[;.]|, (and )?then ")).first().trim().let { if (it.length > 60) it.substringBefore(',').trim() else it }
    private val verbs = listOf("soak", "marinate", "rest", "rise", "proof", "chill", "ferment", "brine", "steep", "thaw", "defrost", "set")
    /** The button of a long wait: "Soak now, ping me". */
    fun startNow(text: String) = (verbs.firstOrNull { Regex("\\b$it", RegexOption.IGNORE_CASE).containsMatchIn(text) } ?: "start").replaceFirstChar(Char::uppercase) + " now, ping me"
    /** The word a step would use for an ingredient: "Coconut milk (thin) / Paal" is "paal". */
    fun head(name: String) = name.replace(Regex("\\(.*?\\)"), "").split('/').last().trim()
}
val RecipeStep.kind get() = when { !handsOff -> Phase.On; phase == "prep" && (heat ?: 0) == 0 -> Phase.Wait; else -> Phase.Off }
/** Its shortest time at a size, from what cooks learned when there is enough of that; null when it isn't timed. Whistles stand for four minutes each. */
fun RecipeStep.time(factor: Int): Int? = (minSeconds ?: maxSeconds)?.let { Scale.seconds(it, timeRule, factor) } ?: whistles?.let { it * 240 }
fun RecipeStep.longest(factor: Int): Int? = (maxSeconds ?: minSeconds)?.let { Scale.seconds(it, timeRule, factor) }

fun clock(ms: Long): String { val s = (ms.coerceAtLeast(0) + 999) / 1000; return if (s >= 3600) "%d:%02d:%02d".format(s / 3600, s / 60 % 60, s % 60) else "%d:%02d".format(s / 60, s % 60) }
fun span(seconds: Int): String { val m = (seconds + 30) / 60; return if (m < 60) "$m min" else "${m / 60} h${if (m % 60 > 0) " ${m % 60} min" else ""}" }
/** [n] and its word: "1 portion", "2½ portions". */
fun servings(half: Int, word: String = "portion") = if (word == "g") "${half * 50} g" else if (word == "piece") "$half ${if (half == 1) "piece" else "pieces"}" else "${Scale.halves(half)} ${if (half in 1..2) word else word + "s"}"

/** A built-in recipe in the shape of the server's own, so that one page shows both. */
fun Catalogue.Spec.recipe() = Recipe(id, name = name, servesHalf = serves * 2, serves = serves.toDouble(), minutes = minutes, isSystem = true, visibility = "link", listed = true,
    lines = ingredients.mapIndexed { i, l -> RecipeLine(i, null, l.name, l.quantity?.let { (it * Scale.unit(l.unit)).roundToLong() }.takeIf { !l.toTaste }, l.quantity, l.unit, l.dimension, l.toTaste, l.isMain) },
    guidedSteps = steps.mapIndexed { i, s -> val p = StepWords.phase(s.text); RecipeStep(i, "s$i", s.text, if (p == Phase.Wait) "prep" else "cook", heat = StepWords.heat(s.text), minSeconds = s.minutes?.times(60), maxSeconds = s.minutes?.times(60), handsOff = p != Phase.On) })
/** The line that scales the rest. */
val Recipe.mainLine get() = lines.firstOrNull { it.isMain && it.qtyMilli != null } ?: lines.firstOrNull { it.qtyMilli != null }

/** How a recipe is being cooked this time: its size, what is left out, and amounts changed by hand (thousandths of the base unit). */
@Serializable data class Sizing(val factor: Int = 1000, val off: Set<Int> = emptySet(), val amounts: Map<Int, Long> = emptyMap(), val done: Set<Int> = emptySet()) {
    fun need(l: RecipeLine): Long? = l.qtyMilli?.let { amounts[l.position] ?: Scale.line(it, l.unit, factor) }
    fun size(f: Int) = copy(factor = f, amounts = emptyMap())
    /** Typing a new amount of the main ingredient scales the rest; of another, only itself. */
    fun set(r: Recipe, l: RecipeLine, milli: Long): Sizing { val main = r.mainLine; return if (main?.position == l.position && milli > 0) size(Scale.forMain(main.qtyMilli!!, milli)).let { if (it.need(l) == milli) it else it.copy(amounts = mapOf(l.position to milli)) } else copy(amounts = amounts + (l.position to milli)) }
    fun cost(found: List<Found>) = found.sumOf { f -> if (f.line.position in off) 0.0 else need(f.line)?.let(f::cost) ?: 0.0 }.roundToLong()
}
