# Teardown: How Claude Duet uses your data

> Accordion | onboarding-consent, privacy-disclosure, permissions-controls | source `Claude Duet onboarding flow for inspo signal-2026-12-21-15-40-04-231.mp4` (7.221s, 720x1600) | captured 2026-12-21

![Unique content states](contact_sheet.jpg)

## TL;DR

- **What it is:** an accordion of 6 permission rows under "How Claude Duet uses your data". Each row shows a one-line summary; opening it swaps in the full disclosure.
- **Why it works:** the collapsed list is scannable consent; the expanded copy names the actor, lists every power, and pairs each safeguard with an honest limit.
- **What was captured:** 17 settled keyframes -> 13 visual states -> 6 content states; 5 verbatim short/long pairs (1 row never opened).

## Screen copy

- Heading: **How Claude Duet uses your data**
- Subheading: Claude Duet does more on its own than Claude does.
- Primary CTA: `Next`

## States

| State | What is on screen | First seen | Times seen |
|---|---|---|---|
| C1 | open: Uses your Claude activity | 0.04s | 1 |
| C2 | baseline (all rows collapsed) | 0.88s | 9 |
| C3 | open: Learns how you like to work | 1.66s | 1 |
| C4 | open: Your controls | 2.65s | 2 |
| C5 | open: Visible to your organization | 4.18s | 2 |
| C6 | open: Shares info when tasks need it | 5.54s | 2 |

Every settled keyframe, in order (orange box = open row):

![Keyframes](keyframes_sheet.jpg)

<details><summary>Timeline</summary>

| # | t | State | Change from previous |
|---|---|---|---|
| 1 | 0.04s | C1 | - |
| 2 | 0.88s | C2 | collapsed: Uses your Claude activity |
| 3 | 1.66s | C3 | expanded: Learns how you like to work |
| 4 | 2.07s | C2 | collapsed: Learns how you like to work |
| 5 | 2.36s | C2 | highlight-faded: Learns how you like to work |
| 6 | 2.65s | C4 | expanded: Your controls |
| 7 | 3.10s | C4 | highlight-faded: Your controls |
| 8 | 3.52s | C2 | collapsed: Your controls |
| 9 | 3.85s | C2 | highlight-faded: Your controls |
| 10 | 4.18s | C5 | expanded: Visible to your organization |
| 11 | 4.59s | C5 | highlight-faded: Visible to your organization |
| 12 | 5.00s | C2 | collapsed: Visible to your organization |
| 13 | 5.25s | C2 | highlight-faded: Visible to your organization |
| 14 | 5.54s | C6 | expanded: Shares info when tasks need it |
| 15 | 5.83s | C6 | highlight-faded: Shares info when tasks need it |
| 16 | 6.20s | C2 | collapsed: Shares info when tasks need it |
| 17 | 6.70s | C2 | highlight-faded: Shares info when tasks need it |

</details>

## Interaction rules (measured)

- **Single-open accordion: opening a row closes the previous one; at most one row is open.**  
  _evidence: max open rows = 1 across 13 visual states, 9 toggles_
- **The open row replaces its one-line summary with the long copy in place (the summary is rewritten, not appended to).**  
  _evidence: 4 rewrite / 1 append across 5 expanded rows_
- **Rows below the open row slide down to make room; nothing overlays the list.**  
  _evidence: row titles below the toggled row change y on every expand/collapse_
- **Heading, subheading and the primary CTA stay pinned; only the list region changes height.**  
  _evidence: CTA y fixed: True, first row y fixed: True_
- **The trailing chevron flips (down to up) on the open row.**  
  _evidence: chevron crop matches the vertically flipped collapsed chevron in 5/5 pairs_
- **Tap feedback: the tapped row gets a lighter, raised surface that fades shortly after the toggle settles.**  
  _evidence: surface lift seen in 7 visual states; fade observed 7x, ~0.36s after the toggle_
- **Expanded copy is allowed to be several times longer; the row grows to fit it with no inner scrolling.**  
  _evidence: mean row height x1.55; body lines 1-2 -> 3-5_
