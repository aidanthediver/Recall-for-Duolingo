"""Run the offline lesson checks with headless Chrome on Linux."""

import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import tempfile
import time


def run(browser):
    # The lesson UI needs real animation frames. Poll the same summary a
    # person sees, using Chrome's private pipe instead of a debugging port.
    def request(method, **params):
        message = dict(id=1, method=method, params=params)
        if session:
            message['sessionId'] = session
        browser.stdin.write(json.dumps(message).encode() + b'\0')
        browser.stdin.flush()
        while True:
            while b'\0' not in data:
                chunk = browser.stdout.read1(65536)
                if not chunk:
                    raise SystemExit('Chrome exited before the checks completed')
                data.extend(chunk)
            end = data.index(0)
            response = json.loads(data[:end])
            del data[:end + 1]
            if 'id' in response:  # Ignore asynchronous browser events.
                if 'error' in response:
                    raise SystemExit(response['error']['message'])
                return response['result']

    data = bytearray()
    session = None
    url = Path(__file__).resolve().with_name('browser.html').as_uri()
    target = request('Target.createTarget', url='about:blank')['targetId']
    session = request('Target.attachToTarget', targetId=target, flatten=True)['sessionId']
    request('Page.navigate', url=url)
    while True:
        check = request('Runtime.evaluate', returnByValue=True, expression="""({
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
            return
        time.sleep(0.25)


def timeout(*_):
    raise SystemExit('Offline lesson checks timed out after 120 seconds')


if __name__ == '__main__':
    chrome = os.getenv('CHROME_BIN') or shutil.which('google-chrome') or shutil.which('chromium')
    if not chrome:
        raise SystemExit('Install Chrome or Chromium, or set CHROME_BIN')
    with tempfile.TemporaryDirectory() as profile:
        # Chrome expects the two pipe ends on descriptors 3 and 4.
        command = ['sh', '-c', 'exec "$@" 3<&0 4>&1 </dev/null >/dev/null', 'sh',
                   chrome, '--headless', '--remote-debugging-pipe', '--no-first-run',
                   '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND',
                   '--window-size=1280,900', f'--user-data-dir={profile}', 'about:blank']
        with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as process:
            signal.signal(signal.SIGALRM, timeout)
            signal.alarm(120)
            try:
                run(process)
            finally:
                signal.alarm(0)
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
