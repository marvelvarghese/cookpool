package store.cookpool.app.core

import kotlinx.serialization.Serializable
import kotlin.math.ceil
import kotlin.math.floor

// The recipe editor's rules, as recipe-form.ts and step-editor.ts on the website have them, and a recipe read from pasted text.

/** A line of the form. [food] links it to a food on the server's list, called [foodName]; without one it always counts as missing. [word] is that food's own count word. */
@Serializable data class DraftLine(val id: Int, val name: String = "", val amount: String = "", val unit: String = "g", val toTaste: Boolean = false, val food: String? = null, val foodName: String? = null, val word: String? = null) {
    val blank get() = name.isBlank() && amount.isBlank() && !toTaste
    val hasAmount get() = !toTaste && RecipeRules.amount(amount) != null
    val hasWeight get() = hasAmount && (unit == "g" || unit == "kg")
}
/** A step of the form. [key] is the server's, sent back so its learned times stay. [lines] are ids of [DraftLine]s. */
@Serializable data class DraftStep(
    val id: Int, val key: String? = null, val text: String = "", val phase: String = "cook", val lines: List<Int> = emptyList(), val heat: Int? = null, val time: Time = Time.None, val min: Int = 480, val max: Int = 600, val whistles: Int = 3,
    val handsOff: Boolean = false, val rule: String = "fixed", val sense: String? = null, val checkpoint: String = "", val tip: String = "",
) {
    enum class Time { None, Minutes, Whistles }
    /** Nothing to lose: it is left out of what is sent. */
    val blank get() = text.isBlank() && this == DraftStep(id, text = text, min = min, max = max, whistles = whistles)
}
@Serializable data class RecipeDraft(val name: String = "", val servesHalf: Int = 8, val minutes: Int? = null, val lines: List<DraftLine> = listOf(DraftLine(0)), val main: Int? = null, val steps: List<DraftStep> = emptyList(), val tools: List<String> = emptyList(), val next: Int = 1) {
    /** The line that scales the rest: the marked one, else the first with a weight, else the first with an amount. */
    val mainId get() = (lines.firstOrNull { it.id == main && !it.toTaste } ?: lines.firstOrNull { it.hasWeight } ?: lines.firstOrNull { it.hasAmount })?.id
    fun line(id: Int, f: (DraftLine) -> DraftLine) = copy(lines = lines.map { if (it.id == id) f(it) else it })
    fun step(id: Int, f: (DraftStep) -> DraftStep) = copy(steps = steps.map { if (it.id == id) f(it) else it })
    fun addLine() = if (lines.size >= RecipeRules.LINES) this else copy(lines = lines + DraftLine(next), next = next + 1)
    fun addStep() = if (steps.size >= RecipeRules.STEPS) this else copy(steps = steps + DraftStep(next), next = next + 1)
    fun dropLine(id: Int): RecipeDraft { val left = lines.filter { it.id != id }; return copy(lines = left.ifEmpty { listOf(DraftLine(next)) }, next = next + 1, main = main.takeIf { it != id }, steps = steps.map { it.copy(lines = it.lines - id) }) }
    fun dropStep(id: Int) = copy(steps = steps.filter { it.id != id })
    fun moveLine(id: Int, by: Int) = copy(lines = lines.moved(lines.indexOfFirst { it.id == id }, by))
    fun moveStep(id: Int, by: Int) = copy(steps = steps.moved(steps.indexOfFirst { it.id == id }, by))
    fun toTaste(id: Int, on: Boolean) = line(id) { it.copy(toTaste = on) }.copy(main = main.takeIf { !on || it != id })
    /** Typing over a food's name keeps the link only while the name is still in it: "Onions, sliced" is onions. */
    fun nameLine(id: Int, name: String) = line(id) { l -> if (l.foodName != null && nameKey(l.foodName) in nameKey(name)) l.copy(name = name) else l.copy(name = name, food = null, foodName = null, word = null) }
    fun link(id: Int, f: Food, rename: Boolean = true) = line(id) { l ->
        val word = f.name.trim().lowercase().takeIf { f.dimension == "count" && it.matches(Regex("[a-z]{1,24}")) }
        val fits = RecipeRules.dimension(l.unit) == f.dimension && (f.dimension != "count" || l.unit == "pcs" || l.unit == word)
        l.copy(name = if (rename) f.name else l.name, food = f.key, foodName = f.name, word = word, unit = if (!rename || fits && l.amount.isNotBlank()) l.unit else when (f.dimension) { "mass" -> "g"; "volume" -> "ml"; else -> word ?: "pcs" })
    }

