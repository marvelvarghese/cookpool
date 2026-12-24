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

// The shopping list, and what you bought from it.

@Composable fun ShoppingPage() = Page("Shopping list") { item { ToBuild(R.drawable.ic_bag) } }
@Composable fun BoughtPage(p: Place.Bought) = Page("What did you buy?", close = true) { item { ToBuild(R.drawable.ic_receipt) } }
