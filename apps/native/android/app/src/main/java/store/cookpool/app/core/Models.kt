package store.cookpool.app.core

import kotlinx.serialization.Serializable

// What the kitchen API answers and takes: packages/contracts/src/kitchen*.ts.
// Everything has a default, so a field the server adds or drops later breaks nothing.
// Money is in minor units (paise). Amounts end in "Milli": thousandths of a piece, gram, millilitre or pack.
// Portions end in "Half": 3 is one and a half. Kinds and states are the server's own words, as text.

// Account

@Serializable data class User(val id: String = "", val email: String = "", val displayName: String? = null, val lastOrgSlug: String? = null)
@Serializable data class SessionInfo(val id: String = "", val expiresAt: String = "", val createdAt: String = "")
@Serializable data class Session(val session: SessionInfo = SessionInfo(), val user: User = User())
@Serializable data class UserAnswer(val user: User = User())
/** An AI assistant this account let in. [scopes] is what it may do now, of [grantedScopes]: kitchen.read, money.read, timers.write, suggest.write, money.write. */
@Serializable data class Assistant(val id: String = "", val scopes: List<String> = emptyList(), val grantedScopes: List<String> = emptyList(), val clientName: String = "", val clientId: String = "", val createdAt: String = "", val expiresAt: String = "", val lastUsedAt: String? = null)
@Serializable data class Assistants(val delegations: List<Assistant> = emptyList())
@Serializable data class AssistantAnswer(val delegation: Assistant = Assistant())

/** Which pushes are on. A kind that isn't here follows [PushKinds.on]. */
@Serializable data class PushPreference(val channel: String = "push", val kinds: Map<String, Boolean?> = emptyMap(), val updatedAt: String = "")
@Serializable data class PushPreferences(val preferences: List<PushPreference> = emptyList()) { val kinds get() = preferences.firstOrNull { it.channel == "push" }?.kinds ?: emptyMap() }
@Serializable data class PushPreferenceAnswer(val preference: PushPreference = PushPreference())
object PushKinds {
    val live = listOf("kitchen.cook_started", "kitchen.you_used", "kitchen.claim_needed", "kitchen.about_to_finalize", "kitchen.sent_to_spliteco")
    val all = listOf("kitchen.dish_posted", "kitchen.portion_set", "kitchen.paid_you") + live + listOf("kitchen.followed", "kitchen.follow_request", "kitchen.commented", "kitchen.yum", "kitchen.cooked_yours")
    fun on(kind: String, saved: Map<String, Boolean?>) = saved[kind] ?: (kind == "kitchen.dish_posted" || kind in live)
}

// Kitchens

@Serializable data class Kitchen(val id: String = "", val name: String = "", val slug: String = "", val createdAt: String = "", val splitecoGroupId: String = "")
@Serializable data class Kitchens(val kitchens: List<Kitchen> = emptyList())
@Serializable data class KitchenAnswer(val kitchen: Kitchen = Kitchen())
/** A SplitEco group that isn't a kitchen yet. Only its [admin] can make it one. */
@Serializable data class SplitecoGroup(val id: String = "", val name: String = "", val memberCount: Int = 0, val admin: Boolean = false)
@Serializable data class SplitecoGroups(val groups: List<SplitecoGroup> = emptyList())
/** [role] is owner, admin, builder or viewer. */
@Serializable data class Member(val subjectId: String = "", val displayName: String? = null, val role: String = "", val memberId: String? = null, val joinedAt: String? = null)
@Serializable data class Members(val members: List<Member> = emptyList())
/** [wastePolicy] is split_equally or buyer_absorbs. */
@Serializable data class KitchenSettings(val currency: String = "INR", val wastePolicy: String = "split_equally", val updatedAt: String? = null)

/** Your own things, or a kitchen's. */
@Serializable data class PantryRef(val kind: String = "personal", val orgId: String? = null, val slug: String? = null, val name: String = "") { val key get() = orgId ?: "personal" }
@Serializable data class Pantry(val kind: String = "personal", val orgId: String? = null, val slug: String? = null, val name: String = "", val itemCount: Int = 0, val useSoonCount: Int = 0, val expiredCount: Int = 0, val worthMinor: Long = 0, val currency: String = "INR", val wastePolicy: String? = null) {
    /** "org_…" or "personal", as the items query and a purchase take it. */
    val key get() = orgId ?: "personal"
}
@Serializable data class Pantries(val pantries: List<Pantry> = emptyList())

// Items

/** A word for an amount of this item, such as "slice": [count] of them weigh [amountMilli]. */
@Serializable data class ItemMeasure(val id: String? = null, val one: String = "", val many: String = "", val count: Int = 1, val amountMilli: Long = 0)
@Serializable data class ItemMeasures(val measures: List<ItemMeasure> = emptyList())