    companion object {
        fun of(r: Recipe): RecipeDraft {
            val lines = r.lines.mapIndexed { i, l -> DraftLine(i, l.name, l.quantity?.let(RecipeRules::plain).orEmpty(), l.unit ?: "g", l.toTaste, l.foodKey, l.name.takeIf { l.foodKey != null }, l.unit?.takeIf { it !in RecipeRules.units }) }
            val at = r.lines.mapIndexed { i, l -> l.position to i }.toMap(); val n = lines.size.coerceAtLeast(1)
            val steps = if (r.guidedSteps.size == r.steps.size) r.guidedSteps.mapIndexed { i, s ->
                val lo = s.minSeconds ?: s.maxSeconds; val hi = s.maxSeconds ?: s.minSeconds
                DraftStep(n + i, s.key.ifEmpty { null }, s.text, s.phase, s.lines.mapNotNull { at[it] }, s.heat, if (s.whistles != null) DraftStep.Time.Whistles else if (lo != null) DraftStep.Time.Minutes else DraftStep.Time.None, lo ?: 480, hi ?: 600, s.whistles ?: 3, s.handsOff, s.timeRule, s.sense, s.checkpoint.orEmpty(), s.tip.orEmpty())
            } else r.steps.mapIndexed { i, t -> DraftStep(n + i, text = t) }
            return RecipeDraft(r.name, r.servesHalf, r.minutes, lines.ifEmpty { listOf(DraftLine(0)) }, lines.getOrNull(r.lines.indexOfFirst { it.isMain })?.id, steps, r.tools, n + steps.size)
        }
    }
}
private fun <T> List<T>.moved(i: Int, by: Int): List<T> = if (i < 0 || i + by !in indices) this else toMutableList().apply { add(i + by, removeAt(i)) }

/** What is wrong, by the id of the line or step it is about. */
data class RecipeWrong(val name: String? = null, val minutes: String? = null, val lines: String? = null, val steps: String? = null, val line: Map<Int, String> = emptyMap(), val step: Map<Int, String> = emptyMap(), val other: String? = null) {
    val first get() = name ?: minutes ?: lines ?: line.values.firstOrNull() ?: steps ?: step.values.firstOrNull() ?: other
    val any get() = first != null
}

