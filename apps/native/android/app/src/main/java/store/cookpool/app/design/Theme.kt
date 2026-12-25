package store.cookpool.app.design

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import store.cookpool.app.R

// SplitEco's kit with CookPool's brown, which belongs to the logo alone. Green and red are for money; red also for delete and food about to go off.

data class Palette(
    val dark: Boolean, val page: Color,
    /** Raised: lists, cards, bars. */ val card: Color,
    /** Fields, and anything pressed. */ val raised: Color,
    val line: Color, val strong: Color, val ink: Color, val muted: Color, val action: Color, val onAction: Color, val owed: Color, val owe: Color,
    /** Sheets, and the Account pages with the cards on them. */
    val sheet: Color, val grouped: Color, val cell: Color,
) { fun money(minor: Long) = if (minor == 0L) muted else if (minor > 0) owed else owe }

private fun c(v: Long) = Color(0xFF000000 or v)
private val Light = Palette(false, c(0xFFFFFF), c(0xF4F5F7), c(0xE9EBEF), c(0xE4E6EA), c(0xC5C9D0), c(0x14161A), c(0x5B6270), c(0x14161A), c(0xFFFFFF), c(0x1E7A34), c(0xB3261E), c(0xF4F5F7), c(0xF2F3F5), c(0xFFFFFF))
private val Gray = Palette(true, c(0x1A1B1D), c(0x232427), c(0x2E2F33), c(0x343539), c(0x525359), c(0xEDEDED), c(0xA0A0A0), c(0xEDEDED), c(0x14161A), c(0x86C49A), c(0xE8908A), c(0x232427), c(0x1A1B1D), c(0x232427))
private val Black = Gray.copy(page = c(0x000000), card = c(0x141416), raised = c(0x232326), line = c(0x2A2A2D), strong = c(0x4C4C51), action = c(0xFFFFFF), onAction = c(0x000000), sheet = c(0x1B1B1E), grouped = c(0x000000), cell = c(0x141416))
/** What food icons are drawn in, on their colour. */
val OnColor = c(0x14161A)
/** The logo's brown, and nothing else's. */
val Brand = c(0x8C6239)

private val LocalPalette = staticCompositionLocalOf { Light }
val P: Palette @Composable @ReadOnlyComposable get() = LocalPalette.current

@Composable fun CookPoolTheme(appearance: String, content: @Composable () -> Unit) {
    val dark = when (appearance) { "light" -> false; "gray", "black" -> true; else -> isSystemInDarkTheme() }
    val p = if (!dark) Light else if (appearance == "black") Black else Gray
    val base = if (dark) darkColorScheme() else lightColorScheme()
    val scheme = base.copy(
        primary = p.action, onPrimary = p.onAction, primaryContainer = p.raised, onPrimaryContainer = p.ink, secondary = p.ink, onSecondary = p.page,
        secondaryContainer = p.raised, onSecondaryContainer = p.ink, tertiary = p.ink, background = p.page, onBackground = p.ink, surface = p.page, onSurface = p.ink,
        surfaceVariant = p.card, onSurfaceVariant = p.muted, surfaceContainerLowest = p.page, surfaceContainerLow = p.sheet, surfaceContainer = p.card,
        surfaceContainerHigh = p.card, surfaceContainerHighest = p.raised, outline = p.muted, outlineVariant = p.line, error = p.owe, onError = p.page,
        inverseSurface = p.ink, inverseOnSurface = p.page, surfaceTint = Color.Transparent,
    )
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(scheme, Shapes(small = RoundedCornerShape(12.dp), medium = RoundedCornerShape(18.dp), large = RoundedCornerShape(28.dp)), Type, content)
    }
}

/** Amounts line up digit under digit. */
val Digits = TextStyle(fontFeatureSettings = "tnum")
private val Type = Typography().run { copy(
    displayMedium = displayMedium.copy(fontSize = 45.sp, lineHeight = 50.sp, fontWeight = FontWeight.Medium, letterSpacing = (-0.9).sp),
    // The opening line of a page.
    headlineLarge = headlineLarge.copy(fontSize = 30.sp, lineHeight = 35.sp, fontWeight = FontWeight.Normal, letterSpacing = (-0.3).sp),
    headlineMedium = headlineMedium.copy(fontSize = 28.sp, fontWeight = FontWeight.Normal),
    headlineSmall = headlineSmall.copy(fontSize = 24.sp, fontWeight = FontWeight.SemiBold),
    titleLarge = titleLarge.copy(fontSize = 22.sp, fontWeight = FontWeight.Normal),
    titleMedium = titleMedium.copy(fontSize = 16.sp, fontWeight = FontWeight.Medium, letterSpacing = 0.sp),
    bodyLarge = bodyLarge.copy(fontSize = 16.sp, lineHeight = 21.sp, letterSpacing = 0.sp),
    bodyMedium = bodyMedium.copy(fontSize = 14.sp, letterSpacing = 0.sp),
    bodySmall = bodySmall.copy(fontSize = 13.sp, letterSpacing = 0.sp),
    labelLarge = labelLarge.copy(fontSize = 14.sp, fontWeight = FontWeight.Medium, letterSpacing = 0.sp),
) }

