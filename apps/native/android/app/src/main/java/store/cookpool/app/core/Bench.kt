package store.cookpool.app.core

import androidx.compose.runtime.*
import java.time.Instant
import kotlinx.serialization.Serializable

/** What happened while cooking: when each step was first seen and done, and the whistles heard. */
@Serializable data class CookLog(val recipe: String = "", val started: Map<Int, Long> = emptyMap(), val done: Map<Int, Long> = emptyMap(), val whistles: Map<Int, Int> = emptyMap())

/** The recipes on this phone and how each is being cooked: what was opened stays readable without a signal. */
object Bench {
    @Serializable private data class Shelf(val recipes: List<Recipe> = emptyList(), val mine: List<Recipe>? = null, val groups: List<Recipe>? = null, val links: Map<String, Links> = emptyMap(), val drafts: Map<String, Sizing> = emptyMap(), val log: CookLog = CookLog())
    private var shelf by mutableStateOf(Shelf())
    private fun put(s: Shelf) { shelf = s; Prefs.text("cook.shelf", json.encodeToString(s)) }
    fun open() { shelf = Prefs.text("cook.shelf")?.let { runCatching { json.decodeFromString<Shelf>(it) }.getOrNull() } ?: Shelf() }
    fun clear() { shelf = Shelf() }

    /** Your own recipes and saved copies, newest first; null until they were read once. */
    val mine get() = shelf.mine
    val groups get() = shelf.groups
    suspend fun readMine(api: Api): List<Recipe> = api.myRecipes().also { put(shelf.copy(mine = it)) }
    suspend fun readGroups(api: Api): List<Recipe> = api.exploreRecipes("groups").filter { !it.mine && !it.isSystem }.also { put(shelf.copy(groups = it)) }
    fun setMine(l: List<Recipe>) = put(shelf.copy(mine = l))

    fun recipe(id: String): Recipe? = Catalogue.find(id)?.recipe() ?: shelf.recipes.firstOrNull { it.id == id }
    suspend fun read(api: Api, id: String): Recipe = Catalogue.find(id)?.recipe() ?: api.recipe(id).recipe.also(::keep)
    /** The last twenty that were opened. */
    fun keep(r: Recipe) { put(shelf.copy(recipes = (listOf(r) + shelf.recipes.filter { it.id != r.id }).take(20), mine = shelf.mine?.map { if (it.id == r.id) r.copy(lines = emptyList(), guidedSteps = emptyList(), steps = emptyList()) else it })) }
    fun forget(id: String) = put(shelf.copy(recipes = shelf.recipes.filter { it.id != id }, links = shelf.links - id, drafts = shelf.drafts - id))
    /** Your copy of someone's recipe, or of a built-in one, which the server doesn't know: that one goes by its name. */
    fun copyOf(r: Recipe) = if (r.mine) null else shelf.mine?.firstOrNull { if (r.isSystem) it.name.equals(r.name, true) else it.source?.recipeId == r.id }

    fun links(id: String) = shelf.links[id]
    /** Asked at the largest size, so that every item that could go in is named, once for all sizes. */
    suspend fun readLinks(api: Api, id: String, stock: String) { if (Catalogue.has(id)) return; val m = api.recipeMatch(id, 20_000).links(stock); put(shelf.copy(links = (shelf.links - id).entries.toList().takeLast(39).associate { it.key to it.value } + (id to m))) }
    fun unlink(id: String) = put(shelf.copy(links = shelf.links - id))

    fun draft(id: String) = shelf.drafts[id] ?: Sizing()
    fun draft(id: String, d: Sizing) = put(shelf.copy(drafts = (shelf.drafts - id).entries.toList().takeLast(9).associate { it.key to it.value } + (id to d)))

    val log get() = shelf.log
    fun saw(recipe: String, step: Int) { val l = log.takeIf { it.recipe == recipe } ?: CookLog(recipe); if (step !in l.started) put(shelf.copy(log = l.copy(started = l.started + (step to System.currentTimeMillis())))) }
    fun did(recipe: String, step: Int) { val l = log; if (l.recipe == recipe && step in l.started && step !in l.done) put(shelf.copy(log = l.copy(done = l.done + (step to System.currentTimeMillis())))) }
    fun whistle(recipe: String, step: Int, n: Int) { val l = log.takeIf { it.recipe == recipe } ?: CookLog(recipe); put(shelf.copy(log = l.copy(whistles = l.whistles + (step to n)))) }
    /** The dish is made, or was given up: the next cook starts clean. */
    fun finish(recipe: String) = put(shelf.copy(drafts = shelf.drafts - recipe, log = CookLog()))
    /** For the server, which learns how long steps take. */
    fun stepLog(r: Recipe) = if (log.recipe != r.id) null else r.guidedSteps.mapNotNull { s -> val a = log.started[s.position]; val b = log.done[s.position]; if (s.key.isEmpty() || a == null || b == null) null else StepLog(s.key, Instant.ofEpochMilli(a).toString(), Instant.ofEpochMilli(b).toString()) }.take(40).ifEmpty { null }
    /** What each timed step took today, as the time at the recipe's own size. */
    fun today(r: Recipe, factor: Int): Map<String, IntRange> = if (log.recipe != r.id) emptyMap() else r.guidedSteps.mapNotNull { s ->
        val a = log.started[s.position]; val b = log.done[s.position]; if (a == null || b == null || s.phase != "cook" || s.whistles != null || s.minSeconds == null || s.key.isEmpty()) return@mapNotNull null
        val f = factor / 1000.0; val m = Math.round((b - a) / 60_000.0 / when (s.timeRule) { "linear" -> f; "partly" -> Math.sqrt(f); else -> 1.0 }).toInt().coerceIn(1, 1440) * 60; s.key to m..m }.toMap()
}
