package store.cookpool.app.screens

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.snapping.SnapPosition
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.lifecycle.compose.LifecycleResumeEffect
import kotlinx.coroutines.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The plan, the steps and their timers. Store.cooking is the dish being cooked; the strip above the bar reads it.
// The size, what is left out and the steps done are the recipe's Sizing in Bench; the timers are in CookTimers.

/** Puts a recipe on the stove and opens its steps, or goes back to them. Asks first when something else is cooking. */
@Composable fun rememberCookStart(): (Recipe) -> Unit { val s = LocalStore.current; val nav = LocalNav.current; var instead by remember { mutableStateOf<Recipe?>(null) }
    fun begin(r: Recipe) {
        s.cooking?.let { if (it.recipe != r.id) { CookTimers.stopAll(it.recipe); Bench.finish(it.recipe) } }
        s.cook(CookingNow(r.id, r.name, Catalogue.photo(r.id, r.name), 0, r.guidedSteps.size, Bench.draft(r.id).factor, System.currentTimeMillis()))
        // The kitchen hears once that someone is cooking. It is only a nicety, so nothing is said when it fails.
        if (!s.personal) { val at = s.kitchen; s.scope.launch { try { s.api.startedCooking(at, r.name) } catch (_: ApiError) { } } }
        nav.go(Place.Steps)
    }
    instead?.let { r -> val now = s.cooking; Ask("Cook this instead?", { instead = null }, "Start", "You’re at step ${(now?.step ?: 0) + 1} of ${now?.name}. Its timers stop.") { begin(r); null } }
    return { r -> val now = s.cooking; if (now?.recipe == r.id) nav.go(Place.Steps) else if (now != null) instead = r else begin(r) }
}

// Starting a timer, and what the phone allows

/** Starts a step's timer. The first one asks whether CookPool may notify, then whether it may ring to the second; it runs either way. */
@Composable fun rememberTimerStart(): (Recipe, Int, Int) -> Boolean {
    val s = LocalStore.current; val c = LocalContext.current; var late by remember { mutableStateOf(false) }
    fun exact() { if (!CookTimers.exact && !Prefs.flag("cook.askedExact")) { Prefs.setFlag("cook.askedExact", true); late = true } }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> CookTimers.again(); if (ok) exact() else s.say("The timer still runs. Without notifications it only buzzes for a few seconds") }
    if (late) Ask("Ring on time?", { late = false }, "Open Settings", "While the phone sleeps, Android may let a timer wait a few minutes. Allow alarms for CookPool, and it rings to the second.") { exactSettings(c); null }
    return { r, step, factor -> val st = r.guidedSteps.getOrNull(step); val time = st?.time(factor)
        if (st == null || time == null) false
        else if (!CookTimers.start(r.id, step, r.name, StepWords.first(st.text), time)) { s.say("That timer is already running"); false }
        else { Haptics.timer(true); s.say("Started ${span(time)} timer")
            if (Build.VERSION.SDK_INT >= 33 && !CookTimers.allowed && !Prefs.flag("cook.asked")) { Prefs.setFlag("cook.asked", true); ask.launch(Manifest.permission.POST_NOTIFICATIONS) } else if (CookTimers.allowed) exact()
            true } }
}
private fun exactSettings(c: android.content.Context) { if (Build.VERSION.SDK_INT >= 31) runCatching { c.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${c.packageName}"))) } }
/** Under a running timer: what to expect of it when the phone doesn't allow everything. */
@Composable private fun TimerNote() { val c = LocalContext.current; var seen by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) { seen++; onPauseOrDispose { } }
    val (allowed, exact) = remember(seen) { CookTimers.allowed to CookTimers.exact }; if (allowed && exact) return
    Row(verticalAlignment = Alignment.CenterVertically) {
        Small(if (!allowed) "Notifications are off, so it only buzzes" else "With the phone asleep it may ring a few minutes late", Modifier.weight(1f), lines = 3)
        LinkButton(if (!allowed) "Turn on" else "Allow") { if (allowed) exactSettings(c) else runCatching { c.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.packageName)) } }
    } }

