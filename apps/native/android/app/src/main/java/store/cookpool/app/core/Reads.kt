package store.cookpool.app.core

/** Counted things are taken whole; the rest is weighed. */
val KitchenItem.pieces get() = dimension != "mass" && dimension != "volume"
/** What [milli] of it is worth, to show while you choose. The server's own figure is what is logged. */
fun KitchenItem.worth(milli: Long): Long = if (qtyLeftMilli <= 0) 0 else Math.round(worthMinor.toDouble() * milli / qtyLeftMilli)
