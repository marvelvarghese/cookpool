package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The inbox, with its answers in place, and the push settings.

private const val READ = "inbox.read"

@Composable fun NotificationsPage() { val s = LocalStore.current; val nav = LocalNav.current
    val load = rememberLoad(Unit) { coroutineScope { val inbox = async { s.api.inbox() }; val mine = async { s.api.asks().mine }; Needs.all(inbox.await(), mine.await()) } }
    // Answered here: off the list at once, back if the server says no.
    var done by remember { mutableStateOf(emptySet<String>()) }; var read by remember { mutableStateOf(Needs.read(Prefs.text(READ))) }
    fun answer(key: String, send: suspend () -> Unit) { if (key in done) return; done = done + key; s.attempt({ done = done - key }) { send(); s.refreshSoon() } }
    fun back(key: String) { done = done - key; s.refreshSoon(0) }
    val list = load.value.orEmpty().filter { it.key !in done }; val fresh = list.filter { it.key !in read }.map { it.key }.toSet()
    Page("Notifications", refresh = { s.refresh(); load.refresh() }, actions = {
        if (fresh.isNotEmpty()) RoundButton(R.drawable.ic_check, "Mark all read") { val saved = Needs.mark(read, list.map { it.key }); Prefs.text(READ, saved); read = Needs.read(saved); s.say("All read") }
        RoundButton(R.drawable.ic_gear, "Push notifications") { nav.go(Place.PushSettings) }
    }) {
        fromSpliteco(load) {
            if (list.isEmpty()) item("none") { EmptyNote("Nothing new", "When someone cooks, pays you or asks, it shows here.", icon = R.drawable.ic_bell) }
            list.groupBy { Needs.today(it) }.toSortedMap(reverseOrder()).forEach { (today, l) ->
                item(if (today) "today" else "earlier") { Section(if (today) "Today" else "Earlier") }
                cells(l, { it.key }) { i, n -> CellFrame(i, l.size, Modifier.animateItem(Motion.fade(), Motion.snap(), Motion.fade())) { val new = n.key in fresh
                    when (n) { is Need.Answer -> AnswerRow(n.ask, new, { r -> answer(n.key, r) }) { back(n.key) }; is Need.Claim -> ClaimRow(n.dish, new, { r -> answer(n.key, r) }) { back(n.key) }; is Need.Food -> FoodRow(n.item, new); is Need.Split -> SplitRow(n.dish, new); is Need.Waiting -> WaitingRow(n.ask, new) { r -> answer(n.key, r) } }
                } }
            }
        }
    }
}

/** A picture, what happened, a line about it, and the answers under it. */
@OptIn(ExperimentalLayoutApi::class)
@Composable private fun NeedRow(title: String, note: String, new: Boolean, modifier: Modifier = Modifier, picture: @Composable () -> Unit, under: (@Composable ColumnScope.() -> Unit)? = null, answers: (@Composable () -> Unit)? = null) =
    Row(modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(12.dp)) {
        picture(); Column(Modifier.weight(1f)) {
            Row(Modifier.semantics(true) { if (new) stateDescription = "New" }, Arrangement.spacedBy(8.dp)) { Column(Modifier.weight(1f)) { Body(title, weight = if (new) FontWeight.SemiBold else null, lines = 3); Small(note, lines = 3) }; if (new) Box(Modifier.padding(top = 8.dp).size(8.dp).background(P.owe, CircleShape)) }
            if (answers != null) FlowRow(Modifier.padding(top = 8.dp), Arrangement.spacedBy(8.dp)) { answers() }
            under?.invoke(this)
        }
    }