- **When a tall row opens, the list runs under a fade above the pinned CTA instead of pushing the CTA off screen.**  
  _evidence: bottom row clipped in visual state(s) [3]_
- **Motion: 186ms expand / 165ms collapse with ease-in-out easing (cubic-bezier(0.42, 0.0, 0.58, 1.0)); copy uses slide-reveal, chevron uses instant-flip.**  
  _evidence: 9 transitions measured @ 24.3fps; max overshoot 0.0%_

## Motion & animation DNA (measured @ native FPS)

- **Expand duration:** `186ms` · **Collapse duration:** `165ms` · **Press-glow fade:** `288ms`
- **Easing:** `ease-in-out` (`cubic-bezier(0.42, 0.0, 0.58, 1.0)`) · **Max overshoot:** `0.0%`
- **Copy transition:** `slide-reveal` · **Chevron:** `instant-flip` · **Sibling reflow:** `continuous-slide`

```css
:root {
  --dur: 186ms;
  --dur-collapse: 165ms;
  --ease: cubic-bezier(0.42, 0.0, 0.58, 1.0);
  --glow: 288ms;
}
```

| Row | Action | Duration | Easing | Bezier | Overshoot | Copy | Chevron | Glow fade |
|---|---|---:|---|---|---:|---|---|---:|
| Uses your Claude activity | collapsed | 165ms | `ease-in-out` | `cubic-bezier(0.42, 0.0, 0.58, 1.0)` | 0.0% | slide-reveal | smooth-rotate | 287ms |
| Learns how you like to work | expanded | 207ms | `linear` | `linear` | 0.0% | slide-reveal | smooth-rotate | 329ms |
| Learns how you like to work | collapsed | 206ms | `linear` | `linear` | 0.0% | slide-reveal | smooth-rotate | 334ms |
| Your controls | expanded | 124ms | `ease-in-out` | `cubic-bezier(0.42, 0.0, 0.58, 1.0)` | 0.0% | instant-swap | instant-flip | 329ms |
| Your controls | collapsed | 123ms | `ease-in` | `cubic-bezier(0.42, 0.0, 1.0, 1.0)` | 0.0% | slide-reveal | instant-flip | 333ms |
| Visible to your organization | expanded | 166ms | `ease-in-out` | `cubic-bezier(0.42, 0.0, 0.58, 1.0)` | 0.0% | slide-reveal | instant-flip | 369ms |
| Visible to your organization | collapsed | 164ms | `linear` | `linear` | 0.0% | slide-reveal | instant-flip | 288ms |
| Shares info when tasks need it | expanded | 205ms | `linear` | `linear` | 0.0% | slide-reveal | instant-flip | 332ms |
| Shares info when tasks need it | collapsed | 206ms | `linear` | `linear` | 0.0% | slide-reveal | smooth-rotate | 291ms |

## Copy pairs

Bold = words added in the long version, ~~strike~~ = words dropped from the short one.

### Acts for you, even while you're away

Collapsed: "Some actions always need your OK."

_Never opened in the recording; long copy not captured._

### Uses your Claude activity

![Uses your Claude activity: collapsed vs expanded](pairs/pair_02_uses-your-claude-activity.jpg)

| Collapsed (short) | Expanded (long) |
|---|---|
| It reads your chats, projects, and coding sessions, and can act in some of them. | Claude can read your chats, projects, tasks, code sessions, and files, and act in some of them. |

Diff: ~~It reads~~ **Claude can read** your chats, projects, ~~and coding~~ **tasks, code** sessions, and ~~can~~ **files, and** act in some of them.

Shift: 15 -> 17 words (x1.13, rewrite)

- `subject-named`: It -> Claude
- `list-expanded`: 3 -> 5 items (+tasks, +files)

### Learns how you like to work

![Learns how you like to work: collapsed vs expanded](pairs/pair_03_learns-how-you-like-to-work.jpg)

| Collapsed (short) | Expanded (long) |
|---|---|
| Its help fits your style and priorities. | In the background, Claude learns how you like to work, such as your style and priorities, and saves it to memory to tailor what it does for you. It's designed not to guess sensitive things about you or others. |

