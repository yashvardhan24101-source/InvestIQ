"""Launch the dashboard locally or reopen the existing server."""
import urllib.request
import webbrowser
from threading import Timer
import server
from oauth_signin import DEFAULT_ORIGIN, configured_origin

address = (configured_origin() or DEFAULT_ORIGIN) + "/"
try:
    with urllib.request.urlopen(address+"openapi.json", timeout=3) as response:
        if b'InvestIQ' not in response.read():
            raise RuntimeError("A different application is using port 8765.")
    webbrowser.open(address)
except OSError:
    import uvicorn
    Timer(1.5,webbrowser.open,args=(address,)).start()
    uvicorn.run(server.app,host="127.0.0.1",port=8765,access_log=False)
