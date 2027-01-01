"""Loopback accounts, named snapshots and user-scoped alert controls."""
from contextlib import closing
from hashlib import scrypt,sha256
import json
import secrets
import sqlite3
import time
from typing import Literal
from fastapi import APIRouter, HTTPException, Request, Response, Depends
from pydantic import BaseModel,Field,SecretStr,ValidationError
from personal import initialize,store,latest,MARKET
from analysis_tools import Portfolio,xray
from conversation import State

initialize()
router=APIRouter(prefix="/api/account")
TTL=7*86400

def digest(request):
    return sha256(request.cookies.get("investiq","").encode()).hexdigest()

def current(request:Request):
    if not request.cookies.get('investiq'):
        return None
    with store() as db:
        u=db.execute("""SELECT users.id,COALESCE(external_identities.display_name,users.name) AS name
         FROM sessions JOIN users ON sessions.owner=users.id
         LEFT JOIN external_identities ON external_identities.owner=users.id
         WHERE digest=? AND expires>?""",(digest(request),time.time())).fetchone()
    return u

def owner(request:Request):
    u=current(request)
    if not u or str(u['id'])!=request.headers.get('x-investiq-user'):
        raise HTTPException(401,"Your session changed. Reload to continue.")
    return u['id']

class Credentials(BaseModel):
    name:str=Field(pattern=r'^[a-zA-Z0-9_.-]{3,32}$')
    password:SecretStr=Field(min_length=10,max_length=128)

def issue_session(db, uid, request, response):
    db.execute("DELETE FROM sessions WHERE digest=? OR expires<=?",(digest(request),time.time()))
    token=secrets.token_urlsafe(32)
    db.execute("INSERT INTO sessions VALUES (?,?,?)",(sha256(token.encode()).hexdigest(),uid,int(time.time())+TTL))
    response.set_cookie('investiq',token,max_age=TTL,httponly=True,samesite='strict',secure=request.url.scheme=='https')

@router.post('/session/{action}')
def login(action:Literal['register','login'],credentials:Credentials,request:Request,response:Response):
    if request.headers.get('x-investiq-user')!='guest':
        raise HTTPException(403,'Use the InvestIQ sign-in page.')
    with store() as db:
        user=db.execute('SELECT * FROM users WHERE lower(name)=lower(?)',(credentials.name,)).fetchone()
        salt=(user['salt'] if user else None) or secrets.token_bytes(16)
        secret=scrypt(credentials.password.get_secret_value().encode(),salt=salt,n=2**15,r=8,p=3,maxmem=67108864)
        if action=='register':
            try:
                uid=db.execute("INSERT INTO users(name,salt,secret) VALUES (?,?,?) RETURNING id",
                               (credentials.name,salt,secret)).fetchone()[0]
            except sqlite3.IntegrityError:
                raise HTTPException(409,'Choose another username or sign in.')
        else:
            if not user or user['secret'] is None or not secrets.compare_digest(secret,user['secret']):
                raise HTTPException(401,'Check your username and password.')
            uid=user['id']
        issue_session(db,uid,request,response)
    return {'id':uid}

@router.post('/logout')
def logout(request:Request,response:Response,uid:int=Depends(owner)):
    with store() as db:
        db.execute('DELETE FROM sessions WHERE owner=? AND digest=?',(uid,digest(request)))
    response.delete_cookie('investiq')
    return {'ok':True}

@router.get('')
def profile(request:Request,response:Response):
    response.headers['Cache-Control']='no-store'
    u=current(request)
    if not u:
        return None
    with store() as db:
        def rows(sql):
            return [dict(r) for r in db.execute(sql,(u['id'],))]
        workspace=db.execute("SELECT revision,body FROM workspace WHERE owner=?",(u['id'],)).fetchone()
        return dict(u,revision=workspace['revision'] if workspace else 0,
            activity=json.loads(workspace['body']) if workspace else {},
            library=rows("SELECT id,title,kind,saved FROM library WHERE owner=? ORDER BY saved DESC,id DESC"),
            watches=rows("SELECT code,fund,threshold,fees,last_nav,last_fee FROM watches WHERE owner=? ORDER BY fund"),
            alerts=rows("SELECT * FROM alerts WHERE owner=? ORDER BY day DESC,id DESC LIMIT 100"))

class Workspace(BaseModel):
    revision:int
    activity:dict

@router.post('/activity')
def save_activity(change:Workspace,uid:int=Depends(owner)):
    body=json.dumps(change.activity,allow_nan=False)
    if len(body)>1500000:
        raise HTTPException(413,'Your activity is full. Remove old entries first.')
    with store() as db:
        db.execute('BEGIN IMMEDIATE')
        old=db.execute("SELECT revision FROM workspace WHERE owner=?",(uid,)).fetchone()
        if (old[0] if old else 0)!=change.revision:
            raise HTTPException(409,'Another tab updated your activity. Reload before editing.')
        db.execute("INSERT INTO workspace VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET revision=excluded.revision,body=excluded.body",(uid,change.revision+1,body))
    return {'revision':change.revision+1}

