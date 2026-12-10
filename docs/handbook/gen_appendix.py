"""Sinh lại SCHEMA.md, API_REFERENCE.md, INPUT_RULES.md và TESTS.md từ chính app (không cần database đang chạy).

Chạy từ thư mục gốc repo (PowerShell):
    docker compose run --rm --no-deps -v "${PWD}/docs/handbook:/gen" -e PYTHONPATH=/app api python /gen/gen_appendix.py
"""

import ast
import contextlib
import importlib
import io
import pkgutil
from pathlib import Path

from sqlalchemy import CheckConstraint, UniqueConstraint
from sqlalchemy.dialects import postgresql

import app as app_package
import app.api.v1 as v1
from app.api.deps import get_current_staff, require_owner
from app.main import app
from app.models import Base

PG = postgresql.dialect()
GROUPS = [
    ("Người dùng & cài đặt", ["staff_users", "shop_settings"]),
    ("Danh mục bán lẻ", ["flower_types", "suppliers", "bouquet_templates", "template_items", "template_price_history"]),
    ("Kho", ["batches", "inventory_movements"]),
    ("Giao hàng", ["delivery_slots", "delivery_slot_days"]),
    ("Đơn hàng & thanh toán", ["orders", "order_items", "order_allocations", "order_events", "payments"]),
    ("Giá động", ["urgency_scores", "template_discounts", "template_discount_log"]),
    ("Dự báo", ["holiday_factors", "demand_forecasts"]),
    ("Ảnh", ["media_assets"]),
    ("Sự kiện: catalog", ["event_categories", "event_services", "event_packages", "event_package_items"]),
    ("Sự kiện: yêu cầu & báo giá", ["event_inquiries", "event_inquiry_activities", "event_quotations", "event_quotation_versions", "event_quotation_lines", "event_line_flowers"]),
    ("Sự kiện: dự án", ["event_projects", "event_project_activities", "event_staff_assignments", "event_payments", "event_allocations"]),
]


def esc(s: str) -> str:
    return s.replace("|", "\\|")


def schema() -> None:
    tables = Base.metadata.tables
    listed = [t for _, ts in GROUPS for t in ts]
    missing = sorted(set(tables) - set(listed))
    assert not missing and not (set(listed) - set(tables)), (missing, set(listed) - set(tables))
    print("# Phụ lục: Từ điển dữ liệu (sinh tự động)\n")
    print(f"> Sinh từ `Base.metadata` ([backend/app/models/](../../backend/app/models/)). {len(tables)} bảng.")
    print("> Ý nghĩa nghiệp vụ và sơ đồ quan hệ: [DATABASE.md](DATABASE.md). Không sửa tay file này khi đổi model; hãy sinh lại (xem [DEVELOPMENT.md](DEVELOPMENT.md)).\n")
    print("Ký hiệu cột **Khóa**: PK = khóa chính, FK = khóa ngoại (kèm `ondelete`), U = unique, I = có index.\n")
    for title, names in GROUPS:
        print(f"## {title}\n")
        for name in names:
            t = tables[name]
            print(f"### `{name}`\n")
            print("| Cột | Kiểu | Null | Khóa | Mặc định |")
            print("|---|---|---|---|---|")
            for c in t.columns:
                keys = []
                if c.primary_key:
                    keys.append("PK")
                for fk in c.foreign_keys:
                    keys.append(f"FK → `{fk.target_fullname}` ({fk.ondelete or 'NO ACTION'})")
                if c.unique:
                    keys.append("U")
                if c.index:
                    keys.append("I")
                default = ""
                if c.server_default is not None:
                    arg = c.server_default.arg
                    default = f"DB: `{getattr(arg, 'text', arg)}`"
                elif c.default is not None and c.default.is_scalar:
                    v = c.default.arg
                    default = f"app: `{getattr(v, 'value', v)!s}`"
                elif c.default is not None:
                    default = "app: hàm"
                typ = c.type.compile(dialect=PG)
                enums = getattr(c.type, "enums", None)
                if enums:
                    typ += " (" + ", ".join(enums) + ")"
                print(f"| `{c.name}` | {typ} | {'✓' if c.nullable else ''} | {', '.join(keys)} | {esc(default)} |")
            extra = []
            for k in sorted(t.constraints, key=lambda k: str(k.name)):
                if isinstance(k, CheckConstraint) and not getattr(k, "_type_bound", False):
                    extra.append(f"- CHECK `{k.name}`: `{k.sqltext}`")
                elif isinstance(k, UniqueConstraint) and len(k.columns) > 1:
                    extra.append(f"- UNIQUE ({', '.join(c.name for c in k.columns)})")
            for i in sorted(t.indexes, key=lambda i: str(i.name)):
                if len(i.columns) > 1 or i.dialect_options["postgresql"].get("where") is not None:
                    where = i.dialect_options["postgresql"].get("where")
                    extra.append(
                        f"- {'UNIQUE ' if i.unique else ''}INDEX `{i.name}` ({', '.join(c.name for c in i.columns)})"
                        + (f" WHERE `{where}`" if where is not None else "")
                    )
            if extra:
                print("\n" + "\n".join(extra))
            print()