@Serializable data class KitchenItem(
    val id: String = "", val pantry: PantryRef = PantryRef(), val name: String = "", val category: String = "",
    /** count, mass, volume or pack. */
    val dimension: String = "count",
    val displayUnit: String = "pcs", val qtyBought: Double = 0.0, val qtyLeft: Double = 0.0, val qtyBoughtMilli: Long = 0, val qtyLeftMilli: Long = 0,
    /** For all that was bought; [worthMinor] is for what is left; [unitPriceMinor] is for 1 g, ml, piece or pack, so it is too coarse to show. */
    val priceMinor: Long = 0, val currency: String = "INR", val unitPriceMinor: Long = 0, val worthMinor: Long = 0,
    val paidBy: String = "", val boughtOn: String = "", val expiresOn: String? = null, val daysToUseBy: Int? = null,
    val wastePolicy: String? = null, val wastePolicyOverride: String? = null,
    /** active, used_up, wasted or removed. */
    val state: String = "active", val version: Int = 1, val createdBy: String = "", val createdAt: String = "", val updatedAt: String = "",
    val measures: List<ItemMeasure> = emptyList(), val note: String? = null, val tag: String? = null, val kitchenCategory: String = "Pantry",
    /** Its buyer wants to be asked; [mustAsk] is whether that means you, and [answerer] is who says yes. */
    val askFirst: Boolean = false, val allowed: List<String> = emptyList(), val mustAsk: Boolean = false, val answerer: String? = null,
    /** Only lists across kitchens say no: you can see that kitchen, but not use from it. */
    val canUse: Boolean = true,
) {
    /** The unit its thousandths count. */
    val base get() = baseUnit(dimension)
    val kitchen get() = pantry.key
    /** Under a fifth left, as the website draws it. */
    val low get() = qtyBoughtMilli > 0 && qtyLeftMilli * 5 < qtyBoughtMilli
}
fun baseUnit(dimension: String?) = when (dimension) { "mass" -> "g"; "volume" -> "ml"; "pack" -> "pack"; else -> "pcs" }
@Serializable data class Items(val items: List<KitchenItem> = emptyList(), val nextCursor: String? = null)
@Serializable data class ItemAnswer(val item: KitchenItem = KitchenItem())

/** A kitchen's log: money that moved, by kind expense, use, dish, waste, settlement or reversal. */
@Serializable data class Txn(
    val id: String = "", val orgId: String = "", val kind: String = "", val title: String = "", val totalMinor: Long = 0, val currency: String = "INR", val occurredAt: String = "", val createdBy: String = "", val createdAt: String = "",
    val sourceKind: String? = null, val sourceId: String? = null, val reverses: String? = null, val reversed: Boolean = false, val reversedBy: String? = null, val method: String? = null, val note: String? = null, val splits: List<TxnSplit> = emptyList(),
)
@Serializable data class TxnSplit(val subjectId: String = "", val paidMinor: Long = 0, val owedMinor: Long = 0)
@Serializable data class Txns(val items: List<Txn> = emptyList(), val nextCursor: String? = null)
@Serializable data class TxnAnswer(val txn: Txn = Txn())

/** Something taken from, or put back on, an item: use, dish, waste, transfer, adjust or reversal. */
@Serializable data class StockMove(
    val id: String = "", val itemId: String = "", val kind: String = "", val qtyMilli: Long = 0, val quantity: Double = 0.0, val unit: String = "", val label: String? = null, val costMinor: Long = 0, val actor: String = "",
    val consumers: List<String>? = null, val txnId: String? = null, val reverses: String? = null, val at: String = "", val undone: Boolean = false, val undoneBy: String? = null, val via: String? = null,
)
@Serializable data class StockMoves(val moves: List<StockMove> = emptyList())
/** What this use will cost you: it goes to SplitEco when [closesAt] passes, and can be undone until then. */
@Serializable data class AutoSplit(val splitAmountMinor: Long = 0, val currency: String = "INR", val owedTo: String = "", val runId: String = "", val closesAt: String = "")
@Serializable data class Used(val item: KitchenItem = KitchenItem(), val move: StockMove = StockMove(), val txn: Txn? = null, val autoSplit: AutoSplit? = null, val addedToShopping: Boolean = false, val ask: Ask? = null)

