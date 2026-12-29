# Recall for Duolingo

Type translations from memory on Duolingo’s desktop website. Recall matches your answer to the available choices. Duolingo grades it.

## Install

1. Extract the versioned extension ZIP from [Releases](https://github.com/aidanthediver/Recall-for-Duolingo/releases) into a permanent folder. For a source checkout, run `python3 prepare_voice.py` once, then use the [extension](extension/) folder.
2. Open `brave://extensions` or `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Finish any active lesson, then refresh Duolingo. Allow site access if prompted.

Recall supports HTTPS lessons on `duolingo.com` and `duolingo.cn` (with or without `www`) and the 32 language links in Duolingo’s **Site language** menu, such as `it.duolingo.com`. The [supported addresses](extension/manifest.json) share settings and learning history within a browser profile.

## Use

Type the words in order, including accents. Press **Enter** or click **Check**. Take as long as you need.

| Exercise | How to answer |
| --- | --- |
| Familiar translation | Type with the tiles hidden. **Use word bank** reveals them. **Use keyboard** returns to typing. |
| Phrase with a new term | Combine typing and tile clicks, or choose **Use tiles only**. **Type instead** restores guided typing. **Check** stays in the footer on supported layouts. |
| Supported multiple choice | Type an answer or select **Show choices**. |
| New single words, pictures, meaning questions, chats, and blanks | Use Duolingo’s original choices. |

Screen readers announce **Use word bank** on converted translations and **Multiple choice** on questions with hidden alternatives.

**Switching modes** never submits your answer. Typing mode copies selected tiles in order. Word-bank mode selects available words and phrases, such as **Buongiorno**, **ci**, and **sono** for ‘Buongiorno, ci sono’. Switch back without changing the tiles to restore your exact draft, including punctuation and unmatched words. Editing the selection replaces the draft.

**After grading**, your typed word-bank answer stays in place, read-only, whether right or wrong. Guided practice keeps tiles visible. Familiar translations keep them hidden. Review the feedback and choose **Continue**.

Recall hides choices until it identifies the exercise, immediately reveals excluded tasks, and restores choices if controls fail to load. It remembers Duolingo’s typing controls within the tab to match their text, colours, spacing, and simple vector icons. Until then, or if the layout changes, it uses lesson buttons and built-in icons.

## Choose how to practise

Open Recall from your browser’s extensions menu. Switch tabs with a click or the arrow keys. **Type from memory** turns Recall on or off from any tab. **Voice mode**, **Strict vocabulary practice**, **Learn from corrections**, and **Personalised hints** start off.

- **Typing** lets you choose exercise types, prefer Duolingo’s keyboard, and customise accents. **Keep answers when switching** transfers drafts on supported translations, including Duolingo’s own keyboard.
- **Matching** controls which variations Recall accepts and when strict practice applies.
- **Learning** manages corrections and hints. **Word hints** can flag a word after **Check**. When unsure, Recall gives a general prompt. Turning hints off pauses personalisation without deleting history. Strict practice and saved corrections work independently.

### Speak an answer

Enable **Typing → Voice mode** to show a microphone beside supported answer boxes. Press it to start. On first use, grant Recall microphone access, return to the lesson, and press the mic again. Wait for **Listening**, then speak in the answer language. Pause briefly between phrases. Review the draft before pressing **Check**.

Listening carries across exercises in the same tab. Recall mutes the mic during detected lesson audio, in background tabs, and while grading. Press **Pause** to stop and discard unfinished speech. Your draft stays editable. Press the mic to resume. Reloading the page stops the session.

### Type accents

Press the **backtick** (`` ` ``) after a letter to cycle through its forms. In Italian, **e → è → é → e**. Capitals stay capitalised. In **Typing → Accent shortcut**, choose another key, such as **F2**, or **Off**. Use F2 if your keyboard already uses the backtick to compose accents.

In either text box, the shortcut follows the available accent buttons in order, skipping hidden and disabled keys. If only **é** is available for **e**, the cycle is **e → é → e**. Without a button row, Recall uses the answer language’s [local layout](extension/accents.js). English answers, unsupported letters, and active input methods keep their usual behaviour.

**Button size** adjusts both rows from 28 to 48 px (default 32 px). Keys wrap within the answer width. Scroll vertically or use **Tab** for extra rows. **Shift** + click inserts capitals on Recall’s buttons. Hiding them keeps the shortcut available.

### Answer matching

