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

// The SplitEco tab: what you owe and are owed, and paying by UPI.

@Composable fun MoneyTab() = Page("SplitEco", root = true) { item { ToBuild(R.drawable.ic_split) } }
