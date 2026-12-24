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

// Writing and editing a recipe, its amounts and steps.

@Composable fun RecipeEditor(p: Place.EditRecipe) = Page("Recipe", close = true) { item { ToBuild(R.drawable.ic_edit) } }
