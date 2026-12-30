#!/usr/bin/env python3
"""Phones as Wii Remotes in Dolphin, or in another game that reads DSU controllers: talvera.site/pages/telecomando.php talks to this program, this program talks to the game.

    python telecomandi.py                (python3 on Linux) keep it running while you play
    python telecomandi.py --no-dolphin   the same, for other games: it leaves the settings of Dolphin alone
    python telecomandi.py --dolphin      first sets Dolphin up for four phones (close Dolphin before; the old files are kept as *.before-phones)
                                         if it does not find Dolphin, write after it the folder with Dolphin.ini

Only this computer can reach it (127.0.0.1): the page on port 26761 (WebSocket), the game on port 26760 (DSU, the "cemuhook" protocol,
https://v1993.github.io/cemuhook-protocol/). Python 3.9 or later, nothing to install.
"""
import asyncio
import base64
import configparser
import hashlib
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

PAGE_PORT, DSU_PORT = 26761, 26760
OURS = re.compile(r"https://(prova\.)?talvera\.site|http://(localhost|127\.0\.0\.1)(:\d+)?")
QUIET = 1.0   # seconds without news of a phone: its buttons are let go
SHORT = 0.05  # seconds a button stays down at least: after a hitch of the network a quick tap comes whole at once, and a game that looks 60 times a second would miss it
FORGET = 5.0  # seconds without a request: that Dolphin is gone
# One phone, as the page sends it: player 0-3, running number, buttons, acceleration in g and rotation in degrees a second (x right, y to the top, z out of the screen),
# stick of the Nunchuk (right and up are positive), pointer on the screen (0-65535, from the left and from the bottom), roll (127 = 90 degrees to the right).
# The phone works the pointer out: Dolphin would add up the rotations, and lose the slow ones and those that arrive late.
PHONE = struct.Struct("<BIH6f2b2Hb")
A, B, ONE, TWO, MINUS, PLUS, HOME, UP, DOWN, LEFT, RIGHT, CENTER, C, Z, NUNCHUK = (1 << n for n in range(15))


class Pad:
    def __init__(self):
        self.on, self.seen, self.count, self.buttons = False, 0.0, 0, 0
        self.fingers, self.since = 0, {}  # what the phone says is down, and when each button went down
        self.rest()

    def rest(self):
        self.buttons = self.buttons & NUNCHUK  # it stays attached: games stop when it goes
        self.fingers = self.buttons
        self.motion, self.stick = (0.0, 0.0, 1.0, 0.0, 0.0, 0.0), (0, 0)  # flat on a table
        self.aim, self.roll = (32768, 32768), 0

    def press(self, fingers, now):
        """The buttons for the game: those down, and those let go too soon for it to have seen them."""
        for bit in (1 << i for i in range(15)):
            if fingers & bit and not self.fingers & bit:
                self.since[bit] = now
        self.fingers = fingers
        self.buttons = fingers | sum(bit for bit, when in self.since.items() if now - when < SHORT and bit != NUNCHUK)


pads = [Pad() for _ in range(4)]
updated = False  # this time it has changed the settings of Dolphin
clients = {}  # address of a Dolphin -> {pad: time of its last request}
server_id = int.from_bytes(os.urandom(4), "little")


def message(kind, body):
    """A packet of the server: its checksum is worked out with zeros in its own place."""
    packet = bytearray(struct.pack("<4sHHIII", b"DSUS", 1001, len(body) + 4, 0, server_id, kind) + body)
    packet[8:12] = struct.pack("<I", zlib.crc32(packet))
    return bytes(packet)


def about(n):
    # number, state (2 = connected), model (2 = full gyroscope), connection (2 = Bluetooth), address, battery (5 = full)
    return struct.pack("<BBBB6sB", n, 2, 2, 2, bytes((2, 0, 0, 0, 0, n + 1)), 5) if pads[n].on else struct.pack("<BBBB6sB", n, 0, 0, 0, bytes(6), 0)


