"""Authenticated fictional trading hosted on Neon."""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from accounts import owner
from personal import store

router = APIRouter(prefix="/api/account/synthetic")


@router.get("/market")
def market(response: Response):
    response.headers["Cache-Control"] = "no-store"
    with store() as db:
        stocks = [dict(row) for row in db.execute("""
            SELECT symbol,name,practice.price(base,step,phase,practice.tick()) AS price,
                   ARRAY(SELECT practice.price(base,step,phase,tick)
                         FROM generate_series(0,9) AS ticks(tick) ORDER BY tick) AS cycle,
                   floor(extract(epoch FROM statement_timestamp())*1000)::bigint AS server_ms
            FROM practice.symbols ORDER BY symbol
        """)]
        worker = db.execute("""
            SELECT heartbeat FROM worker_health WHERE worker='paper' AND status='synthetic market'
        """).fetchone()
    server_ms = stocks[0]["server_ms"] if stocks else None
    for stock in stocks:
        del stock["server_ms"]
    return {"fictional": True, "stocks": stocks, "server_ms": server_ms,
            "heartbeat": worker[0] if worker else None}


def lock_book(db, uid):
    db.execute("INSERT INTO practice.books(owner) VALUES (?) ON CONFLICT DO NOTHING", (uid,))
    return db.execute("SELECT cash FROM practice.books WHERE owner=? FOR UPDATE", (uid,)).fetchone()[0]


@router.get("")
def portfolio(response: Response, uid: int = Depends(owner)):
    response.headers["Cache-Control"] = "no-store"
    with store() as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        balance = db.execute("SELECT cash FROM practice.books WHERE owner=?", (uid,)).fetchone()
        cash = balance[0] if balance else 10_000_000
        positions = db.execute("SELECT symbol,qty FROM practice.positions WHERE owner=? AND qty>0 ORDER BY symbol", (uid,))
        holdings = [dict(row) for row in positions]
        orders = db.execute("""
            SELECT id,symbol,side,kind,qty,target,state,price,processed_at,fill_tick
              FROM practice.orders WHERE owner=?
             ORDER BY (state='pending') DESC,id DESC LIMIT 40
        """, (uid,))
        ledger = [dict(row) for row in orders]
        fills = db.execute("""
            SELECT id,symbol,side,kind,qty,price,processed_at,fill_tick
              FROM practice.orders WHERE owner=? AND state='filled'
             ORDER BY processed_at DESC,id DESC LIMIT 5
        """, (uid,))
        return {"cash": cash, "holdings": holdings, "orders": ledger,
                "recent_fills": [dict(row) for row in fills]}


class Order(BaseModel):
    request_id: UUID
    symbol: str = Field(pattern=r"^SIM-[A-Z]{4}$")
    side: Literal["buy", "sell"]
    kind: Literal["market", "limit", "stop"]
    qty: int = Field(strict=True, ge=1, le=1000)
    target: int | None = Field(default=None, strict=True, ge=1, le=100_000_000)


class TargetEdit(BaseModel):
    target: int = Field(strict=True, ge=1, le=100_000_000)
    expected_target: int = Field(strict=True, ge=1, le=100_000_000)


