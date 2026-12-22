"""User-scoped Windows protection for the optional read-only market token."""
import ctypes as c
import os
from personal import PRIVATE

PATH = PRIVATE.with_name('upstox.dpapi')


class Blob(c.Structure):
    _fields_ = [('size', c.c_uint32), ('data', c.c_void_p)]


def transform(data, protect):
    buf = c.create_string_buffer(data)
    incoming = Blob(len(data), c.addressof(buf))
    result = Blob()
    dll = c.windll.crypt32
    fn = dll.CryptProtectData if protect else dll.CryptUnprotectData
    if not fn(c.byref(incoming), None, None, None, None, 1, c.byref(result)):
        raise OSError('Windows credential protection unavailable')
    try:
        return c.string_at(result.data, result.size)
    finally:
        c.windll.kernel32.LocalFree(c.c_void_p(result.data))


def save(token):
    temp = PATH.with_suffix('.tmp')
    temp.write_bytes(transform(token.encode(), True))
    temp.replace(PATH)


def token():
    try:
        return transform(PATH.read_bytes(), False).decode()
    except FileNotFoundError:
        return os.getenv('INVESTIQ_UPSTOX_TOKEN')
    except (OSError, ValueError, AttributeError):
        return 'unavailable'