Diff: ~~Its help fits~~ **In the background, Claude learns how you like to work, such as** your style and ~~priorities.~~ **priorities, and saves it to memory to tailor what it does for you. It's designed not to guess sensitive things about you or others.**

Shift: 7 -> 39 words (x5.57, rewrite)

- `subject-named`: Its -> Claude
- `mechanism-added`: In the background / saves it to memory
- `purpose-added`: to tailor what it does for you
- `example-added`: such as your style and priorities
- `guardrail-added`: It's designed not to guess sensitive things about you or others
- `benefit-to-mechanism`: "Its help fits your style and priorities." -> how it works

### Shares info when tasks need it

![Shares info when tasks need it: collapsed vs expanded](pairs/pair_04_shares-info-when-tasks-need.jpg)

| Collapsed (short) | Expanded (long) |
|---|---|
| It can send your info to connectors, device apps, websites, and people. | To get tasks done, Claude can share your information with connectors, device apps, websites, and people. It's designed to check for sensitive details and ask you before sharing them, but it can miss things. |

Diff: ~~It~~ **To get tasks done, Claude** can ~~send~~ **share** your ~~info to~~ **information with** connectors, device apps, websites, and people. **It's designed to check for sensitive details and ask you before sharing them, but it can miss things.**

Shift: 12 -> 34 words (x2.83, rewrite)

- `subject-named`: It -> Claude
- `purpose-added`: To get tasks done
- `guardrail-added`: It's designed to check for sensitive details and ask you before sharing them
- `honest-limit`: but it can miss things
- `abbreviation-expanded`: info -> information

### Visible to your organization

![Visible to your organization: collapsed vs expanded](pairs/pair_05_visible-to-your-organization.jpg)

| Collapsed (short) | Expanded (long) |
|---|---|
| Owners can read Claude's notes and may see your other Claude Duet data. | Your organization's owners can read, change, and delete Claude's notes, and may see your other Claude Duet data. |

Diff: ~~Owners~~ **Your organization's owners** can ~~read~~ **read, change, and delete** Claude's ~~notes~~ **notes,** and may see your other Claude Duet data.

Shift: 13 -> 18 words (x1.38, rewrite)

- `actor-specified`: Owners -> Your organization's owners
- `verbs-escalated`: read, see -> +change, +delete

### Your controls

![Your controls: collapsed vs expanded](pairs/pair_06_your-controls.jpg)

| Collapsed (short) | Expanded (long) |
|---|---|
| Pause scheduled tasks or disconnect most connectors in Settings. | Pause scheduled tasks or disconnect most connectors in Settings (this disconnects them in Claude too). |

Diff: Pause scheduled tasks or disconnect most connectors in ~~Settings.~~ **Settings (this disconnects them in Claude too).**

Shift: 9 -> 15 words (x1.67, append)

- `side-effect-disclosed`: (this disconnects them in Claude too)
- `cross-product-side-effect`: (this disconnects them in Claude too)

## Steal this

- Short copy can lean on 'It'; the long copy names who acts.
- Make the actor exact in the long copy: say whose owners, which team.
- Short copy lists the headline items; the long copy lists all of them.
- Short copy names the mildest power; the long copy names every power, including the destructive ones.
- Say how it works and where data goes (in the background, saved to memory).
- Lead collapsed copy with the benefit; let the expanded copy carry the mechanism.
- State the purpose up front ('To get tasks done, ...') so the access feels earned.
- Ground abstract nouns with 'such as ...'.
- Name the safeguard in its own sentence ('It's designed not to ...').
- Admit the limit right after the safeguard ('..., but it can miss things').
- Disclose side effects at the end of the sentence, in parentheses.
- If the action also changes another product, say so ('... in Claude too').
- Collapsed copy may abbreviate; expanded copy uses the full, formal word.

Full rules: [copy-rules.md](copy-rules.md) | Clickable specimen: [specimen.html](specimen.html)

## Caveats

- Copy is verbatim per local OCR; typographic apostrophes are read as ASCII (').
- Transform tags and interaction rules come from deterministic heuristics; each one lists its evidence so it can be checked.
- Not captured: long copy for Acts for you, even while you're away.
