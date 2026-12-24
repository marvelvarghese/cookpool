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

// The inbox, with its answers in place, and the push settings.

@Composable fun NotificationsPage() = Page("Notifications") { item { ToBuild(R.drawable.ic_bell) } }
@Composable fun PushSettingsPage() = Page("Push notifications", grouped = true) { item { ToBuild(R.drawable.ic_bell2) } }