@router.post("/orders")
def place(order: Order, uid: int = Depends(owner)):
    if (order.kind == "market") != (order.target is None):
        raise HTTPException(422, "Enter a target for a limit or stop-loss order.")
    with store() as db:
        cash = lock_book(db, uid)
        existing = db.execute("""
            SELECT id,symbol,side,kind,qty,target,state FROM practice.orders WHERE owner=? AND request_id=?
        """, (uid, order.request_id)).fetchone()
        if existing:
            if any(existing[key] != getattr(order, key) for key in ("symbol", "side", "kind", "qty", "target")):
                raise HTTPException(409, "This order reference is already in use.")
            return {"id": existing["id"], "state": existing["state"]}
        quote = db.execute("""
            SELECT practice.tick() AS tick,practice.price(base,step,phase,practice.tick()) AS price
            FROM practice.symbols WHERE symbol=?
        """, (order.symbol,)).fetchone()
        if not quote:
            raise HTTPException(404, "Unknown fictional stock.")
        if order.kind == "stop" and (order.side != "sell" or order.target >= quote["price"]):
            raise HTTPException(422, "A stop-loss sells shares you own. Set its trigger below the current price.")
        pending = db.execute("""
            SELECT count(*) AS total,
                   coalesce(sum(qty::bigint*target) FILTER(WHERE side='buy'),0) AS cash,
                   coalesce(sum(qty) FILTER(WHERE side='sell' AND symbol=?),0) AS shares
            FROM practice.orders WHERE owner=? AND state='pending'
        """, (order.symbol, uid)).fetchone()
        if pending["total"] >= 12:
            raise HTTPException(409, "Cancel a pending order before placing another.")
        if order.side == "buy":
            if order.qty * (order.target or quote["price"]) > cash - pending["cash"]:
                raise HTTPException(422, "Insufficient available virtual cash.")
        else:
            position = db.execute("SELECT qty FROM practice.positions WHERE owner=? AND symbol=?", (uid, order.symbol)).fetchone()
            if order.qty + pending["shares"] > (position[0] if position else 0):
                raise HTTPException(422, "Insufficient available fictional shares.")
        order_id = db.execute("""
            INSERT INTO practice.orders(owner,request_id,symbol,side,kind,qty,target,created_tick,checked_tick)
            VALUES (?,?,?,?,?,?,?,?,?) RETURNING id
        """, (uid,order.request_id,order.symbol,order.side,order.kind,order.qty,order.target,quote["tick"],quote["tick"])).fetchone()[0]
        if order.kind == "market":
            db.execute("SELECT practice.fill(?,?,?)", (order_id,quote["price"],quote["tick"]))
        return {"id": order_id, "state": "filled" if order.kind == "market" else "pending"}


@router.patch("/orders/{order_id}")
def edit_target(order_id: int, edit: TargetEdit, uid: int = Depends(owner)):
    with store() as db:
        cash = lock_book(db, uid)
        order = db.execute("""
            SELECT o.id,o.state,o.kind,o.side,o.qty,o.target,o.checked_tick,
                   s.base,s.step,s.phase,practice.tick() AS tick,
                   practice.price(s.base,s.step,s.phase,practice.tick()) AS price
            FROM practice.orders o JOIN practice.symbols s USING (symbol)
            WHERE o.id=? AND o.owner=?
        """, (order_id, uid)).fetchone()
        if not order or order["state"] != "pending" or order["kind"] not in ("limit", "stop"):
            raise HTTPException(409, "This order is no longer editable.")
        if order["target"] == edit.target:
            return {"id": order_id, "target": edit.target, "state": "pending"}
        if order["target"] != edit.expected_target:
            raise HTTPException(409, "This price changed in another session. Try editing the updated line.")

        # The repeating path needs at most one cycle to find the first missed crossing.
        crossing = db.execute("""
            SELECT t,price FROM generate_series(?,?) AS ticks(t)
            CROSS JOIN LATERAL (SELECT practice.price(?,?,?,t) AS price) q
            WHERE CASE WHEN ? THEN price<=? ELSE price>=? END
            ORDER BY t LIMIT 1
        """, (order["checked_tick"]+1, min(order["tick"], order["checked_tick"]+10),
              order["base"], order["step"], order["phase"],
              order["side"] == "buy" or order["kind"] == "stop",
              order["target"], order["target"])).fetchone()
        if crossing:
            db.execute("SELECT practice.fill(?,?,?)", (order_id, crossing["price"], crossing["t"]))
        else:
            if order["kind"] == "stop" and edit.target >= order["price"]:
                raise HTTPException(422, "Set the stop-loss trigger below the current fictional price.")
            if order["side"] == "buy":
                reserved = db.execute("""
                    SELECT coalesce(sum(qty::bigint*target),0) FROM practice.orders
                    WHERE owner=? AND id<>? AND state='pending' AND side='buy'
                """, (uid, order_id)).fetchone()[0]
                if order["qty"] * edit.target > cash - reserved:
                    raise HTTPException(422, "Insufficient available virtual cash for this price.")
            db.execute("UPDATE practice.orders SET target=?,checked_tick=? WHERE id=? AND owner=?",
                       (edit.target, order["tick"], order_id, uid))
    if crossing:
        raise HTTPException(409, "The order already reached its previous target and was filled.")
    return {"id": order_id, "target": edit.target, "state": "pending"}


@router.delete("/orders/{order_id}")
def cancel(order_id: int, uid: int = Depends(owner)):
    with store() as db:
        lock_book(db, uid)
        row = db.execute("""
            UPDATE practice.orders SET state='cancelled',processed_at=statement_timestamp()
            WHERE id=? AND owner=? AND state='pending' RETURNING id
        """, (order_id,uid)).fetchone()
        if not row:
            raise HTTPException(409, "This order is no longer pending.")
    return {"state": "cancelled"}
