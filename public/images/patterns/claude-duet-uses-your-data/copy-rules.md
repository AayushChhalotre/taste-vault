# Copy rules: How Claude Duet uses your data

Derived from 5 verbatim short/long copy pairs in `Claude Duet onboarding flow for inspo signal-2026-12-21-15-40-04-231.mp4` (accordion, onboarding-consent, privacy-disclosure, permissions-controls). Each rule cites the copy it came from.

## Structure

1. **Row title**: 2-7 words. 4 of 6 titles open with a third-person verb (the product is the implied subject): "Acts for you, even while you're away", "Uses your Claude activity", "Learns how you like to work", "Shares info when tasks need it".
2. **Collapsed line**: one sentence, 6-15 words, at most 2 lines. It must be true on its own; the long copy refines it and never contradicts it.
3. **Expanded copy**: 15-39 words (x1.13-x5.57 the short line), up to 2 sentences. Sentence 1 says what happens; sentence 2 (if any) is the safeguard and its limit.
4. **Rewrite, don't append**: 4 of 5 rows rewrite the summary when opened; only 1 appends a clause. Appending works only for a trailing caveat.
5. **Keep the anchor nouns**: on average 85% of the short line's content words survive into the long copy, so the reader recognises the row after it expands.

## How the long copy shifts the short copy

### 1. Short copy can lean on 'It'; the long copy names who acts.
`subject-named` - a pronoun subject ('It', 'Its') becomes the named actor. Seen in 3 row(s).

- *Uses your Claude activity*: It -> Claude
- *Learns how you like to work*: Its -> Claude
- *Shares info when tasks need it*: It -> Claude

### 2. Make the actor exact in the long copy: say whose owners, which team.
`actor-specified` - a vague actor becomes precise. Seen in 1 row(s).

- *Visible to your organization*: Owners -> Your organization's owners

### 3. Short copy lists the headline items; the long copy lists all of them.
`list-expanded` - an enumerated list gains items. Seen in 1 row(s).

- *Uses your Claude activity*: 3 -> 5 items (+tasks, +files)

### 4. Short copy names the mildest power; the long copy names every power, including the destructive ones.
`verbs-escalated` - the long copy lists more (or stronger) powers. Seen in 1 row(s).

- *Visible to your organization*: read, see -> +change, +delete

### 5. Say how it works and where data goes (in the background, saved to memory).
`mechanism-added` - the long copy explains how/where it happens. Seen in 1 row(s).

- *Learns how you like to work*: In the background / saves it to memory

### 6. Lead collapsed copy with the benefit; let the expanded copy carry the mechanism.
`benefit-to-mechanism` - short states the benefit, long explains the mechanism. Seen in 1 row(s).

- *Learns how you like to work*: "Its help fits your style and priorities." -> how it works

### 7. State the purpose up front ('To get tasks done, ...') so the access feels earned.
`purpose-added` - the long copy states why. Seen in 2 row(s).

- *Learns how you like to work*: to tailor what it does for you
- *Shares info when tasks need it*: To get tasks done

### 8. Ground abstract nouns with 'such as ...'.
`example-added` - the long copy grounds an abstraction with an example. Seen in 1 row(s).

- *Learns how you like to work*: such as your style and priorities

### 9. Name the safeguard in its own sentence ('It's designed not to ...').
`guardrail-added` - the long copy names a safeguard. Seen in 2 row(s).

- *Learns how you like to work*: It's designed not to guess sensitive things about you or others
- *Shares info when tasks need it*: It's designed to check for sensitive details and ask you before sharing them

### 10. Admit the limit right after the safeguard ('..., but it can miss things').
`honest-limit` - the long copy admits the safeguard can fail. Seen in 1 row(s).

- *Shares info when tasks need it*: but it can miss things

### 11. Disclose side effects at the end of the sentence, in parentheses.
`side-effect-disclosed` - the long copy adds a consequence, often in parentheses. Seen in 1 row(s).

- *Your controls*: (this disconnects them in Claude too)

### 12. If the action also changes another product, say so ('... in Claude too').
`cross-product-side-effect` - the side effect reaches another product/surface. Seen in 1 row(s).

- *Your controls*: (this disconnects them in Claude too)

### 13. Collapsed copy may abbreviate; expanded copy uses the full, formal word.
`abbreviation-expanded` - an informal short form becomes the full word ('info' -> 'information'). Seen in 1 row(s).

- *Shares info when tasks need it*: info -> information

## Checklist for a new row

- [ ] Title: verb-led, 2-7 words, no product name.
- [ ] Short: one sentence; a pronoun subject is fine.
- [ ] Long: name the actor, list *every* item and power the short line summarised.
- [ ] Long: say why (purpose) and how (mechanism) when access is non-obvious.
- [ ] Long: if there is a safeguard, name it, then admit its limit in the same sentence.
- [ ] Long: disclose side effects in parentheses, including ones in other products.
- [ ] Never introduce a fact in the long copy that makes the short line false.

## Source pairs (verbatim)

| Row | Collapsed | Expanded | Shifts |
|---|---|---|---|
| Acts for you, even while you're away | Some actions always need your OK. | _(never opened in the recording)_ | - |
| Uses your Claude activity | It reads your chats, projects, and coding sessions, and can act in some of them. | Claude can read your chats, projects, tasks, code sessions, and files, and act in some of them. | `subject-named`, `list-expanded` |
| Learns how you like to work | Its help fits your style and priorities. | In the background, Claude learns how you like to work, such as your style and priorities, and saves it to memory to tailor what it does for you. It's designed not to guess sensitive things about you or others. | `subject-named`, `mechanism-added`, `purpose-added`, `example-added`, `guardrail-added`, `benefit-to-mechanism` |
| Shares info when tasks need it | It can send your info to connectors, device apps, websites, and people. | To get tasks done, Claude can share your information with connectors, device apps, websites, and people. It's designed to check for sensitive details and ask you before sharing them, but it can miss things. | `subject-named`, `purpose-added`, `guardrail-added`, `honest-limit`, `abbreviation-expanded` |
| Visible to your organization | Owners can read Claude's notes and may see your other Claude Duet data. | Your organization's owners can read, change, and delete Claude's notes, and may see your other Claude Duet data. | `actor-specified`, `verbs-escalated` |
| Your controls | Pause scheduled tasks or disconnect most connectors in Settings. | Pause scheduled tasks or disconnect most connectors in Settings (this disconnects them in Claude too). | `side-effect-disclosed`, `cross-product-side-effect` |
