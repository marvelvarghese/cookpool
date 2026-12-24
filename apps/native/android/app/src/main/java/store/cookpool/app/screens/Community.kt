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

// Explore, the feed, posts, profiles and reports.

@Composable fun ExplorePage() = Page("Explore") { item { ToBuild(R.drawable.ic_compass) } }
@Composable fun CommunityPage() = Page("Community") { item { ToBuild(R.drawable.ic_heart) } }
@Composable fun CommunityActivityPage() = Page("Community activity") { item { ToBuild(R.drawable.ic_bell) } }
@Composable fun FindPeoplePage() = Page("Find people") { item { ToBuild(R.drawable.ic_search) } }
@Composable fun PostPage(p: Place.Post) = Page("Post") { item { ToBuild(R.drawable.ic_message) } }
@Composable fun PersonPage(p: Place.Person) = Page("Profile") { item { ToBuild(R.drawable.ic_person) } }
@Composable fun ShareCookSheet(f: SheetFor.ShareCook, gone: () -> Unit) = Sheet(gone, "Share this cook") { ToBuild(R.drawable.ic_share) }
@Composable fun ReportSheet(f: SheetFor.Report, gone: () -> Unit) = Sheet(gone, "Report") { ToBuild(R.drawable.ic_flag) }
