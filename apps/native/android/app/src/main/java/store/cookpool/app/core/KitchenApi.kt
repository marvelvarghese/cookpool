package store.cookpool.app.core

import java.math.BigDecimal
import java.net.URLEncoder
import kotlinx.serialization.json.*
import okhttp3.HttpUrl.Companion.toHttpUrl

// Every route the app uses, as packages/sdk/src/kitchen.ts has them. Cooking AI is left out: the server has it switched off.
// [key] is the idempotency key: for a form, take it from a Once.
// [pantry] and KitchenItem.kitchen are "org_…" for a shared kitchen or "personal" for your own.

private const val ME = "/v1/kitchen/me"
private fun org(id: String) = "/v1/organizations/$id/kitchen"
/** Where a pantry's own things are: the same paths, under you or under the kitchen. */
private fun at(pantry: String) = if (pantry == "personal") ME else org(pantry)
private fun enc(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

/** A body of these fields, those that are null left out. */
fun fields(vararg f: Pair<String, Any?>) = JsonObject(f.filter { it.second != null }.associate { (k, v) -> k to element(v) })
/** The same, but null is sent, and clears the field. For the changes that take a [JsonObject]. */
fun changes(vararg f: Pair<String, Any?>) = JsonObject(f.associate { (k, v) -> k to element(v) })
private fun element(v: Any?): JsonElement = when (v) {
    null -> JsonNull
    is JsonElement -> v
    is String -> JsonPrimitive(v)
    is Boolean -> JsonPrimitive(v)
    is Number -> JsonPrimitive(v)
    is List<*> -> JsonArray(v.map(::element))
    is Map<*, *> -> JsonObject(v.entries.associate { it.key.toString() to element(it.value) })
    is NewLine -> json.encodeToJsonElement(v)
    is NewStep -> json.encodeToJsonElement(v)
    is SplitMember -> json.encodeToJsonElement(v)
    is PurchaseLine -> json.encodeToJsonElement(v)
    is ItemMeasure -> fields("one" to v.one, "many" to v.many, "count" to v.count, "amountMilli" to v.amountMilli)
    else -> error("Can't send ${v::class}")
}
/** Thousandths as the decimal text the server takes. */
fun quantity(milli: Long): String = BigDecimal(milli).movePointLeft(3).stripTrailingZeros().toPlainString()

// Account

suspend fun Api.session(): Session = get("/v1/auth/session")
suspend fun Api.me(): Me = session().user.let { Me(it.id, it.displayName ?: it.email.substringBefore('@')) }
/** The name your kitchens see; the community profile has its own. */
suspend fun Api.rename(displayName: String, key: String = newKey()): User = send<UserAnswer>("PATCH", "/v1/auth/profile", fields("displayName" to displayName), key).user
suspend fun Api.signOut() { call("POST", "/v1/auth/logout", emptyList(), null, null) }
suspend fun Api.assistants(): List<Assistant> = get<Assistants>("/v1/auth/delegations").delegations
/** [scopes] can only be some of the ones it was given. */
suspend fun Api.setAssistant(id: String, scopes: List<String>): Assistant = send<AssistantAnswer>("PATCH", "/v1/auth/delegations/$id", fields("scopes" to scopes)).delegation
suspend fun Api.disconnectAssistant(id: String) { call("DELETE", "/v1/auth/delegations/$id", emptyList(), null, newKey()) }
/** Local builds only: the session of a made-up person from apps/native/dev, by key ("nila"). Its server is one port up from the API. */
suspend fun Api.localSession(person: String): String {
    val url = base.toHttpUrl(); check(!url.isHttps)
    val text = Api(url.newBuilder().port(url.port + 1).build().toString().trimEnd('/')).call("GET", "/dev/session", listOf("person" to person), null, null)
    return json.parseToJsonElement(text).jsonObject.getValue("token").jsonPrimitive.content
}

suspend fun Api.pushKinds(): Map<String, Boolean?> = get<PushPreferences>("/v1/notifications/preferences", "channel" to "push").kinds
/** Kinds left out stay as they are. */
suspend fun Api.setPushKinds(kinds: Map<String, Boolean>): Map<String, Boolean?> = send<PushPreferenceAnswer>("PUT", "/v1/notifications/preferences", fields("channel" to "push", "kinds" to kinds)).preference.kinds

// Kitchens

suspend fun Api.kitchens(): List<Kitchen> = get<Kitchens>("$ME/kitchens").kitchens
/** SplitEco groups that can become kitchens. */
suspend fun Api.splitecoGroups(): List<SplitecoGroup> = get<SplitecoGroups>("$ME/spliteco-groups").groups
suspend fun Api.startKitchen(name: String, key: String = newKey()): Kitchen = send<KitchenAnswer>("POST", "/v1/kitchen/kitchens", fields("name" to name), key).kitchen
suspend fun Api.startKitchenFrom(splitecoGroupId: String, key: String = newKey()): Kitchen = send<KitchenAnswer>("POST", "/v1/kitchen/kitchens", fields("splitecoGroupId" to splitecoGroupId), key).kitchen
suspend fun Api.renameKitchen(org: String, name: String, key: String = newKey()): Kitchen = send<KitchenAnswer>("PATCH", "${org(org)}/group", fields("name" to name), key).kitchen
suspend fun Api.members(org: String): List<Member> = get<Members>("${org(org)}/members").members
/** Someone new, by e-mail: they join when they sign in to SplitEco with it. */
suspend fun Api.addMember(org: String, name: String, email: String, key: String = newKey()): List<Member> = send<Members>("POST", "${org(org)}/members", fields("displayName" to name, "email" to email), key).members
/** Someone CookPool knows already, from another kitchen. */
suspend fun Api.addMember(org: String, person: String, key: String = newKey()): List<Member> = send<Members>("POST", "${org(org)}/members", fields("subjectId" to person), key).members
/** With your own ID, leaves. SplitEco refuses while a balance is open. */
suspend fun Api.removeMember(org: String, person: String): List<Member> = send<Members>("DELETE", "${org(org)}/members/$person").members
suspend fun Api.settings(org: String): KitchenSettings = get("${org(org)}/settings")
/** [wastePolicy] is split_equally or buyer_absorbs. */
suspend fun Api.setWaste(org: String, wastePolicy: String): KitchenSettings = send("PATCH", "${org(org)}/settings", fields("wastePolicy" to wastePolicy))
/** For a new kitchen: its currency can be chosen until its first item or use, then it is fixed. */
suspend fun Api.setRules(org: String, currency: String, wastePolicy: String): KitchenSettings = send("PATCH", "${org(org)}/settings", fields("currency" to currency, "wastePolicy" to wastePolicy))

// Items

/** You and every kitchen of yours, with what is in each. */
suspend fun Api.pantries(): Pantries = get("$ME/pantries")
/** [filter] is all, soon or expired; without [pantry], everything you can see. */
suspend fun Api.items(pantry: String? = null, q: String? = null, filter: String? = null, cursor: String? = null, limit: Int = 100, usable: Boolean = false): Items =
    get("$ME/items", "pantry" to pantry, "q" to q, "filter" to filter, "cursor" to cursor, "limit" to limit, "usable" to if (usable) 1 else null)
/** Every page of a pantry. */
suspend fun Api.allItems(pantry: String): List<KitchenItem> {
    val all = mutableListOf<KitchenItem>(); var next: String? = null
    do { val page = items(pantry, cursor = next); all += page.items; next = page.nextCursor } while (next != null)
    return all
}
/** By name, across every kitchen. */
suspend fun Api.searchItems(q: String, usable: Boolean = false): List<KitchenItem> = get<Items>("$ME/search", "q" to q, "usable" to if (usable) 1 else null).items
suspend fun Api.item(pantry: String, id: String): KitchenItem = get<ItemAnswer>("${at(pantry)}/items/$id").item
suspend fun Api.addItem(pantry: String, item: NewItem, key: String = newKey()): KitchenItem = send<ItemAnswer>("POST", "${at(pantry)}/items", json.encodeToJsonElement(item), key).item
/**
 * [change] is [changes] of: name, category, expiresOn, note, tag; before anyone used any, by its buyer: quantity with unit, priceMinor;
 * in a shared kitchen: wastePolicy, askFirst, allowed. The version goes along, so someone else's edit in between is a 409 version_conflict.
 */
suspend fun Api.changeItem(i: KitchenItem, change: JsonObject, key: String = newKey()): KitchenItem = send<ItemAnswer>("PATCH", "${at(i.kitchen)}/items/${i.id}", JsonObject(change + ("version" to JsonPrimitive(i.version))), key).item
/** Takes back something added by mistake. Once some was used it is 409 item_used: throw away the rest instead. */
suspend fun Api.removeItem(i: KitchenItem): KitchenItem = send<ItemAnswer>("DELETE", "${at(i.kitchen)}/items/${i.id}").item
/** The words this item is counted in ("slice"), at most three. */
suspend fun Api.setMeasures(i: KitchenItem, measures: List<ItemMeasure>): List<ItemMeasure> = send<ItemMeasures>("PUT", "${at(i.kitchen)}/items/${i.id}/measures", fields("measures" to measures)).measures

/**
 * Uses some. [milli] is thousandths of the item's base unit. In a shared kitchen [consumers] had it (you, when left out), equally or by [weights], and owe its buyer.
 * 409 insufficient_stock (qtyLeftMilli) or ask_first.
 */
suspend fun Api.use(i: KitchenItem, milli: Long, consumers: List<String>? = null, weights: List<Double>? = null, key: String = newKey()): Used =
    send("POST", "${at(i.kitchen)}/items/${i.id}/uses", fields("quantity" to quantity(milli), "unit" to i.base, "consumers" to consumers.takeIf { i.pantry.orgId != null }, "weights" to weights.takeIf { i.pantry.orgId != null }), key)
/** Uses [count] of one of the item's own words, halves allowed. */
suspend fun Api.useWord(i: KitchenItem, count: Double, word: String, consumers: List<String>? = null, key: String = newKey()): Used =
    send("POST", "${at(i.kitchen)}/items/${i.id}/uses", fields("quantity" to count, "measure" to word, "consumers" to consumers.takeIf { i.pantry.orgId != null }), key)
/** Throws away [milli], or all that is left. */
suspend fun Api.waste(i: KitchenItem, milli: Long? = null, key: String = newKey()): Used = send("POST", "${at(i.kitchen)}/items/${i.id}/waste", fields("quantity" to milli?.let(::quantity), "unit" to milli?.let { i.base }), key)
/** Sets what is really left. [gone] says where the rest went: me, split (shared kitchens) or waste. 409 unchanged or more_than_bought. */
suspend fun Api.setLeft(i: KitchenItem, leftMilli: Long, gone: String? = null, key: String = newKey()): Used = send("POST", "${at(i.kitchen)}/items/${i.id}/check", fields("left" to fields("quantity" to quantity(leftMilli), "unit" to i.base), "gone" to gone), key)
/** Moves your own item into a shared kitchen, as bought by you. */
suspend fun Api.share(i: KitchenItem, org: String, key: String = newKey()): Used = send("POST", "$ME/items/${i.id}/transfer", fields("orgId" to org), key)
suspend fun Api.moves(i: KitchenItem, limit: Int = 30): List<StockMove> = get<StockMoves>("${at(i.kitchen)}/items/${i.id}/moves", "limit" to limit).moves
/** Puts back a use, a waste or a correction: the latest one only (409 not_latest). One that moved money is undone through its transaction, and [Used.move] is then empty. */
suspend fun Api.undoMove(i: KitchenItem, move: String): Used = try { send("POST", "${at(i.kitchen)}/moves/$move/undo") } catch (e: ApiError) {
    val txn = e.text("txnId").takeIf { e.reason == "has_transaction" } ?: throw e
    reverseTxn(i.kitchen, txn); Used(item(i.kitchen, i.id).copy(canUse = i.canUse))
}
/** What you usually take, and what of it is usual at this time of day. */
suspend fun Api.usuals(limit: Int? = null, minutesFromUtc: Int = java.util.TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60_000): Usuals = get("$ME/usuals", "limit" to limit, "tzOffset" to minutesFromUtc)

// Add

/** What you bought before, for the name field. */
suspend fun Api.pastItems(q: String = ""): List<PastItem> = get<PastItems>("$ME/items/history", "q" to q.ifBlank { null }).items
/** Up to 30 things at once, each into its own pantry. [paidBy] is you when left out. */
suspend fun Api.buy(lines: List<PurchaseLine>, paidBy: String? = null, key: String = newKey()): Purchase = send("POST", "$ME/purchases", fields("lines" to lines, "paidBy" to paidBy), key)
suspend fun Api.undoPurchase(id: String): PurchaseUndone = send("DELETE", "$ME/purchases/$id")
/** What to buy again: finished, running low, usually bought about now. */
suspend fun Api.restock(): Restock = get("$ME/restock")
/** Reads a photo of a bill: JPEG or WebP, at most 1.5 MB, in base64. SplitEco does the reading, so it can take a while. 422 not_a_receipt. */
suspend fun Api.readReceipt(base64: String): Receipt = send("POST", "$ME/ai/receipt", fields("image" to base64), seconds = 60)

// Always have, and the shopping list

/** Yours and every kitchen's. */
suspend fun Api.staples(): List<StaplePantry> = get<Staples>("$ME/staples").pantries
suspend fun Api.groupStaples(org: String): StaplePantry = get("${org(org)}/staples")
suspend fun Api.addStaple(pantry: String, name: String, foodKey: String? = null, key: String = newKey()): Staple = send<StapleAnswer>("POST", "${at(pantry)}/staples", fields("name" to name, "foodKey" to foodKey), key).staple
/** ok, low or out; low and out put it on the shopping list. */
suspend fun Api.setStaple(pantry: String, id: String, status: String): Staple = send<StapleAnswer>("PATCH", "${at(pantry)}/staples/$id", fields("status" to status)).staple
/** How much to buy; null for no amount. */
suspend fun Api.wantStaple(pantry: String, id: String, milli: Long?, unit: String?): Staple = send<StapleAnswer>("PATCH", "${at(pantry)}/staples/$id", changes("wantQtyMilli" to milli, "wantUnit" to unit)).staple
suspend fun Api.removeStaple(pantry: String, id: String) { call("DELETE", "${at(pantry)}/staples/$id", emptyList(), null, newKey()) }
/** Bought: back to ok, and in a shared kitchen its price is split. */
suspend fun Api.boughtStaple(pantry: String, id: String, priceMinor: Long, milli: Long? = null, unit: String? = null, paidBy: String? = null, key: String = newKey()): StapleAnswer =
    send("POST", "${at(pantry)}/staples/$id/bought", fields("priceMinor" to priceMinor, "qtyMilli" to milli, "unit" to unit, "paidBy" to paidBy), key)
/** 409 already_listed when it is there. */
suspend fun Api.addToShopping(pantry: String, name: String, milli: Long? = null, unit: String? = null, key: String = newKey()): ShoppingItem = send<ShoppingItemAnswer>("POST", "${at(pantry)}/shopping", fields("name" to name, "qtyMilli" to milli, "unit" to unit), key).item
suspend fun Api.changeShopping(pantry: String, id: String, milli: Long?, unit: String?): ShoppingItem = send<ShoppingItemAnswer>("PATCH", "${at(pantry)}/shopping/$id", changes("qtyMilli" to milli, "unit" to unit)).item
suspend fun Api.removeFromShopping(pantry: String, id: String) { call("DELETE", "${at(pantry)}/shopping/$id", emptyList(), null, newKey()) }
/** Ticked off: written-in lines go, staples are ok again. No money moves. */
suspend fun Api.clearShopping(pantry: String, items: List<String>, staples: List<String>, key: String = newKey()): ShoppingCleared = send("POST", "${at(pantry)}/shopping/clear", fields("itemIds" to items, "stapleIds" to staples), key)

// Asking before using

/** [source] is pantry or cook. 409 no_need when you may simply use it. */
suspend fun Api.ask(i: KitchenItem, milli: Long, consumers: List<String>? = null, source: String = "pantry", key: String = newKey()): Ask =
    send<AskAnswer>("POST", "${org(i.kitchen)}/items/${i.id}/asks", fields("quantity" to quantity(milli), "unit" to i.base, "consumers" to consumers, "source" to source), key).ask
/** Waiting for your answer, and your own from the last day. */
suspend fun Api.asks(): Asks = get("$ME/asks")
/** Yes: it is used at once. [always] stops asking for this person; [whatsLeft] gives what there is when it is no longer enough. */
suspend fun Api.approve(a: Ask, always: Boolean = false, whatsLeft: Boolean = false, key: String = newKey()): Used = send("POST", "${org(a.orgId)}/asks/${a.id}/approve", fields("alwaysAllow" to always, "takeWhatsLeft" to whatsLeft), key)
suspend fun Api.decline(a: Ask): Ask = answer(a, "decline")
/** Undoes a decline. */
suspend fun Api.reopen(a: Ask): Ask = answer(a, "reopen")
/** Takes back your own. */
suspend fun Api.cancelAsk(a: Ask): Ask = answer(a, "cancel")
private suspend fun Api.answer(a: Ask, verb: String) = send<AskAnswer>("POST", "${org(a.orgId)}/asks/${a.id}/$verb").ask

// Recipes

/** Yours, and the ones you saved. */
suspend fun Api.myRecipes(): List<Recipe> = get<Recipes>("$ME/recipes").recipes
/** [source] is cookpool, groups or public; each comes with how much of it you have. */
suspend fun Api.exploreRecipes(source: String? = null, q: String = "", kind: String? = null): List<Recipe> = get<Recipes>("/v1/kitchen/recipes", "source" to source, "q" to q.ifBlank { null }, "kind" to kind).recipes
/** Up to 20 that fit what is in your kitchens. */
suspend fun Api.cookNow(): List<CookNowEntry> = get<CookNow>("$ME/cook-now").recipes
/** [code] opens one shared by link. */
suspend fun Api.recipe(id: String, code: String? = null, factorMilli: Int? = null): RecipeAnswer = get("/v1/kitchen/recipes/$id", "code" to code, "f" to factorMilli)
suspend fun Api.recipeByLink(code: String): RecipeAnswer = get("/v1/kitchen/recipe-links/${enc(code)}")
/** Its ingredients against your kitchens, at this scale. */
suspend fun Api.recipeMatch(id: String, factorMilli: Int = 1000, code: String? = null): RecipeMatch = get("$ME/recipes/$id/match", "f" to factorMilli, "code" to code)
suspend fun Api.addRecipe(r: NewRecipe, key: String = newKey()): Recipe = send<RecipeAnswer>("POST", "$ME/recipes", json.encodeToJsonElement(r), key).recipe
/** What you just cooked, as a recipe. */
suspend fun Api.recipeFromDish(dish: String, name: String? = null, visibility: String? = null, steps: List<NewStep>? = null, minutes: Int? = null, kind: String? = null, key: String = newKey()): Recipe =
    send<RecipeAnswer>("POST", "$ME/recipes", fields("fromDishId" to dish, "name" to name, "visibility" to visibility, "steps" to steps, "minutes" to minutes, "kind" to kind), key).recipe
/** [change] is [changes] of: name, servesHalf, minutes, kind, visibility, listed, tools, and lines (NewLine) and steps (NewStep), which replace all there were. */
suspend fun Api.changeRecipe(id: String, change: JsonObject, key: String = newKey()): Recipe = send<RecipeAnswer>("PATCH", "$ME/recipes/$id", change, key).recipe
/** Step key to its shortest and longest time in seconds, from what cooks learned. */
suspend fun Api.setStepTimes(id: String, times: Map<String, IntRange>): Recipe = send<RecipeAnswer>("PATCH", "$ME/recipes/$id/step-times", fields("steps" to times.map { (k, t) -> mapOf("key" to k, "minSeconds" to t.first, "maxSeconds" to t.last) })).recipe
suspend fun Api.deleteRecipe(id: String) { call("DELETE", "$ME/recipes/$id", emptyList(), null, newKey()) }
/** Makes a link ([Recipe.linkCode]); the page is https://cookpool.store/r/{code}. */
suspend fun Api.shareRecipe(id: String): Recipe = send<RecipeAnswer>("POST", "$ME/recipes/$id/link").recipe
suspend fun Api.stopSharing(id: String): Recipe = send<RecipeAnswer>("DELETE", "$ME/recipes/$id/link").recipe
/** Saves your own copy of someone's. */
suspend fun Api.saveRecipe(id: String, key: String = newKey()): Recipe = send<RecipeAnswer>("POST", "$ME/recipes/copies", fields("recipeId" to id), key).recipe
suspend fun Api.saveRecipeByLink(code: String, key: String = newKey()): Recipe = send<RecipeAnswer>("POST", "$ME/recipes/copies", fields("linkCode" to code), key).recipe
/** A kitchen member's recipes that you may see. */
suspend fun Api.recipesOf(person: String): List<Recipe> = get<Recipes>("/v1/kitchen/people/$person/recipes").recipes
/** Ingredient names the server knows, for the editor. */
suspend fun Api.foods(q: String = "", limit: Int? = null): List<Food> = get<Foods>("/v1/kitchen/foods", "q" to q.ifBlank { null }, "limit" to limit).foods
/** The food a name means, or null. A recipe line without its [NewLine.foodKey] always reads as missing, so look each one up before saving. */
suspend fun Api.foodFor(name: String): Food? = foods(name.trim()).firstOrNull { it.name.equals(name.trim(), true) || it.matchedName.equals(name.trim(), true) }
/** What an unknown name is ("curd" is yoghurt), or null for none of them. [RecipeMatch.unlinked] has the names. */
suspend fun Api.nameFood(nameKey: String, foodKey: String?, org: String? = null) { call("PUT", "$ME/food-answers", emptyList(), changes("nameKey" to nameKey, "foodKey" to foodKey, "orgId" to org), newKey()) }
/** Foods recipes never count as missing; salt and water to begin with. */
suspend fun Api.alwaysHave(): Foods = get("$ME/always-have")
suspend fun Api.setAlwaysHave(foodKeys: List<String>): Foods = send("PUT", "$ME/always-have", fields("foodKeys" to foodKeys))

// Cooking and dishes

/** Tells the kitchen you started. Nothing is saved. */
suspend fun Api.startedCooking(org: String, name: String) { call("POST", "${org(org)}/cooks", emptyList(), fields("name" to name.take(80)), newKey()) }
suspend fun Api.timers(): List<KitchenTimer> = get<KitchenTimers>("$ME/timers").timers
/** A push when it ends, even with the app closed. [endsAt] is an ISO instant, 30 seconds to 24 hours ahead; at most ten run at once. */
suspend fun Api.addTimer(label: String, endsAt: String, body: String? = null, key: String = newKey()): KitchenTimer = send<KitchenTimerAnswer>("POST", "$ME/timers", fields("label" to label.take(60), "body" to body?.take(120), "endsAt" to endsAt), key).timer
suspend fun Api.cancelTimer(id: String) { call("DELETE", "$ME/timers/$id", emptyList(), null, newKey()) }

/** Saves a dish as a draft: its ingredients leave the kitchen now, and the split comes later. */
suspend fun Api.cook(d: NewDish, key: String = newKey()): Dish = send<DishAnswer>("POST", "$ME/dishes", JsonObject(json.encodeToJsonElement(d).jsonObject + ("orgId" to JsonPrimitive(d.orgId))), key).dish
/** The ones you cooked, newest first, for yourself too. */
suspend fun Api.myDishes(state: String? = null, cursor: String? = null, limit: Int? = null): Dishes = get("$ME/dishes", "state" to state, "cursor" to cursor, "limit" to limit)
/** Everyone's in a kitchen. */
suspend fun Api.dishes(org: String, state: String? = null, cursor: String? = null, limit: Int? = null): Dishes = get("${org(org)}/dishes", "state" to state, "cursor" to cursor, "limit" to limit)
suspend fun Api.dish(id: String): Dish = get<DishAnswer>("$ME/dishes/$id").dish
/** Puts it in the kitchen, for people to say what they ate. Its cook only. */
suspend fun Api.postDish(id: String, key: String = newKey()): Dish = send<DishAnswer>("POST", "$ME/dishes/$id/post", null, key).dish
/** What you ate, in half portions; 0 takes it back. 409 claims_exceed_portions (availableHalf). */
suspend fun Api.claim(org: String, dish: String, half: Int, key: String = newKey()): Dish = send<DishAnswer>("PUT", "${org(org)}/dishes/$dish/claims/me", fields("portionsHalf" to half), key).dish
/** What someone else ate, by the cook. */
suspend fun Api.claimFor(org: String, dish: String, person: String, half: Int, key: String = newKey()): Dish = send<DishAnswer>("PUT", "${org(org)}/dishes/$dish/claims/$person", fields("portionsHalf" to half), key).dish
/** Sets who pays what. [mode] is equal, servings, exact or percent. Before [finalize]. */
suspend fun Api.split(org: String, dish: String, mode: String, members: List<SplitMember>, key: String = newKey()): Dish = send<DishAnswer>("PUT", "${org(org)}/dishes/$dish/shares", fields("mode" to mode, "members" to members), key).dish
/** The same, with what each had in half portions; what nobody had stays the cook's, as leftovers. For a finalized dish, [correct]. */
suspend fun Api.splitPortions(org: String, dish: String, half: Map<String, Int>, correct: Boolean = false, key: String = newKey()): Dish =
    send<DishAnswer>(if (correct) "POST" else "PUT", "${org(org)}/dishes/$dish/${if (correct) "correct" else "shares"}", fields("shares" to half.filterValues { it > 0 }.map { (id, n) -> mapOf("subjectId" to id, "portionsHalf" to n) }), key).dish
/**
 * As the website does it. A kitchen's dish is closed: its state stays draft or open for ten minutes, while [run] says
 * pending and [undoRun] takes it back; then the server finalizes it and sends the bill. A dish for the cook alone is final at once.
 */
suspend fun Api.finalize(dish: Dish, key: String = newKey()): Dish {
    if (dish.orgId == null) return send<DishAnswer>("POST", "$ME/dishes/${dish.id}/finalize", null, key).dish
    closeRun(dish.orgId, dish.id, key)
    return dish(dish.id)
}
/** A new split for a finalized dish. */
suspend fun Api.correct(org: String, dish: String, mode: String, members: List<SplitMember>, note: String? = null, key: String = newKey()): Dish = send<DishAnswer>("POST", "${org(org)}/dishes/$dish/correct", fields("mode" to mode, "members" to members, "note" to note), key).dish
/** Never cooked: everything goes back to the kitchen. Its cook, before it is finalized. */
suspend fun Api.cancelDish(id: String, key: String = newKey()): Dish = send<DishAnswer>("POST", "$ME/dishes/$id/cancel", null, key).dish

// Money

/** SplitEco's balances for this kitchen's group. */
suspend fun Api.balances(org: String): Balances = get<BalancesAnswer>("${org(org)}/spliteco/balances").balances
/** The bills CookPool put in SplitEco for this kitchen. */
suspend fun Api.bills(org: String): Bills = get("${org(org)}/spliteco/activity")
/** UPI IDs of this kitchen's people, for Pay. */
suspend fun Api.paymentHandles(org: String): List<PaymentHandle> = get<PaymentHandles>("${org(org)}/spliteco/payment-handles").handles
/** The kitchen's own log, newest first: uses, dishes, waste and what was put back. */
suspend fun Api.activity(org: String, cursor: String? = null, limit: Int? = null): Txns = get("${org(org)}/activity", "cursor" to cursor, "limit" to limit)
/** Undoes a logged use or waste: the stock comes back too. By whoever logged it, or an owner or admin. */
suspend fun Api.reverseTxn(org: String, txn: String, note: String? = null, key: String = newKey()): Txn = send<TxnAnswer>("POST", "${org(org)}/txns/$txn/reverse", fields("note" to note), key).txn
/** Where a bill is on its way to SplitEco. [id] is a dish's ID or a purchase's; a use has none (its closesAt says when, [reverseTxn] takes it back). */
suspend fun Api.run(org: String, id: String): Run = get<RunAnswer>("${org(org)}/runs/$id").run
/** Sends it without waiting for more. */
suspend fun Api.closeRun(org: String, id: String, key: String = newKey()): Run = send<RunAnswer>("POST", "${org(org)}/runs/$id/close", null, key).run
/** Within ten minutes of closing. 409 undo_too_late. */
suspend fun Api.undoRun(org: String, id: String): Run = send<RunAnswer>("POST", "${org(org)}/runs/$id/undo").run

// Inbox

suspend fun Api.inbox(): Inbox = get("$ME/inbox")
/** For the dot on the bell. */
suspend fun Api.inboxCount(): Int = inbox().let { (it.counts["total"] ?: it.items.size) + it.asks.size }

// Community

/** Null until a handle was chosen. Everything that writes in the community answers 403 no_profile before that. */
suspend fun Api.myProfile(): Profile? = get<MyProfile>("$ME/profile").profile
/** The whole profile. A handle can change every 30 days: 409 handle_too_soon (nextHandleChangeAt), handle_taken. */
suspend fun Api.saveProfile(handle: String, name: String, about: String?, privacy: String, key: String = newKey()): Profile? = send<MyProfile>("PUT", "$ME/profile", changes("handle" to handle, "name" to name, "about" to about, "privacy" to privacy), key).profile
suspend fun Api.checkHandle(handle: String): HandleCheck = get("/v1/kitchen/handles/${enc(handle)}")
suspend fun Api.profile(handle: String): PersonProfile = get("/v1/kitchen/profiles/${enc(handle)}")
suspend fun Api.postsOf(handle: String, cursor: String? = null): Posts = get("/v1/kitchen/profiles/${enc(handle)}/posts", "cursor" to cursor)
suspend fun Api.publicRecipesOf(handle: String, cursor: String? = null): Recipes = get("/v1/kitchen/profiles/${enc(handle)}/recipes", "cursor" to cursor)
suspend fun Api.followers(handle: String, cursor: String? = null): People = get("/v1/kitchen/profiles/${enc(handle)}/followers", "cursor" to cursor)
suspend fun Api.following(handle: String, cursor: String? = null): People = get("/v1/kitchen/profiles/${enc(handle)}/following", "cursor" to cursor)
/** accepted, or requested when they are private. */
suspend fun Api.follow(handle: String): String = send<FollowAnswer>("POST", "$ME/follows/${enc(handle)}").state
suspend fun Api.unfollow(handle: String): String = send<FollowAnswer>("DELETE", "$ME/follows/${enc(handle)}").state
suspend fun Api.followRequests(cursor: String? = null): People = get("$ME/follow-requests", "cursor" to cursor)
suspend fun Api.acceptFollow(person: String) { call("POST", "$ME/follow-requests/$person/accept", emptyList(), null, newKey()) }
suspend fun Api.declineFollow(person: String) { call("POST", "$ME/follow-requests/$person/decline", emptyList(), null, newKey()) }
suspend fun Api.removeFollower(person: String) { call("DELETE", "$ME/followers/$person", emptyList(), null, newKey()) }
suspend fun Api.block(person: String) { call("POST", "$ME/blocks/$person", emptyList(), null, newKey()) }
suspend fun Api.unblock(person: String) { call("DELETE", "$ME/blocks/$person", emptyList(), null, newKey()) }
suspend fun Api.blocks(): List<BlockedPerson> = get<Blocks>("$ME/blocks").blocks
suspend fun Api.mute(person: String) { call("POST", "$ME/mutes/$person", emptyList(), null, newKey()) }
suspend fun Api.unmute(person: String) { call("DELETE", "$ME/mutes/$person", emptyList(), null, newKey()) }
suspend fun Api.searchPeople(q: String): List<Person> = get<People>("/v1/kitchen/people/search", "q" to q.take(40)).people
suspend fun Api.suggestedPeople(): Suggestions = get("$ME/people/suggestions")

/** [tab] is following or discover. */
suspend fun Api.feed(tab: String, cursor: String? = null): Posts = get("$ME/feed", "tab" to tab, "cursor" to cursor)
suspend fun Api.post(id: String): Post = get<PostAnswer>("/v1/kitchen/posts/$id").post
/** A dish you cooked. [audience] is followers, public or me. 409 already_posted (postId) or not_postable. */
suspend fun Api.addPost(dish: String, caption: String?, audience: String, show: PostShow, key: String = newKey()): Post = send<PostAnswer>("POST", "$ME/posts", fields("dishId" to dish, "caption" to caption, "audience" to audience, "show" to shown(show)), key).post
suspend fun Api.changePost(id: String, caption: String?, audience: String, show: PostShow, key: String = newKey()): Post = send<PostAnswer>("PATCH", "$ME/posts/$id", changes("caption" to caption, "audience" to audience, "show" to shown(show)), key).post
private fun shown(s: PostShow) = fields("size" to s.size, "time" to s.time, "ate" to s.ate, "steps" to s.steps)
/** [restorePost] brings it back for ten minutes. */
suspend fun Api.deletePost(id: String): PostDeleted = send("DELETE", "$ME/posts/$id")
suspend fun Api.restorePost(id: String): Post = send<PostAnswer>("POST", "$ME/posts/$id/restore").post
suspend fun Api.yum(post: String, on: Boolean): Yums = send<YumAnswer>(if (on) "POST" else "DELETE", "/v1/kitchen/posts/$post/yum").yums
/** Oldest first. */
suspend fun Api.comments(post: String, cursor: String? = null): Comments = get("/v1/kitchen/posts/$post/comments", "cursor" to cursor)
suspend fun Api.addComment(post: String, body: String, key: String = newKey()): Comment = send<CommentAnswer>("POST", "/v1/kitchen/posts/$post/comments", fields("body" to body), key).comment
/** Your own, or any on your post. It can't be undone. */
suspend fun Api.deleteComment(id: String) { call("DELETE", "/v1/kitchen/comments/$id", emptyList(), null, newKey()) }
/** [kind] is post, comment or profile (with the person's ID); [reason] spam, abuse, unsafe or other. */
suspend fun Api.report(kind: String, id: String, reason: String, note: String? = null, key: String = newKey()) { call("POST", "/v1/kitchen/reports", emptyList(), fields("targetKind" to kind, "targetId" to id, "reason" to reason, "note" to note), key) }
/** Follows, yums and comments, and who asked to follow you. */
suspend fun Api.communityNews(cursor: String? = null): CommunityNews = get("$ME/activity", "cursor" to cursor)
/** [before] is the time of the newest one shown. */
suspend fun Api.readNews(before: String) { call("POST", "$ME/activity/read", emptyList(), fields("before" to before), newKey()) }
suspend fun Api.unreadNews(): Int = get<Count>("$ME/activity/unread").count

/** One use, within 30 seconds, so it never has a key to repeat it by. Realtime does the rest. */
suspend fun Api.liveTicket(org: String): LiveTicket = send("POST", "${org(org)}/live/ticket", key = null)
