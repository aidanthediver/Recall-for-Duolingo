# Recall for Duolingo

Practise recalling translations before seeing the word bank on Duolingo’s desktop website. Press **Enter** or click **Check**. Duolingo grades your answer.

## Install

1. Download the versioned extension ZIP from [Releases](https://github.com/aidanthediver/Recall-for-Duolingo/releases) and extract it into a permanent folder. For a source checkout, use its `extension` folder.
2. Open `brave://extensions` or `chrome://extensions`. Enable **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Finish any active lesson, then refresh Duolingo.

The current source supports HTTPS lessons on `duolingo.com` and `duolingo.cn`, with or without `www`. For the Chinese site, use the `extension` folder from the source checkout until the next release. If your browser asks for site access, allow Recall on the Duolingo site you use. Both sites share Recall’s settings and local learning history within the same browser profile.

## Use

The **Use word bank** switch identifies a converted translation. A small **Multiple choice** label identifies other hidden choices. Screen readers announce both formats.

When Duolingo shows its own typing controls, Recall can match their text, colours, spacing, and simple vector icons on later questions in the same tab. It keeps these measurements in memory. Until a suitable reference appears, or if the layout changes, Recall uses the lesson buttons and built-in icons as a guide.

- **Familiar translations** start with the tiles hidden. Recall covers incoming options before the first inspection and releases excluded exercises immediately. If the lesson controls fail to load, the options return automatically. Choose **Use word bank** to see them or **Use keyboard** to return to typing.
- **Phrases with a new term** let you type and click tiles in the same answer. For manual selection, choose **Use tiles only**. On supported layouts, **Check** stays in Duolingo’s footer in both modes.
- **New single words, pictures, meaning questions, chats, and blanks** keep their choices. Other supported multiple-choice exercises offer **Show choices**.

Choose **Use keyboard** (or **Type instead** in guided practice) to edit your selected tiles in order. Switching to the word bank selects available words and phrases from your draft. For example, if you type “Buongiorno, ci sono”, Recall selects **Buongiorno**, **ci**, and **sono** when available.

Leave the tiles unchanged to restore your exact text, including punctuation and words without tiles. Edit the selection to replace the draft with those tiles. Switching never submits an answer. Use **Check** when you are ready.

After Duolingo grades a word-bank answer typed in Recall, the field stays in place and becomes read-only. The word bank stays visible in guided practice and hidden in familiar translations. Review the feedback and choose **Continue**.

Recall prefers Duolingo’s keyboard. In Recall’s field, type the words in order. Accents matter.

English answers accept **OK** and **okay** as alternative spellings. With **Equivalent wording** on, “Yes, okay” can select **Yes**, **that’s**, and **fine** for the Italian prompt “Sì, va bene.”

Recall recognises missing apostrophes in English contractions, whether the bank offers **we’ll** or separate **we** and **will** tiles. Literal matches take priority, so “well” stays “well” when it fits. Recall leaves ambiguous readings for you to review. In other languages, it can match an omitted apostrophe when the choices supply the spelling.

With **Minor typos and missing spaces** on, a clear letter swap such as “whiet” can select **white**. Recall shows the correction after Check. Turn it off to fix slips yourself. Strict practice still leaves uncertain spellings for review.

Recall can also restore a missing space, as in “anda” for “and a”, when only one supported split fits the available choices. Support for typos, grammar, and saved corrections varies by language.

Recall accepts some equivalent expressions when the prompt, the rest of the sentence, and the available tiles support the same meaning. For example, [cappello](https://dictionary.cambridge.org/dictionary/italian-english/cappello) can mean “hat” or “cap”. For “Il cappello è rosso”, typing “The cap is red” can select “The hat is red”. A more specific word such as “beanie” prompts a retry.

Recall also matches whole phrases. For “il camerino” or “Scusi, dov’è il camerino?”, you can type “dressing room” when the tiles offer “fitting room”, or vice versa.

When a draft does not fit, Recall can point to one word you typed, for example, **Check “their”.** The hint leaves the answer for you to work out. If the evidence is unclear, Recall asks you to review the wording.

**Strict vocabulary practice** is off by default. Enable it in Recall’s menu. If a recognised word changes the meaning and is missing from the bank, Recall uses **Skip** or deliberately submits a wrong tile when Skip is absent. This may cost a heart. Duolingo controls retries.

For example, in “Va bene, il maglione è qui”, **T-shirt** changes the meaning of **maglione**. With equivalent wording on, **jumper** can match **sweater** in this context. In “Anche la maglietta è nera”, **shirt** and **T-shirt** can describe the same item. **Sweater** changes the meaning.

Strict checks cover [selected nouns](extension/vocabulary.js) across 32 languages. All 47 language profiles use the same checks for recognised colours, size, temperature, speed, and whether something is open or closed. For example, **small** conflicts with **big**, while **large** can be an equivalent. For “Il cappello è bianco”, **yellow** is a different colour from **white**. Recall checks that the rest of the draft fits the bank. These comparisons use a local vocabulary. Coverage of synonyms, inflections, and sentence patterns varies by language. A missing match alone cannot trigger a penalty. If Recall cannot establish a mistake, you can edit your answer.

## Choose how to practise

Open Recall from your browser’s extensions menu. These settings start on and can be changed independently.

- **Exercise types** lets you choose familiar word banks, phrases with new words, and supported multiple-choice questions. Switch a type off to use Duolingo’s controls for it.
- **Keep answers when switching** under **Exercise types** transfers drafts between the keyboard and the word bank on supported translations. This includes Duolingo’s own keyboard. Switch it off to keep the two answers separate.
- **Answer matching** lets you choose whether Recall accepts contractions and missing apostrophes, minor typos and missing spaces, grammar and number adjustments, and equivalent wording.
- **Word hints** points out possible mistakes only after Check. Turn it off for a general retry message. This also pauses personalised predictions and learning without deleting your history. Strict practice and saved corrections have separate switches.

## Personalised hints

Turn on **Personalised hints** to let Recall learn from word-bank translations you submit through Recall. This setting is off by default. The model learns only after Duolingo marks the answer correct. It compares word order, short phrases, and recurring word beginnings and endings. It can flag a possible mix-up in a new sentence even when the word you typed is one of the choices.

Each translation direction has separate counts. Chinese to English examples cannot influence English to Chinese or Japanese to English hints. Recall needs a labelled prompt and a clear answer language. It skips personalisation when those are missing or contradictory.

Recall prepares word-order predictions in spare browser time. It checks recent corrections locally when you press **Check**. There is no time limit for answering.

### Learning from retries

[Recall’s local model](extension/adaptive.js) compares up to four distinct attempts with the wording you type and Duolingo accepts. A nearby spelling edit such as **whiet** to **white** suggests a typo. Repeatedly changing **vase** to **cup** can lead to **Review the meaning of “vase”.** Several guesses on the same exercise count once. A hint needs at least two consistent graded examples. Applying it to a new prompt requires evidence from different source sentences with a shared word or phrase. Changes in capitalisation or punctuation alone do not count as a new source sentence.

Recall checks which source words consistently accompanied the correction. If you often confuse **tazza** with another word, seeing the same question about a **borsa** should not trigger the same warning merely because both questions begin with **Dov’è la**. Recall also tests whether the complete revised sentence could be built from the available tiles before showing a personalised retry hint. It never selects tiles based on that prediction.

Changing your answer cannot prove you were guessing. Predictions never trigger a strict vocabulary penalty. Automatic corrections, skipped questions, and incorrect grades do not teach the model that you revised a word successfully.

A hint asks you to review your own word. Edit it, or press **Check** again to submit an unchanged answer that fits the choices. Hints can be mistaken or miss errors. Duolingo still decides whether your answer is correct.

### Learning from definitions

With **Word hints**, **Personalised hints**, and **Equivalent wording** on, hover over a prompt word or focus it with the keyboard to open its definitions. Recall can use visible translations that the page clearly links to that word. It does not open hints on your behalf. Missing language labels, unlinked panels, ambiguous alternatives, or an unsupported page layout can prevent a suggestion.

If the definition lists **couch** and **sofa**, but the bank offers only **sofa**, Recall can ask to use that tile. Check the proposed wording, then press **Check** again to confirm, or edit your answer to cancel. The rest of your answer must fit the bank. Once Duolingo accepts the confirmed tiles, Recall can reuse them for the same prompt, translation direction, draft, and set of tiles, even if the buttons move. A correct grade confirms the submitted tiles. Two words in the same definition can still have different meanings elsewhere.

### Language coverage

Recall compares 47 language and script profiles in 2,162 directions. For short replies expressing agreement, it checks the prompt in the source language and the complete draft in the answer language. For instance, “是的，好的。” can match “Yes, okay” to **Yes**, **that’s**, and **fine**. A question, a negative, or an extra word blocks this substitution. When the source language is missing, the complete prompt must identify a single supported reply profile.

Greeting matching checks the start of both the prompt and your answer. For “Salve, ci sono scarpe?”, “Hi, are there shoes?” can use the **Hello** tile. “Hi, where are the shoes?” prompts a review of **where**. Some languages have only one listed greeting, and the available alternatives vary by direction.

Tests cover these replies, greetings, and the isolation of [personalised hints](extension/hints.js) in every direction. They do not establish accuracy for every course or cover every synonym. Known word-order differences affect how much evidence a hint needs. Unknown patterns stay neutral.

The profiles adapt Matthew S. Dryer’s [clause order](https://wals.info/chapter/81), [adposition order](https://wals.info/chapter/85), and [adjective order](https://wals.info/chapter/87) data from *WALS Online*, edited by Dryer and Haspelmath, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recall groups these descriptions into broad tendencies.

## Privacy

**Learn from corrections** is a separate option for English answers. It is off by default. When enabled, you can click **Remember** after Duolingo accepts an eligible correction.

Recall processes the current exercise locally. Drafts for switching modes stay in memory for the current question. It does not fetch lesson history or send training data to a server. Your browser profile stores your settings and up to 50 approved corrections. Manage them under **Saved corrections**. Duolingo and other extensions may see your input.

Personalised hints use a separate table of up to 4,096 hashed patterns and counts in this browser profile. The table contains no plain-text prompts or answers. Hashing does not make the patterns anonymous. People sharing a browser profile share the model. Switch **Personalised hints** off to pause both learning and hints. Use **Clear hint history** to delete the counts and confirmed definition matches without removing separately saved English corrections. Checked drafts and visible definitions are held in memory only for the current exercise.

## Help and development

Maintained by [@aidanthediver](https://github.com/aidanthediver). For security concerns, follow the [security policy](SECURITY.md).

For help, [open an issue](https://github.com/aidanthediver/Recall-for-Duolingo/issues) with your browser version and steps to reproduce the problem. Omit personal information.

Open `tests/browser.html` for offline practice and checks. Live compatibility is unverified.

See [Contributing](CONTRIBUTING.md) for tests, build commands, and the release process.

Recall is independent of Duolingo.