/** The time, four times a second, while something counts. */
@Composable private fun rememberNow(on: Boolean): State<Long> { val at = remember { mutableLongStateOf(System.currentTimeMillis()) }; LaunchedEffect(on) { at.longValue = System.currentTimeMillis(); while (on) { delay(250); at.longValue = System.currentTimeMillis() } }; return at }
/** "4:32", counting down on its own; paused, it stands. */
@Composable fun CountDown(t: StepTimer, style: androidx.compose.ui.text.TextStyle = MaterialTheme.typography.titleMedium) { val now by rememberNow(t.running)
    Text(clock(t.left(now)), color = if (t.rang) P.owe else P.ink, style = style.merge(Digits), maxLines = 1) }

/** A running timer on the recipe's page. */
@Composable fun TimerRow(i: Int, n: Int, t: StepTimer) = Cell(i, n) {
    Column(Modifier.weight(1f)) { Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Small("Step ${t.step + 1}"); if (t.rang) Small("Time’s up", color = P.owe, weight = FontWeight.SemiBold) else if (!t.running) Small("paused") }; Body(t.what, lines = 2) }
    CountDown(t)
    if (t.rang) RoundButton(R.drawable.ic_plus, "One more minute") { Haptics.timer(true); CookTimers.more(t.id) }
    else RoundButton(if (t.running) R.drawable.ic_pause else R.drawable.ic_play, if (t.running) "Pause" else "Resume") { Haptics.timer(!t.running); if (t.running) CookTimers.pause(t.id) else CookTimers.resume(t.id) }
    RoundButton(R.drawable.ic_trash, "Delete timer") { Haptics.tick(); CookTimers.stop(t.id) }
}

/** The dish on the stove, above the bar on every tab. */
@Composable fun CookingStrip() { val s = LocalStore.current; val nav = LocalNav.current
    // Its last words stay while it slides away.
    var c by remember { mutableStateOf(s.cooking) }; s.cooking?.let { c = it }; val now = c ?: return
    val mine = CookTimers.all.filter { it.recipe == now.recipe }; val t = mine.firstOrNull { it.rang } ?: mine.filter { it.running }.minByOrNull { it.endsAt!! } ?: mine.firstOrNull()
    // The strip keeps its height, so large words get one line of it and the button its picture.
    val large = LocalDensity.current.fontScale > 1.4f; val line = if (t?.rang == true) "Time’s up · step ${t.step + 1}" else "Step ${now.step + 1} of ${now.steps}"
    Row(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 4.dp).fillMaxWidth().height(64.dp).clip(RoundedCornerShape(20.dp)).background(P.raised).clickable(onClickLabel = "Open the steps") { nav.go(Place.Steps) }.semantics { stateDescription = line }.padding(start = 12.dp, end = 14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Photo(now.photo, Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)))
        Column(Modifier.weight(1f)) { Text(now.name, color = P.ink, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (!large) Text(line, color = if (t?.rang == true) P.owe else P.muted, style = MaterialTheme.typography.bodyMedium.merge(Digits), maxLines = 1, overflow = TextOverflow.Ellipsis) }
        if (t != null) CountDown(t)
        if (large) Glyph(R.drawable.ic_right, "Resume", tint = P.ink) else Text("Resume", color = P.ink, style = MaterialTheme.typography.titleMedium, maxLines = 1)
    }
}

// The plan

