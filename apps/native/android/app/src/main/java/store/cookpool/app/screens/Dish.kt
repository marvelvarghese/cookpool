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

// What's in the dish, a cooked dish, and splitting it.

@Composable fun MakingPage(p: Place.Making) = Page("What’s in the dish", close = true) { item { ToBuild(R.drawable.ic_pot) } }
@Composable fun DishPage(p: Place.Dish) = Page("Dish") { item { ToBuild(R.drawable.ic_skillet) } }
@Composable fun SplitSheet(f: SheetFor.SplitDish, gone: () -> Unit) = Sheet(gone, "Finalize split") { ToBuild(R.drawable.ic_split) }
@Composable fun CookedDishesSheet(gone: () -> Unit) = Sheet(gone, "Cooked dishes") { ToBuild(R.drawable.ic_skillet) }
