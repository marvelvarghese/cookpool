package store.cookpool.app.screens

import android.content.Context
import android.content.Intent
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import androidx.core.net.toUri
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The SplitEco tab: what you owe and are owed. Paying happens in a UPI app and is recorded in SplitEco; CookPool can't see or mark a payment.

/** [loaded], for what a shared kitchen answers through SplitEco: when that is down, it says so. */
internal fun <T> LazyListScope.fromSpliteco(l: Load<T>, rows: Int = 5, content: LazyListScope.(T) -> Unit) {
    if (l.value == null && l.failed?.splitecoDown == true) item("down") { SplitecoDown { l.again() } } else loaded(l, rows, content)
}
@Composable internal fun SplitecoDown(again: () -> Unit) = EmptyNote("Can’t reach SplitEco", "Your kitchens and balances come from there. Nothing is lost.", "Try again", R.drawable.ic_split, again)
/** SplitEco in the browser, on this kitchen's group. */
internal fun openSpliteco(c: Context, s: Store, url: String?) { val u = url?.toUri()?.takeIf { it.scheme == "https" || it.scheme == "http" }
    if (u == null) { s.say("Couldn’t get this kitchen’s SplitEco address. Open SplitEco yourself", true); return }
    runCatching { CustomTabsIntent.Builder().build().launchUrl(c, u) }.onFailure { s.say("No browser found to open SplitEco", true) } }

private class Money(val balances: Balances, val bills: Bills, val upi: Map<String, String>)
private enum class Side { Balances, Activity }

