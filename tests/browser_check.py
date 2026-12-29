"""Check offline lessons or install the reviewed ZIP in fresh Chrome profiles."""

import argparse
from base64 import b64encode
from contextlib import contextmanager
import errno
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import tempfile
import time
from zipfile import ZipFile


SAMPLE_LESSON = """<!doctype html><meta charset="utf-8">
<section data-test="challenge challenge-translate">
  <h1 data-test="challenge-header">翻译成英语</h1>
  <p data-test="hint-sentence" lang="zh">一杯茶</p>
  <div data-test="selected-tokens"></div>
  <div data-test="word-bank" lang="en">
    <button data-test="challenge-tap-token">A</button>
    <button data-test="challenge-tap-token">tea</button>
    <button data-test="challenge-tap-token">cup of</button>
  </div>
</section>
<button data-test="player-next" disabled>检查</button>"""


def connection(browser):
    # Keep the connection on Chrome's private pipe, without a debugging port.
    def send(number, method, session, **params):
        message = dict(id=number, method=method, params=params)
        if session:
            message['sessionId'] = session
        browser.stdin.write(json.dumps(message).encode() + b'\0')
        browser.stdin.flush()

    def request(method, session=None, **params):
        send(1, method, session, **params)
        while True:
            while b'\0' not in data:
                chunk = browser.stdout.read1(65536)
                if not chunk:
                    raise SystemExit('Chrome exited before the checks completed')
                data.extend(chunk)
            end = data.index(0)
            response = json.loads(data[:end])
            del data[:end + 1]
            if response.get('method') == 'Fetch.requestPaused':
                # Only the domain check intercepts documents. Answer locally
                # while the original navigation is still awaiting a reply.
                send(2, 'Fetch.fulfillRequest', response['sessionId'], requestId=response['params']['requestId'],
                     responseCode=200, responseHeaders=[dict(name='Content-Type', value='text/html; charset=utf-8')],
                     body=b64encode(SAMPLE_LESSON.encode()).decode())
            if 'id' in response and 'error' in response:
                raise SystemExit(response['error']['message'])
            if response.get('id') == 1:
                return response['result']

    data = bytearray()
    return request


def open_page(request, url):
    target = request('Target.createTarget', url='about:blank')['targetId']
    session = request('Target.attachToTarget', targetId=target, flatten=True)['sessionId']
    navigation = request('Page.navigate', session, url=url)
    if navigation.get('errorText'):
        raise SystemExit(navigation['errorText'])
    return session


def check_sites(request, matches):
    # Chrome decides whether to inject the installed extension. No lesson
    # scripts are inserted by the test and DNS is disabled in this profile.
    session = open_page(request, 'about:blank')
    request('Fetch.enable', session, patterns=[dict(resourceType='Document', requestStage='Request')])
    # The manifest test checks the exact list. Exercise every packaged match here.
    cases = [(pattern.removesuffix('/*'), True) for pattern in matches]
    excluded = ['https://other.duolingo.cn', 'https://schools.duolingo.com',
                'https://englishtest.duolingo.com', 'https://other.fr.duolingo.com',
                'https://www.duolingo.com.example']
    cases.extend((origin, False) for origin in excluded)
    for origin, allowed in cases:
        url = f'{origin}/learn'
        navigation = request('Page.navigate', session, url=url)
        if navigation.get('errorText'):
            raise SystemExit(navigation['errorText'])
        deadline = time.monotonic() + 5
        while True:
            result = request('Runtime.evaluate', session, returnByValue=True, expression="""(() => {
                const bank = document.querySelector('[data-test="word-bank"]');
                if (document.readyState !== 'complete' || !bank) return null;
                const field = document.querySelector('[data-recall="bank"]');
                return [location.href, !!field?.checkVisibility(), bank.checkVisibility(),
                    bank.hasAttribute('data-recall-inspected')];
            })()""")
            if result.get('result', {}).get('value') == [url, allowed, not allowed, allowed]:
                break
            if time.monotonic() >= deadline:
                raise SystemExit(f'Unexpected Recall activation on {origin}: {result}')
            time.sleep(0.05)
        print('Offline site check passed:', origin, 'active' if allowed else 'excluded')


def lessons(request):
    # The UI needs real animation frames. Poll the same summary a person sees.
    url = Path(__file__).resolve().with_name('browser.html').as_uri()
    session = open_page(request, url)
    while True:
        check = request('Runtime.evaluate', session, returnByValue=True, expression="""({
            summary: document.querySelector('#summary')?.textContent,
            total: document.querySelectorAll('#results > li').length,
            passed: document.querySelector('#summary')?.classList.contains('passed'),
            failed: Array.from(document.querySelectorAll('#results .failed'), el => el.textContent)
        })""")
        result = check['result']['value']
        summary = result.get('summary', '')
        if summary.endswith('offline checks passed'):
            print(summary)
            for failure in result['failed']:
                print(failure)
            count = result['total']
            if not result['passed'] or result['failed'] or not count:
                raise SystemExit(1)
            if summary != f'{count} of {count} offline checks passed':
                raise SystemExit(1)
            compare_switches(request, session)
            return
        time.sleep(0.25)


