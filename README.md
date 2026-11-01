# Ink

Highlight text in VS Code in any colour, jump between highlights, and keep
them across reloads. For marking up code you're reading, reviewing or
refactoring.

![Ink in VS Code: four highlight colours named Config, State, Styles and Cache, the Highlights view grouping them, and the colour picker](docs/screenshot.png)

## Use it

| Action | Mac | Windows / Linux |
| --- | --- | --- |
| Highlight / un-highlight the selection | `Cmd+Shift+1` | `Ctrl+Shift+1` |
| Open the colour picker | `Cmd+Shift+2` | `Ctrl+Shift+2` |
| Next / previous highlight (moves on to other files) | `Cmd+Alt+N` / `Cmd+Alt+P` | `Ctrl+Alt+N` / `Ctrl+Alt+P` |
| Undo / redo a highlight | `Cmd+Alt+Z` / `Cmd+Alt+Shift+Z` | `Ctrl+Alt+Z` / `Ctrl+Alt+Shift+Z` |
| Rename a colour (in the Highlights view) | `F2` | `F2` |

Both highlight commands are also in the editor's right-click menu. Highlighting
a selection that touches an existing highlight removes it.

Two views sit in the Explorer sidebar:

- **Highlight Color:** a colour wheel, your swatches, and an optional name for
  the current colour. Pick the colour, then type its name.
- **Highlights:** every highlight in the workspace, grouped by colour (by name
  when you've given one). Click one to jump to it; clear the file or
  everything from the view's title bar.

Highlights follow your edits, show in the scrollbar, and survive a reload
(per workspace). The status bar shows how many the current file has.

## Settings

Search "Ink" in Settings (`Cmd+,`):

| Setting | Default | What it does |
| --- | --- | --- |
| `ink.style` | `background` | `background`, `underline` or `border` |
| `ink.opacity` | `0.35` | Background opacity, so highlighted text stays readable |
| `ink.gutterIcon` | `false` | Also show a coloured dot in the gutter |
| `ink.colors` | 5 colours | The swatches in the Highlight Color view |
| `ink.persist` | `workspace` | `workspace` keeps highlights across reloads; `off` forgets them |

Shortcuts can be changed in Keyboard Shortcuts: search "Ink".

## Install

Download `ink-<version>.vsix` from
[Releases](https://github.com/AwasthiNikhil/ink/releases), then either run

```sh
code --install-extension ink-0.2.0.vsix
```

or use **Extensions → … → Install from VSIX…** in VS Code.

## Develop

Open the folder in VS Code and press `F5` to start an Extension Development
Host with Ink loaded. `node test.js` checks the logic that moves highlights
when text is edited. `npx @vscode/vsce package` builds the `.vsix`.
