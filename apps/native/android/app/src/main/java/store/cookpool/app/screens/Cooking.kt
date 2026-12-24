package store.cookpool.app.screens

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// The plan, the steps and their timers. Store.cooking is the dish being cooked; the strip above the bar reads it.

@Composable fun PlanPage(p: Place.Plan) = Page("The plan") { item { ToBuild(R.drawable.ic_list) } }
@Composable fun StepsPage() = Page("Cooking", close = true) { item { ToBuild(R.drawable.ic_pot) } }

/** The dish on the stove, above the bar on every tab. */
@Composable fun CookingStrip() { val s = LocalStore.current; val nav = LocalNav.current
    // Its last words stay while it slides away.
    var c by remember { mutableStateOf(s.cooking) }; s.cooking?.let { c = it }; val now = c ?: return
    Row(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 4.dp).fillMaxWidth().height(64.dp).clip(RoundedCornerShape(20.dp)).background(P.raised).clickable(onClickLabel = "Open the steps") { nav.go(Place.Steps) }.padding(start = 12.dp, end = 6.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Photo(now.photo, Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)))
        Column(Modifier.weight(1f)) { Body(now.name, weight = FontWeight.SemiBold); Small("Step ${now.step + 1} of ${now.steps}") }
        CountDown(now)
        TextButton({ nav.go(Place.Steps) }, Modifier.heightIn(min = 48.dp)) { Text(if (now.timerLeft != null) "Resume" else "Open", color = P.ink) }
    }
}
/** "4:32", counting down on its own; paused, it stands. */
@Composable fun CountDown(c: CookingNow) { val end = c.timerEndsAt; if (end == null && c.timerLeft == null) return
    var at by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(end) { while (end != null) { at = System.currentTimeMillis(); kotlinx.coroutines.delay(1000 - at % 1000) } }
    val left = ((end?.minus(at) ?: c.timerLeft ?: 0).coerceAtLeast(0) + 999) / 1000
    Text("%d:%02d".format(left / 60, left % 60), color = if (left == 0L) P.owe else P.ink, style = MaterialTheme.typography.titleMedium.merge(Digits))
}