@Serializable data class UsualNow(val bucket: String = "", val qtyMilli: Long = 0, val quantity: Double = 0.0, val unit: String = "", val label: String? = null, val consumerIds: List<String> = emptyList(), val count: Int = 0)
/** What you usually take of something. [now] is for this time of day: morning, midday, evening or night. */
@Serializable data class Usual(
    val itemId: String = "", val name: String = "", val pantry: PantryRef = PantryRef(), val lastQtyMilli: Long = 0, val lastQuantity: Double = 0.0, val lastUnit: String = "", val lastLabel: String? = null, val measures: List<ItemMeasure> = emptyList(),
    val consumers: List<String> = emptyList(), val usedCount: Int = 0, val lastUsedAt: String = "", val qtyLeftMilli: Long = 0, val now: UsualNow? = null, val strip: Boolean = false,
)
@Serializable data class Usuals(val usuals: List<Usual> = emptyList(), val bucket: String? = null)

/** Something bought before, to fill the Add form with. */
@Serializable data class PastItem(val name: String = "", val category: String = "", val dimension: String = "count", val unit: String = "pcs", val quantity: Double = 0.0, val qtyMilli: Long = 0, val priceMinor: Long = 0, val currency: String = "INR", val pantry: PantryRef = PantryRef(), val paidBy: String = "", val wastePolicy: String? = null, val useByDays: Int? = null, val times: Int = 0, val lastBoughtOn: String = "")
@Serializable data class PastItems(val items: List<PastItem> = emptyList())

/**
 * A new item, on its own or in a purchase. [quantity] is what a person typed, in [unit]: pcs, dozen, g, kg, ml, L, tsp, tbsp, cup or pack.
 * [expiresOn] and [boughtOn] are yyyy-MM-dd. [paidBy], [askFirst], [allowed] and [wastePolicy] are for shared kitchens.
 */
@Serializable data class NewItem(
    val name: String, val category: String, val quantity: String, val unit: String, val priceMinor: Long, val currency: String? = null, val boughtOn: String? = null, val expiresOn: String? = null, val note: String? = null, val tag: String? = null,
    val paidBy: String? = null, val wastePolicy: String? = null, val askFirst: Boolean? = null, val allowed: List<String>? = null,
)
/** [pantry] is "org_…" or "personal". [fromItemId] is the item it replaces, from a restock or a receipt. */
@Serializable data class PurchaseLine(val pantry: String, val name: String, val category: String, val quantity: String, val unit: String, val priceMinor: Long, val currency: String? = null, val expiresOn: String? = null, val wastePolicy: String? = null, val note: String? = null, val fromItemId: String? = null)
@Serializable data class Purchase(val purchaseId: String = "", val items: List<KitchenItem> = emptyList())
/** [kept] had been used already, so it stayed. */
@Serializable data class PurchaseUndone(val purchaseId: String = "", val removed: List<KitchenItem> = emptyList(), val kept: List<KitchenItem> = emptyList())

@Serializable data class RestockLast(val itemId: String = "", val quantityMilli: Long = 0, val unit: String = "", val priceMinor: Long = 0, val currency: String = "INR", val wastePolicy: String? = null, val expiresAfterDays: Int? = null, val paidBy: String = "")
/** Which of these are set follows [RestockLine.reason]. */
@Serializable data class RestockWhy(val finishedAt: String? = null, val how: String? = null, val itemId: String? = null, val leftQtyMilli: Long? = null, val boughtQtyMilli: Long? = null, val everyDays: Int? = null, val lastBoughtAt: String? = null, val times: Int? = null)
@Serializable data class RestockLine(val reason: String = "", val name: String = "", val nameKey: String = "", val category: String = "", val pantry: PantryRef = PantryRef(), val canAdd: Boolean = false, val last: RestockLast = RestockLast(), val why: RestockWhy = RestockWhy())
@Serializable data class Restock(val finished: List<RestockLine> = emptyList(), val runningLow: List<RestockLine> = emptyList(), val usual: List<RestockLine> = emptyList())

/** A line read from a receipt. [confidence] is sure or check, and [reason] says what to check. */
@Serializable data class ReceiptLine(val text: String = "", val name: String? = null, val foodId: String? = null, val quantity: Double? = null, val unit: String? = null, val priceMinor: Long? = null, val pantry: PantryRef? = null, val fromItemId: String? = null, val confidence: String = "check", val reason: String? = null)
/** discount, tax, charge or roundoff; negative takes off. */
@Serializable data class ReceiptAdjustment(val kind: String = "", val label: String = "", val amountMinor: Long = 0)
@Serializable data class Receipt(val store: String? = null, val date: String? = null, val total: Long? = null, val currency: String = "INR", val sumMinor: Long = 0, val totalMatches: Boolean = false, val lines: List<ReceiptLine> = emptyList(), val adjustments: List<ReceiptAdjustment> = emptyList())

// Always have, and the shopping list