def pad_data(n):
    pad = pads[n]
    pad.count += 1
    tremble = .002 if pad.count & 1 else -.002  # with perfectly still numbers Dolphin loses the pointer (seen with 2412)
    b, (ax, ay, az, gx, gy, gz) = pad.buttons, (v + tremble for v in pad.motion)
    held = lambda *bits: bytes(255 if b & bit else 0 for bit in bits)
    first = sum(value for bit, value in ((LEFT, 128), (DOWN, 64), (RIGHT, 32), (UP, 16), (PLUS, 8), (NUNCHUK, 4), (C, 2), (MINUS, 1)) if b & bit)
    second = sum(value for bit, value in ((ONE, 128), (A, 64), (B, 32), (TWO, 16)) if b & bit)
    x, y = pad.aim
    return message(0x100002, about(n) + struct.pack("<BIBBBB4B", 1, pad.count & 0xFFFFFFFF, first, second, bool(b & HOME), bool(b & Z), *(max(0, 128 + v) for v in pad.stick), 128 + pad.roll, 128)
                   + held(LEFT, DOWN, RIGHT, UP, ONE, A, B, TWO) + bytes((y >> 8, x >> 8, y & 255, x & 255)) + bytes(12)
                   # Dolphin: up is -y, left is +x, forward is +z; pitch up, yaw right and roll right are positive
                   + struct.pack("<Q6f", time.monotonic_ns() // 1000, -ax, -az, ay, gx, -gz, gy))


class Dsu(asyncio.DatagramProtocol):
    def connection_made(self, transport):
        self.transport = transport

    def datagram_received(self, data, address):
        if len(data) < 20 or data[:4] != b"DSUC":
            return
        kind, body = struct.unpack_from("<I", data, 16)[0], data[20:]
        if kind == 0x100000:
            self.transport.sendto(message(kind, struct.pack("<H", 1001)), address)
        elif kind == 0x100001 and len(body) >= 4:
            for n in body[4:4 + min(4, max(0, struct.unpack_from("<i", body)[0]))]:
                if n < 4:
                    self.transport.sendto(message(kind, about(n) + b"\0"), address)
        elif kind == 0x100002 and len(body) >= 8:
            if address not in clients:
                print("The game is listening.")
            wanted = [body[1]] if body[0] & 1 else [n for n in range(4) if body[0] & 2 and body[2:8] == about(n)[4:10]] if body[0] else range(4)
            for n in wanted:
                if n < 4:
                    clients.setdefault(address, {})[n] = time.monotonic()

    def error_received(self, error):
        pass  # a Dolphin that has just been closed

    def tell(self, n):
        if not pads[n].on:
            return
        packet = pad_data(n)
        for address, asked in clients.items():
            if n in asked:
                self.transport.sendto(packet, address)


def addresses():
    """The addresses of this computer at home: the page gives them to the phones, as browsers hide them."""
    found = set()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))  # sends nothing: it only chooses the way out
            found.add(s.getsockname()[0])
    except OSError:
        pass
    try:
        found.update(a[4][0] for a in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET))
    except OSError:
        pass
    if shutil.which("ip"):
        found.update(re.findall(r"inet ([\d.]+)", subprocess.run(["ip", "-4", "-o", "addr"], capture_output=True, text=True).stdout))
    return sorted(a for a in found if not a.startswith("127."))


async def frame(reader):
    """One message of the page: (kind, bytes). The page's are short, whole and masked, as browsers send them."""
    first, second = await reader.readexactly(2)
    size = second & 127
    if not second & 128 or size > 125:
        raise ValueError("not one of ours")
    mask, data = await reader.readexactly(4), await reader.readexactly(size)
    return first & 15, bytes(c ^ mask[i % 4] for i, c in enumerate(data))


