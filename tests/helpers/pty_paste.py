#!/usr/bin/env python3
"""Simulate pasting a script into an interactive shell through a real pseudo-terminal.

usage: BRACKET=0|1 python3 pty_paste.py <script-file> <shell> [args...]   (stdin from /dev/null)

BRACKET=1 sends the script as one bracketed paste (modern terminals); BRACKET=0 sends it as
plain text, which is what terminals without bracketed paste do. Like a terminal emulator, a
reader thread drains the shell's output continuously while the main thread writes (blocking)
to the pty. A marker command is appended; we wait for its output, then exit. The transcript
goes to stdout. Exit code 3 = the marker never appeared (timeout).
"""
import os
import pty
import sys
import threading
import time

script = open(sys.argv[1]).read().rstrip('\n')
shell = sys.argv[2:]
bracketed = os.environ.get('BRACKET') == '1'
timeout = float(os.environ.get('PASTE_TIMEOUT', '120'))

pid, fd = pty.fork()
if pid == 0:
    os.environ['PS1'] = 'PROMPT$ '
    os.environ['PROMPT'] = 'PROMPT$ '
    os.execvp(shell[0], shell)

out = bytearray()
lock = threading.Lock()


def reader():
    while True:
        try:
            chunk = os.read(fd, 65536)
        except OSError:
            return
        if not chunk:
            return
        with lock:
            out.extend(chunk)


def wait_for(token, t):
    end = time.time() + t
    while time.time() < end:
        with lock:
            if token in out:
                return True
        time.sleep(0.05)
    return False


threading.Thread(target=reader, daemon=True).start()
wait_for(b'PROMPT$ ', 10)

# The marker is split in the command so the echoed input doesn't match it.
payload = (script + '\necho __PASTE_""DONE__').replace('\n', '\r').encode()
if bracketed:
    payload = b'\x1b[200~' + payload + b'\x1b[201~\r'


def write_all(data):
    while data:
        n = os.write(fd, data)
        data = data[n:]


def writer():
    try:
        if bracketed:
            write_all(payload)
        else:
            # Plain paste, paced per line. macOS ptys drop input beyond ~1 KB when the shell
            # doesn't read it fast enough (Linux blocks the writer instead), so pace it.
            for line in payload.split(b'\r'):
                write_all(line + b'\r')
                time.sleep(0.05)
    except OSError:
        return


threading.Thread(target=writer, daemon=True).start()
ok = wait_for(b'__PASTE_DONE__', timeout)
try:
    os.write(fd, b'exit\r')
except OSError:
    pass
time.sleep(0.3)
with lock:
    sys.stdout.write(out.decode(errors='replace'))
sys.exit(0 if ok else 3)