/** [status] is ok, low or out; low and out are on the shopping list. */
@Serializable data class Staple(
    val id: String = "", val name: String = "", val foodKey: String? = null, val status: String = "ok", val lastPriceMinor: Long? = null, val currency: String? = null, val lastQtyMilli: Long? = null, val lastUnit: String? = null, val wantQtyMilli: Long? = null, val wantUnit: String? = null,
    val boughtAt: String? = null, val updatedBy: String = "", val updatedAt: String = "",
)
@Serializable data class ShoppingItem(val id: String = "", val name: String = "", val qtyMilli: Long? = null, val unit: String? = null, val addedBy: String = "", val createdAt: String = "", val reason: String? = null, val lastPriceMinor: Long? = null, val currency: String? = null)
@Serializable data class StaplePantry(val owner: PantryRef = PantryRef(), val currency: String = "INR", val splitAmong: List<String> = emptyList(), val staples: List<Staple> = emptyList(), val isSet: Boolean = false, val items: List<ShoppingItem> = emptyList()) {
    /** The shopping list: what is low or out, then what was written in (shoppingLines in kitchen-staples.ts). */
    val lines get() = staples.filter { it.status != "ok" }.map { ShoppingLine(it.id, it.name, it.wantQtyMilli ?: it.lastQtyMilli, if (it.wantQtyMilli != null) it.wantUnit else it.lastUnit, it.lastPriceMinor, staple = it) } +
        items.map { ShoppingLine(it.id, it.name, it.qtyMilli, it.unit, it.lastPriceMinor, item = it) }
}
/** One row of the shopping list; exactly one of [staple] and [item] is set. */
data class ShoppingLine(val id: String, val name: String, val qtyMilli: Long?, val unit: String?, val lastPriceMinor: Long?, val staple: Staple? = null, val item: ShoppingItem? = null)
@Serializable data class Staples(val pantries: List<StaplePantry> = emptyList())
@Serializable data class StapleAnswer(val staple: Staple = Staple(), val txn: Txn? = null)
@Serializable data class ShoppingItemAnswer(val item: ShoppingItem = ShoppingItem())
@Serializable data class ShoppingCleared(val items: List<ShoppingItem> = emptyList(), val staples: List<Staple> = emptyList())

// Asking before using

@Serializable data class AskItem(val id: String = "", val ref: String = "", val name: String = "", val pantry: PantryRef = PantryRef(), val displayUnit: String = "", val qtyLeftMilli: Long = 0, val qtyLeft: Double = 0.0, val state: String = "active")
/** [state] is pending, approved, declined, canceled or lapsed (after a day). [amount] is in words. [enough] is whether that much is still there. */
@Serializable data class Ask(
    val id: String = "", val orgId: String = "", val item: AskItem = AskItem(), val asker: String = "", val askerName: String? = null, val qtyMilli: Long = 0, val quantity: Double = 0.0, val unit: String = "", val label: String? = null, val amount: String = "",
    val consumers: List<String> = emptyList(), val consumerNames: List<String?> = emptyList(), val weights: List<Double>? = null, val source: String = "pantry", val state: String = "pending", val createdAt: String = "", val expiresAt: String = "", val answeredAt: String? = null,
    val answeredBy: String? = null, val answerer: String? = null, val answererName: String? = null, val paidBy: String = "", val costMinor: Long = 0, val backMinor: Long = 0, val currency: String = "INR", val enough: Boolean = true, val moveId: String? = null, val txnId: String? = null,
)
@Serializable data class AskAnswer(val ask: Ask = Ask())
@Serializable data class Asks(val toAnswer: List<Ask> = emptyList(), val mine: List<Ask> = emptyList())

// Recipes

@Serializable data class Food(val key: String = "", val name: String = "", val dimension: String = "count", val eachG: Double? = null, val category: String = "", val gPerMl: Double? = null, val matchedName: String? = null)
@Serializable data class Foods(val foods: List<Food> = emptyList(), val isDefault: Boolean = false)
@Serializable data class RecipeSource(val recipeId: String? = null, val ownerId: String? = null, val ownerName: String? = null)
@Serializable data class RecipeLine(val position: Int = 0, val foodKey: String? = null, val name: String = "", val qtyMilli: Long? = null, val quantity: Double? = null, val unit: String? = null, val dimension: String? = null, val toTaste: Boolean = false, val isMain: Boolean = false)
@Serializable data class LearnedTime(val lowSeconds: Int = 0, val highSeconds: Int = 0, val cooks: Int = 0, val samples: Int = 0)
/** [phase] is prep or cook, [heat] 0 to 3, [timeRule] fixed, partly or linear, [sense] look, smell, sound, feel or taste. [lines] are the positions of the ingredients it uses. */
@Serializable data class RecipeStep(
    val position: Int = 0, val key: String = "", val text: String = "", val phase: String = "cook", val lines: List<Int> = emptyList(), val heat: Int? = null, val minSeconds: Int? = null, val maxSeconds: Int? = null, val whistles: Int? = null,
    val handsOff: Boolean = false, val timeRule: String = "fixed", val sense: String? = null, val checkpoint: String? = null, val tip: String? = null, val learned: LearnedTime? = null,
)
@Serializable data class LongPrep(val position: Int = 0, val key: String = "", val seconds: Int = 0, val text: String = "")
/** How much of it is in the kitchen. [maxFactorMilli] is how far it can be scaled with what is there. */
@Serializable data class MatchSummary(val lines: Int = 0, val have: Int = 0, val short: Int = 0, val missing: Int = 0, val always: Int = 0, val missingNames: List<String> = emptyList(), val maxFactorMilli: Int? = null)
/**
 * A recipe. Lists leave out [lines], [steps], [guidedSteps], [tools], [longPrep] and [linkCode]; Explore adds [match].
 * [visibility] is only_me, groups or link; [listed] shows it to everyone. [kind] is breakfast, dal_curry, rice, roti, snack, sweet, drink or other.
 */
