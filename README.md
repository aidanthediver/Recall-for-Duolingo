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

When a draft does not fit, Recall can point to one word you typed, for example, **Check “their”.** The hint leaves the answer for you to work out. If the evidence is unclear, Recall asks you to review the wording.

**Strict vocabulary practice** is off by default. Enable it in Recall’s menu. If a clearly wrong noun is missing from the bank, Recall uses **Skip** or deliberately submits a wrong tile when Skip is absent. This may cost a heart. Duolingo controls retries.

Strict checks cover [selected nouns](extension/vocabulary.js) across 32 languages. Sentence checks are more limited. If Recall cannot establish a mistake, you can edit your answer.

## Privacy

Learning is off by default and supports selected corrections in English answers. Enable **Learn from corrections** in Recall’s menu. After Duolingo accepts a correction, click **Remember** if offered.

Recall matches answers locally without requesting lesson history. It stores settings and up to 50 approved corrections on this device. Manage them under **Saved corrections**. Duolingo and other extensions may see your input.

## Help and development

Maintained by [@aidanthediver](https://github.com/aidanthediver). For security concerns, follow the [security policy](SECURITY.md).

For help, [open an issue](https://github.com/aidanthediver/Recall-for-Duolingo/issues) with your browser version and steps to reproduce the problem. Omit personal information.

Open `tests/browser.html` for offline practice and checks. Live compatibility is unverified.

See [Contributing](CONTRIBUTING.md) for tests, build commands, and the release process.

Recall is independent of Duolingo.
