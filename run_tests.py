#!/usr/bin/env python3
"""식품 원가·배합비·납품단가 역산 계산기 테스트 실행기 (파이썬 표준 라이브러리만 사용).

1) node --test       : calc.js 단위 테스트 + 화면 연결 정합성 테스트 (Node 22+ 디렉터리 인자 거부 회피, 자동 탐색)
2) 파이썬 독립 재계산 : 같은 입력을 파이썬(Decimal)으로 따로 계산해 calc.js 결과와 대조
   - 배치 원가(원재료 1~6줄, 단위 kg/g/L/mL/개, 손질·공정 수율, 수량 직접/중량 계산, 포장·박스비, 불량률, 기준 단위 3종) 무작위 500건
   - 권장 납품단가(마진·수수료·올림 단위·과세/면세) 무작위 600건 + 제시 단가 마진 300건
   - 숫자 입력 정리(콤마·원·만/억/천) 무작위 400건
3) verify.py          : index.html 등 정적 검증

사용: python run_tests.py   (종료 코드 0 = 전부 통과)
"""
import json
import os
import random
import re
import shutil
import subprocess
import sys
from decimal import ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_UP, Decimal, getcontext

getcontext().prec = 40
ROOT = os.path.dirname(os.path.abspath(__file__))
UNITS = {"g": ("w", 1), "kg": ("w", 1000), "ml": ("w", 1), "l": ("w", 1000), "ea": ("n", 1)}
Q6 = Decimal("0.000001")


def run_node_tests():
    node = shutil.which("node")
    if not node:
        print("[실패] node 를 찾을 수 없습니다 (Node 20 이상 필요)")
        return False, 0
    proc = subprocess.run([node, "--test"], cwd=ROOT, capture_output=True,
                          text=True, encoding="utf-8", errors="replace")
    out = proc.stdout + proc.stderr
    m_pass = re.search(r"^ℹ pass (\d+)", out, re.M) or re.search(r"^# pass (\d+)", out, re.M)
    m_fail = re.search(r"^ℹ fail (\d+)", out, re.M) or re.search(r"^# fail (\d+)", out, re.M)
    passed = int(m_pass.group(1)) if m_pass else 0
    failed = int(m_fail.group(1)) if m_fail else (0 if proc.returncode == 0 else 1)
    if proc.returncode != 0 or failed:
        print(out)
    print(f"[node --test] pass {passed}, fail {failed}")
    return proc.returncode == 0 and failed == 0 and passed > 0, passed


def node_eval(expr_js):
    """calc.js(C) 를 불러 expr 결과를 JSON 으로 받는다(스크립트는 stdin 으로 전달)."""
    script = ("const C=require('./calc.js');"
              f"process.stdout.write(JSON.stringify({expr_js}));")
    proc = subprocess.run([shutil.which("node"), "-"], cwd=ROOT, input=script, capture_output=True,
                          text=True, encoding="utf-8")
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr)
    return json.loads(proc.stdout)


# ------------------------------------------------------------ 파이썬 독립 구현
def D(s):
    return Decimal(str(s).replace(",", "")) if str(s).strip() != "" else None


