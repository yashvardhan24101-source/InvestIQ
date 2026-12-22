"""Windows account-scoped OAuth configuration for the local InvestIQ server."""
import json
import os
import tempfile
from personal import PRIVATE
from upstox_local import transform


def location(provider):
    if provider != 'google':
        raise ValueError('Unknown provider')
    return PRIVATE.with_name('oauth-'+provider+'.dpapi')


def save(provider,client_id,secret):
    if not client_id or not secret:
        raise ValueError('Both credentials are required')
    path=location(provider)
    path.parent.mkdir(parents=True,exist_ok=True)
    encrypted=transform(json.dumps([client_id,secret]).encode(),True)
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(encrypted)
    os.replace(f.name,path)


def load(provider):
    try:
        pair=json.loads(transform(location(provider).read_bytes(),False))
        if isinstance(pair,list) and len(pair)==2 and all(isinstance(v,str) and v for v in pair):
            return pair
    except (OSError,ValueError,AttributeError):
        pass
    return '',''
