import { readFileSync } from "node:fs";
import { cwd } from "node:process";
import { deskTargetOf, deskTargetPath } from "@/components/kitchen/desk-pane";

// cookpool-desktop DK-10: Community (feed | post) and Notifications (list | target); profile and people search capped at 720px. 375px unchanged.
const src = `${cwd()}/../../apps/web-console-next/src`;
const read = (p: string) => readFileSync(`${src}/${p}`, "utf8");
const community = read("components/kitchen/community-ui.tsx");
const notify = read("components/kitchen/notify-ui.tsx");
const profile = read("components/kitchen/community-profile-ui.tsx");
const pane = read("components/kitchen/desk-pane-ui.tsx");

describe("Community and Notifications on the desk (DK-10)", () => {
  it("reads a row's link as what the pane opens", () => {
    expect(deskTargetOf("/p/pst_1", ["post"])).toEqual({ kind: "post", id: "pst_1" });
    expect(deskTargetOf("/u/anu", ["post"])).toBeNull();
    expect(deskTargetOf("/u/anu", ["person"])).toEqual({ kind: "person", id: "anu" });
    expect(deskTargetOf("/dishes/dsh_9", ["dish"])).toEqual({ kind: "dish", id: "dsh_9" });
    expect(deskTargetOf("/dishes/dsh_9?split=1", ["dish"])).toBeNull();
    expect(deskTargetOf("/money?settle=1", ["dish", "person", "post"])).toBeNull();
    expect(deskTargetPath({ kind: "post", id: "pst_1" })).toBe("/p/pst_1");
  });
  it("Community is the feed beside the open post; Notifications the list beside its target", () => {
    expect(community).toContain('<CanvasSplit open={splitOpenValue(open)} label="Post"');
    expect(community).toContain('const FEED_PANE: readonly DeskKind[] = ["post"]');
    expect(notify).toContain('<CanvasSplit open={splitOpenValue(open)} label="Notification"');
    expect(notify).toContain('["dish", "person", "post"]');
    for (const s of [community, notify]) expect(s).toContain("<DeskTarget open={open}");
  });
  it("takes no click and reads no address below 1024px", () => {
    expect(pane).toContain("if (!desk) return undefined;");
    expect(pane).toContain("return [desk ? open : null, setOpen];");
  });
  it("keeps the phone classes and caps profile and people search at 720px", () => {
    expect(community).toContain('className="flex w-full max-w-xl flex-col gap-3.5 min-[1024px]:');
    expect(notify).toContain('className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-2.5 min-[1024px]:');
    expect(community).toContain('data-people-search="canvas" className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-4 min-[1024px]:max-w-[720px]');
    expect(profile).toContain('data-profile="canvas" className="cv-rise mx-auto flex w-full max-w-[480px] flex-col gap-4 min-[1024px]:max-w-[720px]');
  });
});