def py_cost(p):
    lines = []
    for ing in p["ingredients"]:
        bdim, bf = UNITS[ing["buyUnit"]]
        udim, uf = UNITS[ing["useUnit"]]
        y = D(ing.get("yieldPct", "")) or Decimal(100)
        per = D(ing["price"]) / (D(ing["buyQty"]) * bf)
        use = D(ing["useQty"]) * uf
        need = use / (y / 100)
        lines.append((udim, use, need, need * per))
    material = sum(c for _, _, _, c in lines)
    batch_w = sum(u for dim, u, _, _ in lines if dim == "w")
    py = D(p.get("processYieldPct", "")) or Decimal(100)
    nw = D(p.get("netWeight", "")) or Decimal(0)
    pcs_in = D(p.get("pieces", "")) or Decimal(0)
    per_box = D(p.get("perBox", "")) or Decimal(0)
    pkg = D(p.get("pkgPerPiece", "")) or Decimal(0)
    box = D(p.get("boxCost", "")) or Decimal(0)
    oh = D(p.get("batchOverhead", "")) or Decimal(0)
    df = D(p.get("defectPct", "")) or Decimal(0)
    out_g = batch_w * py / 100
    if pcs_in > 0:
        pieces = pcs_in
    elif nw > 0 and out_g > 0:
        pieces = (out_g / nw).to_integral_value(rounding=ROUND_FLOOR)
    else:
        pieces = Decimal(0)
    out_kg = pieces * nw / 1000 if (pieces > 0 and nw > 0) else out_g / 1000
    packaging = pkg * pieces if pieces > 0 else Decimal(0)
    box_total = box * pieces / per_box if (pieces > 0 and box > 0 and per_box > 0) else Decimal(0)
    total = material + oh + packaging + box_total
    good = 1 - df / 100
    per_piece = total / (pieces * good) if pieces > 0 else None
    per_box_c = per_piece * per_box if (per_piece is not None and per_box > 0) else None
    per_kg = total / (out_kg * good) if out_kg > 0 else None
    unit = {"piece": per_piece, "box": per_box_c, "kg": per_kg}[p["basis"]]
    return {"materialCost": material, "batchWeightG": batch_w, "pieces": pieces, "totalBatch": total,
            "perPiece": per_piece, "perBox": per_box_c, "perKg": per_kg, "unitCost": unit}


def py_price(cost, margin, fee, step, taxable):
    raw = Decimal(str(cost)) / (1 - (Decimal(str(margin)) + Decimal(str(fee))) / 100)
    v = raw.quantize(Q6, rounding=ROUND_HALF_UP)
    if step > 0:
        price = (v / step).quantize(Q6, rounding=ROUND_HALF_UP).to_integral_value(rounding=ROUND_CEILING) * step
    else:
        price = v
    vat = (price * Decimal("0.1")).quantize(Q6, rounding=ROUND_HALF_UP).quantize(Decimal(1), rounding=ROUND_HALF_UP) if taxable else Decimal(0)
    fee_amt = price * Decimal(str(fee)) / 100
    profit = price - Decimal(str(cost)) - fee_amt
    return {"price": price, "priceVat": price + vat, "profit": profit, "marginPct": profit / price * 100}


def py_normalize(s):
    s = s.replace(",", "").replace(" ", "")
    s = re.sub(r"^₩+", "", s)
    s = re.sub(r"(원|%)$", "", s)
    if re.search(r"[억만천]", s):
        m = re.fullmatch(r"(?:(\d+(?:\.\d+)?)?억)?(?:(\d+(?:\.\d+)?)?만)?(?:(\d+(?:\.\d+)?)?천)?(\d+(?:\.\d+)?)?", s)
        if not m:
            return s
        total = Decimal(0)
        for g, mul, ch in ((1, 10 ** 8, "억"), (2, 10 ** 4, "만"), (3, 1000, "천")):
            if ch in s:
                total += (Decimal(m.group(g)) if m.group(g) else Decimal(1)) * mul
        if m.group(4):
            total += Decimal(m.group(4))
        return total
    return Decimal(s) if s else None


def close(a, b, rel=Decimal("1e-9")):
    if a is None or b is None:
        return a is None and b is None
    a = Decimal(str(a))
    return abs(a - b) <= rel * max(Decimal(1), abs(b))


def rnum(rnd, lo, hi, dec=2):
    v = rnd.uniform(lo, hi)
    return f"{v:.{rnd.randrange(0, dec + 1)}f}"