@Serializable data class Recipe(
    val id: String = "", val ownerId: String = "", val ownerName: String? = null, val name: String = "", val servesHalf: Int = 2, val serves: Double = 1.0, val minutes: Int? = null, val kind: String? = null, val visibility: String = "groups", val isSystem: Boolean = false, val mine: Boolean = false,
    val source: RecipeSource? = null, val savedBy: Int = 0, val lineCount: Int = 0, val main: RecipeLine? = null, val lastCookedAt: String? = null, val createdAt: String = "", val updatedAt: String = "", val listed: Boolean = false,
    val lines: List<RecipeLine> = emptyList(), val steps: List<String> = emptyList(), val linkCode: String? = null, val guidedSteps: List<RecipeStep> = emptyList(), val tools: List<String> = emptyList(), val longPrep: List<LongPrep> = emptyList(),
    val match: MatchSummary? = null,
)
@Serializable data class LastCookLine(val recipeLine: Int = 0, val itemId: String = "", val name: String = "", val qtyMilli: Long = 0, val quantity: Double = 0.0, val unit: String = "", val label: String? = null)
@Serializable data class LastCook(val dishId: String = "", val cookedAt: String = "", val recipeFactorMilli: Int? = null, val portionsHalf: Int = 2, val lines: List<LastCookLine> = emptyList())
@Serializable data class RecipeAnswer(val recipe: Recipe = Recipe(), val lastCook: LastCook? = null)
@Serializable data class Recipes(val recipes: List<Recipe> = emptyList(), val nextCursor: String? = null, val subjectId: String? = null, val displayName: String? = null)
@Serializable data class CookNowEntry(val recipe: Recipe = Recipe(), val match: MatchSummary = MatchSummary(), val forPortionsHalf: Int? = null)
@Serializable data class CookNow(val recipes: List<CookNowEntry> = emptyList())

@Serializable data class MatchItem(val itemId: String = "", val ref: String = "", val orgId: String? = null, val pantry: PantryRef = PantryRef(), val name: String = "", val qtyLeftMilli: Long = 0, val takeMilli: Long = 0, val unit: String = "", val expiresOn: String? = null)
/** [status] is have, short, missing or always. [items] are what to take from, soonest to spoil first. */
@Serializable data class LineMatch(val position: Int = 0, val status: String = "missing", val needMilli: Long? = null, val needQuantity: Double? = null, val unit: String? = null, val availableMilli: Long = 0, val items: List<MatchItem> = emptyList())
/** [label] is ready to show: "3½", "about 3". */
@Serializable data class ScaledPortions(val portionsHalf: Int = 2, val about: Boolean = false, val label: String = "")
@Serializable data class UnlinkedItem(val itemId: String = "", val orgId: String? = null, val name: String = "", val nameKey: String = "")
@Serializable data class RecipeMatch(val recipeId: String = "", val factorMilli: Int = 1000, val portions: ScaledPortions = ScaledPortions(), val lines: List<LineMatch> = emptyList(), val summary: MatchSummary = MatchSummary(), val unlinked: List<UnlinkedItem> = emptyList())

@Serializable data class NewLine(val name: String, val quantity: String? = null, val unit: String? = null, val toTaste: Boolean? = null, val isMain: Boolean? = null, val foodKey: String? = null)
/** Send [key] back for a step that was there before, so its learned times stay with it. */
@Serializable data class NewStep(val text: String, val key: String? = null, val phase: String? = null, val lines: List<Int>? = null, val heat: Int? = null, val minSeconds: Int? = null, val maxSeconds: Int? = null, val whistles: Int? = null, val handsOff: Boolean? = null, val timeRule: String? = null, val sense: String? = null, val checkpoint: String? = null, val tip: String? = null)
@Serializable data class NewRecipe(val name: String, val servesHalf: Int, val lines: List<NewLine>, val steps: List<NewStep>, val minutes: Int? = null, val kind: String? = null, val visibility: String? = null, val tools: List<String>? = null)

