# Changelog

## 1.11.3

- A small code cleanup that clears the last warning in the directory review. Nothing changes in how the plugin works.

## 1.11.2

- **The window after an update now has a coffee button.** It asks for a GitHub star or a coffee, and appears once per new version instead of only once. It still never appears on a fresh install or at start-up, and its buttons open a page only when you press them.

## 1.11.1

- The support link now opens a page that works. Nothing else changed.

## 1.11.0

- **Large graphs move smoothly.** With a few hundred notes or more the graph stuttered whenever it moved, mostly because of how its lines were painted. On the test computer 500 notes went from about 12 to 60 frames a second, and 2,000 notes from about 3 to 24. A graph behind another tab no longer uses the processor at all.
- **A dropped note stays where you dropped it.** It used to spring back towards its old tags until the edit had gone through the vault. Now it waits beside its new tag, and the new link draws itself in. A merged tag goes into the one it was dropped on, and a removed link draws back.
- **Undo goes back up to 30 edits,** not only the last one, and <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Z</kbd> works on the graph. The link in a notice undoes the edit that notice was about, even if you have made others since.
- **The view keeps its momentum and its place.** Let go while panning and it glides to a stop, without ever losing the graph. A graph that shows everything goes on doing so when the pane, the legend or a panel changes size, in the sidebar too. When the details panel closes, the view returns to where it was. While you drag, resting the pointer near an edge scrolls the view.
- **Calmer highlights.** Crossing the graph with the pointer no longer makes it flash: the rest dims once the pointer rests on a node. Pressing a node shows at once.
- **Names that can be read.** Names keep off other nodes, pick another side when there is no room below, stay inside the pane and fade instead of popping in and out. The counts in the hubs are in the text color.
- **Colors that mean one thing.** Links written in a property are blue instead of the accent color that tags have too, and the purple among the folder colors comes later in the order. Some folders change color because of this.
- **A legend you can fold.** Each section folds, and the link kinds start folded. Point at a folder color to light its notes, click to keep them lit.
- **Keyboard and screen readers.** The rows of the legend and the details can be reached with <kbd>Tab</kbd>, moved through with <kbd>↑</kbd>/<kbd>↓</kbd> in the legend, and pressed with <kbd>Enter</kbd>. The <kbd>i</kbd> and <kbd>f</kbd> keys work while a Korean or Chinese input method is on.
- **Panels fade in and out** the way they came. With reduced motion on, the view and the layout now stay still too; some of it still moved before.
- Unlinked notes no longer drift far from the rest, so fitting the graph does not shrink it for the sake of a few strays.
- The graph stays sharp when its window moves to a screen with another scale.

## 1.10.1

- **Linked notes stay in the middle; unlinked notes wrap around them.** In a vault with many notes that link to nothing, those notes were held in a tight block in the middle, and its push drove every linked note out to the rim, so the links crossed the whole picture. Now the linked part sits in the middle and the unlinked notes form a ring around it, the way Obsidian's own graph does. Unlinked notes no longer push the linked ones, so the middle keeps its own shape.
- **The graph no longer slides after a carried node.** While you drag, the rest of the graph holds its place as a whole, so the tag you are aiming at does not drift off with it. The carried node's neighbours still lean towards it.

## 1.10.0

- **More natural motion while you drag.** Nodes near the pointer used to freeze in place the moment it came near and jump back into motion when it left. Now they slow down smoothly, the nearer the slower, so the note you are aiming at still does not drift away, but nothing stops dead.
- **A drop target draws the carried node in.** When the node under the pointer will take the drop, the carried node leans a little towards it, so you can feel where it will land.
- **Let go while moving and the node carries on.** Released in empty space, a node keeps some of the pointer's speed before the layout takes it back. Dropping on a target does not throw.
- **The same speed on every screen.** The layout now steps 60 times a second whatever the display's refresh rate, so a 120 Hz or 144 Hz screen no longer runs it two or more times as fast.
- **Big tags spread their notes more gently.** A tag's push now grows with the square root of its note count, with a lower ceiling, so the notes around a large tag no longer get flung outwards. Layouts settle a little differently from before.

## 1.9.0

- **A tag sidebar.** Run *Open the tag sidebar* (or use the button in the first-run notice) to keep a small graph next to your notes. It follows the note you are on: its tags, the notes that share them, and the notes it links with. Drop a note on one of the tags there to add that tag. It lives outside Bases, so it works with Bases turned off too.
- **To tidy this week.** Below the sidebar graph, up to five tags worth a look across the whole vault: two tags that look like one written two ways (merge with one button), a tag none of whose notes has been edited for half a year, and a tag on a single note untouched for a month (remove with one button). *Keep* hides a suggestion for good, and *Suggest the tags I kept again* brings them back. Every change can be undone from the notice.
- **One click to the whole vault.** A ribbon icon and the command *Open the tag graph of the whole vault* open a graph of every note. The first time, they make a base for it at the vault root; after that they open the same one again instead of making another.
- **A first-run notice with buttons.** A fresh install now offers *Open the graph* and *Open the sidebar* as buttons, instead of naming commands to look for.