@router.delete('/all')
def erase(uid:int=Depends(owner)):
    with store() as db:
        for table in ['alerts','watches','library','workspace']:
            db.execute(f'DELETE FROM {table} WHERE owner=?',(uid,))
    return {'ok':True}

class Snapshot(BaseModel):
    title:str=Field(min_length=1,max_length=70)
    kind:Literal["chat","portfolio"]
    content:dict
    replace:bool=False

class SavedAnswer(BaseModel):
    text:str
    label:str|None=None
    used:bool=False
    hits:list[dict]=Field(default_factory=list)
    follow:list[str]=Field(default_factory=list)

class SavedTurn(BaseModel):
    q:str=Field(min_length=1,max_length=360)
    answer:SavedAnswer|None=None

class SavedChat(BaseModel):
    turns:list[SavedTurn]=Field(min_length=1)
    context:State=Field(default_factory=State)

@router.post('/library')
def save(item:Snapshot,uid:int=Depends(owner)):
    title=item.title.strip()
    if not title:
        raise HTTPException(422,'Enter a name.')
    content=item.content
    if item.kind=='portfolio':
        try:
            portfolio=Portfolio.model_validate(content.get('portfolio'))
        except ValidationError as exc:
            raise HTTPException(422,'Calculate a valid portfolio first.') from exc
        if not portfolio or not portfolio.month or content.get('mode') not in ['Current value','Monthly SIP']:
            raise HTTPException(422,'Calculate the portfolio first.')
        with closing(sqlite3.connect(MARKET.as_uri()+'?mode=ro',uri=True)) as market:
            market.row_factory=sqlite3.Row
            xray(market,portfolio)
        content={'portfolio':portfolio.model_dump(mode='json'),'mode':content['mode']}
    else:
        try:
            content=SavedChat.model_validate(content).model_dump(mode='json',exclude_none=True)
        except ValidationError as exc:
            raise HTTPException(422,'This conversation could not be saved. Check that it contains a valid question.') from exc
    body=json.dumps(content,allow_nan=False)
    if len(body)>1500000:
        raise HTTPException(413,'Start a shorter conversation before saving.')
    with store() as db:
        query='INSERT INTO library(owner,title,kind,body,saved) VALUES(?,?,?,?,?)'
        if item.replace:
            query+=' ON CONFLICT(owner,kind,title) DO UPDATE SET body=excluded.body,saved=excluded.saved'
        try:
            db.execute(query,(uid,title,item.kind,body,int(time.time())))
        except sqlite3.IntegrityError:
            raise HTTPException(409,'This name is already in use.')
    return {'ok':True}

@router.get('/library/{key}')
def read(key:int,response:Response,uid:int=Depends(owner)):
    response.headers['Cache-Control']='no-store'
    with store() as db:
        row=db.execute("SELECT body FROM library WHERE owner=? AND id=?",(uid,key)).fetchone()
        if not row:
            raise HTTPException(404,'Saved item unavailable.')
        return json.loads(row['body'])

@router.delete('/library/{key}')
def delete(key:int,uid:int=Depends(owner)):
    with store() as db:
        db.execute("DELETE FROM library WHERE owner=? AND id=?",(uid,key))
    return {'ok':True}

class Watch(BaseModel):
    code:str=Field(pattern=r'^\d{4,10}$')
    threshold:float|None=Field(default=None,ge=.01,le=100)
    fees:bool=False
    remove:bool=False

@router.post('/watch')
def watch(rule:Watch,uid:int=Depends(owner)):
    with store() as db:
        if rule.remove:
            db.execute("DELETE FROM watches WHERE owner=? AND code=?",(uid,rule.code))
            return {'ok':True}
        with closing(sqlite3.connect(MARKET.as_uri()+'?mode=ro',uri=True)) as market:
            observation=latest(market,rule.code)
        if not observation:
            raise HTTPException(404,'Fund unavailable.')
        fund,nav,fee=observation
        if rule.fees and not fee:
            raise HTTPException(422,'No cost data for this plan.')
        db.execute("""INSERT INTO watches VALUES(?,?,?,?,?,?,?)
            ON CONFLICT(owner,code) DO UPDATE SET
            threshold=excluded.threshold,fees=excluded.fees,
            last_nav=CASE WHEN (watches.threshold=excluded.threshold OR (watches.threshold IS NULL AND excluded.threshold IS NULL)) THEN watches.last_nav ELSE excluded.last_nav END,
            last_fee=CASE WHEN watches.fees=excluded.fees THEN watches.last_fee ELSE excluded.last_fee END""",
            (uid,rule.code,fund,rule.threshold,int(rule.fees),nav,fee))
    return {'ok':True}

@router.post('/seen')
def seen(uid:int=Depends(owner)):
    with store() as db:
        db.execute("UPDATE alerts SET seen=1 WHERE owner=?",(uid,))
    return {'ok':True}
