import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button, ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { dateTime } from "../../lib/format";
import { admin, useSession, type StaffMember } from "../api";
import { ActiveBadge, Card, ConfirmDialog, DataTable, Dialog, Field, FilterSelect, PageTitle, Toolbar, fold, inputCls, type Column } from "../ui";

type Role = StaffMember["role"];
const ROLE: Record<Role, string> = { owner: "Chủ shop", staff: "Thợ bó" };
type Show = "active" | "inactive" | "all";

function StaffForm({ initial, onClose }: { initial: StaffMember | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState(initial?.email ?? "");
  const [name, setName] = useState(initial?.full_name ?? "");
  const [role, setRole] = useState<Role>(initial?.role ?? "staff");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const pwError = (!initial || password) && password.length < 8 ? "Mật khẩu tối thiểu 8 ký tự." : null;
  const save = useMutation({
    mutationFn: () =>
      initial
        ? admin.updateStaff(initial.id, { full_name: name.trim(), role, ...(password ? { password } : {}) })
        : admin.createStaff({ email: email.trim(), full_name: name.trim(), password, role }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["staff"] });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!pwError) save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Email đăng nhập" hint={initial ? "Không đổi được email" : undefined}>
        <input type="email" required disabled={!!initial} value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="off" />
      </Field>
      <Field label="Họ tên">
        <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
      </Field>
      <Field label="Vai trò" hint="Chủ shop sửa được giá, danh mục, cài đặt và nhân viên; thợ bó xử lý đơn và kho">
        <select value={role} onChange={(e) => setRole(e.target.value as Role)} className={inputCls}>
          <option value="staff">Thợ bó</option>
          <option value="owner">Chủ shop</option>
        </select>
      </Field>
      <Field label={initial ? "Đặt mật khẩu mới (tùy chọn)" : "Mật khẩu"} hint="Tối thiểu 8 ký tự. Gửi cho người đó qua kênh riêng." error={touched ? pwError : null}>
        <input type="password" required={!initial} minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} autoComplete="new-password" />
      </Field>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>{initial ? "Lưu thay đổi" : "Tạo tài khoản"}</Button>
      </div>
    </form>
  );
}

export function StaffPage() {
  const me = useSession()!;
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["staff"], queryFn: admin.staff });
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<Show>("active");
  const [editing, setEditing] = useState<StaffMember | "new" | null>(null);
  const [toggling, setToggling] = useState<StaffMember | null>(null);
  const toggle = useMutation({
    mutationFn: (s: StaffMember) => admin.updateStaff(s.id, { is_active: !s.is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["staff"] });
      setToggling(null);
    },
  });

  if (list.isPending) return <Loading />;
  if (list.error) return <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} />;

  const q = fold(search.trim());
  const rows = list.data.filter(
    (s) => (show === "all" || s.is_active === (show === "active")) && (!q || fold(s.full_name).includes(q) || s.email.includes(q)),
  );
  const isMe = (s: StaffMember) => s.email === me.email;
  const columns: Column<StaffMember>[] = [
    { key: "name", label: "Họ tên", primary: true, sort: (s) => s.full_name, render: (s) => <>{s.full_name}{isMe(s) && <span className="ml-2 text-xs font-normal text-muted">(bạn)</span>}</> },
    { key: "email", label: "Email", sort: (s) => s.email, render: (s) => <span className="text-stone-600">{s.email}</span> },
    { key: "role", label: "Vai trò", sort: (s) => s.role, render: (s) => ROLE[s.role] },
    { key: "created", label: "Tạo lúc", sort: (s) => s.created_at, render: (s) => <span className="text-stone-600">{dateTime(s.created_at)}</span> },
    { key: "status", label: "Trạng thái", render: (s) => <ActiveBadge active={s.is_active} on="Hoạt động" off="Đã khóa" /> },
    {
      key: "act",
      label: "",
      align: "right",
      render: (s) =>
        isMe(s) ? null : (
          <button type="button" onClick={(e) => { e.stopPropagation(); setToggling(s); }}
            className="min-h-11 rounded-md px-2.5 text-xs md:min-h-9 font-medium text-stone-600 transition hover:bg-stone-100 hover:text-ink">
            {s.is_active ? "Khóa" : "Mở khóa"}
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageTitle sub="Tài khoản đăng nhập trang quản trị" action={<Button onClick={() => setEditing("new")}>Thêm nhân viên</Button>}>
        Nhân viên
      </PageTitle>
      <Card>
        <Toolbar search={search} onSearch={setSearch} placeholder="Tìm theo tên hoặc email…">
          <FilterSelect<Show> label="Trạng thái" value={show} onChange={setShow}
            options={[{ value: "active", label: "Đang hoạt động" }, { value: "inactive", label: "Đã khóa" }, { value: "all", label: "Tất cả" }]} />
        </Toolbar>
        <DataTable rows={rows} columns={columns} rowKey={(s) => s.id} onRowClick={(s) => setEditing(s)} empty="Không có tài khoản nào khớp bộ lọc." />
      </Card>

      <Dialog open={editing !== null} title={editing === "new" ? "Thêm nhân viên" : "Sửa tài khoản"} onClose={() => setEditing(null)}>
        {editing !== null && <StaffForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Dialog>
      <ConfirmDialog
        open={toggling !== null}
        title={toggling?.is_active ? "Khóa tài khoản?" : "Mở khóa tài khoản?"}
        confirmLabel={toggling?.is_active ? "Khóa tài khoản" : "Mở khóa"}
        danger={toggling?.is_active}
        busy={toggle.isPending}
        error={toggle.error ? friendlyError(toggle.error) : null}
        onConfirm={() => toggling && toggle.mutate(toggling)}
        onClose={() => { setToggling(null); toggle.reset(); }}
      >
        <p>
          {toggling?.is_active
            ? <><b className="font-medium">{toggling.full_name}</b> sẽ bị đăng xuất và không đăng nhập được nữa. Lịch sử thao tác vẫn được giữ.</>
            : <><b className="font-medium">{toggling?.full_name}</b> sẽ đăng nhập lại được bằng mật khẩu cũ.</>}
        </p>
      </ConfirmDialog>
    </div>
  );
}
