// The app's feature switches. Dependency-free, so it is unit-testable.
//
// The old frame and its `newFrame()` switch went with cookpool-shared-kitchen KS-11:
// every environment shows the Shared Kitchen's four tabs.

/**
 * The cooking AI's one switch (SX-2, design §0): the AI
 * is paused and its routes answer 404, so while this is false no AI entry
 * point renders — Say it (AI uses and voice), Recipe from a photo, You → AI
 * — and the AI status is never read. The code stays, so turning the AI back
 * on is this one line. Scan a receipt is not behind it: SplitEco's AI reads
 * the photo (SX-7).
 */
export const COOKING_AI_ON: boolean = false;