def permissions() -> dict[tuple[str, str], str]:
    """(method, path) -> owner | staff | công khai, đọc từ cây dependency của từng route."""

    def calls(dep):
        for d in dep.dependencies:
            yield d.call
            yield from calls(d)

    out = {}
    for info in pkgutil.iter_modules(v1.__path__):
        if info.name == "router":
            continue
        router = importlib.import_module(f"app.api.v1.{info.name}").router
        for r in router.routes:
            used = set(calls(r.dependant))
            if require_owner in used:
                level = "owner"
            else:
                level = "staff" if get_current_staff in used else "công khai"
            for m in r.methods:
                out[(m, "/api/v1" + r.path)] = level
    return out


def api() -> None:
    perms = permissions()
    spec = app.openapi()
    rows: dict[str, list[str]] = {}
    count = 0

    def ref(s) -> str:
        if not s:
            return ""
        if "$ref" in s:
            return s["$ref"].split("/")[-1]
        if s.get("type") == "array":
            return f"{ref(s.get('items'))}[]"
        if "anyOf" in s:
            return " \\| ".join(filter(None, (ref(x) for x in s["anyOf"])))
        return s.get("type", "")

    for path, ops in spec["paths"].items():
        for method, op in ops.items():
            count += 1
            tag = (op.get("tags") or ["khác"])[0]
            params = [p["name"] + ("*" if p.get("required") else "") for p in op.get("parameters", []) if p["in"] in ("query", "header")]
            body = ""
            for content in op.get("requestBody", {}).get("content", {}).values():
                body = ref(content.get("schema"))
            ok = next((c for c in op["responses"] if c.startswith("2")), "")
            out = ""
            for content in op["responses"].get(ok, {}).get("content", {}).values():
                out = ref(content.get("schema"))
            auth = perms.get((method.upper(), path), "công khai")
            rows.setdefault(tag, []).append(
                f"| {method.upper()} | `{path}` | {auth} | {', '.join(params)} | {body} | {ok} {out} |"
            )
    print("# Phụ lục: Danh sách API (sinh tự động)\n")
    print(f"> Sinh từ OpenAPI của app: **{count} endpoint** (cấu hình dev, có `/mock-gateway`). Chi tiết trường: Swagger `/docs`.")
    print("> Cột **Quyền**: `công khai` / `staff` (thợ + chủ shop) / `owner` (chỉ chủ shop); vài quy tắc được kiểm thêm trong service, xem [API.md](API.md). `*` = tham số bắt buộc. Không sửa tay file này; hãy sinh lại.\n")
    for tag, lines in rows.items():
        print(f"## {tag}\n")
        print("| Method | Path | Quyền | Query / header | Body | Response |")
        print("|---|---|---|---|---|---|")
        print("\n".join(lines))
        print()