def compare_switches(request, session):
    # Compare the rendered controls on the same blank strip of the offline
    # page. Move only the outer boxes, leaving the icons and text untouched.
    def snapshot(setup):
        script = """(async () => {
            const settle = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
            const native = () => document.querySelector('[data-test="player-toggle-keyboard"]');
            const reveal = () => document.querySelector('[data-recall="bank"]').shadowRoot.querySelector('#reveal');
            """ + setup + """
            await settle();
            const button = target();
            Object.assign(button.style, {position: 'fixed', top: '0', left: '0', height: '50px', margin: '0'});
            window.scrollTo(0, 0);
            const box = button.getBoundingClientRect();
            button.style.left = 24 - box.left + 'px';
            button.style.top = 24 - box.top + 'px';
            await settle();
            const {left, top, width} = button.getBoundingClientRect();
            if (!button.checkVisibility({opacityProperty: true, visibilityProperty: true}) ||
                left !== 24 || top !== 24 || width < 80 || width > 300) throw Error('Switch outside crop');
            const face = getComputedStyle(button);
            const bounds = el => {
                const {x, y, width, height} = el.getBoundingClientRect();
                return [x, y, width, height];
            };
            const label = button.lastElementChild;
            const range = document.createRange();
            range.selectNodeContents(label);
            const text = getComputedStyle(label);
            return [face.font, text.letterSpacing, text.color, text.textTransform, text.textRendering,
                bounds(button), ...Array.from(button.children, bounds), bounds(range)];
        })()"""
        response = request('Runtime.evaluate', session, expression=script, awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in response:
            raise SystemExit(response['result'].get('description', 'Switch snapshot failed'))
        png = request('Page.captureScreenshot', session, format='png',
                      clip=dict(x=20, y=20, width=308, height=58, scale=1))['data']
        return png, response['result']['value']

    def compare(label, expected, actual):
        if expected[0] == actual[0]:
            return
        # Compare RGBA pixels independently of compression and PNG metadata.
        script = """(async images => {
            const canvas = new OffscreenCanvas(308, 58);
            const ctx = canvas.getContext('2d');
            const pixels = [];
            for (const source of images) {
                const image = new Image();
                image.src = 'data:image/png;base64,' + source;
                await image.decode();
                ctx.clearRect(0, 0, 308, 58);
                ctx.drawImage(image, 0, 0);
                pixels.push(new Uint32Array(ctx.getImageData(0, 0, 308, 58).data.buffer));
            }
            let left = 308, right = 0, top = 58, bottom = 0, count = 0;
            pixels[0].forEach((value, i) => {
                if (value === pixels[1][i]) return;
                const x = i % 308, y = Math.floor(i / 308);
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
                count++;
            });
            const sample = pixels.map(data => {
                const rows = [];
                for (let y = top; y <= bottom; y++) {
                    let intensity = 0;
                    for (let x = left; x <= right; x++) intensity += 255 - (data[y * 308 + x] & 255);
                    rows.push(intensity);
                }
                return rows;
            });
            return {count, left, right, top, bottom, sample};
        })""" + '(' + json.dumps([expected[0], actual[0]]) + ')'
        result = request('Runtime.evaluate', session, expression=script, awaitPromise=True, returnByValue=True)
        diff = result['result'].get('value')
        if not diff or diff['count']:
            raise SystemExit(f'{label} pixel mismatch {diff}. Reference {expected[1]}. Recall {actual[1]}')

    # Give the fictional lesson distinct colours, typography and icons so a
    # fallback derived from Skip and Check cannot accidentally pass.
    bank = snapshot("""
        document.querySelector('main').style.marginTop = '120px';
        document.querySelector('#keyboard').click();
        const target = native;
        const skip = document.createElement('button');
        skip.dataset.test = 'player-skip';
        skip.textContent = 'Skip';
        native().before(skip);
        native().style.cssText = 'display:flex;align-items:center;justify-content:center;gap:9px;' +
            'font:700 17px/22px monospace;letter-spacing:1px;text-transform:uppercase;color:#653692;' +
            'background:transparent;border:0;box-shadow:none;padding:4px 0 8px;margin:0;width:max-content;height:50px';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const path = document.createElementNS(svg.namespaceURI, 'path');
        svg.setAttribute('viewBox', '0 0 22 16');
        svg.setAttribute('width', '22');
        svg.setAttribute('height', '16');
        path.setAttribute('fill', 'currentColor');
        path.setAttribute('d', 'M0 0h8v6H0zM12 0h10v6H12zM0 10h22v6H0z');
        svg.append(path);
        native().prepend(svg);
    """)
    keyboard = snapshot("""
        const target = native;
        native().click();
        native().querySelector('path').setAttribute('d', 'M0 0h22v9H0zM4 12h14v4H4z');
    """)
    if bank[0] == keyboard[0]:
        raise SystemExit('The two reference switches produced identical screenshots')
    compare('Use word bank', bank, snapshot("document.querySelector('#bank').click(); const target = reveal;"))
    compare('Use keyboard', keyboard, snapshot(
        "reveal().click(); const target = () => document.querySelector('[data-recall-return]');"))
    print('Both mode switches match the offline reference pixel for pixel')


def set_accent_option(evaluate, wait, name, value):
    evaluate(f"""(() => {{
        const control = document.getElementById('{name}');
        if (control.disabled) throw Error('Disabled {name} setting');
        control.value = {json.dumps(str(value))};
        control.dispatchEvent(new Event('change', {{bubbles: true}}));
    }})()""")
    wait(f"""chrome.storage.local.get('{name}').then(data =>
        data.{name} === {json.dumps(value)} && !document.getElementById('{name}').disabled)""")


def check_native_accents(request, session, evaluate, wait):
    # Recall's own buttons are hidden in this profile. Native keys and
    # the chosen shortcut should still work in the focused answer field.
    def check_row(size):
        wait(f"""fixture.row.lastElementChild.getBoundingClientRect().width === {size} &&
            fixture.row.getBoundingClientRect().width === fixture.field.getBoundingClientRect().width""")
        if not evaluate("""(() => {
            const {field, row} = fixture;
            const {left, right} = field.getBoundingClientRect();
            if (row.scrollWidth > row.clientWidth || row.firstElementChild.offsetTop ===
                row.lastElementChild.offsetTop) return false;
            return [...row.children].every(button => {
                button.scrollIntoView({block: 'nearest'});
                const b = button.getBoundingClientRect();
                return b.left >= left && b.right <= right && button.contains(
                    document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
            });
        })()"""):
            raise SystemExit(f'Native {size} px accent buttons overflowed or were unreachable')

    def press(key, expected, edits):
        code, number = ('F2', 113) if key == 'F2' else ('Backquote', 192)
        request('Input.dispatchKeyEvent', session, type='keyDown', key=key, code=code,
                windowsVirtualKeyCode=number, text=key if len(key) == 1 else '')
        request('Input.dispatchKeyEvent', session, type='keyUp', key=key, code=code, windowsVirtualKeyCode=number)
        state = evaluate("""[fixture.field.value, fixture.field.selectionStart, fixture.field.selectionEnd,
            fixture.edits, document.activeElement === fixture.field]""")
        caret = len('il mercato ' + expected)
        if state != [f'il mercato {expected} qui', caret, caret, edits, True]:
            raise SystemExit(f'Unexpected native accent edit after {key}: {state}')

    check_row(48)
    # Force six rows without remounting the field. All eleven buttons must
    # remain reachable even though only part of the row group fits at once.
    evaluate("fixture.field.style.width = '126px'")
    check_row(48)
    if not evaluate("fixture.row.scrollHeight > fixture.row.clientHeight && fixture.row.scrollTop > 0"):
        raise SystemExit('The narrow native accent row did not provide bounded scrolling')
    evaluate("fixture.field.style.width = '210px'")
    evaluate("fixture.field.focus(); fixture.field.setSelectionRange(12, 12)")
    press('F2', 'è', 1)
    set_accent_option(evaluate, wait, 'accentSize', 28)
    check_row(28)
    set_accent_option(evaluate, wait, 'accentKey', '`')
    press('F2', 'è', 1)
    press('`', 'é', 2)
    press('`', 'e', 3)
    set_accent_option(evaluate, wait, 'accentKey', 'off')
    press('`', 'e`', 4)
    set_accent_option(evaluate, wait, 'accentKey', '`')
    set_accent_option(evaluate, wait, 'accentSize', 32)
    print('Native accent keys wrapped, resized, and respected the saved shortcut and Off setting')


def check_exercise_settings(request, session, evaluate, wait):
    def check_voice_button(field):
        # Never send a trusted microphone click or request permission.
        mic = f"{field}.nextElementSibling?.matches('[data-recall-mic]')"
        if evaluate(mic):
            raise SystemExit('Voice controls appeared before opting in')
        evaluate("document.querySelector('#voice').click()")
        wait(f"{mic} && !document.querySelector('#voice').disabled")
        if not evaluate(f"""(async () => {{
            const host = {field}.nextElementSibling;
            const ui = chrome.dom.openOrClosedShadowRoot(host);
            const button = ui.querySelector('button');
            const paused = () => button.matches(':enabled[aria-pressed=false]') &&
                button.checkVisibility() && button.getAttribute('aria-label') === 'Start voice input' &&
                ui.querySelector('[role=status]').textContent === 'Start voice input';
            if (!paused()) return false;
            let leaked = false;
            const pageShortcut = () => {{ leaked = true; }};
            document.addEventListener('keydown', pageShortcut);
            for (const key of ['Enter', ' ']) {{
                button.dispatchEvent(new KeyboardEvent('keydown', {{key, bubbles: true, composed: true}}));
            }}
            document.removeEventListener('keydown', pageShortcut);
            if (leaked) return false;
            button.click();
            const contexts = await chrome.runtime.getContexts({{contextTypes: ['OFFSCREEN_DOCUMENT']}});
            return paused() && !contexts.length;
        }})()"""):
            raise SystemExit('The microphone failed its idle state or keyboard shortcut checks')
        evaluate("document.querySelector('#voice').click()")
        wait(f"!{mic} && !document.querySelector('#voice').disabled")

    # Exercise the installed speech runtime offline, without loading a model.
    if not evaluate("""(async () => {
        const {pipeline} = await import(chrome.runtime.getURL('vendor/transformers.min.js'));
        const wasm = await fetch(chrome.runtime.getURL('vendor/ort-wasm-simd-threaded.jsep.wasm'));
        return typeof pipeline === 'function' && wasm.ok &&
            (await WebAssembly.compile(await wasm.arrayBuffer())) instanceof WebAssembly.Module;
    })()"""):
        raise SystemExit('The installed speech runtime could not load')

    # Run the installed scripts against a synthetic exercise in this temporary
    # extension page. The popup and exercise share Chrome's real local storage.
    evaluate("""(async () => {
        const scripts = chrome.runtime.getManifest().content_scripts[0];
        for (const file of [...scripts.css, ...scripts.js]) {
            await new Promise((resolve, reject) => {
                const css = file.endsWith('.css');
                const el = document.createElement(css ? 'link' : 'script');
                el.onload = resolve;
                el.onerror = () => reject(new Error('Could not load ' + file));
                if (css) el.rel = 'stylesheet';
                el[css ? 'href' : 'src'] = chrome.runtime.getURL(file);
                document.head.append(el);
            });
        }
        const make = (tag, test, text = '') => {
            const el = document.createElement(tag);
            if (test) el.dataset.test = test;
            el.textContent = text;
            return el;
        };
        const root = make('section', 'challenge challenge-translate');
        const bank = make('div', 'word-bank');
        bank.lang = 'it';
        for (const label of ['il', 'mercato', 'è', 'qui']) {
            bank.append(make('button', 'challenge-tap-token', label));
        }
        root.append(make('h1', 'challenge-header', 'Write this in Italian'),
            make('p', 'hint-sentence', 'The market is here.'), make('div', 'selected-tokens'), bank);
        const next = make('button', 'player-next', 'Check');
        next.disabled = true;
        document.body.prepend(root, next);
        window.fixture = {
            bank, root, next, make,
            get host() { return this.root.querySelector('[data-recall]'); },
            get ui() { return chrome.dom.openOrClosedShadowRoot(this.host); },
            get message() { return this.ui.querySelector('#message').textContent; },
            edit(value) {
                const field = this.ui.querySelector('textarea');
                field.value = value;
                field.dispatchEvent(new Event('input', {bubbles: true}));
            }
        };
    })()""")
    for enabled in (True, False):
        evaluate("document.querySelector('#translations').click()")
        wait("!!fixture.host && !document.querySelector('#translations').disabled")
        if enabled:
            check_voice_button("fixture.ui.querySelector('textarea')")
        evaluate("fixture.edit('il merqato è qui')")
        if evaluate("fixture.message"):
            raise SystemExit('A word hint appeared before Check')
        evaluate("fixture.ui.querySelector('#check').click()")
        wait("!!fixture.message")
        expected = 'Check “merqato”.' if enabled else 'Check your wording.'
        if evaluate("fixture.message") != expected:
            raise SystemExit('Word hints did not respect the popup setting')
        evaluate("fixture.edit('il mercato è qui')")
        if evaluate("fixture.message || fixture.ui.querySelector('textarea').hasAttribute('aria-invalid')"):
            raise SystemExit('Editing did not clear the feedback')
        evaluate("document.querySelector('#translations').click()")
        wait("""!fixture.host && fixture.bank.checkVisibility({visibilityProperty: true}) &&
            !document.querySelector('#translations').disabled""")
        evaluate("document.querySelector('#hints').click()")
        wait("!document.querySelector('#hints').disabled")
    print('Exercise type and word hints respected live popup changes')
    # Exercise types and draft transfer are still switched off in this profile.
    evaluate("""(() => {
        const bank = fixture.bank;
        const root = bank.parentElement;
        const field = fixture.field = document.createElement('textarea');
        field.lang = 'it';
        field.style.width = '210px';
        field.value = 'il mercato e qui';
        root.querySelector('[data-test="hint-sentence"]').lang = 'en';
        const row = fixture.row = document.createElement('div');
        for (const letter of '↑àáèéìíòóùú') row.append(fixture.make('button', '', letter));
        fixture.edits = 0;
        root.addEventListener('input', event => {
            if (event.target === field) fixture.edits++;
        });
        const toggle = document.createElement('button');
        toggle.dataset.test = 'player-toggle-word-bank';
        toggle.onclick = () => { field.remove(); row.remove(); root.append(bank); };
        bank.addEventListener('click', () => { fixture.picked = true; });
        bank.remove();
        root.append(field, row, toggle);
        fixture.toggle = toggle;
    })()""")
    evaluate("document.querySelector('#translations').click()")
    wait("!document.querySelector('#translations').disabled")
    check_voice_button('fixture.field')
    print('Checked the speech runtime and idle voice controls in both answer fields')
    check_native_accents(request, session, evaluate, wait)
    evaluate("fixture.field.value = 'il mercato'; fixture.toggle.click()")
    wait("fixture.bank.isConnected && !fixture.host")
    if evaluate("!!fixture.picked"):
        raise SystemExit('A disabled draft transfer still clicked a tile')
    print('Draft transfer respected the saved preference')

    def press_enter():
        for event in ('rawKeyDown', 'keyUp'):
            request('Input.dispatchKeyEvent', session, type=event, key='Enter', code='Enter',
                    windowsVirtualKeyCode=13)

    # Exercise strict practice with a trusted Enter in this temporary profile.
    # Only the synthetic lesson handles Skip and Continue.
    evaluate("""(() => {
        const {root, bank, next, make} = fixture;
        fixture.toggle.remove();
        const badge = make('span', 'badge');
        root.prepend(badge);
        root.querySelector('h1').textContent = 'Write this in English';
        const prompt = root.querySelector('[data-test="hint-sentence"]');
        prompt.lang = 'it';
        bank.lang = 'en';
        const footer = make('div', 'player-footer');
        const skip = make('button', 'player-skip', 'Skip');
        next.before(footer);
        footer.append(skip, next);
        fixture.feedback = make('p', 'blame blame-incorrect');
        skip.onclick = () => {
            fixture.skips++;
            next.before(fixture.feedback);
            next.textContent = 'Continue';
            next.disabled = false;
        };
        next.onclick = () => { fixture.continued = true; };
        fixture.practice = (title, [question, labels, draft, answer]) => {
            badge.textContent = title;
            prompt.textContent = question;
            bank.replaceChildren(...labels.map(label => make('button', 'challenge-tap-token', label)));
            fixture.feedback.remove();
            fixture.feedback.textContent = answer;
            next.textContent = 'Check';
            next.disabled = true;
            fixture.skips = 0;
            fixture.draft = draft;
        };
    })()""")
    sweater = ('Va bene, il maglione è qui.', ['Okay', 'the', 'dress', 'sweater', 'is', 'here'],
               'Okay, the t-shirt is here', 'Okay, the sweater is here.')
    shirt = ('Anche la maglietta è nera.', ['black', 'also', 'the', 'is', 'T-shirt'],
             'Also the sweater is black', 'Also the T-shirt is black.')
    hat = ('Il cappello è bianco.', ['the', 'hat', 'is', 'white'],
           'The hat is yellow', 'The hat is white.')
    size = ('Il cappello è grande.', ['the', 'hat', 'is', 'large'],
            'The hat is small', 'The hat is large.')
    double = ('Il maglione è bianco.', ['the', 'sweater', 'is', 'white'],
              'The t-shirt is black', 'The sweater is white.')
    colour = (double[0], ['white', 'is', 'sweater', 'the'], 'The sweater is black', double[3])
    price = ('No, il vestito è caro!', ['No', 'the', 'dress', 'is', 'expensive'],
             'no the dress is yellow', 'No, the dress is expensive!')
    for badge, mode, sample in [('PREVIOUS MISTAKE', 'bank', sweater), ('NEW WORD', 'guided', sweater),
                                ('PREVIOUS MISTAKE', 'bank', shirt), ('PREVIOUS MISTAKE', 'bank', hat),
                                ('PREVIOUS MISTAKE', 'bank', double), ('PREVIOUS MISTAKE', 'bank', colour),
                                ('PREVIOUS MISTAKE', 'bank', price), ('NEW WORD', 'guided', size)]:
        evaluate(f"fixture.practice('{badge}', {json.dumps(sample)})")
        if sample == colour:
            # The open definition carries the answer language, while the
            # sentence itself is still unambiguously Italian.
            evaluate("""(() => {
                const line = fixture.root.querySelector('[data-test="hint-sentence"]');
                const token = fixture.make('span', 'hint-token', 'maglione');
                const hint = fixture.make('span', 'hint-tooltip', 'sweater');
                hint.lang = 'en';
                token.append(hint);
                line.replaceChildren('Il ', token, ' è bianco.');
            })()""")
        if sample == price:
            evaluate("""(() => {
                const line = fixture.root.querySelector('[data-test="hint-sentence"]');
                const token = fixture.make('span', 'hint-token', 'caro');
                token.lang = 'it';
                token.tabIndex = 0;
                const tip = fixture.make('span', 'hint-tooltip');
                tip.role = 'tooltip';
                tip.id = 'caro-tip';
                tip.lang = 'en';
                tip.append(fixture.make('span', 'hint-translation', 'expensive'));
                token.setAttribute('aria-describedby', tip.id);
                token.append(tip);
                line.replaceChildren('No, il vestito è ', token, '!');
            })()""")
        for strict in (False, True):
            enabled = json.dumps(strict)
            evaluate(f"""chrome.storage.local.set(Object.fromEntries(Array.from(
                document.querySelectorAll('[role=switch]'), el => [el.id, el.id !== 'strict' || {enabled}])))""")
            wait(f"""fixture.host?.dataset.recall === '{mode}' &&
                document.querySelector('#strict').checked === {enabled} &&
                !document.querySelector('[role=switch]:not(#strict):not(:checked)')""")
            if sample == price:
                evaluate("""fixture.root.querySelector('[data-test="hint-token"]').focus();
                    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))""")
            if sample == colour and strict:
                evaluate("""fixture.edit('The sweater is blaxx');
                    fixture.ui.querySelector('textarea').focus()""")
                press_enter()
                wait('!!fixture.message || fixture.skips || fixture.picked')
                if evaluate('fixture.skips || fixture.picked'):
                    raise SystemExit('An uncertain spelling was penalised before the colour retry')
                evaluate("""fixture.skip = document.querySelector('[data-test="player-skip"]');
                    fixture.skip.disabled = true;
                    fixture.edit(fixture.draft)""")
                press_enter()
                wait('!!fixture.message || fixture.skips || fixture.picked')
                if evaluate('fixture.skips || fixture.picked') or 'Incorrect meaning' not in evaluate('fixture.message'):
                    raise SystemExit('A disabled Skip hid a clear error or caused an unintended submission')
                evaluate('fixture.skip.disabled = false')
            evaluate("""fixture.edit(fixture.draft);
                fixture.field = fixture.ui.querySelector('textarea');
                fixture.field.focus()""")
            press_enter()
            if not strict:
                wait('fixture.skips || fixture.picked || !!fixture.message')
                if evaluate('fixture.skips || fixture.picked || fixture.field.readOnly'):
                    raise SystemExit(f'Strict practice acted while switched off for {sample[0]}')
                if sample == price and evaluate('fixture.message') != 'Check “yellow”.':
                    raise SystemExit('The price error should give a word hint with strict practice off')
        wait('fixture.skips && fixture.host?.hasAttribute("data-recall-graded")')
        # A delayed fallback must not unlock the answer after the grade arrives.
        time.sleep(1.3)
        if evaluate('fixture.feedback.textContent') != sample[3] or not evaluate("""fixture.skips === 1 &&
            !fixture.picked && !fixture.continued &&
            fixture.field.readOnly && fixture.field.value === fixture.draft && !fixture.message &&
            fixture.next.textContent === 'Continue' && !fixture.next.disabled &&
            [fixture.field, fixture.feedback, fixture.next].every(el =>
                el.checkVisibility({visibilityProperty: true, opacityProperty: true}))"""):
            raise SystemExit(f'Strict practice changed the answer or hid feedback for {sample[0]}')
    print('Strict practice requested Skip once and preserved the draft, correction, and Continue')

    # Record Check without issuing a grade, so this trial cannot train the hint model.
    evaluate(f"fixture.practice('PREVIOUS MISTAKE', {json.dumps(hat)})")
    evaluate("""(() => {
        fixture.words = [];
        fixture.checks = [];
        fixture.bank.onclick = ({target}) => {
            fixture.words.push(target.textContent);
            target.disabled = true;
            fixture.next.disabled = false;
        };
        fixture.next.onclick = () => fixture.checks.push(fixture.words.join(' '));
    })()""")
    for typos in (False, True):
        enabled = json.dumps(typos)
        evaluate(f"chrome.storage.local.set({{typos: {enabled}}})")
        wait(f"""fixture.host?.dataset.recall === 'bank' && document.querySelector('#typos').checked === {enabled} &&
            !document.querySelector('[role=switch]:not(#typos):not(:checked)')""")
        evaluate("""fixture.edit('the hat is whiet');
            fixture.ui.querySelector('textarea').focus()""")
        press_enter()
        wait('fixture.skips || fixture.checks.length || !!fixture.message')
        if not typos and not evaluate("""!fixture.skips && !fixture.words.length && !fixture.checks.length &&
            fixture.message === 'Check “whiet”.' && !fixture.ui.querySelector('textarea').readOnly"""):
            raise SystemExit('Strict practice did not leave the spelling mistake for review')
    if evaluate('fixture.skips || fixture.message') or evaluate('fixture.checks') != ['the hat is white']:
        raise SystemExit('Typo correction did not submit the white hat exactly once without Skip')
    print('Strict practice distinguished a spelling mistake from a wrong colour')

    # A checked answer and a site grade are separate events. Repeat the same
    # sentence in fresh exercises, retaining only the temporary profile.
    evaluate("""(() => {
        fixture.snapshot = async () => JSON.stringify((await chrome.storage.local.get('hintModel')).hintModel);
        fixture.lesson = async (prompt, labels) => {
            fixture.practice('PREVIOUS MISTAKE', [prompt, labels, '', '']);
            const previous = fixture.root;
            fixture.root = fixture.make('section', 'challenge challenge-translate');
            fixture.root.append(...previous.children);
            fixture.words = [];
            fixture.checks = [];
            fixture.before = await fixture.snapshot();
            document.body.prepend(fixture.root);
        };
        fixture.hint = async (term, meanings, row) => {
            const {make, root} = fixture;
            const token = make('span', 'hint-token', term);
            token.lang = 'it';
            token.tabIndex = 0;
            const tip = make('div', 'hint-tooltip');
            tip.role = 'tooltip';
            tip.id = term + '-tip';
            token.setAttribute('aria-describedby', tip.id);
            root.querySelector('[data-test="hint-sentence"]').replaceChildren('Il ', token, ' è qui.');
            tip.append(...meanings.map(text => make('div', row, text)));
            document.body.append(tip);
            token.focus();
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            tip.remove();
        };
        fixture.grade = verdict => {
            fixture.feedback.dataset.test = 'blame blame-' + verdict;
            fixture.feedback.textContent = verdict;
            fixture.next.before(fixture.feedback);
            fixture.next.textContent = 'Continue';
        };
    })()""")

    def lesson(prompt, tiles, all_enabled=True):
        evaluate("fixture.root.remove()")
        wait("!fixture.host")
        evaluate(f"fixture.lesson({json.dumps(prompt)}, {json.dumps(tiles.split())})")
        wait("fixture.host?.dataset.recall === 'bank'")
        if all_enabled:
            wait("!document.querySelector('[role=switch]:not(:checked)')")

    def check(draft, trusted=True):
        evaluate(f"""fixture.edit({json.dumps(draft)});
            fixture.ui.querySelector('textarea').focus()""")
        if trusted:
            press_enter()
        else:
            evaluate("fixture.ui.querySelector('#check').click()")
        wait('fixture.skips || fixture.checks.length || !!fixture.message')
        if evaluate('fixture.skips'):
            raise SystemExit(f'Strict practice penalised an uncertain answer: {draft}')

    changed = "fixture.snapshot().then(value => value !== fixture.before)"

    def grade(verdict, learns):
        if evaluate(changed):
            raise SystemExit('The model changed before the site graded the exercise')
        evaluate(f"fixture.grade('{verdict}')")
        wait("fixture.host?.hasAttribute('data-recall-graded')")
        if learns:
            wait(changed)
        elif evaluate(changed):
            raise SystemExit('An untrusted or incorrect answer trained the model')

    for draft in ('No the dress is expensive', 'no the dress is eexpensive'):
        lesson(price[0], ' '.join(price[1]))
        check(draft)
        if evaluate('fixture.checks') != ['No the dress is expensive']:
            raise SystemExit(f'The price answer did not reach Check exactly once: {draft}')
    print('Strict practice distinguished a wrong meaning from a valid price answer and a typo')

    for trusted, verdict in [(False, 'correct'), (True, 'incorrect'), (True, 'correct'), (True, 'correct')]:
        lesson('La tazza è qui.', 'the cup is here')
        check('The vase is here', trusted)
        if not evaluate("!fixture.words.length && !!fixture.message && !/meaning/i.test(fixture.message)"):
            raise SystemExit('An uncertain noun was submitted or learnt too early')
        check('The cup is here', trusted)
        if evaluate('fixture.checks') != ['the cup is here']:
            raise SystemExit('The revised answer did not reach Check exactly once')
        grade(verdict, trusted and verdict == 'correct')
    lesson('La tazza è qui.', 'the cup is here')
    check('The vase is here')
    if not evaluate("!fixture.words.length && !fixture.checks.length && /meaning/i.test(fixture.message)"):
        raise SystemExit('Two graded revisions should give a meaning hint without submitting')
    print('Only trusted, positively graded revisions trained the local meaning hint')

    lesson('Il supermercato è qui.', 'The store is grocery here')
    evaluate("fixture.hint('supermercato', ['store', 'grocery store', 'supermarket'])")
    check('The supermarket is here')
    offer = 'Use “grocery store” for “supermarket”? Press Check again.'
    if evaluate('fixture.words.length || fixture.checks.length') or evaluate('fixture.message') != offer:
        raise SystemExit('A linked tooltip did not offer the complete phrase before selecting tiles')
    press_enter()
    wait('fixture.skips || fixture.checks.length')
    if evaluate('fixture.skips') or evaluate('fixture.checks') != ['The grocery store is here']:
        raise SystemExit('The approved phrase did not select both tiles exactly once')
    grade('incorrect', False)
    print('Confirmed a complete tooltip phrase without learning from an incorrect grade')

    lesson('Il divano è qui.', 'The sofa is here')
    evaluate("fixture.hint('divano', ['sofa', 'couch'], 'hint-translation')")
    check('The couch is here')
    offer = 'Use “sofa” for “couch”? Press Check again.'
    if evaluate('fixture.words.length || fixture.checks.length') or evaluate('fixture.message') != offer:
        raise SystemExit('A new tooltip alternative must ask before selecting tiles')
    press_enter()
    wait('fixture.skips || fixture.checks.length')
    if evaluate('fixture.skips') or evaluate('fixture.checks') != ['The sofa is here']:
        raise SystemExit('The second Check did not apply the approved alternative exactly once')
    grade('correct', True)
    lesson('Il divano è qui.', 'here is The sofa')
    check('The couch is here')
    if evaluate('fixture.checks') != ['The sofa is here']:
        raise SystemExit('The confirmed wording did not survive a shuffled bank without the tooltip')
    print('Confirmed a tooltip alternative and recalled it after a correct grade')

    # Change direction and pause hints. Approved corrections have their own
    # permission and must leave the earlier English entry and hint model intact.
    preferences = evaluate("chrome.storage.local.get(['hints', 'strict', 'learning'])")
    saved = "chrome.storage.local.get({edits: []}).then(data => data.edits)"
    prior = evaluate(saved)
    evaluate("fixture.root.remove()")
    wait("!fixture.host")
    evaluate("""fixture.root.querySelector('h1').textContent = 'Write this in Italian';
        fixture.root.querySelector('[data-test="hint-sentence"]').lang = 'en';
        fixture.bank.lang = 'it';
        fixture.remember = () => Array.from(fixture.root.children, host =>
            chrome.dom.openOrClosedShadowRoot(host)?.querySelector('#remember')).find(Boolean);
        chrome.storage.local.set({learning: true, hints: false, strict: false})""")
    wait("""document.querySelector('#learning').checked && !document.querySelector('#hints').checked &&
        !document.querySelector('#strict').checked && document.querySelector('#personalised').disabled""")
    prompt, answer, draft = 'Now I eat a pear.', 'Ora mangio una pera', 'Ora mangio una mela'
    lesson(prompt, answer, all_enabled=False)
    check(draft)
    if evaluate('fixture.words.length || fixture.checks.length'):
        raise SystemExit('A new Italian correction was applied before approval')
    check(answer)
    if evaluate('fixture.checks') != [answer]:
        raise SystemExit('The revised Italian answer did not reach Check once')
    grade('correct', False)
    wait('!!fixture.remember()')
    if evaluate(saved) != prior:
        raise SystemExit('A correct grade saved a correction without consent')
    evaluate('fixture.remember().focus()')
    for event in ('rawKeyDown', 'keyUp'):
        request('Input.dispatchKeyEvent', session, type=event, key=' ', code='Space', windowsVirtualKeyCode=32)
    wait(f"{saved}.then(edits => edits.length === {len(prior) + 1})")
    edits = evaluate(saved)
    pair = [edits[-1].get(key) for key in ('source', 'target', 'from', 'to')]
    if edits[:-1] != prior or pair != ['en', 'it', 'mela', 'pera'] or not edits[-1].get('scope'):
        raise SystemExit('Saving an Italian correction lost its direction or changed another correction')
    lesson(prompt, 'pera Ora una mangio', all_enabled=False)
    check(draft)
    if evaluate('fixture.checks') != [answer] or evaluate(changed):
        raise SystemExit('The approved Italian correction did not work independently of hints')
    # A saved substitution must not turn a clear vocabulary mistake into
    # a correct answer once the learner turns strict practice back on.
    evaluate("chrome.storage.local.set({strict: true})")
    wait("document.querySelector('#strict').checked")
    lesson(prompt, answer, all_enabled=False)
    evaluate(f"fixture.edit({json.dumps(draft)}); fixture.ui.querySelector('textarea').focus()")
    press_enter()
    wait('fixture.skips || fixture.checks.length || !!fixture.message')
    if not evaluate('fixture.skips === 1 && !fixture.checks.length && !fixture.words.length') or evaluate(changed):
        raise SystemExit('An earlier approved correction overrode strict vocabulary practice')
    evaluate(f'chrome.storage.local.set({json.dumps(preferences)})')
    print('Approved and reused an Italian correction with hints paused, then verified strict practice took precedence')


def check_popup(request, folder, profile):
    version = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))['version']
    print('Browser:', request('Browser.getVersion')['product'])
    extension = request('Extensions.loadUnpacked', path=str(folder))['id']
    url = f'chrome-extension://{extension}/popup.html'
    options = ['translations', 'guided', 'choices', 'syncDrafts', 'contractions', 'typos', 'grammar', 'synonyms']
    defaults = dict(enabled=True, voice=False, native=True, accents=True, strict=False, learning=False, hints=True,
                    personalised=False, **dict.fromkeys(options, True))

    def evaluate(expression):
        response = request('Runtime.evaluate', session, expression=expression,
                           returnByValue=True, awaitPromise=True)
        if 'exceptionDetails' in response:
            raise SystemExit(response['result'].get('description', 'Popup script failed'))
        return response['result'].get('value')

    def wait(condition):
        deadline = time.monotonic() + 10
        while not evaluate(condition):
            if time.monotonic() >= deadline:
                raise SystemExit(f'Popup did not reach expected state: {condition}')
            time.sleep(0.05)

    def popup_layout():
        return evaluate("""(() => {
            const areas = Array.from(document.querySelectorAll('main, [role=tabpanel]:not([hidden])'));
            const footer = document.querySelector('footer').getBoundingClientRect();
            return [document.body.getBoundingClientRect().height, footer.top, footer.height,
                Math.max(...areas.map(el => el.scrollHeight - el.clientHeight)),
                Math.max(...areas.map(el => el.scrollWidth - el.clientWidth))];
        })()""")

    panels = {
        'typing': ['voice', 'native', 'accents', 'syncDrafts', 'translations', 'guided', 'choices'],
        'matching': ['contractions', 'typos', 'grammar', 'synonyms', 'strict'],
        'learning': ['learning', 'hints', 'personalised'],
    }

    def check_tab(name):
        active = evaluate("""(() => {
            const tabs = document.querySelectorAll('[role=tab][aria-selected=true]');
            const panels = document.querySelectorAll('[role=tabpanel]:not([hidden])');
            if (tabs.length !== 1 || panels.length !== 1 ||
                tabs[0].getAttribute('aria-controls') !== panels[0].id) return null;
            const controls = Array.from(document.querySelectorAll('[role=switch]'))
                .filter(el => el.checkVisibility({visibilityProperty: true})).map(el => el.id);
            return [tabs[0].id, controls.sort()];
        })()""")
        if active != ['tab-' + name, sorted(['enabled', *panels[name]])] or popup_layout() != layout:
            raise SystemExit(f'Unexpected {name} tab controls or layout: {active}, {popup_layout()}')

    def select_tab(name):
        evaluate(f"document.querySelector('#tab-{name}').click()")
        check_tab(name)

    session = open_page(request, url)
    wait("document.readyState === 'complete' && !!document.querySelector('#enabled:enabled')")
    manifest = evaluate('chrome.runtime.getManifest()')
    if (evaluate('chrome.runtime.id') != extension or manifest['version'] != version
            or manifest['name'] != 'Recall for Duolingo'
            or manifest['action']['default_popup'] != 'popup.html'):
        raise SystemExit('Unexpected installed extension or popup')
    if not evaluate("document.querySelector('header img').naturalWidth === 48"):
        raise SystemExit('Popup icon failed to load')
    settings = evaluate("""Object.fromEntries(Array.from(document.querySelectorAll('[role=switch]:enabled'),
        el => [el.id, el.checked]))""")
    if settings != defaults or evaluate('chrome.storage.local.get(null)') != {}:
        raise SystemExit('Expected default controls and empty local storage')
    accents = """['accentKey', 'accentSize'].map(id => {
        const el = document.getElementById(id);
        return el.checkVisibility() && !el.disabled ? el.value : null;
    })"""
    if evaluate(accents) != ['`', '32']:
        raise SystemExit('Unexpected initial accent shortcut or button size')
    if not evaluate("document.querySelector('#saved').hidden && !document.querySelector('#edits li')"):
        raise SystemExit('Unexpected saved correction in a fresh profile')
    if not evaluate("document.querySelector('#clear-hints').hidden"):
        raise SystemExit('Unexpected hint history in a fresh profile')
    if evaluate("!document.querySelector('#history').hidden || !!document.querySelector('#status').textContent"):
        raise SystemExit('Unexpected prompt or open history in a fresh profile')
    layout = popup_layout()
    if layout[0] > 600 or any(layout[3:]):
        raise SystemExit(f'The popup requires scrolling: {layout}')
    check_tab('typing')
    print(f'Profile {profile}: installed Recall {version}, checked popup, icon and defaults')
    if profile == 2:
        return extension

    evaluate("document.querySelector('#tab-typing').focus()")
    for key, code, name in [('ArrowRight', 39, 'matching'), ('End', 35, 'learning'),
                            ('ArrowLeft', 37, 'matching'), ('Home', 36, 'typing')]:
        for event in ('rawKeyDown', 'keyUp'):
            request('Input.dispatchKeyEvent', session, type=event, key=key, code=key, windowsVirtualKeyCode=code)
        if evaluate('document.activeElement.id') != 'tab-' + name:
            raise SystemExit(f'{key} did not move focus to the {name} tab')
        check_tab(name)
    for enabled in (True, False):
        evaluate("document.querySelector('#voice').click()")
        wait("!document.querySelector('#voice').disabled")
        if evaluate("chrome.storage.local.get(null)") != {'voice': enabled}:
            raise SystemExit('The voice switch should save only the preference')
        check_tab('typing')
    evaluate("document.querySelector('#accents').click()")
    wait("!document.querySelector('#accents').disabled")
    if evaluate("chrome.storage.local.get('accents')") != {'accents': False}:
        raise SystemExit('Setting did not persist')
    tip = "document.querySelector('#tip').checkVisibility({visibilityProperty: true})"
    if evaluate(tip) or not evaluate("!!document.querySelector('#status[role=status]').textContent"):
        raise SystemExit('The save notice did not replace the footer tip')
    for scheme in ('light', 'dark'):
        request('Emulation.setEmulatedMedia', session, features=[dict(name='prefers-color-scheme', value=scheme)])
        if not evaluate(f"matchMedia('(prefers-color-scheme: {scheme})').matches") or popup_layout() != layout:
            raise SystemExit(f'The {scheme} save notice moved the footer or added a scrollbar')
    request('Emulation.setEmulatedMedia', session, features=[])
    wait(tip)
    if popup_layout() != layout:
        raise SystemExit('Restoring the tip changed the popup layout')
    set_accent_option(evaluate, wait, 'accentKey', 'F2')
    set_accent_option(evaluate, wait, 'accentSize', 48)
    for name in ('typing', 'matching'):
        select_tab(name)
        for key in panels[name]:
            if key in options:
                evaluate(f"document.getElementById('{key}').click()")
    restored = f"{json.dumps(options)}.every(id => document.getElementById(id).matches(':enabled:not(:checked)'))"
    wait(restored)
    # Leave one sample correction in this profile without using a real lesson.
    evaluate("""chrome.storage.local.set({
        edits: [{from: 'in', to: 'at', before: '', after: 'the school'}]
    })""")
    session = open_page(request, url)
    wait("""!!document.querySelector('#accents:enabled:not(:checked)') &&
        !!document.querySelector('#saved:not([hidden])') &&
        document.querySelector('#edits span')?.textContent === 'in the school → at the school'""")
    if evaluate(f"chrome.storage.local.get({json.dumps(options)})") != dict.fromkeys(options, False):
        raise SystemExit('Exercise, draft, or matching preferences did not persist')
    if not evaluate(restored):
        raise SystemExit('Reopening the popup did not restore the saved preferences')
    if evaluate(accents) != ['F2', '48']:
        raise SystemExit('Reopening the popup did not restore the accent controls')
    check_tab('typing')
    select_tab('matching')
    select_tab('learning')
    evaluate("document.querySelector('#review').click()")
    wait("document.querySelector('#history #edits li')?.checkVisibility()")
    if popup_layout() != layout:
        raise SystemExit('Reviewing a saved correction changed the popup layout')
    evaluate("document.querySelector('#back').click()")
    check_tab('learning')
    print('Checked popup tabs, keyboard navigation, saved preferences and correction history')

    # Use synthetic counts to check the real popup without a lesson or network.
    toggle = "document.querySelector('#personalised')"
    hints = "document.querySelector('#hints')"
    clear = "document.querySelector('#clear-hints')"
    sample = """chrome.storage.local.get({hintGeneration: ''}).then(({hintGeneration}) =>
        chrome.storage.local.set({hintEpoch: hintGeneration, hintModel: [['ab39c517e2a1cd45', 3]]}))"""
    evaluate(f'{toggle}.click()')
    wait(f'!{toggle}.disabled && {toggle}.checked')
    evaluate(sample)
    wait(f'!{clear}.hidden && !{clear}.disabled')
    evaluate(f'{toggle}.click()')
    wait(f'!{toggle}.disabled && !{toggle}.checked')
    session = open_page(request, url)
    wait(f"!!document.querySelector('#personalised:enabled:not(:checked)') && !{clear}.hidden")
    select_tab('learning')
    evaluate(f'{toggle}.click()')
    wait(f'!{toggle}.disabled && {toggle}.checked')
    evaluate(f'{hints}.click()')
    wait(f'!{hints}.disabled && !{hints}.checked && {toggle}.disabled && {toggle}.checked')
    if popup_layout() != layout:
        raise SystemExit('The longer pause message changed the popup layout')
    session = open_page(request, url)
    wait(f"!!document.querySelector('#hints:enabled:not(:checked)') && {toggle}.disabled && {toggle}.checked")
    select_tab('learning')
    if not evaluate(f"!{clear}.hidden && !{clear}.disabled && !document.querySelector('#paused').hidden"):
        raise SystemExit('Paused hints should still allow clearing history')
    evaluate(f'{clear}.click()')
    wait(f'{clear}.hidden && !{clear}.disabled')
    stored = evaluate('chrome.storage.local.get(null)')
    if (stored.get('hintModel') != [] or not stored.get('hintGeneration') or stored.get('personalised') is not True
            or stored.get('hints') is not False
            or len(stored.get('edits', [])) != 1):
        raise SystemExit('Clearing hint history changed unrelated data or left stale hints')
    # Keep history and the enabled preference in profile one during the isolation check.
    evaluate(f'{hints}.click()')
    wait(f'!{hints}.disabled && {hints}.checked && !{toggle}.disabled && {toggle}.checked')
    evaluate(sample)
    wait(f'!{clear}.hidden')
    seeded = evaluate('chrome.storage.local.get(null)')
    if not seeded.get('personalised') or seeded.get('hintEpoch') != stored['hintGeneration']:
        raise SystemExit('Expected active sample history in the first profile')
    print('Personalised hints enabled, paused, cleared, and re-enabled')
    check_exercise_settings(request, session, evaluate, wait)
    return extension


