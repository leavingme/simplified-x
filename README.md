# Simplified X

Simplified X is a Chrome extension that gives X a compact, left-aligned layout and adds Chinese translation for posts and articles.

## Features

- Collapses the desktop navigation into an icon rail, aligns the timeline to the left, and hides the right-side recommendation panel.
- Adds a **Translate** button immediately before Grok on posts and articles. The translation appears beside the original when there is room and below it in narrower windows. Click again to hide it.
- Adds **翻译整页** (Translate page) above Grok in the bottom-right dock. It translates the posts and articles currently loaded on the page. Use **还原整页** (Restore page) to hide their translations.

## Install from source

1. Clone the repository or download its source archive.

   ```sh
   git clone https://github.com/leavingme/simplified-x.git
   ```

2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the repository's [`chrome` directory](chrome/).
4. Open or refresh X. After pulling updates, click **Reload** on the extension card and refresh X again.

## Translation settings

Open **Simplified X 设置** from the extension's options to enter a DeepL API Free or Pro key. The key is stored in Chrome's local extension storage and sent to DeepL for authentication.

The extension uses Google Translate when no DeepL key is configured or when DeepL reports that its quota is exhausted. Translating sends the selected text to the active provider. If the provider rate-limits requests, Simplified X shows a message on the page.

## Development

The current fork's changes are in [`chrome/`](chrome/). See the [extension manifest](chrome/manifest.json) for the date-based version and the [development notes](chrome/.agents/AGENTS.md) for layout and verification details.

## Credits

Based on [Simplified Twitter by Bruno Lemos](https://github.com/brunolemos/simplified-twitter). The upstream project also lists its browser-store editions.

[MIT License](LICENSE)
