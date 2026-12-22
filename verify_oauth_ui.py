"""Isolated browser tests. No real provider requests, credentials or sessions."""
import tempfile, socket, time, threading, subprocess
from pathlib import Path
from unittest.mock import patch
import personal

def run():
    import server, uvicorn, oauth_signin
    sock=socket.socket()
    sock.bind(('127.0.0.1',0))
    origin='http://127.0.0.1:'+str(sock.getsockname()[1])
    service=uvicorn.Server(uvicorn.Config(server.app,log_level='error'))
    with patch.object(oauth_signin,'configuration',lambda provider:('test','test',origin)),patch.object(oauth_signin,'exchange_identity',lambda provider,*args:('test',provider+' demo')):
        thread=threading.Thread(target=service.run,kwargs={'sockets':[sock]},daemon=True)
        thread.start()
        try:
            for _ in range(100):
                if service.started:break
                time.sleep(.05)
            subprocess.run(['node','.qa/oauth.cjs',origin],check=True)
        finally:
            service.should_exit=True
            thread.join(5)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as folder, patch.object(personal,'PRIVATE',Path(folder)/'qa.sqlite'):
        run()
