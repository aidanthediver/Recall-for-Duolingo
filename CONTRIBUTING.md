# Contributing to Recall

Use a short-lived branch from the latest `main` and open a pull request. Explain the problem, the approach, and how you tested it. Follow our [community guidelines](CODE_OF_CONDUCT.md) and report vulnerabilities [privately](SECURITY.md).

## Changes

- Keep each commit focused and usable. Write a short imperative subject, then a blank line and the reason for the change. Include relevant tests and documentation.
- Preserve manual lesson controls, local processing, and the smallest practical permissions. Use sample lessons. Never commit personal data, secrets, build output, or local settings.
- Review staged changes with `git diff --cached` and `git diff --cached --check`. Leave published history intact.

## Checks

Use Node.js 24, Python 3.9 or later, and Chrome or Chromium. The first build downloads a pinned Transformers.js archive from npm, verifies its checksum, and extracts the browser runtime and licences. Run `python3 prepare_voice.py` to prepare an unpacked checkout without building the ZIP. Later builds reuse verified files offline.

```sh
node --test
python3 -m unittest discover -s tests -p 'test_*.py'
python3 tests/browser_check.py
python3 build.py
python3 tests/browser_check.py --install dist/Recall-for-Duolingo-v*.zip
```

The installation check compares the ZIP with the checked-out extension, then loads it in two temporary Chrome profiles. It checks the popup, default settings, and isolation of a sample correction. If `dist` contains several versions, specify the exact ZIP.

The automated browser checks run on Linux. On other systems, open `tests/browser.html` for the offline lessons and load the extracted ZIP separately in a clean browser profile. For UI changes, try both short and tall windows, keyboard navigation, and the tile-only view. Cover successful matches and cases where Recall should leave the exercise alone.

Review changes to workflows and permissions before allowing runs from forks. Pin actions to reviewed full commit hashes. Merge only after the required checks pass and review threads are resolved. Use rebase merging to preserve individual commits.

## Measuring the local model

Run `node tests/model_benchmark.cjs` to measure predictions, retries, and updates using fictional exercises. Pass a second checkout as the argument to measure that version with the same inputs. Compare runs on the same machine, alternating the order. Inspect both median and 95th percentile times. Fresh reads rebuild the index after a storage change. Repeated reads reuse it. The timings exclude browser storage, layout, and rendering. The reported byte counts measure serialised history only.

The paired cases in `tests/context.test.cjs` use unseen prompts and fixed word banks. Check that valid answers stay free of unnecessary warnings and genuine mistakes still receive the intended hint. These focused examples do not measure accuracy across whole courses.

## Releases

1. Choose one version for all changes since the last published release. Use a patch for fixes, a minor version for compatible features, or a major version for breaking changes. Reset lower numbers when increasing a higher one.
2. Update the manifest, add release notes under `releases/`, and finish with a commit titled `Release vX.Y.Z`. Check that the installation instructions match the package.
3. After merging, run **Verify Recall** on `main` with the draft option. It repeats verification, creates an annotated tag, and attaches the install ZIP and checksum to a draft. Never move an existing release tag.
4. Confirm the tag points to the reviewed commit. Compare the downloaded ZIP against a clean build, verify the checksum, and test loading the extracted extension in a clean profile. On Linux, pass the downloaded ZIP to `tests/browser_check.py --install` from the tagged checkout.
5. Record the results, including any unverified behaviour. Complete every applicable check and review the draft and its assets before publishing.