async def page(reader, writer, dsu):
    mine = set()
    try:
        head = (await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 5)).decode("latin-1")
        headers = {k.strip().lower(): v.strip() for k, _, v in (line.partition(":") for line in head.split("\r\n")[1:])}
        if not OURS.fullmatch(headers.get("origin", "")) or "sec-websocket-key" not in headers:
            writer.write(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            return
        accept = base64.b64encode(hashlib.sha1((headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        writer.write(f"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n".encode())
        hello = json.dumps({"v": 3, "again": updated, "ips": addresses()[:8]}).encode()
        writer.write(bytes((0x81, 126)) + struct.pack(">H", len(hello)) + hello if len(hello) > 125 else bytes((0x81, len(hello))) + hello)
        print("The page is connected.")
        while True:
            kind, data = await frame(reader)
            if kind == 8:
                return
            if kind == 9:
                writer.write(bytes((0x8A, len(data))) + data)
            elif kind == 2 and len(data) == PHONE.size:
                n, _, buttons, *motion, x, y, right, up, roll = PHONE.unpack(data)
                if n < 4 and all(abs(v) < 1e5 for v in motion):  # false for "not a number" too
                    pad = pads[n]
                    if not pad.on:
                        print(f"Player {n + 1} is here.")
                    mine.add(n)
                    pad.aim, pad.roll = (right, up), max(-127, roll)
                    pad.on, pad.seen, pad.motion, pad.stick = True, time.monotonic(), tuple(motion), (x, y)
                    pad.press(buttons, pad.seen)
                    dsu.tell(n)
    except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ConnectionError, ValueError):
        pass
    finally:
        for n in mine:
            pads[n].on = False
            pads[n].rest()
        if mine:
            print("The page was closed.")
        writer.close()


REMOTE = {
    "Source": "1", "Buttons/A": "Cross", "Buttons/B": "Circle", "Buttons/1": "Square", "Buttons/2": "Triangle", "Buttons/-": "Share", "Buttons/+": "Options",
    "Buttons/Home": "PS",
    # The pointer: two bytes on each axis, twice their value minus one. The roll goes to Dolphin too, or games lose the pointer when the remote is not level
    "IR/Right": "(`L1` * 512 + `L2` * 2) / 257", "IR/Left": "1", "IR/Up": "(`R1` * 512 + `R2` * 2) / 257", "IR/Down": "1", "IMUIR/Enabled": "False",
    "IR/Total Yaw": "25.", "IR/Total Pitch": "20.", "Tilt/Left": "`Right X-`", "Tilt/Right": "`Right X+`", "Tilt/Angle": "90.",
    "IMUGyroscope/Dead Zone": "0.", "IMUGyroscope/Calibration Period": "0.",
    "D-Pad/Up": "`Pad N`", "D-Pad/Down": "`Pad S`", "D-Pad/Left": "`Pad W`", "D-Pad/Right": "`Pad E`",
    **{f"IMUAccelerometer/{way}": f"`Accel {way}`" for way in ("Up", "Down", "Left", "Right", "Forward", "Backward")},
    **{f"IMUGyroscope/{way}": f"`Gyro {way}`" for way in ("Pitch Up", "Pitch Down", "Roll Left", "Roll Right", "Yaw Left", "Yaw Right")},
    # The phone attaches and detaches the Nunchuk while the game runs: 0 = nothing, 1 = Nunchuk. One phone is both hands: its motion goes to both
    "Extension": "`R3`", "Nunchuk/Buttons/C": "L3", "Nunchuk/Buttons/Z": "`Touch Button`",
    "Nunchuk/Stick/Up": "`Left Y+`", "Nunchuk/Stick/Down": "`Left Y-`", "Nunchuk/Stick/Left": "`Left X-`", "Nunchuk/Stick/Right": "`Left X+`",
    **{f"Nunchuk/IMUAccelerometer/{way}": f"`Accel {way}`" for way in ("Up", "Down", "Left", "Right", "Forward", "Backward")},
}


def folders():
    home, data = Path.home(), Path(os.environ.get("APPDATA") or "/nowhere")
    usual = [Path(os.environ.get("XDG_CONFIG_HOME") or home / ".config") / "dolphin-emu", home / ".var/app/org.DolphinEmu.dolphin-emu/config/dolphin-emu",
             home / "Documents/Dolphin Emulator/Config", home / "OneDrive/Documents/Dolphin Emulator/Config", data / "Dolphin Emulator/Config",
             home / "Library/Application Support/Dolphin/Config"]
    return [d for d in usual if (d / "Dolphin.ini").is_file()]


def update_dolphin():
    """The folders set up by an older version of this program, where the pointer would not work, get the settings of this one."""
    global updated
    for d in folders():
        text = f.read_text(encoding="utf-8", errors="replace") if (f := d / "WiimoteNew.ini").is_file() else ""
        if "DSUClient/0/Phones" in text and REMOTE["IR/Right"] not in text:
            set_up_dolphin(d)
            updated = True
            print("If Dolphin was open, close it and open it again.")


def set_up_dolphin(folder):
    found = [d for d in ([Path(folder)] if folder else folders()) if (d / "Dolphin.ini").is_file()]
    if not found:
        sys.exit("I can't find Dolphin's settings: open Dolphin once and close it, or write the folder with Dolphin.ini after --dolphin.")
    for d in found:
        def change(name, fn):
            ini, file = configparser.RawConfigParser(delimiters="=", comment_prefixes=("#", ";"), strict=False), d / name
            ini.optionxform = str
            if file.is_file():
                ini.read(file, encoding="utf-8-sig")
                if not (old := file.with_name(name + ".before-phones")).exists():
                    shutil.copyfile(file, old)
            fn(ini)
            with file.open("w", encoding="utf-8") as out:
                ini.write(out)

        def server(ini):
            others = [e for e in ini.get("Server", "Entries", fallback="").split(";") if e.strip() and not e.startswith("Phones:")]
            ini.read_dict({"Server": {"Enabled": "True", "Entries": ";".join([f"Phones:127.0.0.1:{DSU_PORT}", *others]) + ";"}})

        def remotes(ini):
            for n in range(4):
                ini[f"Wiimote{n + 1}"] = {"Device": f"DSUClient/{n}/Phones", **REMOTE}

        change("DSUClient.ini", server)
        change("WiimoteNew.ini", remotes)
        change("Dolphin.ini", lambda ini: ini.read_dict({"Input": {"BackgroundInput": "True"}}))  # the page may have the keyboard
        print(f"Dolphin is ready for four phones: {d}")


async def main():
    loop = asyncio.get_running_loop()
    try:
        _, dsu = await loop.create_datagram_endpoint(Dsu, local_addr=("127.0.0.1", DSU_PORT))
        await asyncio.start_server(lambda r, w: page(r, w, dsu), "127.0.0.1", PAGE_PORT)
    except OSError:
        sys.exit("The ports 26760 and 26761 are taken: is this program already running, or another one for controllers?")
    if "--no-dolphin" not in sys.argv[1:]:
        update_dolphin()
    print("Ready. Open talvera.site/pages/telecomando.php on this computer. Ctrl+C to stop.")
    while True:
        await asyncio.sleep(0.05)
        now = time.monotonic()
        for address in [a for a, asked in clients.items() if now - max(asked.values()) > FORGET]:
            del clients[address]
        for n, pad in enumerate(pads):
            if pad.on and now - pad.seen > QUIET:
                pad.rest()
                dsu.tell(n)
            elif pad.buttons != pad.fingers:   # let go, and no news since
                pad.press(pad.fingers, now)
                dsu.tell(n)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--dolphin"]:
        set_up_dolphin(" ".join(sys.argv[2:]))
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
