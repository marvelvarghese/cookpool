# cookpool-desktop — risks and open questions

1. **Nothing to compare against.** There are no desktop boards, so "right" means it follows the rules in design.md. *Mitigation:* each PR checks 1024, 1280 and 1440px, and the owner reviews on stage. A screen the owner rejects gets a board before it is rebuilt.
2. **Phones regress.** *Mitigation:* every desktop rule sits behind a `min-width: 1024px` query or `useMinWidth(1024)`, and a test per screen pins the 375px markup.
3. **Two panes and addresses.** Opening the pane changes `?open=` (replace, not push), and Back closes the pane through `useLayerBack`. *Default:* a refresh with `?open=` lands on the list with that item open.
4. **Touch laptops and tablets in landscape** (1024px and up, with touch) get the desktop layout but keep tap targets of 44px or more, and no hover-only control.