// Dishes

@Serializable data class DishIngredient(val itemId: String = "", val name: String = "", val orgId: String? = null, val paidBy: String = "", val qtyMilli: Long = 0, val quantity: Double = 0.0, val unit: String = "", val label: String? = null, val costMinor: Long = 0, val useTxnId: String? = null, val recipeLine: Int? = null)
@Serializable data class DishOwed(val orgId: String = "", val buyerId: String = "", val amountMinor: Long = 0)
@Serializable data class DishShare(val id: String = "", val subjectId: String = "", val portionsHalf: Int? = null, val exactMinor: Long? = null, val source: String = "", val setBy: String? = null, val createdAt: String = "", val updatedAt: String = "")
/** What a person pays for the dish, worked out by the server. */
@Serializable data class DishAmount(val subjectId: String = "", val portionsHalf: Int? = null, val exactMinor: Long? = null, val owedMinor: Long = 0)
/** A person's share against what the cook used of theirs. */
@Serializable data class DishNet(val subjectId: String = "", val owesCookMinor: Long = 0, val cookOwesMinor: Long = 0, val netMinor: Long = 0)
/** [state] is draft, open (posted, people say what they ate), finalized or canceled. [splitMode] is assign or claims. */
@Serializable data class Dish(
    val id: String = "", val cook: String = "", val orgId: String? = null, val name: String = "", val portionsHalf: Int = 2, val portions: Double = 1.0, val extrasMinor: Long = 0, val ingredientsMinor: Long = 0, val totalMinor: Long = 0, val currency: String = "INR",
    val splitMode: String = "assign", val state: String = "draft", val txnId: String? = null, val leftoverItemId: String? = null, val cookedAt: String = "", val finalizedAt: String? = null, val canceledAt: String? = null, val createdAt: String = "", val updatedAt: String = "",
    val ingredients: List<DishIngredient> = emptyList(), val recipeId: String? = null, val recipeFactorMilli: Int? = null, val servingWord: String = "portion", val servingPerHalfMilli: Int? = null, val splitAt: String? = null,
    val fromMineMinor: Long = 0, val owes: List<DishOwed> = emptyList(), val shares: List<DishShare> = emptyList(), val myClaimHalf: Int = 0, val claimedHalf: Int = 0, val unclaimedHalf: Int = 0, val unclaimedMinor: Long = 0, val amounts: List<DishAmount> = emptyList(), val netting: List<DishNet> = emptyList(),
)
@Serializable data class DishAnswer(val dish: Dish = Dish())
@Serializable data class Dishes(val dishes: List<Dish> = emptyList(), val nextCursor: String? = null)
/** [quantity] in [unit], or in one of the item's own words in [measure]. [recipeLine] is the position of the line it is for. */
@Serializable data class UseInDish(val itemId: String, val quantity: String, val unit: String? = null, val measure: String? = null, val recipeLine: Int? = null)
/** Something bought for this dish; what isn't used stays in the kitchen. */
@Serializable data class BuyForDish(val name: String, val quantity: String, val unit: String, val priceMinor: Long, val category: String? = null, val expiresOn: String? = null, val useQuantity: String? = null, val useUnit: String? = null, val recipeLine: Int? = null)
/** When a step was started and done, to learn how long it takes. */
@Serializable data class StepLog(val key: String, val startedAt: String, val doneAt: String)
/** [orgId] null cooks for yourself. [recipeId] takes the server's recipes only, never a built-in "rcp_cat…" one. */
@Serializable data class NewDish(
    val name: String, val orgId: String?, val portionsHalf: Int, val splitMode: String, val extrasMinor: Long? = null, val ingredients: List<UseInDish>? = null, val newItems: List<BuyForDish>? = null, val recipeId: String? = null, val recipeFactorMilli: Int? = null, val servingWord: String? = null, val stepLog: List<StepLog>? = null,
)
/** A person in a split: nothing more for equal, else [servings], [exactMinor], or [percentBp] in hundredths of a percent. */
@Serializable data class SplitMember(val subjectId: String, val servings: Int? = null, val exactMinor: Long? = null, val percentBp: Int? = null)

