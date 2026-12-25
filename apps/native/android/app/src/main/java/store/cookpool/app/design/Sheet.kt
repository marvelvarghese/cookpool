package store.cookpool.app.design

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

/** What a sheet's content can do: [close] slides it away first, then runs [then]. */
class SheetScope(private val hide: (then: () -> Unit) -> Unit) { fun close(then: () -> Unit = {}) = hide(then) }

/** Rises from the bottom edge; drag it, throw it or tap outside. The system's own sheet, with the kit's corners and [footer] kept above the keyboard. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Sheet(gone: () -> Unit, title: String? = null, scrolls: Boolean = true, footer: (@Composable SheetScope.() -> Unit)? = null, content: @Composable SheetScope.(ColumnScope) -> Unit) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true); val scope = rememberCoroutineScope()
    val me = remember { SheetScope { then -> scope.launch { state.hide() }.invokeOnCompletion { if (!state.isVisible) { gone(); then() } } } }
    ModalBottomSheet(gone, sheetState = state, shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), containerColor = P.sheet, contentColor = P.ink, dragHandle = { BottomSheetDefaults.DragHandle(color = P.strong) }) {
        // On the sheet, rows are a step above it.
        CompositionLocalProvider(LocalCell provides if (P.dark) P.raised else P.cell) { Box {
            Column(Modifier.fillMaxWidth().imePadding()) {
                title?.let { Text(it, Modifier.padding(start = 20.dp, end = 20.dp, bottom = 10.dp).semantics { heading() }, P.ink, style = MaterialTheme.typography.headlineSmall) }
                Column(Modifier.weight(1f, false).then(if (scrolls) Modifier.verticalScroll(rememberScrollState()) else Modifier)) { content(me, this) }
                if (footer != null) Box(Modifier.padding(16.dp, 10.dp)) { footer(me) } else Spacer(Modifier.height(12.dp))
            }
            Snackbars(Modifier.align(Alignment.BottomCenter).imePadding().padding(bottom = if (footer != null) 84.dp else 12.dp))
        } }
    }
}
