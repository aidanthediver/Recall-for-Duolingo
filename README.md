# Recall for Duolingo

Practise recalling translations before seeing the word bank on Duolingo’s desktop website. Press **Enter** or click **Check**. Duolingo grades your answer.

## Install

1. Download the versioned extension ZIP from [Releases](https://github.com/aidanthediver/Recall-for-Duolingo/releases) and extract it into a permanent folder. For a source checkout, use its `extension` folder.
2. Open `brave://extensions` or `chrome://extensions`. Enable **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Finish any active lesson, then refresh Duolingo.

## Use

A small **Word bank** or **Multiple choice** label identifies a typing field backed by hidden choices. Duolingo’s own text fields stay unchanged.

- **Familiar translations** start with the tiles hidden. Choose **Use word bank** to see them or **Use keyboard** to return to typing.
- **Phrases with a new term** let you type and click tiles in the same answer. For manual selection, choose **Use tiles only**.
- **New single words, pictures, meaning questions, chats, and blanks** keep their choices. Other supported multiple-choice exercises offer **Show choices**.

Choose **Use keyboard** (or **Type instead** in guided practice) to edit your selected tiles in order. Switching keeps the tiles in place and never submits them. If you leave the selection unchanged, your draft is restored. Check applies your edits only when they match the available choices. If Recall cannot verify a selection, you can still finish with Duolingo’s controls.

Recall prefers Duolingo’s keyboard. In Recall’s field, type the words in order. Accents matter.

Recall recognises missing apostrophes in English contractions, whether the bank offers **we’ll** or separate **we** and **will** tiles. Literal matches take priority, so “well” stays “well” when it fits. Recall leaves ambiguous readings for you to review. In other languages, it can match an omitted apostrophe when the choices supply the spelling.

Recall can also restore a missing space, as in “anda” for “and a”, when only one supported split fits the available choices. Support for typos, grammar, and saved corrections varies by language.

Recall accepts some equivalent expressions when the prompt, the rest of the sentence, and the available tiles support the same meaning. For example, [cappello](https://dictionary.cambridge.org/dictionary/italian-english/cappello) can mean “hat” or “cap”. For “Il cappello è rosso”, typing “The cap is red” can select “The hat is red”. A more specific word such as “beanie” prompts a retry.

When a draft does not fit, Recall can point to one word you typed, for example, **Check “their”.** The hint leaves the answer for you to work out. If the evidence is unclear, Recall asks you to review the wording.

**Strict vocabulary practice** is off by default. Enable it in Recall’s menu. If a clearly wrong noun is missing from the bank, Recall uses **Skip** or deliberately submits a wrong tile when Skip is absent. This may cost a heart. Duolingo controls retries.

Strict checks cover [selected nouns](extension/vocabulary.js) across 32 languages. Sentence checks are more limited. If Recall cannot establish a mistake, you can edit your answer.

## Personalised hints

Turn on **Personalised hints** to let Recall learn from word-bank translations you submit through Recall. This setting is off by default. The model learns only after Duolingo marks the answer correct. It counts adjacent words in accepted translations and how often they occur with words in the current prompt. It can use those patterns in a new sentence, even if the word you typed is one of the choices.

A hint asks you to review your own word. Edit it, or press **Check** again to submit an unchanged answer that fits the choices. The model cannot replace a word, skip a question, or grade an answer. It needs repeated and contrasting examples. Hints can be mistaken or miss errors. Duolingo still decides whether your answer is correct.

## Privacy

**Learn from corrections** is a separate option for English answers. It is off by default. When enabled, you can click **Remember** after Duolingo accepts an eligible correction.

Recall processes the current exercise locally. It does not fetch lesson history or send training data to a server. Your browser profile stores your settings and up to 50 approved corrections. Manage them under **Saved corrections**. Duolingo and other extensions may see your input.

Personalised hints use a separate table of up to 4,096 hashed patterns and counts in this browser profile. The table contains no plain-text prompts or answers. Hashing does not make the patterns anonymous. People sharing a browser profile share the model. Switch **Personalised hints** off to pause both learning and hints. Use **Clear hint history** to delete the counts without removing saved corrections.

## Help and development

Maintained by [@aidanthediver](https://github.com/aidanthediver). For security concerns, follow the [security policy](SECURITY.md).

For help, [open an issue](https://github.com/aidanthediver/Recall-for-Duolingo/issues) with your browser version and steps to reproduce the problem. Omit personal information.

Open `tests/browser.html` for offline practice and checks. Live compatibility is unverified.

See [Contributing](CONTRIBUTING.md) for tests, build commands, and the release process.

Recall is independent of Duolingo.
