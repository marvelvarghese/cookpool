package store.cookpool.app

import org.junit.Assert.*
import org.junit.Test
import store.cookpool.app.core.*

class StepsTest {
    @Test fun nothingBeforeTheSlop() { assertEquals(0L, Measure.amount(18f, 380f, 500_000, 500_000, false)); assertEquals(0L, Measure.amount(-40f, 380f, 500_000, 500_000, false)) }
    @Test fun theFirstStepAfterIt() = assertEquals(10_000L, Measure.amount(19f, 380f, 500_000, 500_000, false))
    @Test fun allOfItAtSeventyPercent() { assertEquals(437_000L, Measure.amount(18f + 380 * 0.7f, 380f, 437_000, 500_000, false)); assertEquals(437_000L, Measure.amount(900f, 380f, 437_000, 500_000, false)) }
    @Test fun halfwayIsHalf() = assertEquals(250_000L, Measure.amount(18f + 380 * 0.35f, 380f, 500_000, 500_000, false))
    @Test fun steps() { assertEquals(1_000L, Measure.step(12_000, true)); assertEquals(10_000L, Measure.step(500_000, false)); assertEquals(5_000L, Measure.step(200_000, false)); assertEquals(100L, Measure.step(10_000, false)) }
    @Test fun neverMoreThanIsLeft() { for (x in 0..400) assertTrue(Measure.amount(x.toFloat(), 380f, 3_000, 500_000, false) <= 3_000) }
    @Test fun itOnlyGrowsAsYouPull() { var last = 0L; for (x in 0..400) { val a = Measure.amount(x.toFloat(), 380f, 6_000, 12_000, true); assertTrue(a >= last); assertEquals(0L, a % 1000); last = a }; assertEquals(6_000L, last) }

    @Test fun holdRepeatsFasterAndFaster() { assertEquals(400L, Repeat.HOLD); assertEquals(220L, Repeat.gap(0)); assertTrue(Repeat.gap(3) < Repeat.gap(2)); assertEquals(50L, Repeat.gap(40)) }

    @Test fun drawerGoesToTheNearestStop() { val h = 900f
        assertEquals(Drawer.HALF, Drawer.nearest(351f, 0f, h)); assertEquals(Drawer.FULL, Drawer.nearest(150f, 0f, h)); assertEquals(Drawer.CAMERA, Drawer.nearest(560f, 0f, h)) }
    @Test fun aThrowCarriesIt() { val h = 900f; assertEquals(Drawer.FULL, Drawer.nearest(351f, -1200f, h)); assertEquals(Drawer.CAMERA, Drawer.nearest(351f, 1200f, h)); assertEquals(Drawer.HALF, Drawer.nearest(351f, 300f, h)) }
    @Test fun theCameraFollowsTheDrawer() { assertEquals(180f, Drawer.camera(45f)); assertEquals(381f, Drawer.camera(351f)); assertEquals(0f, Drawer.cameraAlpha(44f)); assertEquals(1f, Drawer.cameraAlpha(204f)); assertEquals(1f, Drawer.controlsAlpha(164f)) }

    @Test fun aDeleteResistsPastItsPoint() { assertEquals(0f, Swipe.place(30f)); assertEquals(-120f, Swipe.place(-120f)); assertEquals(-139f, Swipe.place(-150f), 0.01f); for (x in listOf(-20f, -130f, -240f)) assertEquals(x, Swipe.pull(Swipe.place(x)), 0.01f) }
    @Test fun words() { assertEquals("100 g", Qty.text(100_000, "g")); assertEquals("1.5 kg", Qty.text(1_500_000, "g")); assertEquals("1 pc", Qty.text(1_000, "pcs")); assertEquals("₹47.50", 4750L.money()); assertEquals("₹1,234", 123_400L.money()) }
}