def timeout(*_):
    raise SystemExit('Browser checks timed out after 120 seconds')


@contextmanager
def temporary_profile():
    profile = tempfile.TemporaryDirectory()
    try:
        yield profile.name
    finally:
        # A Chrome helper can finish a last write as the profile is removed.
        deadline = time.monotonic() + 3
        while True:
            try:
                profile.cleanup()
                break
            except OSError as error:
                if error.errno != errno.ENOTEMPTY or time.monotonic() >= deadline:
                    raise
                time.sleep(0.1)


@contextmanager
def browser(installing=False, window_size='1280,900'):
    chrome = os.getenv('CHROME_BIN') or shutil.which('google-chrome') or shutil.which('chromium')
    if not chrome:
        raise SystemExit('Install Chrome or Chromium, or set CHROME_BIN')
    with temporary_profile() as profile:
        # Chrome expects the two pipe ends on descriptors 3 and 4.
        command = ['sh', '-c', 'exec "$@" 3<&0 4>&1 </dev/null >/dev/null', 'sh',
                   chrome, '--headless', '--remote-debugging-pipe', '--no-first-run',
                   '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND',
                   f'--window-size={window_size}', f'--user-data-dir={profile}', 'about:blank']
        if installing:
            # Restrict extension debugging to this temporary profile and private pipe.
            command.insert(-1, '--enable-unsafe-extension-debugging')
        with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as process:
            try:
                request = connection(process)
                yield request
                request('Browser.close')
                process.wait(timeout=10)
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()