/** A bill on its way to SplitEco: open, pending (can be undone until [closesAt]), waiting (SplitEco didn't answer), sent, changed, canceled, deleted or empty. */
@Serializable data class Run(val id: String = "", val kind: String = "", val status: String = "", val startedBy: String = "", val closesAt: String? = null, val splitecoExpenseId: String? = null, val splitecoUrl: String? = null, val lastError: String? = null, val nextAttemptAt: String? = null)
@Serializable data class RunAnswer(val run: Run = Run())

@Serializable data class KitchenTimer(val id: String = "", val label: String = "", val body: String? = null, val url: String = "", val endsAt: String = "", val createdAt: String = "", val sentAt: String? = null, val canceledAt: String? = null)
@Serializable data class KitchenTimers(val timers: List<KitchenTimer> = emptyList())
@Serializable data class KitchenTimerAnswer(val timer: KitchenTimer = KitchenTimer())

// Money, from SplitEco

@Serializable data class Amount(val currency: String = "INR", val amountMinor: Long = 0)
/** [net] above zero is owed to them. [subjectId] is null for someone in SplitEco who never opened CookPool. */
@Serializable data class BalancePerson(val splitecoUserId: String = "", val subjectId: String? = null, val displayName: String = "", val isMe: Boolean = false, val net: List<Amount> = emptyList())
/** [direction] is you_owe or owes_you. */
@Serializable data class BalanceWithYou(val splitecoUserId: String = "", val subjectId: String? = null, val displayName: String = "", val direction: String = "", val currency: String = "INR", val amountMinor: Long = 0)
@Serializable data class Balances(val youOwe: List<Amount> = emptyList(), val youAreOwed: List<Amount> = emptyList(), val withYou: List<BalanceWithYou> = emptyList(), val people: List<BalancePerson> = emptyList(), val splitecoUrl: String? = null)
@Serializable data class BalancesAnswer(val balances: Balances = Balances())
@Serializable data class BillPerson(val splitecoUserId: String = "", val displayName: String = "", val amountMinor: Long = 0)
@Serializable data class Bill(val id: String = "", val title: String = "", val date: String = "", val currency: String = "INR", val amountMinor: Long = 0, val paidBy: List<BillPerson> = emptyList(), val usedBy: List<BillPerson> = emptyList())
/** [me] is your SplitEco ID, to find yourself in them. */
@Serializable data class Bills(val activity: List<Bill> = emptyList(), val me: String? = null)
@Serializable data class PaymentHandle(val splitecoUserId: String = "", val upiId: String = "")
@Serializable data class PaymentHandles(val handles: List<PaymentHandle> = emptyList())

// Inbox

@Serializable data class InboxDish(val id: String = "", val orgId: String? = null, val groupName: String? = null, val groupSlug: String? = null, val name: String = "", val cook: String = "", val cookName: String? = null, val state: String = "", val splitMode: String = "", val portionsHalf: Int = 0, val claimedHalf: Int = 0, val unclaimedHalf: Int = 0, val perPortionMinor: Long = 0, val totalMinor: Long = 0, val currency: String = "INR", val cookedAt: String = "")
@Serializable data class InboxStock(val id: String = "", val ref: String = "", val name: String = "", val pantry: PantryRef = PantryRef(), val orgId: String? = null, val qtyLeftMilli: Long = 0, val quantity: Double = 0.0, val unit: String = "", val expiresOn: String = "", val daysToUseBy: Int = 0, val canUse: Boolean = true)
@Serializable data class InboxUsual(val quantity: Double = 0.0, val unit: String = "", val qtyMilli: Long = 0)
/** [kind] is claim_dish or finalize_dish (with [dish]), or use_soon (with [item]). payment_due and flag are left from before SplitEco and don't come. */
@Serializable data class InboxEntry(val kind: String = "", val dish: InboxDish? = null, val item: InboxStock? = null, val usual: InboxUsual? = null)
@Serializable data class InboxAsk(val ask: Ask = Ask())
@Serializable data class Inbox(val items: List<InboxEntry> = emptyList(), val counts: Map<String, Int> = emptyMap(), val asks: List<InboxAsk> = emptyList())

// Community