@Composable fun PlanPage(p: Place.Plan) { val load = rememberRecipe(p.recipe); val cooking = rememberCookStart(); val d = Bench.draft(p.recipe); val s = LocalStore.current
    Page("The plan", footer = load.value?.let { r -> { MainButton(if (s.cooking?.recipe == r.id) "Resume cooking" else "Start step by step", enabled = r.guidedSteps.isNotEmpty()) { cooking(r) } } }) { loaded(load) { r ->
        val all = r.guidedSteps; val times = all.map { it.time(d.factor) ?: 0 }; val total = times.sum(); val waiting = all.indices.filter { all[it].kind != Phase.On }.sumOf { times[it] }
        item("name") { Text(r.name, Modifier.padding(16.dp, 8.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineLarge) }
        if (total > 0) item("facts") { Facts(Triple(span(total), "in all", null), Triple(if (total == waiting) "0 min" else span(total - waiting), "hands on", null), Triple(if (waiting == 0) "0 min" else span(waiting), "waiting", null)) }
        if (r.mainLine != null) item("size") { Segments(Scale.sizes, Scale.near(d.factor) ?: 0, { if (it == 500) "½×" else if (it == 1000) "1×" else if (it == 1500) "1½×" else "2×" }, Modifier.padding(16.dp, 6.dp)) { Haptics.scale(); Bench.draft(r.id, d.size(it)) } }
        if (all.isEmpty()) item("none") { EmptyNote("No steps yet", "This recipe only has its ingredients.", icon = R.drawable.ic_list) } else item("head") { Section("Minute by minute") }
        cells(all, { it.position }) { i, st -> val from = times.take(i).sum(); val kind = st.kind; Cell(i, all.size) {
            Box(Modifier.align(Alignment.Top).size(32.dp).background(P.raised, CircleShape), Alignment.Center) { Text("${i + 1}", color = P.ink, fontSize = 14.dp.fixedSp()) }
            Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) { Body(StepWords.first(st.text), lines = 4)
                if (times[i] > 0) { Bar(from.toFloat() / total, times[i].toFloat() / total, kind)
                    Small("${from / 60} to ${(from + times[i]) / 60} min · ${when (kind) { Phase.On -> "hands on"; Phase.Off -> "hands off, it cooks by itself"; Phase.Wait -> "long prep, do it first" }}", lines = 3) }
                else Small(if (st.phase == "prep") "no set time · get it ready" else "no set time", lines = 2)
                if (kind != Phase.On && i < all.lastIndex) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { Glyph(R.drawable.ic_hand, size = 18.dp, tint = P.ink); Small("Meanwhile: get step ${i + 2} ready", color = P.ink, lines = 2) }
            } } }
    } }
}
/** Where a step lies in the whole: solid while your hands are needed, striped while it cooks by itself. */
@Composable private fun Bar(from: Float, part: Float, kind: Phase) { val ink = P.ink; val back = P.raised
    Canvas(Modifier.fillMaxWidth().height(10.dp).clip(CircleShape)) { val r = CornerRadius(size.height / 2); drawRoundRect(back, cornerRadius = r)
        val w = maxOf(part, 0.03f) * size.width; val x = minOf(from * size.width, size.width - w); val at = Path().apply { addRoundRect(RoundRect(x, 0f, x + w, size.height, r)) }
        if (kind == Phase.On) drawPath(at, ink) else clipPath(at) { drawRect(ink.copy(alpha = 0.22f)); var l = x - size.height; while (l < x + w) { drawLine(ink.copy(alpha = 0.75f), Offset(l, size.height), Offset(l + size.height, 0f), 2.dp.toPx()); l += 6.dp.toPx() } }
    } }

// Step by step

