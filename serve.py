# Serves Tech World on http://localhost:8765, telling the browser never to keep old copies of the files,
# so a normal refresh always shows the latest version.
#
# It also answers the room server's two calls (/api/room and /api/signal), the same as the Vercel functions in api/,
# but kept in memory, so "Together" mode works on your own network without Vercel.
#
#   python serve.py          only this computer (http://localhost:8765)
#   python serve.py --lan    also other computers on your Wi-Fi (Windows may ask to allow Python through the firewall)
import functools
import http.server
import json
import os
import random
import re
import secrets
import socket
import sys
import threading
import time
from urllib.parse import parse_qs, urlparse

PORT = 8765
ROOM_TTL = 6 * 3600
MAIL_TTL = 600
MAX_MSG = 16 * 1024
CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'  # no 0/O or 1/I/L to mix up when read out loud

rooms = {}   # code -> {'host', 'key', 'cap', 'at'}
mail = {}    # (code, id) -> {'msgs': [...], 'at'}
lock = threading.Lock()


def clean_code(c):
    return re.sub(r'[^A-Z0-9]', '', str(c or '').upper())[:8]


def clean_id(c):
    return re.sub(r'[^a-z0-9-]', '', str(c or ''))[:24]


def random_id(prefix):
    return prefix + secrets.token_hex(8)


def is_host_key(room, key):
    # the host's id is no proof: everyone who joins is told it
    return secrets.compare_digest(room['key'].encode(), str(key or '').encode())


def sweep():
    now = time.time()
    for code in [c for c, r in rooms.items() if now - r['at'] > ROOM_TTL]:
        del rooms[code]
    for key in [k for k, m in mail.items() if now - m['at'] > MAIL_TTL or k[0] not in rooms]:
        del mail[key]


def room_call(body):
    op = body.get('op')
    with lock:
        sweep()
        if op == 'create':
            try:
                cap = max(2, min(50, int(body.get('cap') or 30)))
            except (TypeError, ValueError):
                cap = 30
            code = ''.join(random.choice(CODE_CHARS) for _ in range(5))
            while code in rooms:
                code = ''.join(random.choice(CODE_CHARS) for _ in range(5))
            host, key = random_id('h'), secrets.token_hex(24)
            rooms[code] = {'host': host, 'key': key, 'cap': cap, 'at': time.time()}
            return 200, {'code': code, 'id': host, 'key': key, 'cap': cap}
        code = clean_code(body.get('code'))
        room = rooms.get(code)
        if not room:
            return 404, {'error': 'no-room', 'detail': 'No room with that code (it may have ended).'}
        if op == 'join':
            return 200, {'id': random_id('p'), 'host': room['host'], 'cap': room['cap']}
        if op == 'close':
            if not is_host_key(room, body.get('key')):
                return 403, {'error': 'not-host'}
            del rooms[code]
            return 200, {'ok': True}
    return 400, {'error': 'bad-op'}


def signal_post(body):
    code, to = clean_code(body.get('code')), clean_id(body.get('to'))
    text = json.dumps(body.get('msg'))
    if not code or not to or len(text) > MAX_MSG:
        return 400, {'error': 'bad-request'}
    with lock:
        if code not in rooms:
            return 404, {'error': 'no-room', 'detail': 'The room has ended.'}
        box = mail.setdefault((code, to), {'msgs': [], 'at': 0})
        box['msgs'] = (box['msgs'] + [body.get('msg')])[-50:]
        box['at'] = time.time()
    return 200, {'ok': True}


def signal_get(query, key):
    code, pid = clean_code(query.get('code', [''])[0]), clean_id(query.get('id', [''])[0])
    if not code or not pid:
        return 400, {'error': 'bad-request'}
    with lock:
        sweep()
        room = rooms.get(code)
        if not room:
            return 404, {'error': 'no-room', 'detail': 'The room has ended.'}
        if pid == room['host'] and not is_host_key(room, key):
            return 403, {'error': 'not-host'}
        box = mail.pop((code, pid), None)
    return 200, {'msgs': box['msgs'] if box else []}


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_json(self, status, data):
        raw = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == '/api/signal':
            self.send_json(*signal_get(parse_qs(url.query), self.headers.get('X-Room-Key')))
        elif url.path.startswith('/api/'):
            self.send_json(405, {'error': 'method'})
        else:
            super().do_GET()

    def do_POST(self):
        url = urlparse(self.path)
        try:
            length = min(int(self.headers.get('Content-Length') or 0), MAX_MSG * 2)
            body = json.loads(self.rfile.read(length) or b'{}')
            if not isinstance(body, dict):
                raise ValueError('not an object')
        except ValueError:
            self.send_json(400, {'error': 'bad-json'})
            return
        if url.path == '/api/room':
            self.send_json(*room_call(body))
        elif url.path == '/api/signal':
            self.send_json(*signal_post(body))
        else:
            self.send_json(404, {'error': 'not-found'})

    def log_message(self, fmt, *args):
        # the mailbox is checked every few seconds: keep those calls out of the window
        if args and '/api/signal' in str(args[0]):
            return
        super().log_message(fmt, *args)


class Server(http.server.ThreadingHTTPServer):
    # the page asks for over a hundred files at once. Python lets only 5 connections wait, so a busy computer refused
    # some of them, and one missing file stops the whole page
    request_queue_size = 256


def lan_address():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('10.255.255.255', 1))  # nothing is sent: this only picks the network card in use
            return s.getsockname()[0]
    except OSError:
        return None


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    lan = '--lan' in sys.argv
    handler = functools.partial(NoCacheHandler, directory=here)
    with Server(('0.0.0.0' if lan else '127.0.0.1', PORT), handler) as server:
        print(f'Tech World is running at http://localhost:{PORT}  (close this window or press Ctrl+C to stop)')
        if lan:
            ip = lan_address() or "<this computer's address>"
            print(f'Others on your Wi-Fi can open http://{ip}:{PORT}')
        server.serve_forever()