For hyphenated words in any answer language, type the hyphen, use a space, or join the parts. ‘T-shirt’, ‘t shirt’, and ‘tshirt’ can all select **T-shirt**. Exact matches take priority. Recall keeps number ranges and known differences in meaning, such as **re-sign** and **resign**, distinct.

Recall also accepts **OK** and **okay** in English. Each option below works independently.

| Setting | What Recall can match |
| --- | --- |
| **Contractions and missing apostrophes** | English ‘well’ can match **we’ll** or **we** + **will**. Literal matches take priority. Ambiguity prompts a review. In other languages, the choices can supply missing apostrophes. |
| **Minor typos and missing spaces** | ‘whiet’ can select **white**. ‘anda’ can select **and a** if only one supported split fits. **Check** shows the correction. Turn this off to fix slips yourself. |
| **Grammar, agreement, and number** | Singular and plural forms, or ‘there’s two children’ → **there are two children**. |
| **Equivalent wording** | Alternative words or phrases that fit the prompt, surrounding sentence, and tiles. |

For ‘Il [cappello](https://dictionary.cambridge.org/dictionary/italian-english/cappello) è rosso’, ‘The cap is red’ can select ‘The hat is red’. A more specific term such as ‘beanie’ prompts a retry. For ‘il camerino’ or ‘Scusi, dov’è il camerino?’, **dressing room** and **fitting room** work in either direction.

For ‘Buongiorno, dov’è la cassa?’, ‘Good morning, where is the checkout?’ can select **cash register** in one check, even across two tiles. You can leave the hint closed.

### Strict vocabulary practice

**Strict practice may cost a heart.** Recall checks for known changes in meaning against the prompt and tiles. It can recognise a wrong noun and a wrong description together when both contrasts are clear and the rest fits. Missing tiles alone never trigger a penalty. Uncertain spellings remain editable.

Recall uses **Skip** if it finds a single, usable button. If **Skip** is absent, Recall may deliberately submit a wrong tile. If neither action is safe, Recall flags the meaning error and leaves the lesson controls to you. Duolingo controls grading and retries.

| Prompt | Equivalent wording | Different meaning |
| --- | --- | --- |
| Va bene, il maglione è qui. | sweater or jumper | T-shirt |
| Anche la maglietta è nera. | T-shirt or shirt | sweater |
| Il cappello è bianco. | white | yellow |
| Il maglione è bianco. | The sweater is white. | The sweater is black. / The T-shirt is black. |
| No, il vestito è caro! | No, the dress is expensive! | No, the dress is yellow! |

Recall’s local vocabulary covers [selected nouns](extension/vocabulary.js) in 32 languages. All 47 profiles check colour, price, size, temperature, speed, and whether something is open or closed. To penalise a change of category, such as price to colour, Recall needs an isolated term or the same recognised subject. The rest of the answer must fit the tiles.

## Personalised hints

Enable **Personalised hints** and **Word hints**. [Recall’s local model](extension/adaptive.js) learns only from word-bank translations submitted through Recall that Duolingo clearly marks correct.

```mermaid
flowchart TD
    accTitle: How Recall checks a word-bank answer
    accDescr: Recall can suggest a review before Duolingo grades the tiles. Only eligible correct answers teach the local model. Strict vocabulary checks are independent of predictions.
    A["Press Check"] --> B["Recall compares your draft with the tiles"]
    B -->|Needs review| C["Hint or retry"]
    C -->|Revise or confirm| A
    B -->|Match| D["Duolingo grades the tiles"]
    B -->|Clear error in strict practice| E["Skip or submit a wrong tile"]
    D -->|Incorrect or unclear| F["No learning"]
    E --> F
    D -->|Correct and eligible| G["Update local patterns"]
    G -.->|Future hints| C
    style C fill:#895600,stroke:#895600,color:#fff
    style D fill:#216e39,stroke:#216e39,color:#fff
    style E fill:#a62e35,stroke:#a62e35,color:#fff
    style G fill:#116878,stroke:#116878,color:#fff
```

The model learns word order, short phrases, and recurring word beginnings and endings. It can flag a mix-up in a new sentence even if the word is available. Edit your answer or press **Check** again to submit an unchanged draft that fits. Predictions can be wrong. They never select tiles or trigger strict practice.

Recall predicts word order while the browser is idle. **Check** compares recent corrections locally without waiting for a prediction.

Recall needs a labelled prompt and a clear answer language. Missing or conflicting information pauses personalisation for that exercise. Each direction learns separately. Chinese to English examples cannot influence English to Chinese or Japanese to English hints.

### Learning from retries

Recall compares up to four distinct attempts with the wording you type and Duolingo accepts. Changing ‘whiet’ to ‘white’ suggests a typo. Repeatedly changing ‘vase’ to ‘cup’ can prompt **Review the meaning of “vase”.** Edits cannot prove you guessed.

- Retry hints require two or more consistent graded examples. Each exercise counts once. Automatic corrections, skips, and incorrect grades never count as successful revisions.
- New prompts require evidence from distinct sentences sharing a relevant word or phrase. Capitalisation and punctuation alone do not count. Confusing **tazza** should not trigger a warning about **borsa** just because both prompts begin ‘Dov’è la’.
- Recall suggests a retry only if the entire predicted revision fits the tiles.

### Learning from definitions

With **Equivalent wording** also on, hover over a prompt word or focus it with the keyboard. Recall reads only visible definitions linked to that word. It never opens them for you. Missing language labels, ambiguous alternatives, or unsupported layouts can prevent suggestions.

If a definition lists **couch** and **sofa**, Recall can offer **sofa** when the rest fits. If several listed meanings fit, Recall prefers the complete phrase only when it contains all the shorter alternatives as whole words. Press **Check** again to confirm, or edit your answer to cancel.

After a correct grade, Recall can reuse that choice for the same prompt, direction, draft, and set of tiles, even if the buttons move. The grade confirms the submitted tiles. The words may differ in meaning elsewhere.

### Language coverage

With **Equivalent wording** on, Recall compares 47 language and script profiles in 2,162 directions.

- **Replies expressing agreement.** For ‘Sì, va bene.’ or ‘是的，好的。’, ‘Yes, okay’ can select **Yes**, **that’s**, and **fine**. Recall checks the whole prompt and reply. Questions, negatives, or extra words block substitution. Without a source label, the prompt must identify one supported reply profile.
- **Greetings.** Recall checks both openings. For ‘Salve, ci sono scarpe?’, ‘Hi, are there shoes?’ can use **Hello**. ‘Hi, where are the shoes?’ prompts a review of **where**. Alternatives vary by direction. Some languages list only one greeting.

Tests cover these replies, greetings, and [separate hint histories](extension/hints.js) in every direction. They cannot establish accuracy across entire courses. Support for synonyms, inflections, sentence patterns, typos, grammar, and saved corrections varies by language.

Known word-order differences affect how much evidence a hint needs. Unknown patterns stay neutral. Recall summarises Matthew S. Dryer’s [clause order](https://wals.info/chapter/81), [adposition order](https://wals.info/chapter/85), and [adjective order](https://wals.info/chapter/87) data from *WALS Online* (edited by Dryer and Haspelmath) as broad tendencies under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Privacy

Recall processes exercises locally. It neither fetches lesson history nor sends training data to a server. Drafts and visible definitions stay in memory for the current exercise. Duolingo and other extensions may see your input.

Voice mode uses an offscreen extension page to run [Whisper Base](https://huggingface.co/onnx-community/whisper-base) locally. The first start downloads about 80 MB of model data from Hugging Face for the browser to cache. Recall never uploads or saves recordings. Recognition can mishear words, and language coverage varies.

Your browser profile stores settings and two independent histories. Anyone sharing the profile shares the model.

- **Learn from corrections** works across language pairs. After Duolingo accepts a revision, click **Remember** to approve an eligible change. Recall saves a short edit, both language labels, and a hash of the prompt and draft. Reuse requires the same direction, prompt, and draft, with tiles that fit. Missing language labels or uncertain edits can prevent an offer. Older English entries still work in English. Review or forget up to 50 entries under **Learning → Saved corrections**.
- With **Personalised hints** on, Recall stores up to 4,096 hashed patterns and counts. This history contains no plain-text prompts or answers. Hashing does not guarantee anonymity. Turn the setting off to pause learning and hints. **Clear hint history** removes counts and confirmed definition matches while keeping saved corrections.

## Help and development

[Report a problem](https://github.com/aidanthediver/Recall-for-Duolingo/issues) with your browser version and steps to reproduce it. Omit personal information. For vulnerabilities, follow the [security policy](SECURITY.md).

Open `tests/browser.html` for offline practice and checks. Live compatibility is unverified. See [Contributing](CONTRIBUTING.md) for tests, builds, and releases.

Maintained by [@aidanthediver](https://github.com/aidanthediver). Recall is independent of Duolingo.
