"""Exercise account isolation and delayed alert delivery against disposable local data."""
import json
import http.cookiejar
import secrets
import sqlite3
import socket
import tempfile
import threading
import time
from contextlib import closing
from urllib import request, error
from pathlib import Path
import personal

def run():
    personal.initialize()
    with closing(sqlite3.connect(personal.MARKET)) as db:
        db.executescript("""
        CREATE TABLE nav(code,day,name,nav_inr,plan,option,source,digest);
        INSERT INTO nav VALUES('12345','2026-01-01','Test',100,'Direct Plan','Growth','test','abc');
        CREATE TABLE expenses(fund,day,plan,ter_pct,source);
        INSERT INTO expenses VALUES('Test','2026-01-01','Direct',0.5,'test');
        CREATE TABLE sources(source,url);
        INSERT INTO sources VALUES('test','https://example.org');
        CREATE TABLE revisions(source,sha256,url);
        INSERT INTO revisions VALUES('test','abc','https://example.org');
        """)
    import server, uvicorn
    sock=socket.socket()
    sock.bind(('127.0.0.1',0))
    address='http://127.0.0.1:'+str(sock.getsockname()[1])+'/api/account'
    service=uvicorn.Server(uvicorn.Config(server.app,log_level='error'))
    thread=threading.Thread(target=service.run,kwargs={'sockets':[sock]},daemon=True)
    thread.start()
    for _ in range(100):
        if service.started:
            break
        time.sleep(.05)

    def client():
        opener=request.build_opener(request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        def call(path='',data=None,method=None):
            req=request.Request(address+path,json.dumps(data).encode() if data is not None else None,
                {'Content-Type':'application/json','X-InvestIQ-User':str(call.uid)},method=method)
            with opener.open(req,timeout=8) as r:
                return json.load(r)
        call.uid='guest'
        return call
    a,b=client(),client()
    passwords={}
    for name,session in [('alpha',a),('bravo',b)]:
        passwords[name]=dict(name=name,password=secrets.token_urlsafe(20))
        session.uid=session('/session/register',passwords[name])['id']
    a('/watch',dict(code='12345',threshold=1,fees=True))
    a('/library',dict(kind='chat',title='trial',content={'turns':[{'q':'hello'}]}))
    key=a()['library'][0]['id']
    assert not b()['watches'] and not b()['library']
    try:
        b('/library/'+str(key))
        raise AssertionError('cross-account read')
    except error.HTTPError as err:
        assert err.code==404
    b('/library/'+str(key),method='DELETE')
    assert a('/library/'+str(key))['turns'][0]['q']=='hello'
    with closing(sqlite3.connect(personal.MARKET)) as db:
        db.executescript("""
        INSERT INTO nav VALUES('12345','2026-01-02','Test',100.5,'Direct Plan','Growth','test','abc');
        INSERT INTO nav VALUES('12345','2026-01-03','Test',98,'Direct Plan','Growth','test','abc');
        INSERT INTO expenses VALUES('Test','2026-01-02','Direct',0.6,'test');
        """)
    personal.monitor()
    personal.monitor()
    assert sorted(r['kind'] for r in a()['alerts'])==['NAV','TER']
    assert not b()['alerts']
    a('/seen',{})
    assert all(r['seen'] for r in a()['alerts'])
    a('/logout',{})
    assert a() is None
    a.uid='guest'
    a.uid=a('/session/login',passwords['alpha'])['id']
    assert len(a()['library'])==1
    a('/watch',dict(code='12345',remove=True))
    assert not a()['watches']
    record=dict(revision=0,activity={'notes':[{'title':'example'}]})
    assert a('/activity',record)['revision']==1
    assert a()['activity']==record['activity'] and not b()['activity']
    try:
        a('/activity',record)
        raise AssertionError('Stale write')
    except error.HTTPError as err:
        assert err.code==409
    a('/all',method='DELETE')
    assert not a()['library'] and not a()['activity'] and not a()['alerts']
    service.should_exit=True
    thread.join(4)
    print('Passed isolated accounts, login, saved work, threshold, fees, retry, read and removal checks.')

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as temp:
        personal.PRIVATE=Path(temp)/'profiles.db'
        personal.MARKET=Path(temp)/'sample.db'
        run()