object RecipeRules {
    const val NAME = 120; const val LINES = 40; const val STEPS = 20; const val TEXT = 200; const val CHECK = 80; const val TIP = 160; const val MINUTES = 1440; const val WHISTLES = 10; const val SECONDS = 86_400
    val units = listOf("g", "kg", "ml", "L", "pcs", "cup", "tbsp", "tsp")
    fun dimension(unit: String) = when (unit) { "g", "kg" -> "mass"; "ml", "L", "cup", "tbsp", "tsp" -> "volume"; else -> "count" }
    /** "1,5" is 1.5; three decimals at most, and above 0. Null when it isn't an amount. */
    fun amount(t: String): String? { val v = t.trim().replace(',', '.'); return if (v.matches(Regex("""\d{1,7}(\.\d{1,3})?|\.\d{1,3}""")) && v.toDouble() > 0) (if (v.startsWith(".")) "0$v" else v) else null }
    fun plain(q: Double): String = java.math.BigDecimal(q).setScale(3, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
    /** What the server is asked for a line's food: "Onions, sliced" is asked as "onions", "Curd / yoghurt" as "curd". */
    fun asked(name: String) = name.split('/', '(', ',').first().trim()

    private fun wrong(l: DraftLine) = when { l.name.isBlank() -> "Name it"; l.name.trim().length > NAME -> "Keep it to $NAME characters"; l.toTaste || l.hasAmount -> null; l.amount.isBlank() -> "How much? Or To taste"; else -> "An amount above 0" }
    private fun wrong(s: DraftStep) = when { s.text.isBlank() -> "Say what to do"; s.text.trim().length > TEXT -> "Keep it to $TEXT characters"; s.checkpoint.trim().length > CHECK -> "Keep what to look for to $CHECK characters"; s.tip.trim().length > TIP -> "Keep the tip to $TIP characters"; else -> null }
    fun check(d: RecipeDraft): RecipeWrong {
        val lines = d.lines.filter { !it.blank }; val steps = d.steps.filter { !it.blank }
        return RecipeWrong(
            if (d.name.isBlank()) "Give it a name first" else if (d.name.trim().length > NAME) "Keep it to $NAME characters" else null,
            if (d.minutes != null && d.minutes !in 1..MINUTES) "Minutes, 1 to $MINUTES" else null,
            if (lines.isEmpty()) "Add an ingredient first" else if (lines.size > LINES) "At most $LINES ingredients" else if (lines.all { it.toTaste }) "One ingredient needs an amount: it scales the rest" else null,
            if (steps.size > STEPS) "At most $STEPS steps" else null,
            lines.mapNotNull { l -> wrong(l)?.let { l.id to it } }.toMap(), steps.mapNotNull { s -> wrong(s)?.let { s.id to it } }.toMap(),
        )
    }
    /** Call it once [check] found nothing. */
    fun body(d: RecipeDraft): NewRecipe {
        val lines = d.lines.filter { !it.blank }; val at = lines.mapIndexed { i, l -> l.id to i }.toMap(); val main = d.copy(lines = lines).mainId
        return NewRecipe(d.name.trim(), d.servesHalf, lines.map { l -> NewLine(l.name.trim(), amount(l.amount).takeIf { !l.toTaste }, l.unit.takeIf { !l.toTaste }, l.toTaste, l.id == main, l.food) }, d.steps.filter { !it.blank }.map { s ->
            val check = s.checkpoint.trim().ifEmpty { null }; val timed = s.time == DraftStep.Time.Minutes
            NewStep(s.text.trim(), s.key, s.phase, s.lines.mapNotNull { at[it] }.sorted(), s.heat, s.min.takeIf { timed }, s.max.takeIf { timed }, s.whistles.takeIf { s.time == DraftStep.Time.Whistles }, s.handsOff && s.time != DraftStep.Time.None, s.rule, s.sense.takeIf { check != null }, check, s.tip.trim().ifEmpty { null })
        }, d.minutes, tools = d.tools)
    }
    /** The server's refusal, put back on the lines and steps it is about. */
    fun refused(d: RecipeDraft, e: ApiError): RecipeWrong {
        val lines = d.lines.filter { !it.blank }; val steps = d.steps.filter { !it.blank }; var w = RecipeWrong()
        for ((f, m) in e.fields) { val at = Regex("""^(lines|steps)\[(\d+)]""").find(f); val i = at?.groupValues?.get(2)?.toInt()
            w = when {
                at?.groupValues?.get(1) == "lines" && i in lines.indices -> w.copy(line = w.line + (lines[i!!].id to m)); at?.groupValues?.get(1) == "steps" && i in steps.indices -> w.copy(step = w.step + (steps[i!!].id to m))
                f == "name" -> w.copy(name = m); f == "minutes" -> w.copy(minutes = m); f.startsWith("lines") -> w.copy(lines = m); f.startsWith("steps") -> w.copy(steps = m); else -> w.copy(other = m)
            } }
        return if (w.any) w else RecipeWrong(other = e.message)
    }

    /** One tap on a step's time: by 1 minute under 10, 5 under an hour, 15 under three, else an hour. */
    fun nudge(seconds: Int, up: Boolean): Int { val m = seconds / 60.0; fun under(x: Int) = if (up) m < x else m <= x
        val by = if (under(10)) 1 else if (under(60)) 5 else if (under(180)) 15 else 60; return ((if (up) floor(m / by) + 1 else ceil(m / by) - 1) * by * 60).toInt().coerceIn(60, SECONDS) }
    /** The two ends push each other along. */
    fun least(s: DraftStep, up: Boolean) = nudge(s.min, up).let { s.copy(min = it, max = maxOf(it, s.max)) }
    fun most(s: DraftStep, up: Boolean) = nudge(s.max, up).let { s.copy(max = it, min = minOf(it, s.min)) }
    fun span(min: Int, max: Int): String { val a = (min / 60).coerceAtLeast(1); val b = (max / 60).coerceAtLeast(a)
        return when { a == b -> Social.minutes(a); b < 60 -> "$a–$b min"; a % 60 == 0 && b % 60 == 0 -> "${a / 60}–${b / 60} h"; else -> "${Social.minutes(a)}–${Social.minutes(b)}" } }
    fun time(s: DraftStep): String? = when (s.time) { DraftStep.Time.None -> null; DraftStep.Time.Minutes -> span(s.min, s.max); DraftStep.Time.Whistles -> "${s.whistles} whistle${if (s.whistles == 1) "" else "s"}" }
    /** "Medium flame · 8–10 min · hands off", as the cook sees it. */
    fun heading(s: DraftStep): String? = listOfNotNull(s.heat?.let { listOf("Flame off", "Low flame", "Medium flame", "High flame")[it.coerceIn(0, 3)] }, time(s), if (s.handsOff && s.time != DraftStep.Time.None) "hands off" else null).joinToString(" · ").ifEmpty { null }
    /** "Until it looks golden brown"; something that is already a sentence takes no "it looks". */
    fun until(sense: String?, words: String): String? { val w = words.trim().replace(Regex("^until\\s+", RegexOption.IGNORE_CASE), "").trim(); if (w.isEmpty()) return null
        val verb = mapOf("look" to "looks", "smell" to "smells", "sound" to "sounds", "feel" to "feels", "taste" to "tastes")[sense]
        return if (verb == null || w.matches(Regex("(?i)(the|it|they|a|an|you|oil|water)\\b.*"))) "Until $w" else "Until it $verb $w" }
    fun chip(l: DraftLine): String? = l.name.trim().ifEmpty { null }?.let { n -> val a = amount(l.amount); if (l.toTaste || a == null) n else "$n $a ${l.unit}" }
}

/**
 * A recipe someone pasted: a name, "Serves 4", ingredient lines and steps, with or without headings.
 * It is read on this phone and only fills the form; the person checks it before saving.
 */
object PastedRecipe {
    private val INGREDIENTS = Regex("(?i)^(the )?ingredients?( list)?\\b.{0,30}$"); private val STEPS = Regex("(?i)^(method|steps|directions|instructions|preparation|how to (make|cook)( it)?|procedure)\\b.{0,20}$")
    private val HALVES = mapOf('½' to 0.5, '¼' to 0.25, '¾' to 0.75, '⅓' to 0.333, '⅔' to 0.667, '⅛' to 0.125)
    private const val NUM = """(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])"""
    private val AMOUNT = Regex("""^($NUM)(?:\s*(?:-|–|to)\s*$NUM)?\s*(.*)$""")
    private val UNITS = buildMap<String, Pair<String, Double>> {
        fun put(unit: String, by: Double, vararg names: String) = names.forEach { put(it, unit to by) }
        put("g", 1.0, "g", "gm", "gms", "gram", "grams"); put("kg", 1.0, "kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"); put("ml", 1.0, "ml", "mls", "millilitre", "millilitres", "milliliter", "milliliters"); put("L", 1.0, "l", "litre", "litres", "liter", "liters")
        put("cup", 1.0, "cup", "cups"); put("tbsp", 1.0, "tbsp", "tbsps", "tablespoon", "tablespoons"); put("tsp", 1.0, "tsp", "tsps", "teaspoon", "teaspoons"); put("pcs", 1.0, "pc", "pcs", "piece", "pieces", "nos", "no"); put("g", 28.35, "oz", "ounce", "ounces"); put("g", 453.6, "lb", "lbs", "pound", "pounds")
        for (w in listOf("clove", "sprig", "pinch", "bunch", "stick", "slice", "pod", "leaf", "can", "tin", "handful")) { put(w, 1.0, w, "${w}s", "${w}es") }; put("leaf", 1.0, "leaves")
    }
    private fun number(t: String): Double? { val s = t.trim(); s.lastOrNull()?.let { c -> HALVES[c]?.let { h -> return (s.dropLast(1).trim().ifEmpty { "0" }.replace(',', '.').toDoubleOrNull() ?: return null) + h } }
        val p = s.split(Regex("\\s+")); val f = p.last().split('/').takeIf { it.size == 2 }?.let { (a, b) -> (a.toDoubleOrNull() ?: return null) / (b.toDoubleOrNull()?.takeIf { it > 0 } ?: return null) }
        return if (f != null) f + (if (p.size > 1) p[0].toDoubleOrNull() ?: return null else 0.0) else s.replace(',', '.').toDoubleOrNull() }
    private fun bare(t: String) = t.trim().replace(Regex("^([-*•▢☐·]|\\[ ?]|(?i:step)\\s+\\d+\\s*[:.)-]?|\\d{1,2}\\s*[.)](?=\\s))\\s*"), "").trim().trim('*', '#', '_').trim()

