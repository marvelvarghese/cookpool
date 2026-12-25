package store.cookpool.app.core

import java.math.BigDecimal
import java.math.RoundingMode
import java.text.NumberFormat
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs

// How amounts, quantities and days are written. The figures themselves come from the server.

private val signs = mapOf("INR" to "₹", "USD" to "$", "EUR" to "€", "GBP" to "£", "CAD" to "CA$", "AUD" to "A$", "SGD" to "S$")
private fun number(v: BigDecimal, min: Int, max: Int, currency: String = "INR"): String {
    // Rupees group as lakhs wherever the phone is from.
    val f = NumberFormat.getNumberInstance(if (currency == "INR") Locale.forLanguageTag("en-IN") else Locale.getDefault())
    f.minimumFractionDigits = min; f.maximumFractionDigits = max; f.roundingMode = RoundingMode.HALF_UP
    return f.format(v)
}
/** Paise as money: "₹47.50", "₹1,234". The sign is dropped; words and colour say which way it goes. */
fun Long.money(currency: String = "INR") = (signs[currency] ?: "$currency ") + number(BigDecimal(abs(this)).movePointLeft(2), if (abs(this) % 100 == 0L) 0 else 2, 2, currency)
/** Whole units, for figures read at a glance. */
fun Long.moneyWhole(currency: String = "INR") = (signs[currency] ?: "$currency ") + number(BigDecimal(abs(this)).movePointLeft(2), 0, 0, currency)

object Qty {
    /** Thousandths of [unit] in words: "100 g", "1.5 kg", "6 pcs", "½" is for portions only where a screen asks. */
    fun text(milli: Long, unit: String): String = when {
        unit == "g" && milli >= 1_000_000 -> "${plain(milli / 1000)} kg"
        unit == "ml" && milli >= 1_000_000 -> "${plain(milli / 1000)} L"
        unit == "pcs" -> "${plain(milli)} ${if (milli == 1000L) "pc" else "pcs"}"
        unit == "portions" || unit == "portion" -> "${plain(milli)} ${if (milli == 1000L) "portion" else "portions"}"
        else -> "${plain(milli)} $unit"
    }
    /** "1.25", at most two decimals. */
    fun plain(milli: Long): String = number(BigDecimal(milli).movePointLeft(3), 0, 2)
}

object Day {
    fun date(iso: String): LocalDate = runCatching { if (iso.length > 10) Instant.parse(iso).atZone(ZoneId.systemDefault()).toLocalDate() else LocalDate.parse(iso) }
        .getOrElse { runCatching { LocalDate.parse(iso.take(10)) }.getOrDefault(LocalDate.now()) }
    fun time(iso: String): String = runCatching { Instant.parse(iso).atZone(ZoneId.systemDefault()).format(DateTimeFormatter.ofLocalizedTime(java.time.format.FormatStyle.SHORT)) }.getOrDefault("")
    fun label(d: LocalDate): String { val today = LocalDate.now(); return when (d) { today -> "Today"; today.minusDays(1) -> "Yesterday"; else -> d.format(DateTimeFormatter.ofPattern(if (d.year == today.year) "d MMM" else "d MMM yyyy")) } }
    /** Days to the use-by date in words, or null when it keeps for a week or more. */
    fun due(days: Int?): String? = when { days == null -> null; days < 0 -> "Expired"; days == 0 -> "Today"; days == 1 -> "Tomorrow"; days < 8 -> "In $days days"; else -> null }
}
