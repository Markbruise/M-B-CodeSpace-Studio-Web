# M-B CodeSpace Studio (Web)

A React, TypeScript, Vite, and Tailwind CSS rewrite of the **M-B CodeSpace Studio** Android app (`Markbruise/M-B-CodeSpace-Studio`). It preserves the original desktop-style coding workstation workflows, navigation, and light/dark color system while running directly in the browser.

## Features

- **Workspace & Code Editor**: Multi-tab editor with syntax highlighting (`Plus Jakarta Sans` UI and `JetBrains Mono` code typography), line numbers, file explorer, folder management, recovery copies, and resizable panels.
- **Projects & Templates**: Create new projects from templates, import and export ZIP archives (`jszip`), and switch between saved projects.
- **Live Web Preview**: Sandboxed `<iframe srcDoc>` preview that bundles relative CSS/JS files inline and forwards `console.*` and runtime errors into the Terminal panel.
- **AI Studio & Assistant Panel**: Supports OpenAI, FreeModel, Google Gemini, Anthropic Claude, and custom OpenAI-compatible endpoints (plus a GitHub Copilot placeholder awaiting sign-in) with an explicit consent dialog before sending code or prompts.
- **Source Control & GitHub Integration**: Local branch, commit, history, and diff tracking, plus direct `api.github.com` integration authenticated via a personal access token.
- **Extension Management**: Inspect `.mbextension` archives in the browser using `jszip` and SHA-256 verification via Web Crypto.
- **Update Center & Theme Settings**: Catalog browser, release/update view, and light/dark/system theme preferences matching the original Android `StudioTheme.kt` tokens.

## Browser Adaptations & Limitations

- **Persistence**: Projects, files, directories, open tabs, recovery copies, Git history, settings, and tokens are stored in browser `localStorage` rather than the Android filesystem or Android Keystore.
- **GitHub Auth**: Uses a user-supplied GitHub personal access token in browser storage instead of Android OAuth Device Flow.
- **No Native Execution Runtime**: Local shell commands, Node.js toolchains, and Android APK builds cannot execute natively in the browser; JavaScript/HTML/CSS web projects run inside the sandboxed preview iframe.
- **Browser CORS**: Direct browser requests to third-party AI APIs depend on the provider's CORS policy and user-provided API keys.

## Development

```bash
npm install
npm run dev      # Starts Vite dev server on http://0.0.0.0:3000
npm run lint     # Type-checks with tsc --noEmit
npm run build    # Produces the production bundle in dist/
npm run preview  # Previews the production build on port 3000
```