## 1.8.1

- **A redesigned star request.** The window that asks for a GitHub star now has a glowing star, one clear button and a quieter "Maybe later", in your theme's own accent color. People who saw the first, plainer window see the new one once more after this update; anyone who presses the star button is never asked again. See "One-time message" in the README.

## 1.8.0

- **The same link drop again takes the link back out.** Holding Alt or Ctrl (Option or Cmd on a Mac) and dropping a note on a note it already links to in the link property removes that link; the badge says which it will do before you let go. Undo brings it back.
- **Smoother motion.** Wheel zoom glides to where the wheel points instead of jumping a notch at a time. The layout has less friction and cools more slowly, so nodes glide to rest the way Obsidian's own graph does; collisions are softer, so crowded nodes no longer jitter; the graph stays livelier while a node is carried and eases back when it is let go.
- **A one-time request to star the repository.** After an update, the first time you open a graph view yourself, a small window asks for a GitHub star. It shows once, only to people who updated, never at start-up. See "One-time message" in the README.

## 1.7.1

- **Force sliders respond as Obsidian's do.** Center and link force now follow
  the same curve as the graph view's sliders (steep near the top, gentle near
  the bottom), and repel force is cubed, where before all three moved the
  force in a straight line. Center force starts where Obsidian's does
  (0.52 rather than 0.5). The default layout is unchanged; a base whose forces
  were moved off their defaults will settle differently.

## 1.7.0

- **Notes by folder** in the details panel: next to *Name* and *Recent*, a
  *Folder* order lists a value's notes under one heading per folder, folders in
  name order with the vault root last, each with its count, the colour of its
  top-level folder and a fold arrow. Long lists (over 30 notes) start folded.
  The order you pick is remembered. Thanks to ddoter on the Obsidian forum for
  the idea.
- **A blank tab is explained.** With the Bases core plugin turned off, *Create a
  base with a tag graph* made the file and opened an empty tab with no word of
  why. It now says that Bases is off and where to turn it on, and so does
  Tag Graph itself when it starts with Bases off. Turning Bases on afterwards
  no longer needs a restart: the graph registers itself the next time a base
  is opened, where before every base read "unknown view type".
- **A first-start hint.** Tag Graph lives inside Bases and has no icon of its
  own, so a fresh install showed only its settings tab. On the first start a
  notice now names the two ways to open a graph. Shown once, and not to anyone
  updating.

## 1.6.0

