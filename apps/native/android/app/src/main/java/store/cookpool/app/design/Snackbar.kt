package store.cookpool.app.design

import androidx.compose.animation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/** Short messages at the bottom, also shown inside sheets, which float above the page. See Store.say, undoable and hold. */
@Composable fun Snackbars(modifier: Modifier = Modifier) {
    val s = LocalStore.current; val t = s.notice; val a11y = androidx.compose.ui.platform.LocalAccessibilityManager.current
    LaunchedEffect(t) { if (t != null) {
        val time = if (t.undo != null || t.failed) 5000L else 2600L
        delay(a11y?.calculateRecommendedTimeoutMillis(time, containsText = true, containsControls = t.undo != null) ?: time); s.dismiss(t)
    } }
    AnimatedContent(t, modifier.fillMaxWidth().padding(horizontal = 12.dp), label = "notice", contentAlignment = Alignment.BottomCenter, transitionSpec = {
        (slideInVertically(Motion.menu()) { it / 2 } + fadeIn(Motion.fade())) togetherWith fadeOut(Motion.fade())
    }) { n ->
        if (n == null) Box(Modifier.fillMaxWidth())
        else Surface(Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }, RoundedCornerShape(14.dp), Color(0xFF2E2F33), Color(0xFFEDEDED), shadowElevation = 6.dp) {
            Row(Modifier.heightIn(min = 52.dp).padding(start = 16.dp, end = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(n.text, Modifier.weight(1f).padding(vertical = 14.dp), style = MaterialTheme.typography.bodyMedium)
                if (n.undo != null) TextButton({ s.undo(n) }, Modifier.heightIn(min = 48.dp), colors = ButtonDefaults.textButtonColors(contentColor = Color(0xFFEDEDED))) { Text("Undo", fontWeight = FontWeight.SemiBold) }
            }
        }
    }
}