@Composable private fun AnswerRow(a: Ask, new: Boolean, answer: (suspend () -> Unit) -> Unit, back: () -> Unit) { val s = LocalStore.current; val who = a.askerName?.substringBefore(' ') ?: s.first(a.asker); val food = a.item.name; val left = a.item.qtyLeftMilli; var always by remember { mutableStateOf(false) }; val once = remember { Once() }
    val money = if (a.backMinor > 0) "${a.backMinor.money(a.currency)} back to you" else "no money moves"; val short = if (a.enough) null else if (left > 0) "only ${Qty.text(left, a.unit)} left" else "none left"
    fun allow() = answer { val r = once.send(listOf(a.id, always, !a.enough)) { s.api.approve(a, always, !a.enough, it) }; Haptics.save()
        val owe = r.txn?.splits.orEmpty().filter { it.owedMinor > 0 && it.subjectId != s.data.me.id }; val sum = owe.sumOf { it.owedMinor }
        s.undoable("Allowed" + if (sum > 0) ". ${Ledger.people(owe.map { s.first(it.subjectId).let { n -> if (n == "Someone") who else n } })} ${if (owe.size == 1) "owes" else "owe"} you ${sum.money(r.txn!!.currency)}" else ". $food was used") { val t = r.txn; if (t != null) s.api.reverseTxn(a.orgId, t.id) else s.api.undoMove(r.item, r.move.id); back() } }
    fun no() = answer { s.api.decline(a); s.undoable("Said no. $who was told") { s.api.reopen(a); back() } }
    NeedRow("$who asks for $food", listOfNotNull(a.amount, short, money).joinToString(" · "), new, picture = { Avatar(a.asker, a.askerName ?: s.name(a.asker)) }, under = {
        if (a.enough || left > 0) Row(Modifier.fillMaxWidth().padding(top = 4.dp).heightIn(min = 48.dp).toggleable(always, role = Role.Switch) { Haptics.toggle(it); always = it }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) { Small("Always let $who use ${food.lowercase()}", Modifier.weight(1f), lines = 3); Toggle(always, change = null) }
    }) {
        if (a.enough) Pill("Allow", "Allow $who to use ${a.amount} of $food", true, run = ::allow) else if (left > 0) Pill("Allow what’s left", strong = true, run = ::allow)
        Pill("No", "Say no to $who", run = ::no)
    }
}

@Composable private fun ClaimRow(d: InboxDish, new: Boolean, answer: (suspend () -> Unit) -> Unit, back: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; val who = d.cookName?.substringBefore(' ') ?: s.first(d.cook); val org = d.orgId; val once = remember { Once() }
    val each = if (d.perPortionMinor > 0) "${d.perPortionMinor.money(d.currency)} a portion. " else ""
    NeedRow("$who cooked ${d.name}", each + "Did you have some?", new, picture = { Photo(Catalogue.photo(null, d.name), Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).clickable(onClickLabel = "Open") { nav.go(Place.Dish(d.id)) }, d.name) }) {
        if (org != null) Needs.portions(d.unclaimedHalf).forEach { half -> val words = Needs.half(half)
            Box(Modifier.semantics(true) { contentDescription = "I had $words" }) { Chip(words) { answer { val r = once.send(half) { s.api.claim(org, d.id, half, it) }; Haptics.save()
                val owed = r.amounts.firstOrNull { it.subjectId == s.data.me.id }?.owedMinor ?: 0
                s.undoable("You had $words" + if (owed > 0) ". ${owed.money(r.currency)} to $who" else "") { s.api.claim(org, d.id, 0); back() } } } } }
    }
}
@Composable private fun FoodRow(i: InboxStock, new: Boolean) { val s = LocalStore.current; val nav = LocalNav.current; val key = "item/${i.id}/inbox"; val due = when { i.daysToUseBy < 0 -> "past its date"; else -> "use " + (Day.due(i.daysToUseBy) ?: "soon").lowercase() }
    NeedRow("${i.name} · $due", "${Qty.text(i.qtyLeftMilli, i.unit)} left in ${if (i.pantry.key == PERSONAL_KITCHEN) "Personal" else i.pantry.name}", new, Modifier.morph(key, 8.dp).clickable(role = Role.Button) { nav.go(Place.Item(i.id, i.pantry.key, key)) },
        { FoodDisc(i.name, FoodGroup.of(s.item(i.id)?.kitchenCategory), 42.dp, Modifier.travel("$key/icon")) }) }
