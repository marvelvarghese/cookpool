package store.cookpool.app.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// Shared kitchens: the list, one's page, its settings, and starting one.

@Composable fun KitchensPage() = Page("Kitchens") { item { ToBuild(R.drawable.ic_groups) } }
@Composable fun KitchenPage(p: Place.Kitchen) = Page("Kitchen") { item { ToBuild(R.drawable.ic_house) } }
@Composable fun KitchenSettingsPage(p: Place.KitchenSettings) = Page("Kitchen settings", grouped = true) { item { ToBuild(R.drawable.ic_gear) } }
@Composable fun StartKitchenSheet(gone: () -> Unit) = Sheet(gone, "Start a kitchen") { ToBuild(R.drawable.ic_house) }

/** Shared kitchens and Personal, one tap apart. */
@Composable fun PickKitchenSheet(gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; var find by rememberSaveable { mutableStateOf("") }; val all = s.data.pantries.sortedBy { it.key == PERSONAL_KITCHEN }
    fun name(k: Pantry) = if (k.key == PERSONAL_KITCHEN) "Personal" else k.name
    val shown = all.filter { find.trim().lowercase() in name(it).lowercase() }; val n = shown.size.coerceAtLeast(1) + 1
    Sheet(gone, "Select a kitchen") {
        Search(find, { find = it }, "Search for your flat, villa or office"); Spacer(Modifier.height(8.dp))
        shown.forEachIndexed { i, k -> val mine = k.key == PERSONAL_KITCHEN; val on = k.key == s.kitchen; CellFrame(i, n) { CellRow(Modifier.selectable(on, role = Role.RadioButton) { if (!on) Haptics.tick(); close { s.enter(k.key) } }) {
            KitchenTile(k.key.takeIf { !mine }, 48.dp); Two(name(k), (if (mine) "Personal · nothing is split" else (s.data.members[k.key]?.let { count(it.size, "member") + " · " } ?: "") + "shared") + " · ${count(k.itemCount, "item")}", lines = 2); if (on) Glyph(R.drawable.ic_check)
        } } }
        if (shown.isEmpty()) Cell(0, n) { Small("No matching kitchens") }
        LinkRow(n - 1, n, R.drawable.ic_plus, "Start a kitchen", end = {}) { close { nav.sheet = SheetFor.StartKitchen } }
    }
}