@Composable fun StepsPage() { val s = LocalStore.current; val nav = LocalNav.current; val now = s.cooking
    if (now == null) { Page("Cooking", close = true) { item { EmptyNote("Nothing on the stove", "Open a recipe and start it step by step.", "Find a recipe", R.drawable.ic_pot) { nav.home() } } }; return }
    val load = rememberRecipe(now.recipe); val r = load.value
    if (r == null || r.guidedSteps.isEmpty()) { Page("Cooking", close = true) { if (r == null) loaded(load) { } else item { EmptyNote("No steps in this recipe", "They were taken out since you started.", "What’s in the dish", R.drawable.ic_list) { nav.go(Place.Making(r.id)) } } }; return }
    Guided(r, now)
}
@Composable private fun Guided(r: Recipe, now: CookingNow) {
    val s = LocalStore.current; val nav = LocalNav.current; val c = LocalContext.current; val view = LocalView.current; val steps = r.guidedSteps; val n = steps.size; val scope = rememberCoroutineScope(); val start = rememberTimerStart()
    val pager = rememberPagerState(now.step.coerceIn(0, n - 1)) { n }; val at = pager.currentPage; val d = Bench.draft(r.id)
    val voice = remember { Speaker(c) }; DisposableEffect(voice) { onDispose { voice.close() } }
    // The phone stays awake: hands are wet.
    DisposableEffect(view) { view.keepScreenOn = true; onDispose { view.keepScreenOn = false } }
    LaunchedEffect(pager) { var last = pager.currentPage; Bench.saw(r.id, last); snapshotFlow { pager.currentPage }.collect { p -> if (p != last) { Haptics.step(); voice.hush(); if (p > last) for (i in last until p) Bench.did(r.id, i); last = p }; Bench.saw(r.id, p); s.cooking?.takeIf { it.recipe == r.id }?.let { if (it.step != p || it.steps != n) s.cook(it.copy(step = p, steps = n)) } } }
    fun turn(to: Int) { scope.launch { if (Motion.still) pager.scrollToPage(to) else pager.animateScrollToPage(to, animationSpec = Motion.page()) } }
    Column(Modifier.fillMaxSize().background(P.page).windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))) {
        Row(Modifier.statusBarsPadding().height(64.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            RoundButton(R.drawable.ic_close, "Leave the steps. Cooking goes on") { nav.back() }
            Text("Step ${at + 1} of $n", Modifier.weight(1f).padding(horizontal = 8.dp).semantics { heading(); liveRegion = LiveRegionMode.Polite }, P.ink, style = MaterialTheme.typography.titleLarge.merge(Digits), maxLines = 1)
            RoundButton(R.drawable.ic_sound, "Read this step aloud") { Haptics.tick(); voice.say(steps[at].text) { s.say("Can’t read aloud on this phone") } }
        }
        Row(Modifier.padding(horizontal = 16.dp).fillMaxWidth().clearAndSetSemantics { }, Arrangement.spacedBy(4.dp)) { repeat(n) { i -> Box(Modifier.weight(1f).height(4.dp).background(if (i < at) P.ink.copy(alpha = 0.55f) else if (i == at) P.ink else P.raised, CircleShape)) } }
        BoxWithConstraints(Modifier.weight(1f)) { val far = with(LocalDensity.current) { 70.dp.toPx() / constraints.maxWidth }
            HorizontalPager(pager, Modifier.fillMaxSize(), snapPosition = SnapPosition.Start, flingBehavior = PagerDefaults.flingBehavior(pager, snapPositionalThreshold = far.coerceIn(0.05f, 0.5f)), verticalAlignment = Alignment.Top) { i ->
                StepView(r, steps[i], i, d, start) { if (it in 0 until n) turn(it) else nav.go(Place.Making(r.id)) } }
        }
        Footer { Pair2 { m -> MainButton("Back", m, enabled = at > 0, quiet = true) { turn(at - 1) }; MainButton(if (at == n - 1) "Finish" else "Next step", m) { if (at == n - 1) { Bench.did(r.id, at); Haptics.step(); nav.go(Place.Making(r.id)) } else turn(at + 1) } } }
    }
}
@Composable private fun StepView(r: Recipe, st: RecipeStep, i: Int, d: Sizing, start: (Recipe, Int, Int) -> Boolean, go: (Int) -> Unit) {
    val s = LocalStore.current; val nav = LocalNav.current; val kind = st.kind; val n = r.guidedSteps.size; val t = CookTimers.of(r.id, i); val others = CookTimers.all.filter { it.recipe == r.id && it.step != i }; val low = st.text.lowercase()
    val lines = r.lines.filter { l -> l.position !in d.off && if (st.lines.isNotEmpty()) l.position in st.lines else StepWords.head(l.name).lowercase().let { it.length > 2 && it in low } }.take(if (st.lines.isNotEmpty()) 8 else 4)
    val timed = st.minSeconds != null || st.maxSeconds != null; val whistles = st.whistles != null || (r.isSystem && low.contains("pressure")); val time = st.time(d.factor)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 18.dp), Arrangement.spacedBy(16.dp)) {
        Small("${r.name} · serves ${Scale.portions(r.servesHalf, d.factor).label}", lines = 2)
        Text(st.text, Modifier.semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineMedium.copy(fontSize = 27.sp, lineHeight = 35.sp))
        if (lines.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { lines.forEach { l -> val need = d.need(l)
            Row(Modifier.background(P.raised, RoundedCornerShape(12.dp)).padding(horizontal = 12.dp, vertical = 8.dp).semantics(true) { }, Arrangement.spacedBy(6.dp)) { if (need != null) Body(lineAmount(need, l.unit), weight = FontWeight.SemiBold); Body(l.name.replace(Regex("\\(.*?\\)"), "").split('/').last().trim(), Modifier.weight(1f, false)) } } }
        val heat = st.heat ?: if (kind == Phase.Wait) 0 else StepWords.heat(st.text)
        if (heat != null || kind == Phase.Off) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) { Glyph(if (heat == null) R.drawable.ic_hand else R.drawable.ic_flame, size = 20.dp, tint = P.ink)
            Body(listOfNotNull(when (heat) { 0 -> "Flame off"; 1 -> "Low flame"; 2 -> "Medium flame"; 3 -> "High flame"; else -> null }, if (kind == Phase.Off) "hands off" else null).joinToString(" · ").replaceFirstChar(Char::uppercase)) }
        st.checkpoint?.let { Body("${st.sense?.replaceFirstChar(Char::uppercase) ?: "Look"}: ${it.replaceFirstChar(Char::lowercase)}", color = P.muted, lines = 4) }
        st.tip?.let { Body(it, color = P.muted, lines = 5) }
        if ((timed || t != null) && time != null) Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
            Ring(t, time * 1000L)
            val most = st.longest(d.factor); if (most != null && most > time) Small("Ready between ${time / 60} and ${most / 60} min", lines = 2)
            st.learned?.takeIf { it.cooks > 0 }?.let { Small("Usually ${it.lowSeconds / 60} to ${it.highSeconds / 60} min · ${it.cooks} cooks", lines = 2) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(6.dp)) { when {
                t == null -> Pill(if (kind == Phase.Off && i < n - 1) "Start and go on" else "Start", R.drawable.ic_play, true) { if (start(r, i, d.factor) && kind == Phase.Off && i < n - 1) go(i + 1) }
                t.rang -> { Pill("+1 min") { Haptics.timer(true); CookTimers.more(t.id) }; Pill("Done", solid = true) { Haptics.tick(); CookTimers.stop(t.id) } }
                else -> { Pill(if (t.running) "Pause" else "Resume", if (t.running) R.drawable.ic_pause else R.drawable.ic_play) { Haptics.timer(!t.running); if (t.running) CookTimers.pause(t.id) else CookTimers.resume(t.id) }; Pill("+1 min") { Haptics.timer(true); CookTimers.more(t.id) }; LinkButton("Reset") { Haptics.tick(); CookTimers.stop(t.id) } }
            } }
            if (t != null && !t.rang) TimerNote()
        }
        if (whistles) { val had = Bench.log.takeIf { it.recipe == r.id }?.whistles?.get(i) ?: 0; val of = st.whistles
            Column(Modifier.fillMaxWidth().background(P.card, RoundedCornerShape(20.dp)).padding(16.dp, 14.dp)) {
                FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, itemVerticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.semantics(true) { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(8.dp)) { Body(if (of != null) "$had of $of ${if (of == 1) "whistle" else "whistles"}" else "$had ${if (had == 1) "whistle" else "whistles"}", weight = FontWeight.SemiBold)
                        if (of != null) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { repeat(of) { Box(Modifier.size(12.dp).background(if (it < had) P.ink else P.strong, CircleShape)) } } }
                    Pill("Whistle") { Haptics.whistle(); Bench.whistle(r.id, i, had + 1); if (had + 1 == of) s.say("${if (of == 1) "That’s the whistle" else "$of whistles"}. Flame off") }
                }
                if (time != null && t == null) LinkButton("Can’t hear it? Ping me at about ${span(time)}") { start(r, i, d.factor) }
            } }
        if (kind != Phase.On && i < n - 1) Row(Modifier.fillMaxWidth().background(P.card, RoundedCornerShape(20.dp)).padding(16.dp, 14.dp), Arrangement.spacedBy(14.dp)) { Glyph(R.drawable.ic_hand, tint = P.ink); Column { Body("Meanwhile", weight = FontWeight.SemiBold); Body(StepWords.first(r.guidedSteps[i + 1].text) + ".", color = P.muted, lines = 5) } }
        if (others.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { others.forEach { o -> OtherTimer(o) { go(o.step) } } }
        Column {
            if (i == n - 1 && r.mine) LinkButton("Next time, use today’s times") { Bench.did(r.id, i); val times = Bench.today(r, d.factor)
                if (times.isEmpty()) s.say("No step was timed today") else s.attempt { val new = s.api.setStepTimes(r.id, times); Bench.keep(new); Haptics.save(); s.say("Next time uses today’s times"); s.refreshSoon() } }
            LinkButton("Cook without the steps") { nav.go(Place.Making(r.id)) }
        }
    }
}
@Composable private fun OtherTimer(t: StepTimer, go: () -> Unit) = Box(Modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(10.dp)).clickable(onClickLabel = "Go to that step", onClick = go), Alignment.Center) {
    Row(Modifier.heightIn(min = 36.dp).border(1.dp, if (t.rang) P.owe else P.strong, RoundedCornerShape(10.dp)).padding(horizontal = 14.dp, vertical = 6.dp), Arrangement.spacedBy(7.dp), Alignment.CenterVertically) { Glyph(R.drawable.ic_timer, size = 18.dp, tint = P.ink)
        Text("Step ${t.step + 1} ·", color = P.ink, style = MaterialTheme.typography.labelLarge); if (t.rang) Text("Time’s up", color = P.owe, style = MaterialTheme.typography.labelLarge) else CountDown(t, MaterialTheme.typography.labelLarge) } }