    /** "200 g onions, sliced", "2 eggs", "Salt to taste", "Onions - 200 g". */
    fun line(text: String, id: Int): DraftLine? {
        val t = bare(text); if (t.isEmpty()) return null
        val taste = Regex("(?i)[\\s,(–-]*(to|as per|for) taste\\)?|[\\s,(–-]*as (needed|required)\\)?").find(t); if (taste != null) return t.removeRange(taste.range).trim(' ', ',', '-', '(').ifEmpty { null }?.let { DraftLine(id, it.cap(), toTaste = true) }
        val turned = Regex("""^(\D+?)\s*[-–:]\s*($NUM.*)$""").find(t)?.takeIf { AMOUNT.find(it.groupValues[2]) != null }
        val m = AMOUNT.find(turned?.groupValues?.get(2) ?: t) ?: return DraftLine(id, t.take(RecipeRules.NAME).cap()); val n = number(m.groupValues[1])?.takeIf { it > 0 } ?: return DraftLine(id, t.take(RecipeRules.NAME).cap())
        val rest = m.groupValues[2].trim(); val first = rest.takeWhile { it.isLetter() }; val unit = UNITS[first.lowercase()]
        val left = (if (unit != null) rest.drop(first.length) else rest).trim(' ', '.', ',').replace(Regex("(?i)^of\\s+"), "")
        // "2 cloves" alone is cloves, not two of nothing.
        val name = turned?.let { it.groupValues[1] + if (left.isEmpty()) "" else ", $left" } ?: left.ifEmpty { rest }
        return DraftLine(id, name.trim().take(RecipeRules.NAME).cap(), RecipeRules.plain(n * (unit?.second ?: 1.0)).let { a -> if (unit?.second != null && unit.second > 2) RecipeRules.plain(Math.round(a.toDouble()).toDouble()) else a }, unit?.first ?: "pcs")
    }
    private fun String.cap() = replaceFirstChar { it.uppercase() }