def cross_check():
    fails = 0
    count = 0

    def check(name, ok, detail=""):
        nonlocal fails, count
        count += 1
        if not ok:
            fails += 1
            if fails <= 20:
                print(f"  [불일치] {name} {detail}")

    rnd = random.Random(20261219)
    # 1) 배치 원가
    cases = []
    while len(cases) < 500:
        ings = []
        for _ in range(rnd.randrange(1, 7)):
            if rnd.random() < 0.15:
                bu = uu = "ea"
            else:
                bu, uu = rnd.choice(["g", "kg", "ml", "l"]), rnd.choice(["g", "kg", "ml", "l"])
            ings.append({"name": "x", "price": rnum(rnd, 100, 300000, 0), "buyQty": rnum(rnd, 0.5, 50, 2), "buyUnit": bu,
                         "useQty": rnum(rnd, 0.1, 80, 3), "useUnit": uu, "yieldPct": rnd.choice(["", rnum(rnd, 40, 100, 1)])})
        for i in ings:
            if Decimal(i["buyQty"]) == 0:
                i["buyQty"] = "1"
            if i["yieldPct"] and Decimal(i["yieldPct"]) == 0:
                i["yieldPct"] = "50"
        p = {"ingredients": ings, "processYieldPct": rnd.choice(["", rnum(rnd, 50, 100, 1)]),
             "netWeight": rnd.choice(["", rnum(rnd, 50, 2000, 1)]), "pieces": rnd.choice(["", "", str(rnd.randrange(1, 3000))]),
             "perBox": rnd.choice(["", str(rnd.randrange(1, 40))]), "pkgPerPiece": rnd.choice(["", rnum(rnd, 0, 900, 1)]),
             "boxCost": rnd.choice(["", rnum(rnd, 0, 3000, 0)]), "batchOverhead": rnd.choice(["", rnum(rnd, 0, 900000, 0)]),
             "defectPct": rnd.choice(["", rnum(rnd, 0, 15, 1)]), "basis": rnd.choice(["piece", "box", "kg"])}
        if p["processYieldPct"] and Decimal(p["processYieldPct"]) == 0:
            p["processYieldPct"] = "90"
        try:
            exp = py_cost(p)
        except (ZeroDivisionError, ArithmeticError):
            continue
        if exp["unitCost"] is None:
            continue  # 기준 단위를 낼 수 없는 조합은 JS 오류 케이스(단위 테스트에서 확인)
        cases.append((p, exp))
    js = node_eval("%s.map(p=>{try{return C.calcCost(p)}catch(e){return {error:e.message}}})" % json.dumps([c[0] for c in cases]))
    for i, ((p, exp), r) in enumerate(zip(cases, js)):
        if "error" in r:
            check(f"cost#{i}", False, r["error"])
            continue
        ok = all(close(r[k], exp[k]) for k in ("materialCost", "batchWeightG", "totalBatch", "perPiece", "perBox", "perKg", "unitCost")) \
            and Decimal(str(r["pieces"])) == exp["pieces"]
        check(f"cost#{i}", ok, f"js={[r[k] for k in ('pieces', 'unitCost')]} py={[exp['pieces'], exp['unitCost']]}")

    # 2) 권장 납품단가 + 제시 단가 마진
    pc = []
    for _ in range(600):
        fee = rnd.choice([0, 0, rnd.randrange(0, 30)])
        margin = rnd.choice([rnd.randrange(1, 60), round(rnd.uniform(0.5, 60), 1)])
        if margin + fee >= 100:
            fee = 0
        pc.append({"cost": round(rnd.uniform(1, 200000), rnd.randrange(0, 4)), "m": margin, "f": fee,
                   "s": rnd.choice([0, 1, 10, 100]), "t": rnd.random() < 0.7})
    # 나눠떨어지는 경계 케이스(1000.0000000001 로 한 단계 더 올라가지 않는지)
    for c, m in ((750, 25), (700, 30), (900, 10), (1950, 35), (4410, 37), (123.3, 10)):
        pc.append({"cost": c, "m": m, "f": 0, "s": 10, "t": True})
    js_p = node_eval("%s.map(c=>C.priceForMargin(c.cost,c.m,c.f,c.s,c.t))" % json.dumps(pc))
    for c, r in zip(pc, js_p):
        e = py_price(c["cost"], c["m"], c["f"], c["s"], c["t"])
        ok = close(r["price"], e["price"]) and close(r["priceVat"], e["priceVat"]) and close(r["profit"], e["profit"], Decimal("1e-7")) \
            and close(r["marginPct"], e["marginPct"], Decimal("1e-7"))
        check(f"price{c}", ok, f"js={r['price']},{r['priceVat']} py={e['price']},{e['priceVat']}")
    offers = [{"cost": round(rnd.uniform(1, 50000), 2), "p": rnd.randrange(1, 90000), "f": rnd.randrange(0, 20), "t": rnd.random() < 0.5} for _ in range(300)]
    js_o = node_eval("%s.map(c=>C.marginForPrice(c.cost,c.p,c.f,c.t))" % json.dumps(offers))
    for c, r in zip(offers, js_o):
        price = Decimal(c["p"])
        profit = price - Decimal(str(c["cost"])) - price * c["f"] / 100
        vat = (price * Decimal("0.1")).quantize(Decimal(1), rounding=ROUND_HALF_UP) if c["t"] else 0
        check(f"offer{c}", close(r["profit"], profit, Decimal("1e-7")) and close(r["marginPct"], profit / price * 100, Decimal("1e-7"))
              and Decimal(str(r["priceVat"])) == price + vat, f"js={r} py={profit}")

    # 3) 숫자 입력 정리
    samples = []
    for _ in range(400):
        kind = rnd.randrange(5)
        if kind == 0:
            n = rnd.randrange(0, 10 ** 9)
            samples.append(f"{n:,}" + rnd.choice(["", "원"]))
        elif kind == 1:
            samples.append(f"{rnd.randrange(1, 999)}만" + rnd.choice(["", f"{rnd.randrange(1, 9)}천", str(rnd.randrange(1, 9999))]) + rnd.choice(["", "원"]))
        elif kind == 2:
            samples.append(f"{rnd.randrange(1, 99)}억" + rnd.choice(["", f"{rnd.randrange(1, 9999)}만"]))
        elif kind == 3:
            samples.append(f"{rnd.randrange(1, 99)}.{rnd.randrange(1, 9)}만")
        else:
            samples.append(f"{rnd.uniform(0, 100):.{rnd.randrange(0, 3)}f}%")
    js_n = node_eval("%s.map(s=>C.normalizeNumInput(s))" % json.dumps(samples, ensure_ascii=False))
    for s, r in zip(samples, js_n):
        e = py_normalize(s)
        check(f"normalize({s})", e is not None and re.fullmatch(r"\d+(\.\d+)?", r) is not None and Decimal(r) == e, f"js={r} py={e}")

    print(f"[파이썬 독립 재계산 대조] {count}건 중 불일치 {fails}건 (원가 {len(cases)}건, 납품단가 {len(pc)}건, 제시 단가 {len(offers)}건, 숫자 입력 {len(samples)}건)")
    return fails == 0, count


def main():
    ok_node, n_node = run_node_tests()
    ok_cross, n_cross = (False, 0)
    if shutil.which("node"):
        try:
            ok_cross, n_cross = cross_check()
        except Exception as e:  # noqa: BLE001
            print(f"[실패] 대조 중 오류: {e}")
    proc = subprocess.run([sys.executable, os.path.join(ROOT, "verify.py")], cwd=ROOT,
                          capture_output=True, text=True, encoding="utf-8", errors="replace")
    sys.stdout.write(proc.stdout + proc.stderr)
    ok_verify = proc.returncode == 0
    all_ok = ok_node and ok_cross and ok_verify
    print(f"\n결과: {'전부 통과' if all_ok else '실패 있음'} "
          f"(node {n_node}건, 대조 {n_cross}건, verify {'통과' if ok_verify else '실패'})")
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
