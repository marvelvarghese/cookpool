package store.cookpool.app.core

import android.content.Context
import kotlinx.serialization.Serializable

/**
 * Cookpool's 18 built-in recipes and their photos. The website ships them in its
 * own code, not from the server, so the app carries the same list
 * (assets/catalogue.json, written by tools/catalogue.mjs). They work offline.
 */
object Catalogue {
    @Serializable data class Spec(
        val id: String, val name: String, val subtitle: String = "", val region: String = "", val minutes: Int = 0, val serves: Int = 1, val kcal: Int = 0, val proteinG: Int = 0, val photoUrl: String? = null,
        val ingredients: List<Line> = emptyList(), val steps: List<Step> = emptyList(),
    )
    @Serializable data class Line(val name: String, val quantity: Double? = null, val unit: String? = null, val dimension: String? = null, val toTaste: Boolean = false, val isMain: Boolean = false)
    @Serializable data class Step(val text: String, val minutes: Int? = null)

    var all: List<Spec> = emptyList(); private set
    fun open(c: Context) { all = c.assets.open("catalogue.json").bufferedReader().use { json.decodeFromString(it.readText()) }; foods = c.assets.open("foods.json").bufferedReader().use { json.decodeFromString(it.readText()) } }
    /** What the Add page offers before you search: a usual amount, price and use-by. */
    @Serializable data class Food(val id: String, val name: String, val category: String, val unit: String, val quantity: Double, val priceMinor: Long, val days: Int)
    var foods: List<Food> = emptyList(); private set
    fun find(id: String?) = all.firstOrNull { it.id == id }
    fun has(id: String) = id.startsWith("rcp_cat")
    /** A dish's photo, by its id or by a name like one of these: the server keeps none (photoForRecipe in recipe-catalogue.ts). */
    fun photo(id: String?, name: String? = null): String? = (find(id) ?: name?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }?.let { q -> all.firstOrNull { it.name.lowercase() == q } ?: all.firstOrNull { val n = it.name.lowercase(); n in q || q in n } })?.photoUrl
}
