import { KsScreen, KsScreenHeader } from "@/components/ks";

/**
 * Shop (cookpool-shared-kitchen KS-2): the prototype's Shopping List tab. KS-2 puts the screen and
 * its header in the bar; KS-8 fills it (low items, last paid prices, ticking and buying).
 */
export default function ShopPage() {
  return (
    <KsScreen>
      <div className="space-y-4 px-5 pb-6 pt-4">
        <KsScreenHeader title="Shopping List" subtitle="Low items & last paid prices" />
      </div>
    </KsScreen>
  );
}
