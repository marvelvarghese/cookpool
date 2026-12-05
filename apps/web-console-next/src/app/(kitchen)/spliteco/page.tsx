import { KsBadge, KsScreen, KsScreenHeader } from "@/components/ks";

/**
 * SplitEco (cookpool-shared-kitchen KS-2): the prototype's Spliteco tab. KS-2 puts the screen and
 * its header in the bar; KS-9 fills it (balances and activity, through kitchen-worker's SplitEco client).
 */
export default function SplitEcoPage() {
  return (
    <KsScreen>
      <div className="flex items-center justify-between px-5 pb-3 pt-4">
        <KsScreenHeader title="Spliteco" badge={<KsBadge>Auto-Synced</KsBadge>} subtitle="Usage-based splits from shared pantries" />
      </div>
    </KsScreen>
  );
}
