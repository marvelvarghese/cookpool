// Turns the design's icons.js into vector drawables: node tools/icons.mjs <path to icons.js>
// Material Symbols Rounded, weight 300 (Apache 2.0). "a" is the outline, "f" the filled one for a chosen tab or a pressed heart.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const window = {};
new Function("window", readFileSync(process.argv[2], "utf8"))(window);
const out = fileURLToPath(new URL("../app/src/main/res/drawable/", import.meta.url));
const vector = (d) => `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="960" android:viewportHeight="960">
    <group android:translateY="960"><path android:fillColor="#fff" android:pathData="${d}" /></group>
</vector>
`;
const mirrored = new Set(["left", "right"]);
let n = 0;
for (const [set, end] of [["a", ""], ["f", "_fill"]]) for (const [name, d] of Object.entries(window.ICONS[set])) {
  writeFileSync(`${out}ic_${name}${end}.xml`, mirrored.has(name) ? vector(d).replace(' android:viewportWidth', ' android:autoMirrored="true" android:viewportWidth') : vector(d)); n++;
}
console.log(`${n} icons`);