    /** Its time and whistles come out of its words. Longer than a step may be, it is cut between sentences. */
    fun steps(text: String): List<DraftStep> { val t = bare(text); if (t.isEmpty()) return emptyList()
        val parts = mutableListOf(""); for (s in t.split(Regex("(?<=[.!?;])\\s+"))) for (piece in s.chunkedWords(RecipeRules.TEXT)) if (parts.last().isEmpty()) parts[parts.lastIndex] = piece else if (parts.last().length + 1 + piece.length <= RecipeRules.TEXT && t.length > RecipeRules.TEXT || t.length <= RecipeRules.TEXT) parts[parts.lastIndex] = parts.last() + " " + piece else parts += piece
        return parts.map { p -> val w = Regex("(?i)(\\d{1,2})(?:\\s*(?:-|–|to)\\s*\\d{1,2})?\\s*whistles?").find(p); val m = Regex("(?i)(\\d{1,4})(?:\\s*(?:-|–|to)\\s*(\\d{1,4}))?\\s*(min|minute|hour|hr)s?\\b").find(p); val n = w?.groupValues?.get(1)?.toInt()
            if (n != null && n in 1..RecipeRules.WHISTLES) DraftStep(0, text = p, time = DraftStep.Time.Whistles, whistles = n) else if (m != null) { val by = if (m.groupValues[3].lowercase().startsWith("h")) 3600 else 60; val a = m.groupValues[1].toInt() * by; val b = m.groupValues[2].toIntOrNull()?.times(by) ?: a
                if (a in 60..RecipeRules.SECONDS && b in a..RecipeRules.SECONDS) DraftStep(0, text = p, time = DraftStep.Time.Minutes, min = a, max = b) else DraftStep(0, text = p) } else DraftStep(0, text = p) } }
    private fun String.chunkedWords(max: Int): List<String> { if (length <= max) return listOf(this); val out = mutableListOf(""); for (w in split(' ').flatMap { it.chunked(max) }) if (out.last().length + 1 + w.length <= max) out[out.lastIndex] = (out.last() + " " + w).trim() else out += w; return out.filter { it.isNotEmpty() } }