/** A round button that is only as wide as its words. */
@Composable fun Pill(text: String, icon: Int? = null, solid: Boolean = false, enabled: Boolean = true, small: Boolean = false, onClick: () -> Unit) = Button(onClick, Modifier.heightIn(min = 48.dp), enabled, CircleShape, ButtonDefaults.buttonColors(if (solid) P.action else P.raised, if (solid) P.onAction else P.ink, P.raised, P.muted), contentPadding = PaddingValues(horizontal = if (small) 14.dp else 20.dp)) {
    icon?.let { Glyph(it, size = 20.dp); Spacer(Modifier.width(8.dp)) }; Text(text, style = if (small) MaterialTheme.typography.labelLarge else MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center) }
/** The step's time, emptying as it runs. */
@Composable private fun Ring(t: StepTimer?, total: Long) { val now by rememberNow(t?.running == true); val left = t?.left(now) ?: total; val back = P.raised; val color = if (t?.rang == true) P.owe else P.ink
    val beat = if (t?.rang != true || Motion.still) 1f else rememberInfiniteTransition(label = "up").animateFloat(1f, 0.35f, infiniteRepeatable(tween(700), RepeatMode.Reverse), label = "up").value
    val word = if (t == null) "min : sec" else if (t.rang) "Time’s up" else if (t.running) "running" else "paused"
    Box(Modifier.size(200.dp).clearAndSetSemantics { contentDescription = if (t?.rang == true) word else "${if (left < 60_000) "${left / 1000} seconds" else span((left / 1000).toInt())}, ${if (t == null) "not started" else word}"; if (t?.rang == true) liveRegion = LiveRegionMode.Assertive }, Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) { val w = 12.dp.toPx(); val box = Size(size.width - w, size.height - w); val from = Offset(w / 2, w / 2)
            drawArc(back, 0f, 360f, false, from, box, style = Stroke(w)); val part = if (t == null) 0f else if (t.rang) 1f else (left.toFloat() / t.total).coerceIn(0f, 1f)
            if (part > 0f) drawArc(color.copy(alpha = beat), -90f, 360f * part, false, from, box, style = Stroke(w, cap = StrokeCap.Round)) }
        // The ring doesn't grow with the text size, so its words can't either.
        Column(horizontalAlignment = Alignment.CenterHorizontally) { val size = if (left >= 3_600_000) 36.dp else 46.dp; Text(clock(left), color = color, fontSize = size.fixedSp(), lineHeight = 52.dp.fixedSp(), fontWeight = FontWeight.SemiBold, style = Digits, maxLines = 1); Text(word, color = if (t?.rang == true) P.owe else P.muted, fontSize = 14.dp.fixedSp(), lineHeight = 18.dp.fixedSp()) }
    } }
