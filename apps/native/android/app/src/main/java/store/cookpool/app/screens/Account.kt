package store.cookpool.app.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.unit.*
import store.cookpool.app.R
import store.cookpool.app.core.*
import store.cookpool.app.design.*

// Account and its pages.

@Composable fun AccountTab() { val nav = LocalNav.current; val s = LocalStore.current
    var out by remember { mutableStateOf(false) }
    Page("Account", root = true, grouped = true) {
        item { Section("Kitchen"); links(nav, Triple(R.drawable.ic_groups, "Kitchens and members", Place.Kitchens), Triple(R.drawable.ic_book, "My recipes and cooks", Place.MyRecipes), Triple(R.drawable.ic_bag, "Shopping list", Place.Shopping)) }
        item { Section("Community"); links(nav, Triple(R.drawable.ic_heart, "Community", Place.Community), Triple(R.drawable.ic_compass, "Explore recipes", Place.Explore), Triple(R.drawable.ic_person, "Public profile", Place.PublicProfile)) }
        item { Section("App"); links(nav, Triple(R.drawable.ic_bell, "Notifications", Place.Notifications), Triple(R.drawable.ic_palette, "Appearance", Place.Appearance), Triple(R.drawable.ic_bot, "Assistants", Place.Assistants)) }
        item { Section("Privacy and money"); links(nav, Triple(R.drawable.ic_badge, "Name your groups see", Place.YourName), Triple(R.drawable.ic_block, "Blocked people", Place.Blocked), Triple(R.drawable.ic_help, "Help, privacy and terms", Place.Help)) }
        item { Spacer(Modifier.height(18.dp)); LinkRow(0, 1, R.drawable.ic_logout, "Sign out", danger = true) { out = true } }
    }
    if (out) Ask("Sign out?", { out = false }, "Sign out", "What you saw here is removed from this phone. Your kitchens stay as they are.", danger = true) { s.signOut(); null }
}
@Composable private fun links(nav: Nav, vararg rows: Triple<Int, String, Place>) = Column { rows.forEachIndexed { i, (icon, title, to) -> LinkRow(i, rows.size, icon, title) { nav.go(to) } } }

@Composable fun AppearancePage() = Page("Appearance", grouped = true) {
    val all = listOf("system" to "System", "light" to "Light", "gray" to "Gray", "black" to "Black")
    item { Spacer(Modifier.height(8.dp)); Column { all.forEachIndexed { i, (id, name) -> RadioRow(i, all.size, Prefs.appearance == id, name, if (id == "system") "Follows the phone’s own setting" else null) { Prefs.appear(id) } } } }
}
@Composable fun MyRecipesPage() = Page("My recipes and cooks") { item { ToBuild(R.drawable.ic_book) } }
@Composable fun PublicProfilePage() = Page("Public profile", grouped = true) { item { ToBuild(R.drawable.ic_person) } }
@Composable fun YourNamePage() = Page("Name your groups see", grouped = true) { item { ToBuild(R.drawable.ic_badge) } }
@Composable fun BlockedPage() = Page("Blocked people", grouped = true) { item { ToBuild(R.drawable.ic_block) } }
@Composable fun AssistantsPage() = Page("Assistants", grouped = true) { item { ToBuild(R.drawable.ic_bot) } }
@Composable fun AllowAssistantPage(p: Place.AllowAssistant) = Page("Allow an assistant") { item { ToBuild(R.drawable.ic_bot) } }
@Composable fun HelpPage() = Page("Help, privacy and terms", grouped = true) { item { ToBuild(R.drawable.ic_help) } }
