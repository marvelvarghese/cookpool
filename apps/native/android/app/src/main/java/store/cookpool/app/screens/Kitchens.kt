package store.cookpool.app.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.*
import androidx.compose.runtime.*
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
@Composable fun PickKitchenSheet(gone: () -> Unit) { val s = LocalStore.current; val nav = LocalNav.current; val all = s.data.pantries.sortedBy { it.key == PERSONAL_KITCHEN }
    Sheet(gone, "Kitchens") { all.forEachIndexed { i, k -> CellFrame(i, all.size) { CellRow(Modifier.selectable(k.key == s.kitchen, role = Role.RadioButton) { if (k.key != s.kitchen) Haptics.tick(); close { s.enter(k.key) } }) {
        KitchenTile(k.key.takeIf { it != PERSONAL_KITCHEN }); Two(if (k.key == PERSONAL_KITCHEN) "Personal" else k.name, "${k.itemCount} ${if (k.itemCount == 1) "item" else "items"}" + if (k.key == PERSONAL_KITCHEN) " · only you see it" else ""); if (k.key == s.kitchen) Glyph(R.drawable.ic_check)
    } } }; LinkButton("Start a kitchen", Modifier.padding(horizontal = 16.dp)) { close { nav.sheet = SheetFor.StartKitchen } } }
}
