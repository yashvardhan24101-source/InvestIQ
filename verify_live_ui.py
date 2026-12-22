"""Live quotes in an isolated guest simulator. All orders virtual."""
import tempfile, socket, time, threading, subprocess
from pathlib import Path
from unittest.mock import patch
import personal
# Resolve the read-only credential path before redirecting the paper database.
import upstox_local

def run(script='.qa/live-orders.cjs'):
    import server, uvicorn, oauth_signin
    sock=socket.socket()
    sock.bind(('127.0.0.1',0))
    origin='http://127.0.0.1:'+str(sock.getsockname()[1])
    service=uvicorn.Server(uvicorn.Config(server.app,log_level='error'))
    with sock:
        thread=threading.Thread(target=service.run,kwargs={'sockets':[sock]},daemon=True)
        thread.start()
        try:
            for _ in range(100):
                if service.started:break
                time.sleep(.05)
            subprocess.run(['node',script,origin],check=True)
        finally:
            service.should_exit=True
            thread.join(5)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as folder, patch.object(personal,'PRIVATE',Path(folder)/'qa.sqlite'):
        import sys
        run('.qa/upstox-closed.cjs' if '--closed' in sys.argv else '.qa/live-orders.cjs')