def install(asset):
    # Never load code from an archive that differs from the reviewed checkout.
    source = Path(__file__).resolve().parents[1] / 'extension'
    files = {p.relative_to(source).as_posix(): p for p in source.rglob('*') if p.is_file()}
    data = asset.read_bytes()
    with tempfile.TemporaryDirectory() as directory, ZipFile(BytesIO(data)) as archive:
        if sorted(archive.namelist()) != sorted(files):
            raise SystemExit('Unexpected file list in installation ZIP')
        for name, path in files.items():
            if (archive.getinfo(name).file_size != path.stat().st_size
                    or archive.read(name) != path.read_bytes()):
                raise SystemExit(f'Unexpected file contents in installation ZIP: {name}')
        folder = Path(directory).resolve()
        archive.extractall(folder)
        print('Installation ZIP SHA-256:', hashlib.sha256(data).hexdigest())
        # Keep the first profile open and populated while checking the second.
        with browser(installing=True) as first:
            extension = check_popup(first, folder, 1)
            with browser(installing=True) as second:
                if check_popup(second, folder, 2) != extension:
                    raise SystemExit('Expected the same extension ID in both profiles')
                manifest = json.loads(archive.read('manifest.json'))
                check_sites(second, manifest['content_scripts'][0]['matches'])
        print('Profile isolation passed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install', type=Path, metavar='ZIP', help='check the installation ZIP')
    args = parser.parse_args()
    signal.signal(signal.SIGALRM, timeout)
    signal.alarm(120)
    if args.install:
        install(args.install)
    else:
        for size in ('1280,900', '800,600'):
            print('Lesson window:', size)
            with browser(window_size=size) as request:
                lessons(request)