- **Remove and delete from the keyboard** (#3): two new commands act on the
  node you clicked (the one the details panel shows). *Remove the selected tag
  or property from all notes* does what *Remove from all notes* does on a tag
  or value hub, including the sub-hub case, and can be undone from the notice.
  *Delete the selected note or folder* does what *Delete note* or *Delete
  folder* does and always asks first. Neither has a default hotkey; bind them
  in Settings → Hotkeys, for example to <kbd>Delete</kbd>. They do nothing while
  you are typing in the graph's search box. Thanks @dleeftink for the request.

## 1.5.3

- The settings tab no longer carries the hand-drawn version kept for Obsidian
  before 1.13.0 (`display()`, deprecated in 1.13.0). Since 1.5.2 requires 1.13.0,
  Obsidian draws the tab from the declared settings, as it already did. Nothing
  changes on screen.

## 1.5.2

- **Requires Obsidian 1.13.0.** Tag Graph's settings appear in Obsidian's settings
  search, which uses APIs added in 1.13.0, while the manifest still said 1.10.2.
  The directory's automated review flagged that. On older Obsidian versions
  1.5.1 stays installed and keeps working.
- Confirmation dialogs for deleting notes or folders use the new destructive
  button style.

## 1.5.1

- No changes to the plugin. A new release so the community directory runs its
  automated review again: 1.5.0 stayed "Not scanned" and dropped out of the
  plugin list.

## 1.5.0

- **Simplified Chinese (中文)**: the whole interface — graph, legend, details
  panel, menus, notices, settings and commands — is now in Chinese too, using
  Obsidian's own terms (笔记, 标签, 属性, 仓库, 反向链接).
- **Language setting**: *Follow Obsidian* (the default), English, 한국어 or
  中文. Obsidian set to Chinese (simplified or traditional) picks Chinese. A
  change applies to open graphs and to the settings at once; command names and
  the view's name in the Bases menu follow after Obsidian restarts.
- *Create a base with a tag graph* names the new base and its view in the
  interface language.

## 1.4.0

- **Folder trees** (#2): with the new view option *Link folders to their parent
  folder*, each folder hub is joined to the hub of the folder it sits in, so a
  folder hierarchy is drawn as a tree, one per top-level folder. A parent with
  no notes of its own is drawn too, so the tree has no gaps. *Show folder names,
  not paths* labels folder hubs `Acme` instead of `Work/Clients/Acme`.
- **Create and rename from the graph** (#4): right-click empty space for a new
  note, a folder hub for a new note in that folder, a note to rename it, a
  folder hub to rename the folder. Links are updated as your settings say, and
  a rename can be undone from its notice.
- **Remove and delete from the graph** (#3): right-click a tag or value for
  *Remove from all notes* (on a sub-hub, from the notes in its folder only),
  which can be undone. A note in a folder gets *Move to vault root*, which takes
  it off its folder hub. *Delete note* and *Delete folder* send them to the
  trash your *Deleted files* setting chooses, and always ask first.

## 1.3.2

- Code clean-up flagged by the directory review: "edited 3 days ago" is now
  worded by the plugin itself, and a few constructs the review reads as untyped
  were rewritten (no change in behaviour).

## 1.3.1

- **Linking a note to a note now needs Alt or Ctrl** (Option or Cmd on a Mac)
  held as you drop, so a note passed over on the way is never linked by
  accident. Without the key the badge says which key to hold; pressing it mid-drag
  switches at once. Drops on tags, values, folders and project notes are
  unchanged, and on touch no key is needed.
- Dropping a note on another note no longer chases it around: the note you
  carry stops pushing others away, whatever is near the pointer holds still
  while you drag (the rest of the graph keeps moving), and a drop target is
  caught from a little further away.

## 1.3.0

- **Details panel**: click a tag or value to see how many notes have it and what
  share of the base that is, which folders it is used in, the values it is most
  often used with, its notes (each with its other tags), and look-alike values
  such as `#recipes`/`#recipe` with a Merge button. Rename, New note and Hide
  are there too.
- **Overview**: the ⓘ button with nothing selected shows how well each property
  covers the base (with a button that lights the notes missing it), the most
  used values, look-alike pairs, rare hidden values and loose notes.
- **Note details** (right-click → Details): a note's values, links in and out,
  and the notes most like it, weighing rare shared tags above common ones.
- **Search lists results** as you type — values first — with arrow keys and
  Enter to fly to one.
- **Motion**: the graph blooms in, hubs first; a focus spreads outwards; hovered
  nodes and drop targets swell; a drop previews the links it will make (for a
  merge, every note of the carried tag) and ripples when it lands; nodes an edit
  adds pop in and removed ones shrink away. All of it stays off with *Animate
  the layout* off or the system's reduced-motion setting.
- Hub names sit on a plate so they read over the lines, and move above their hub
  when below would sit on another hub; a focused hub fills in.
- **Recency**: a value's details say when it was last edited (and in which note)
  and how many of its notes changed in the last 30 days; its notes can be sorted
  by name or by most recent. Note details and tooltips show when a note was edited.
- The details panel never covers what it describes: the view glides the focused
  node and its neighbours into the open space.
- Keys on the graph: `/` search, `i` details, `f` fit, `+`/`-` zoom; arrow keys
  walk the graph — left/right through the values by size, up/down through the
  focused node's neighbours — showing each one's details.
- The status line also counts links.
- On a phone the details panel is a sheet along the bottom, kept above
  Obsidian's navigation bar; long-press a note and choose **Details**.

## 1.2.0

- **Move folders by dragging**: with the new setting on (it is off by default),
  drop a folder hub on another folder hub to move the folder, with everything in
  it, into the other one. It asks first when *Confirm before moving files* is on,
  and Undo puts the folder back. A folder cannot be dropped into itself or one of
  its subfolders.

## 1.1.0

- **Graph settings**: a gear button opens the controls of Obsidian's graph
  view — filters (each hub property, orphans, rare values), display (arrows,
  text fade threshold, node size, link thickness) and forces (center, repel,
  link force, link distance). Changes apply live and are saved with the view.
- Hovering a node now fades its connections in and the rest out, instead of
  switching at once. Note names also fade in as you zoom, instead of popping.
- Hover a legend row to preview its notes on the graph; double-click it to zoom
  to them.
- Double-clicking a tag keeps it highlighted after zooming (it used to end up
  unhighlighted).
- Tooltips say what a click does, for as long as the editing hint is shown.
- "Lay out again" moved from the toolbar into the graph settings; it is still in
  the right-click menu.

## 1.0.3

- Code clean-up flagged by the directory review (no change in behaviour).

## 1.0.2

- Settings appear in Obsidian's settings search on 1.13 and later.
- Graph redraws use the window they are drawn in, so the view also works in a pop-out window.
- Stricter types around frontmatter edits (no change in behaviour).

## 1.0.1

- The plugin description no longer starts with the plugin name, as the community directory asks.

## 1.0.0

First release.

- A **Tag graph** view for Bases: notes are drawn around hubs for the tags,
  folders or properties they share — up to four hub properties per view.
- **Drag to tag**: drop a note on a tag or value to add it, on a folder to move
  the note, on a project note to link it; drop a tag on another to merge them.
  Rename a tag across the base (frontmatter and `#tags` in the text), create a
  note with a value, or remove one from a note from the right-click menus. Every
  edit can be undone.
- Hide tags used by too few notes, split tags by folder, toggle tags and
  properties from the legend, and tell note, heading, block, property and embed
  links apart.
- Search that highlights instead of hiding, a seeded layout that opens the same
  way every time, and a freeze button.
- Touch support: pinch to zoom, tap to preview, tap again to open, long-press
  for the menu.
- English and Korean.