/** [privacy] is public or private. */
@Serializable data class Profile(val userId: String = "", val handle: String = "", val name: String = "", val about: String? = null, val privacy: String = "public", val handleChangedAt: String? = null, val nextHandleChangeAt: String? = null)
@Serializable data class MyProfile(val profile: Profile? = null)
/** [reason] is handle_taken, handle_reserved or handle_shape. */
@Serializable data class HandleCheck(val handle: String = "", val available: Boolean = false, val reason: String? = null)
/** [following] is none, requested or accepted. [why] comes with suggestions. */
@Serializable data class Person(val userId: String = "", val handle: String = "", val name: String = "", val about: String? = null, val privacy: String = "public", val following: String = "none", val why: String? = null)
@Serializable data class People(val people: List<Person> = emptyList(), val nextCursor: String? = null)
@Serializable data class Suggestions(val fromGroups: List<Person> = emptyList(), val fromRecipes: List<Person> = emptyList(), val popular: List<Person> = emptyList())
@Serializable data class ProfileCounts(val posts: Int = 0, val recipes: Int = 0, val followers: Int = 0, val following: Int = 0)
@Serializable data class Relationship(val following: String = "none", val followsYou: Boolean = false, val blocked: Boolean = false, val muted: Boolean = false, val isYou: Boolean = false)
@Serializable data class ProfileName(val handle: String = "", val name: String = "")
/** [canSee] is false for a private person who hasn't accepted you: posts and recipes then answer 403. */
@Serializable data class PersonProfile(val profile: Profile = Profile(), val counts: ProfileCounts = ProfileCounts(), val relationship: Relationship = Relationship(), val followedBy: List<ProfileName> = emptyList(), val canSee: Boolean = true)
@Serializable data class FollowAnswer(val state: String = "none")
@Serializable data class BlockedPerson(val userId: String = "", val handle: String? = null, val name: String? = null, val blockedAt: String = "")
@Serializable data class Blocks(val blocks: List<BlockedPerson> = emptyList())

/** What a post tells about the cooking. */
@Serializable data class PostShow(val size: Boolean = false, val time: Boolean = false, val ate: Boolean = false, val steps: Boolean = false)
@Serializable data class PostMain(val name: String = "", val qtyMilli: Long = 0, val unit: String = "")
@Serializable data class PostSize(val factorMilli: Int? = null, val main: PostMain? = null, val portionsHalf: Int = 0)
@Serializable data class PostSteps(val done: Int = 0, val total: Int = 0)
@Serializable data class PostStats(val size: PostSize? = null, val minutes: Int? = null, val ate: Int? = null, val steps: PostSteps? = null)
@Serializable data class PostRecipe(val id: String = "", val name: String = "", val linkCode: String? = null)
@Serializable data class Yums(val count: Int = 0, val mine: Boolean = false, val names: List<String> = emptyList())
@Serializable data class YumAnswer(val yums: Yums = Yums())
@Serializable data class Count(val count: Int = 0)
@Serializable data class StepCompare(val usualMinutes: Int = 0, val cooks: Int = 0)
/** [audience] is followers, public or me. A post has no photo: the dish's name finds one of the built-in ones. */
@Serializable data class Post(val id: String = "", val author: Profile? = null, val title: String = "", val caption: String? = null, val audience: String = "followers", val show: PostShow = PostShow(), val stats: PostStats = PostStats(), val recipe: PostRecipe? = null, val yums: Yums = Yums(), val comments: Count = Count(), val stepCompare: StepCompare? = null, val mine: Boolean = false, val createdAt: String = "", val editedAt: String? = null)
@Serializable data class PostAnswer(val post: Post = Post())
@Serializable data class Posts(val posts: List<Post> = emptyList(), val nextCursor: String? = null, val tab: String? = null)
@Serializable data class PostDeleted(val restoreUntil: String = "")
@Serializable data class Comment(val id: String = "", val postId: String = "", val author: Profile = Profile(), val body: String = "", val createdAt: String = "", val mine: Boolean = false, val canRemove: Boolean = false)
@Serializable data class Comments(val comments: List<Comment> = emptyList(), val count: Int = 0, val nextCursor: String? = null)
@Serializable data class CommentAnswer(val comment: Comment = Comment())

@Serializable data class NewsRecipe(val id: String = "", val name: String = "")
@Serializable data class NewsPost(val id: String = "", val title: String = "")
@Serializable data class NewsComment(val id: String = "", val body: String = "")
/** Someone did something: followed, follow_accepted, yum, comment, cooked_yours or saved_yours. [others] is how many more than [actors]. */
@Serializable data class News(val id: String = "", val kind: String = "", val at: String = "", val unread: Boolean = false, val actor: Person = Person(), val actors: List<Person> = emptyList(), val others: Int = 0, val post: NewsPost? = null, val comment: NewsComment? = null, val recipe: NewsRecipe? = null)
@Serializable data class FollowRequests(val count: Int = 0, val people: List<Person> = emptyList())
@Serializable data class CommunityNews(val requests: FollowRequests = FollowRequests(), val items: List<News> = emptyList(), val nextCursor: String? = null)

// Live

/** claim, use, dish.added, dish.served, cook.started, cook.closed, grocery.changed or stock.changed. */
@Serializable data class LiveEvent(val type: String = "", val kitchenId: String = "", val entityId: String? = null, val actor: String = "", val at: String = "")
@Serializable data class LiveTicket(val ticket: String = "", val path: String = "", val expiresAt: String = "")