def input_rules() -> None:
    spec = app.openapi()
    models = spec["components"]["schemas"]
    used: set[str] = set()

    def walk(node) -> None:
        if isinstance(node, dict):
            name = node.get("$ref", "").split("/")[-1]
            if name and name not in used:
                used.add(name)
                walk(models[name])
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    for ops in spec["paths"].values():
        for op in ops.values():
            walk(op.get("requestBody", {}))

    limits = {
        "minLength": "dài ≥", "maxLength": "dài ≤", "minimum": "≥", "maximum": "≤",
        "exclusiveMinimum": ">", "exclusiveMaximum": "<", "minItems": "số phần tử ≥",
        "maxItems": "số phần tử ≤", "pattern": "mẫu", "format": "định dạng",
    }

    def describe(s) -> tuple[str, list[str]]:
        if "$ref" in s:
            name = s["$ref"].split("/")[-1]
            enum = models[name].get("enum")
            return (" / ".join(map(str, enum)) if enum else name), []
        options = s.get("anyOf") or s.get("allOf")
        if options:
            parts = [describe(o) for o in options if o.get("type") != "null"]
            return " hoặc ".join(t for t, _ in parts), [r for _, rs in parts for r in rs]
        rules = [f"{label} {s[key]}" for key, label in limits.items() if key in s]
        if "enum" in s:
            return " / ".join(map(str, s["enum"])), rules
        if s.get("type") == "array":
            inner, inner_rules = describe(s.get("items", {}))
            return f"{inner}[]", rules + [f"mỗi phần tử: {r}" for r in inner_rules]
        return s.get("type", "bất kỳ"), rules

    print("# Phụ lục: Giới hạn dữ liệu đầu vào (sinh tự động)\n")
    print("> Từ schema OpenAPI của các request body. Chỉ gồm ràng buộc khai báo được; luật kiểm trong code (vd. chuẩn hóa SĐT, so hai trường) xem [backend/app/schemas/](../../backend/app/schemas/) và [BUSINESS.md](BUSINESS.md).\n")
    for name in sorted(used):
        model = models[name]
        if "properties" not in model or name.startswith("Body_"):
            continue
        print(f"## {name}\n")
        print("| Trường | Bắt buộc | Kiểu | Giới hạn | Ghi chú |")
        print("|---|---|---|---|---|")
        for field, s in model["properties"].items():
            kind, rules = describe(s)
            required = "✓" if field in model.get("required", []) else ""
            note = " ".join(s.get("description", "").split())
            print(f"| `{field}` | {required} | {esc(kind)} | {esc('; '.join(rules))} | {esc(note)} |")
        print()


def tests() -> None:
    files = sorted((Path(app_package.__file__).parents[1] / "tests").glob("test_*.py"))
    found = []
    for path in files:
        tree = ast.parse(path.read_text(encoding="utf-8"))
        names = [
            n.name
            for n in ast.walk(tree)
            if isinstance(n, ast.FunctionDef | ast.AsyncFunctionDef) and n.name.startswith("test_")
        ]
        found.append((path.name, ast.get_docstring(tree), names))
    total = sum(len(names) for _, _, names in found)
    print("# Phụ lục: Danh mục test (sinh tự động)\n")
    print(f"> {len(found)} file, {total} hàm test trong [backend/tests/](../../backend/tests/). Số test pytest chạy lớn hơn vì có hàm được tham số hóa. Tên hàm mô tả hành vi được bảo vệ: **đổi luật thì tìm ở đây trước**.\n")
    for filename, doc, names in found:
        print(f"## [{filename}](../../backend/tests/{filename}) ({len(names)})\n")
        if doc:
            print(doc.strip().splitlines()[0] + "\n")
        for n in names:
            print(f"- `{n.removeprefix('test_')}`")
        print()


for filename, fn in (
    ("SCHEMA.md", schema),
    ("API_REFERENCE.md", api),
    ("INPUT_RULES.md", input_rules),
    ("TESTS.md", tests),
):
    buffer = io.StringIO()
    with contextlib.redirect_stdout(buffer):
        fn()
    target = Path(__file__).parent / filename
    target.write_text(buffer.getvalue(), encoding="utf-8", newline="\n")
    print(f"Wrote {filename}")