    /** Null when there is neither an ingredient nor a step to find in it. */
    fun read(text: String): RecipeDraft? {
        var name = ""; var serves = 8; var minutes: Int? = null; var part = 0; val lines = mutableListOf<DraftLine>(); val steps = mutableListOf<DraftStep>(); val headed = text.lines().any { INGREDIENTS.matches(bare(it).trimEnd(':')) }
        for (raw in text.take(20_000).lines()) { val t = bare(raw); if (t.isEmpty()) continue; val head = t.trimEnd(':', ' ')
            if (STEPS.matches(head)) { part = 2; continue }; if (INGREDIENTS.matches(head)) { part = 1; Regex("(?i)(?:serves|for)\\s+(\\d{1,2})").find(t)?.let { serves = it.groupValues[1].toInt() * 2 }; continue }
            val short = t.length < 60 && part != 2; val s = if (short) Regex("(?i)\\b(?:serves|servings?|makes|yield)\\b\\s*:?\\s*(?:for\\s+)?(\\d{1,2})|^(\\d{1,2})\\s+(?:servings?|people|portions)\\b").find(t) else null
            val m = if (short) Regex("(?i)^(?:total|cook(?:ing)?|prep(?:aration)?|ready in)?\\s*(?:time)?\\s*:?\\s*(?:(\\d{1,2})\\s*(?:h|hrs?|hours?)\\b)?\\s*(?:(\\d{1,4})\\s*(?:m|mins?|minutes?)\\b)?").find(t)?.takeIf { it.groupValues[1].isNotEmpty() || it.groupValues[2].isNotEmpty() } else null
            if (s != null || m != null) { s?.let { serves = (it.groupValues[1].ifEmpty { it.groupValues[2] }.toInt() * 2).coerceIn(1, 200) }
                val time = m ?: Regex("(?i)(\\d{1,2}(?=\\s*h))?[^\\d]*?(\\d{1,4})\\s*min").find(t.substring((s?.range?.last ?: -1) + 1)); time?.let { val v = (it.groupValues[1].toIntOrNull() ?: 0) * 60 + (it.groupValues[2].toIntOrNull() ?: 0); if (v in 1..RecipeRules.MINUTES) minutes = maxOf(v, minutes ?: 0) }; continue }
            val amount = AMOUNT.find(t) != null || Regex("(?i)to taste|as needed|as required").containsMatchIn(t)
            when {
                name.isEmpty() && part == 0 && !amount -> name = t.take(RecipeRules.NAME)
                part == 1 || part == 0 && amount && t.length < 90 -> if (lines.size < RecipeRules.LINES) line(raw, lines.size)?.let { lines += it }
                part == 2 || !headed && lines.isNotEmpty() -> steps += steps(raw)
            } }
        if (lines.isEmpty() && steps.isEmpty()) return null
        val n = lines.size.coerceAtLeast(1); val kept = steps.take(RecipeRules.STEPS).mapIndexed { i, s -> s.copy(id = n + i) }
        return RecipeDraft(name, serves, minutes, lines.ifEmpty { listOf(DraftLine(0)) }, null, kept, emptyList(), n + kept.size)
    }
}