@Composable fun MoneyTab() { val s = LocalStore.current; val nav = LocalNav.current; val context = LocalContext.current
    val shared = s.data.pantries.filter { it.key != PERSONAL_KITCHEN }; val at = shared.firstOrNull { it.key == s.kitchen } ?: shared.firstOrNull(); val org = at?.key
    var side by rememberSaveable { mutableStateOf(Side.Balances) }; var show by rememberSaveable { mutableStateOf(Settling.Show.All) }
    val load = rememberLoad(org) { if (org == null) null else coroutineScope { val b = async { s.api.balances(org) }; val l = async { s.api.bills(org) }
        // Without the UPI IDs you can still settle in SplitEco.
        val h = async { try { s.api.paymentHandles(org) } catch (e: ApiError) { emptyList() } }; Money(b.await(), l.await(), h.await().associate { it.splitecoUserId to it.upiId }) } }
    val url = load.value?.balances?.splitecoUrl
    fun pay(r: Standing, id: String) { try { context.startActivity(Intent(Intent.ACTION_VIEW, Settling.upi(id, r.name, r.minor).toUri())) } catch (e: android.content.ActivityNotFoundException) { Haptics.error(); s.say("No UPI app on this phone. Settle in SplitEco instead", true) } }

    Page("SplitEco", root = true, refresh = { s.refresh(); load.refresh() }, actions = { if (org != null) RoundButton(R.drawable.ic_out, "Open SplitEco", enabled = load.value != null) { openSpliteco(context, s, url) } }) {
        if (org == null) { if (s.data.loaded) item("join") { EmptyNote("Join a shared kitchen", "Then what each person uses is split with SplitEco.", "Start a kitchen", R.drawable.ic_split) { nav.sheet = SheetFor.StartKitchen } } else gate(s, false, null) {}; return@Page }
        fromSpliteco(load) { m -> if (m == null) return@fromSpliteco
            val rows = Settling.rows(m.balances); val nets = Settling.net(m.balances); val main = nets.firstOrNull { it.currency == "INR" } ?: nets.firstOrNull() ?: Amount(at.currency, 0); val bills = Settling.bills(m.bills)
            item("net") { Column(Modifier.fillMaxWidth().padding(24.dp, 14.dp), Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally) {
                Small(if (main.amountMinor == 0L) "You’re settled up" else if (main.amountMinor > 0) "You’re owed" else "You owe")
                Rolling(main.amountMinor.money(main.currency), kotlin.math.abs(main.amountMinor), MaterialTheme.typography.displayMedium.copy(fontWeight = FontWeight.SemiBold), if (main.amountMinor == 0L) P.ink else P.money(main.amountMinor))
                (nets - main).forEach { Small("${if (it.amountMinor > 0) "and you’re owed" else "and you owe"} ${it.amountMinor.money(it.currency)}", color = P.money(it.amountMinor)) }
                Small("All of ${at.name}’s SplitEco group", lines = 2, align = TextAlign.Center)
            } }
            item("two") { Row(Modifier.padding(horizontal = 12.dp).fillMaxWidth().background(P.card, RoundedCornerShape(20.dp)).padding(vertical = 13.dp).height(IntrinsicSize.Min), verticalAlignment = Alignment.CenterVertically) {
                Figure(main.amountMinor.coerceAtLeast(0), main.currency, "owed to you", true); VerticalDivider(color = P.line); Figure((-main.amountMinor).coerceAtLeast(0), main.currency, "you owe", false)
            } }
            item("side") { Segments(Side.entries, side, { if (it == Side.Balances) "Balances (${rows.count { r -> r.minor != 0L }})" else "Activity (${bills.size})" }, Modifier.padding(16.dp, 14.dp, 16.dp, 2.dp)) { side = it } }
            if (side == Side.Balances) {
                item("who") { Section(at.name, "Change") { nav.sheet = SheetFor.PickKitchen } }
                itemsIndexed(rows, { _, r -> "b${r.id}${r.currency}" }) { i, r -> StandingRow(r, i, rows.size, m.upi[r.id], { openSpliteco(context, s, url) }) { pay(r, m.upi.getValue(r.id)) } }
                if (rows.isEmpty()) item("alone") { Cell { Small("Nobody else is in this kitchen yet", lines = 2) } }
                item("never") { Small("Settling happens in SplitEco or your UPI app, never here. After you pay, record it in SplitEco.", Modifier.padding(28.dp, 12.dp), lines = 4) }
            } else { val l = Settling.bills(m.bills, show)
                item("chips") { ChipRow { Settling.Show.entries.forEach { Chip(it.label, show == it, chosen = show == it) { if (show != it) { Haptics.tick(); show = it } } } } }
                itemsIndexed(l, { _, b -> "e${b.id}" }) { i, b -> BillRow(b, m.bills.me, i, l.size) }
                if (l.isEmpty()) item("none") { Small("No matching activity", Modifier.fillMaxWidth().padding(16.dp, 28.dp), align = TextAlign.Center) }
            }
        }
    }
}
@Composable private fun RowScope.Figure(minor: Long, currency: String, words: String, good: Boolean) = Column(Modifier.weight(1f).padding(horizontal = 8.dp).semantics(true) {}, horizontalAlignment = Alignment.CenterHorizontally) {
    Body(minor.money(currency), color = if (minor == 0L) P.ink else if (good) P.owed else P.owe, weight = FontWeight.SemiBold); Small(words, lines = 2, align = TextAlign.Center)
}
@Composable private fun StandingRow(r: Standing, i: Int, n: Int, upi: String?, open: () -> Unit, pay: () -> Unit) { val how = Settling.how(r, upi); val big = bigText(); val first = r.name.substringBefore(' ')
    Cell(i, n) {
        Avatar(r.person ?: r.id, r.name)
        val end = @Composable { when (how) {
            Settling.How.Settled -> Glyph(R.drawable.ic_check, size = 22.dp, tint = P.ink)
            Settling.How.GotIt -> Pill("Got it", "Got it: record $first’s payment in SplitEco", false, run = open)
            Settling.How.Upi -> Pill("Pay UPI", "Pay $first by UPI", true, run = pay)
            Settling.How.Spliteco -> Pill("Settle", "Settle with $first in SplitEco", true, run = open)
        } }
        Column(Modifier.weight(1f)) { Body(r.name, lines = 2); val words = if (r.minor == 0L) "Settled" else (if (r.minor > 0) "Owes you " else "You owe ") + r.minor.money(r.currency)
            Small(words, color = P.money(r.minor), lines = 2); if (how == Settling.How.GotIt || how == Settling.How.Spliteco) Small("Opens SplitEco", lines = 2); if (big && how != Settling.How.Settled) end() }
        if (!big || how == Settling.How.Settled) end()
    }
}
/** A small round button at the end of a row; [says] is what TalkBack reads. */
@Composable internal fun Pill(text: String, says: String = text, strong: Boolean = false, enabled: Boolean = true, run: () -> Unit) = Button(run, Modifier.heightIn(min = 48.dp).semantics { contentDescription = says }, enabled,
    colors = ButtonDefaults.buttonColors(if (strong) P.action else P.raised, if (strong) P.onAction else P.ink, P.raised, P.muted), contentPadding = PaddingValues(horizontal = 16.dp)) { Text(text, Modifier.clearAndSetSemantics { }, style = MaterialTheme.typography.labelLarge, maxLines = 1) }

@Composable private fun BillRow(b: Bill, me: String?, i: Int, n: Int) { val s = LocalStore.current; val mine = Settling.mine(b, me); val who = (if (mine < 0) b.usedBy.firstOrNull { it.splitecoUserId == me } else b.usedBy.firstOrNull { it.splitecoUserId != me }) ?: b.usedBy.firstOrNull(); val big = bigText()
    val name = who?.displayName.orEmpty(); val id = s.data.members.values.asSequence().flatten().firstOrNull { it.memberId == who?.splitecoUserId }?.subjectId ?: who?.splitecoUserId.orEmpty()
    val end = @Composable { Body((if (mine > 0) "+" else "−") + mine.money(b.currency), color = P.money(mine), weight = FontWeight.SemiBold) }
    Cell(i, n) { Avatar(id, name); Column(Modifier.weight(1f)) { Body(b.title.removePrefix("Used "), lines = 2); Small(Settling.words(b, me), lines = 2); Small(Day.label(Day.date(b.date))); if (big) end() }; if (!big) end() }
}