/** The six food groups, by the names the server uses, in SplitEco's category colours. */
enum class FoodGroup(val label: String, val icon: Int, private val light: Long, private val dark: Long) {
    Produce("Produce", R.drawable.ic_leaf, 0x00B894, 0x00A888), Dairy("Dairy & Eggs", R.drawable.ic_milk, 0x257DE0, 0x338CED), Grains("Grains", R.drawable.ic_rice, 0xF2A600, 0xD28E05),
    Proteins("Proteins", R.drawable.ic_meat, 0xF47230, 0xE76624), Pantry("Pantry", R.drawable.ic_jar, 0x8A8F94, 0x8A8F94), Cooked("Cooked", R.drawable.ic_skillet, 0xEE7FAC, 0xE24D8B);
    val color: Color @Composable @ReadOnlyComposable get() = c(if (P.dark) dark else light)
    companion object {
        fun of(category: String?) = entries.firstOrNull { it.label.equals(category, true) } ?: Pantry
        /** A picture from the food's own name first, as the website does, then its group's. */
        fun icon(name: String, group: FoodGroup): Int { val n = name.lowercase(); return words.firstOrNull { (w, _) -> w.any(n::contains) }?.second ?: group.icon }
        private val words = listOf(
            listOf("coconut milk", "oil", "honey", "soy") to R.drawable.ic_drop, listOf("milk", "curd", "yogurt", "paneer", "cheese", "butter") to R.drawable.ic_milk, listOf("egg") to R.drawable.ic_egg,
            listOf("coffee", "espresso", "tea ") to R.drawable.ic_coffee, listOf("salmon", "fish", "prawn") to R.drawable.ic_fish, listOf("chicken", "meat", "mutton") to R.drawable.ic_meat,
            listOf("rice", "quinoa", "oat", "pasta", "dal") to R.drawable.ic_rice, listOf("bread", "biscuit") to R.drawable.ic_bread,
        )
    }
}

/** A person's tint, from their id alone, the same on every screen (SplitEco's lib/person-avatar.ts). */
object Tint {
    private val light = listOf(0xDCEBE6 to 0x2C5A4E, 0xF3E3DA to 0x7A4526, 0xE7E2F3 to 0x514180, 0xDDE8F1 to 0x2D5273, 0xEBEBD6 to 0x55561F, 0xF3E0E5 to 0x7D3349)
    private val dark = listOf(0x2F4540 to 0xA9D3C6, 0x4A3A33 to 0xE6BFA9, 0x3F3A50 to 0xC9BFE6, 0x33424F to 0xAECBE3, 0x454631 to 0xD3D3A4, 0x4B373E to 0xE5B8C4)
    private val tile = listOf(0xC47C46 to 0x8A4F2A, 0x5B8FD6 to 0x2F548C, 0xD6708A to 0x93405A, 0x4E9C88 to 0x2C5A4E, 0x8671C4 to 0x514180, 0x8A92A1 to 0x4B5261)
    fun index(id: String): Int {
        var h = 2166136261u
        for (ch in id) { h = h xor ch.code.toUInt(); h *= 16777619u }
        h = h xor (h shr 15)
        return (h % 6u).toInt()
    }
    @Composable fun colors(id: String): Pair<Color, Color> { val v = (if (P.dark) dark else light)[index(id)]; return c(v.first.toLong()) to c(v.second.toLong()) }
    /** A kitchen's tile; the personal one is always the gray. */
    fun kitchen(id: String?): List<Color> = (if (id == null) tile.last() else tile[index(id) % 5]).let { listOf(c(it.first.toLong()), c(it.second.toLong())) }
    fun initials(name: String): String {
        val firsts = name.replace(Regex("\\([^)]*\\)"), " ").split(Regex("\\s+")).mapNotNull { w -> w.firstOrNull(Char::isLetterOrDigit) }
        val f = firsts.firstOrNull() ?: return ""
        if (firsts.none(Char::isLetter)) return ""
        fun cased(ch: Char) = ch.uppercaseChar() != ch.lowercaseChar()
        return (if (firsts.size > 1 && cased(f) && cased(firsts.last())) "$f${firsts.last()}" else "$f").uppercase()
    }
}