@Composable private fun SplitRow(d: InboxDish, new: Boolean) { val nav = LocalNav.current
    NeedRow("Split your ${d.name}", "Who had how much · ${d.totalMinor.money(d.currency)}", new, picture = { Photo(Catalogue.photo(null, d.name), Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).clickable(onClickLabel = "Open") { nav.go(Place.Dish(d.id)) }, d.name) }) { Pill("Set portions", "Set portions of ${d.name}") { nav.sheet = SheetFor.SplitDish(d.id) } } }
@Composable private fun WaitingRow(a: Ask, new: Boolean, answer: (suspend () -> Unit) -> Unit) { val s = LocalStore.current; val who = a.answererName?.substringBefore(' ') ?: s.first(a.answerer ?: a.paidBy)
    NeedRow("You asked $who for ${a.item.name}", listOf(a.amount, "waiting", Needs.left(a.expiresAt)).filter { it.isNotEmpty() }.joinToString(" · "), new, picture = { Avatar(s.data.me.id, s.data.me.name) }) { Pill("Cancel", "Cancel asking for ${a.item.name}") { answer { s.api.cancelAsk(a); s.say("Ask cancelled") } } } }

private val PUSH = listOf(
    Triple("kitchen.portion_set", "Someone set my portion", "Dev said you had 1 portion"), Triple("kitchen.dish_posted", "A dish to claim", "Egg curry is ready"), Triple("kitchen.paid_you", "Someone paid me", "Dev paid you ₹400"),
    Triple("kitchen.followed", "New followers", "Ben started following you"), Triple("kitchen.follow_request", "Follow requests", "Asha wants to follow you"), Triple("kitchen.commented", "Comments", "Meera commented: Roast the spices first"),
    Triple("kitchen.yum", "Yums", "Meera said Yum to your egg curry"), Triple("kitchen.cooked_yours", "Cooked your recipe", "Dev cooked your egg curry · 1 kg"), Triple("kitchen.cook_started", "Someone started cooking", "Meera started cooking Dal Tadka"),
    Triple("kitchen.you_used", "Someone logged what I used", "Dev logged that you used Rice"), Triple("kitchen.claim_needed", "A dish waiting for my claim", "Dal Tadka is waiting for your claim"), Triple("kitchen.about_to_finalize", "About to go to SplitEco", "Dal Tadka goes to SplitEco in 10 minutes"),
    Triple("kitchen.sent_to_spliteco", "Sent to SplitEco", "Dal Tadka was sent to SplitEco"),
)
@Composable fun PushSettingsPage() { val s = LocalStore.current; val load = rememberLoad(Unit) { s.api.pushKinds() }; var going by remember { mutableStateOf(emptySet<String>()) }
    fun flip(kind: String, on: Boolean) { val was = load.value ?: return; if (kind in going) return; going = going + kind; load.value = was + (kind to on)
        s.attempt({ going = going - kind; load.value = load.value.orEmpty() + (kind to was[kind]) }) { s.api.setPushKinds(mapOf(kind to on)); going = going - kind } }
    Page("Push notifications", grouped = true, refresh = { load.refresh() }) {
        item("not") { Row(Modifier.padding(12.dp, 8.dp).fillMaxWidth().background(P.cell, RoundedCornerShape(20.dp)).padding(16.dp), Arrangement.spacedBy(12.dp)) { Glyph(R.drawable.ic_bell2, size = 22.dp, tint = P.ink)
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) { Text("Not on this phone yet", Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.titleMedium); Small("The Android app can’t get push notifications yet, so nothing will pop up here. These switches are your account’s: they work wherever you turned push on for the website.", lines = 12) } } }
        loaded(load, 8) { saved -> cells(PUSH, { it.first }) { i, (kind, title, example) -> SwitchRow(i, PUSH.size, PushKinds.on(kind, saved), title, example) { flip(kind, it) } } }
        item("mail") { Small("Emails keep coming either way.", Modifier.padding(28.dp, 12.dp), lines = 2) }
    }
}
