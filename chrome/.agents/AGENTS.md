# Simplified X Chrome extension

## Layout

- Keep the current X app frame left-aligned. The desktop navigation uses X's 72 px icon rail, the main column starts beside it, and the right recommendation sidebar is hidden. Preserve room to the right for translations and use an inline translation panel when space is limited.
- Keep the extension compatible with both the current X markup and the older Twitter markup. Prefer stable structural markers and the existing fallbacks.

## Translation controls

- Place each post or article's translate button immediately before its native Grok action. Match the current X action's dimensions, spacing, and vertical alignment. If the article toolbar renders late, move the existing button into place.
- Use X's `--x-btn-ghost-hover` and `--x-fg-primary` for hover colors where the native Grok action is present. Leave X's native “Show more” styles in place. Expand truncated posts before translating and exclude the control's label from the translation input.
- Place the round “翻译整页” button above Grok in X's bottom-right dock. Use X's modal surface and ghost hover color. Keep the translate and restore actions keyboard-accessible.
- Translate long articles in batches. Keep the configured DeepL provider and Google fallback behavior, and report rate limits in the page without marking a failed translation as complete.

## Chrome release and verification

- Keep the display name `Simplified X` in the manifest and options page. Use `YYYY.M.D` for Chrome manifest versions without leading zeroes, such as `2026.12.11`.
- Check JavaScript with `node --check` and run `git diff --check`. Reload the unpacked extension in Chrome before validating changes to its manifest or stylesheet, then refresh X and check the home timeline, an article, and a truncated post.
