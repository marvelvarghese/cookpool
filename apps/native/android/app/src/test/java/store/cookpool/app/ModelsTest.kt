package store.cookpool.app

import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.*
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import store.cookpool.app.core.*

/** Answers of the local server (apps/native/dev, as Nila), read into the models. */
class ModelsTest {
    private inline fun <reified T> read(name: String): T = json.decodeFromJsonElement(json.parseToJsonElement(javaClass.getResource("/$name.json")!!.readText()).jsonObject.getValue("data"))

    @Test fun account() {
        assertEquals("Nila Menon", read<Session>("session").user.displayName)
        val saved = read<PushPreferences>("push").kinds
        assertTrue(PushKinds.on("kitchen.dish_posted", saved)); assertFalse(PushKinds.on("kitchen.yum", saved))
    }
    @Test fun kitchens() {
        assertEquals(setOf("Flat 4B", "Office pantry"), read<Kitchens>("kitchens").kitchens.map { it.name }.toSet())
        val p = read<Pantries>("pantries").pantries
        assertEquals("personal", p.first().key); assertTrue(p.single { it.name == "Flat 4B" }.let { it.key.startsWith("org_") && it.itemCount > 0 && it.worthMinor > 0 })
        assertTrue(read<Members>("members").members.any { it.displayName == "Meera Nair" && it.role.isNotEmpty() })
        assertEquals("INR", read<KitchenSettings>("settings").currency)
    }
    @Test fun items() {
        val all = read<Items>("items").items; fun find(n: String) = all.first { it.name == n }
        val oil = find("Coconut oil")
        assertTrue(oil.low); assertEquals("ml", oil.base); assertEquals(140_000L, oil.qtyLeftMilli); assertTrue(oil.kitchen.startsWith("org_"))
        assertTrue(all.any { it.askFirst && it.mustAsk && it.answerer != null }); assertTrue(all.any { it.tag != null }); assertTrue(all.any { it.kitchen == "personal" }); assertTrue(all.any { (it.daysToUseBy ?: 99) < 3 })
        assertTrue(read<StockMoves>("moves").moves.any { it.kind == "use" && it.costMinor > 0 && it.txnId != null })
        assertTrue(read<Usuals>("usuals").usuals.all { it.lastQtyMilli > 0 }); assertTrue(read<PastItems>("history").items.all { it.times > 0 })
        read<Restock>("restock").run { assertTrue((finished + runningLow + usual).all { it.last.itemId.isNotEmpty() && it.reason.isNotEmpty() }) }
    }
    @Test fun shopping() {
        val flat = read<Staples>("staples").pantries.first { it.owner.name == "Flat 4B" }
        assertTrue(flat.lines.any { it.staple?.status == "out" }); assertTrue(flat.lines.any { it.item?.reason == "Running low in pantry" }); assertTrue(flat.lines.none { it.staple?.status == "ok" })
    }
    @Test fun recipes() {
        assertTrue(read<Recipes>("my-recipes").recipes.any { it.source?.ownerName != null })
        val r = read<RecipeAnswer>("recipe").recipe
        assertTrue(r.mine && r.lines.size == r.lineCount && r.guidedSteps.size == r.steps.size && r.guidedSteps.all { it.key.isNotEmpty() })
        val m = read<RecipeMatch>("match"); assertEquals(r.id, m.recipeId); assertEquals(m.lines.size, m.summary.lines); assertTrue(m.lines.any { it.items.isNotEmpty() })
        assertTrue(read<Recipes>("explore").recipes.all { it.match != null }); assertTrue(read<CookNow>("cook-now").recipes.isNotEmpty()); assertTrue(read<Foods>("foods").foods.isNotEmpty())
    }
    @Test fun dishes() {
        val all = read<Dishes>("dishes").dishes
        assertTrue(all.map { it.state }.containsAll(listOf("open", "finalized")))
        for (d in all) assertEquals(d.totalMinor, d.ingredientsMinor + d.extrasMinor)
        read<DishAnswer>("dish").dish.run { assertEquals("open", state); assertEquals(portionsHalf, claimedHalf + unclaimedHalf) }
    }
    @Test fun money() {
        val b = read<BalancesAnswer>("balances").balances
        assertTrue(b.withYou.all { it.direction in listOf("you_owe", "owes_you") && it.amountMinor > 0 }); assertEquals(0L, b.people.sumOf { p -> p.net.sumOf { it.amountMinor } }); assertEquals(1, b.people.count { it.isMe })
        read<Bills>("bills").run { assertNotNull(me); for (x in activity) assertEquals(x.amountMinor, x.usedBy.sumOf { it.amountMinor }) }
        assertTrue(read<PaymentHandles>("handles").handles.isNotEmpty())
        assertTrue(read<Txns>("activity").items.all { t -> t.id.startsWith("txn_") && t.splits.sumOf { it.owedMinor } == t.totalMinor })
    }
    @Test fun inbox() {
        val i = read<Inbox>("inbox"); assertEquals(i.counts["total"], i.items.size)
        for (e in i.items) if (e.kind == "use_soon") assertNotNull(e.item) else assertNotNull(e.dish)
        assertTrue(i.asks.any { it.ask.state == "pending" && it.ask.askerName != null }); assertTrue(read<Asks>("asks").mine.isNotEmpty())
    }
    @Test fun community() {
        assertTrue(read<MyProfile>("profile").profile!!.handle.isNotEmpty())
        val posts = read<Posts>("feed").posts; assertTrue(posts.any { it.mine } && posts.any { it.yums.count > 0 && it.comments.count > 0 && it.author != null })
        read<Comments>("comments").run { assertEquals(count, comments.size); assertTrue(comments.all { it.author.name.isNotEmpty() }) }
        read<PersonProfile>("person").run { assertTrue(canSee && !relationship.isYou && counts.posts > 0) }
        assertTrue(read<CommunityNews>("news").items.all { it.actor.name.isNotEmpty() && it.kind.isNotEmpty() }); read<Suggestions>("suggestions")
    }
    @Test fun unknownAndMissingFields() {
        val i = json.decodeFromString<KitchenItem>("""{"id":"itm_1","new":{"a":1},"note":null,"tag":null,"measures":null,"dimension":"mass"}""")
        assertEquals("g", i.base); assertEquals(emptyList<ItemMeasure>(), i.measures); assertTrue(i.canUse)
    }
    @Test fun errors() {
        val short = refused(409, """{"error":{"code":"conflict","message":"Only 2 left","details":{"reason":"insufficient_stock","qtyLeftMilli":2000}}}""")
        assertEquals("Only 2 left", short.message); assertEquals("insufficient_stock", short.reason); assertEquals(2000L, short.number("qtyLeftMilli"))
        assertEquals("Price: Must be a whole number", refused(422, """{"error":{"code":"validation_failed","message":"Validation failed","details":{"fields":{"priceMinor":["Must be a whole number"]}}}}""").message)
        assertEquals(503, refused(503, "<html>").status)
    }
    @Test fun sending() {
        assertEquals("0.5", quantity(500)); assertEquals("1200", quantity(1_200_000))
        assertEquals("""{"a":1}""", fields("a" to 1, "b" to null).toString()); assertEquals("""{"b":null}""", changes("b" to null).toString())
    }
    @Test fun onceKeepsItsKeyOnlyWhileUnsure() = runBlocking {
        val once = Once(); val keys = mutableListOf<String>()
        suspend fun go(what: String, status: Int?) { runCatching { once.send(what) { keys += it; if (status != null) throw ApiError("x", "x", status) } } }
        go("a", 0); go("a", 503); go("a", 409); go("a", 0); go("b", null); go("b", null)
        assertEquals(keys[0], keys[1]); assertEquals(keys[1], keys[2]); assertEquals(6 - 2, keys.toSet().size)
    }
}

