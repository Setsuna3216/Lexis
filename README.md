# Lexis

**Read in English, save a word in context, and review it later.** Lexis is a local English–Chinese vocabulary reader with a C# Windows desktop shell and a standalone browser build.

When I read technical books, copying definitions and examples into flashcards interrupts the reading. Lexis captures the original sentence and page when I click a word. Selecting a phrase works too. When I finish reading, I can export just the new words to Oblivionis.

![Lexis reader showing a vocabulary lookup and saved words](docs/reader.png)

## Try it locally

Install Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm test
npm run build
```

Open `dist/Lexis.html` in a desktop browser. The built-in reading sample is ready immediately. Click **mitigate**, then select **rule out**. Both appear in the vocabulary panel. The interface is in Chinese.

### Windows desktop

Install the .NET 10 SDK and the WebView2 Runtime on Windows. Run `npm run desktop` or build the reader first and open `desktop/Lexis.csproj` in Visual Studio.

To create the framework-dependent Windows x64 distribution, run `npm run publish:win`. Keep the entire `dist/windows` directory together, including `Reader/Lexis.html`. The target computer needs the .NET 10 Desktop Runtime and WebView2 Runtime.

## How it works

| Component | Responsibility |
| --- | --- |
| [Desktop shell](desktop/Program.cs) | WPF hosts WebView2, maps a stable local origin and handles native file dialogs. |
| [File storage](desktop/VocabularyStore.cs) | Writes UTF-8 exports and a local vocabulary snapshot. |
| [Reader](reader/reader.js) | Renders documents, handles selections and associates examples with source locations. |
| [Word forms](reader/forms.js) | Groups inflected forms using offline tables and nearby words. Users can correct ambiguous matches. |
| [Dictionaries](reader/manager.js) | Stores imported dictionaries in IndexedDB and applies lookup priority. |
| [Transfer](reader/transfer.js) | Generates CSV, restores JSON and legacy CSV, and waits for a successful save before recording an export. |

The browser and desktop clients use the same reader bundle. PDF.js draws the original page on a canvas with a selectable text layer. EPUB, MOBI and TXT use reflowed text. Scanned PDFs need a text layer for word selection. Use trusted, DRM-free documents.

## Flashcards and backups

- **导出新词** exports entries without an `ExportedAt` timestamp. Cancelling a save keeps those entries eligible. **导出全部** includes previously exported entries.
- Each card has four columns, `Front,Back,Tag,Note`. The note includes forms, examples and locations. Import the CSV into Oblivionis separately. Lexis tracks local exports only.
- **备份生词** creates a JSON backup. **恢复备份** merges it into the current list. Keep copies of original books and dictionary files separately.
- Browser storage can change when the HTML file moves. Back up before changing paths. Windows builds use a fixed WebView2 profile under `%LOCALAPPDATA%/Lexis` and the local virtual host `https://lexis.local`.

## Development

Edit `reader/view.html` and the JavaScript modules, then rebuild. The generated HTML and compiled Windows binaries are excluded from Git. GitHub Actions runs the tests and packages both builds on pushes and pull requests. See [the workflow](.github/workflows/build.yml) and [regression tests](tests/reader.test.mjs).

The word tables in `reader/data` include an [ECDICT](https://github.com/skywind3000/ECDICT) subset and local corrections. The file `words.z` contains zlib-compressed UTF-8 JSON. See [third-party notices](NOTICE.txt) for attribution and dependency licenses.

## Reading controls in v1.9

Press **←** or **→** to turn pages. Text fields and dialogs keep their own keyboard controls. PDFs fit both dimensions by default. Use **+** or **−** to zoom and click the percentage to return to whole-page view. Reflowable documents split long sections into screen-sized pages. The second counter shows the position within the section.

## Custom shortcuts in v1.10

Open the keyboard icon in the header. Select **方向键 ＋ 鼠标侧键** and save to use the browser back and forward buttons alongside the arrow keys. To record a different binding, select a slot and press a single key or the middle or side mouse button. Esc cancels capture. The two primary slots are required and each input can only be assigned once.

Bindings are stored locally for the current browser origin or WebView2 profile. If mouse software or the browser intercepts back/forward before Lexis receives it, map the side buttons to PageUp and PageDown in your mouse software and bind those two keys in Lexis.

## Reading and review in v1.11

- Reopen the same file in the same browser profile to resume. Local storage keys use the file name, size and modification time. The bookmark contains the page and column, so resizing can shift the exact line.
- PDF text selection checks adjacent pages for a sentence continuation. The heuristic skips isolated running headers and page numbers. Scans without text and complex columns may still need manual edits.
- The built-in dictionary includes a small technical glossary and phrase rules in reader/senses.js. Manual definitions and higher-priority dictionary hits take precedence. Click a word again to refresh its automatic definition. Already exported cards stay marked as exported.
- At build time reader/pronunciation.js approximates American IPA from CMUdict. Pronunciation variants and stress placement can differ from the operating system's speech voice. Audio uses system speech synthesis, preferring local US English.
- The four-column CSV keeps pronunciation, usage, forms, examples and sources in Note. Back up your vocabulary as JSON before switching between browser files or desktop profiles.

### PDF word alignment in v1.11.1

The build step in pdf-worker.mjs routes ordinary horizontal word gaps through PDF.js's separate-space path. Each word then starts at its PDF position, so fallback font widths no longer accumulate across a line. The visible page still uses the original canvas rendering. When upgrading PDF.js, review addFakeSpaces and test both edges of adjacent words at multiple zoom levels. Check drag selection and sentence context too. Some PDFs have missing or inaccurate text coordinates.