/** The real calls against the local server, with its sample kitchen: COOKPOOL_LOCAL=http://127.0.0.1:8788 ./build.sh :app:testDebugUnitTest. Skipped without it. It leaves the kitchen as it was, but for its log. */
class LocalServerTest {
    private val base = System.getenv("COOKPOOL_LOCAL")
    private fun run(block: suspend CoroutineScope.(Api) -> Unit) { assumeTrue(base != null); runBlocking { val api = Api(base!!); api.token = api.localSession("nila"); block(api) } }
    private suspend fun fails(block: suspend () -> Unit): ApiError { try { block() } catch (e: ApiError) { return e }; throw AssertionError("It should have been refused") }

    @Test fun reads() = run { api ->
        assertEquals("Nila Menon", api.me().name)
        val flat = api.kitchens().first { it.name == "Flat 4B" }.id
        assertTrue(api.allItems(flat).size > 10); assertTrue(api.items(filter = "soon").items.isNotEmpty()); assertTrue(api.searchItems("rice").isNotEmpty())
        val mine = api.myRecipes(); assertTrue(mine.isNotEmpty()); api.recipeMatch(mine.first().id); assertTrue(api.exploreRecipes("cookpool").isNotEmpty())
        assertTrue(api.dishes(flat).dishes.isNotEmpty()); assertTrue(api.myDishes().dishes.isNotEmpty()); assertTrue(api.inboxCount() > 0)
        assertTrue(api.feed("following").posts.isNotEmpty()); api.feed("discover"); api.communityNews(); api.unreadNews(); api.followRequests(); api.blocks(); api.alwaysHave(); api.timers(); api.assistants(); api.splitecoGroups()
        assertTrue(api.balances(flat).people.isNotEmpty()); api.checkHandle("someone.new").let { assertTrue(it.available) }
    }
    @Test fun stock() = run { api ->
        val flat = api.kitchens().first { it.name == "Flat 4B" }.id; val me = api.me().id
        val all = api.allItems(flat)
        for (theirs in listOf(true, false)) {
            val i = all.first { (it.paidBy != me) == theirs && !it.askFirst && it.dimension == "mass" }
            val used = api.use(i, 10_000); assertEquals(i.qtyLeftMilli - 10_000, used.item.qtyLeftMilli); assertEquals(theirs, used.autoSplit != null)
            assertEquals(i.qtyLeftMilli, api.undoMove(i, used.move.id).item.qtyLeftMilli)
        }
        val rare = all.first { it.mustAsk }; assertEquals("ask_first", fails { api.use(rare, 1_000) }.reason)
        val mine = all.first { it.paidBy == me && it.dimension == "mass" }; assertEquals("insufficient_stock", fails { api.use(mine, mine.qtyLeftMilli + 1_000_000) }.reason)
        val key = newKey(); val line = PurchaseLine(flat, "Test basil", "Produce", "1.5", "kg", 9_900)
        val bought = api.buy(listOf(line), key = key); assertEquals(bought.purchaseId, api.buy(listOf(line), key = key).purchaseId)
        val noted = api.changeItem(bought.items.single(), changes("note" to "for pesto", "expiresOn" to "2030-01-02")); assertEquals("for pesto", noted.note)
        api.changeItem(noted, changes("note" to null, "expiresOn" to null)).let { assertNull(it.note); assertNull(it.expiresOn) }
        assertEquals("version_conflict", fails { api.changeItem(noted, changes("note" to "late")) }.reason)
        assertEquals(1, api.undoPurchase(bought.purchaseId).removed.size)
    }
    @Test fun cookingAndShopping() = run { api ->
        val flat = api.kitchens().first { it.name == "Flat 4B" }.id; val me = api.me().id
        val rice = api.allItems(flat).first { it.name == "Basmati rice" }
        val d = api.cook(NewDish("Test rice", flat, 4, "assign", ingredients = listOf(UseInDish(rice.id, "100", "g"))))
        assertEquals("draft", d.state); assertEquals(d.totalMinor, api.split(flat, d.id, "percent", listOf(SplitMember(me, percentBp = 10_000))).amounts.sumOf { it.owedMinor })
        assertEquals("open", api.postDish(d.id).state)
        assertNotEquals("finalized", api.finalize(d).state); assertEquals("pending", api.run(flat, d.id).status); assertEquals("open", api.undoRun(flat, d.id).status)
        assertEquals("canceled", api.cancelDish(d.id).state)
        assertEquals("draft", api.cook(NewDish("Test toast", null, 2, "assign")).also { api.cancelDish(it.id) }.state)
        val timer = api.addTimer("Test", Instant.now().plus(5, ChronoUnit.MINUTES).toString()); api.cancelTimer(timer.id); assertTrue(api.timers().none { it.id == timer.id })
        val s = api.addToShopping(flat, "Test mint", 200_000, "g"); assertNull(api.changeShopping(flat, s.id, null, null).qtyMilli); api.removeFromShopping(flat, s.id)
        val r = api.addRecipe(NewRecipe("Test soup", 4, listOf(NewLine("Water", "1", "L")), listOf(NewStep("Boil", minSeconds = 60, maxSeconds = 120)), visibility = "only_me"))
        assertEquals("Test stew", api.changeRecipe(r.id, changes("name" to "Test stew", "minutes" to null, "steps" to listOf(NewStep("Simmer", key = r.guidedSteps[0].key)))).name)
        assertNotNull(api.shareRecipe(r.id).linkCode); api.stopSharing(r.id); api.deleteRecipe(r.id)
    }
    @Test fun receipt() = run { api ->
        val jpeg = byteArrayOf(-1, -40, -1, -32) + ByteArray(200) + byteArrayOf(-1, -39)
        val r = api.readReceipt(java.util.Base64.getEncoder().encodeToString(jpeg)); assertEquals("Daily Fresh", r.store); assertEquals(5, r.lines.size); assertTrue(r.adjustments.isNotEmpty())
        assertEquals(422, fails { api.readReceipt("AAAA") }.status)
    }
    @Test fun live() = run { api ->
        val flat = api.kitchens().first { it.name == "Flat 4B" }.id
        val dev = Api(base!!).also { it.token = it.localSession("dev") }
        val heard = CompletableDeferred<LiveEvent>(); val scope = CoroutineScope(Dispatchers.Default + SupervisorJob())
        val live = Realtime(api, flat, scope) { it?.let(heard::complete) }; live.start()
        try { withTimeout(20_000) { while (!heard.isCompleted) { val s = dev.addToShopping(flat, "Test lime"); delay(500); dev.removeFromShopping(flat, s.id); delay(1_000) } } } finally { live.stop(); scope.cancel() }
        assertEquals("grocery.changed", heard.await().type)
    }
}
