import { useCallback, useEffect, useState } from 'react'
import { KeyRound, Monitor, Plus, RefreshCw, Shield, Trash2, UserCheck, UserX, Users } from 'lucide-react'
import { authFetch } from '../store/useAuthStore.js'
import PageHeader from '../components/common/PageHeader.jsx'
import Button from '../components/common/Button.jsx'
import Badge from '../components/common/Badge.jsx'
import Modal from '../components/common/Modal.jsx'
import { useToast } from '../context/ToastContext.jsx'
import { t } from '../utils/language.js'

const BILLER_PERM_LABELS = {
  'pos.billing': 'Billing / POS',
  'pos.discount': 'Apply Discounts',
  'pos.return': 'Sales Returns',
  'pos.credit_collect': 'Credit Collections',
  'pos.customer_create': 'Create Customers',
  'pos.reprint': 'Reprint Invoices',
  'pos.shift': 'Opening/Closing Shift',
}

export default function UsersCounters() {
  const toast = useToast()
  const [tab, setTab] = useState('users')
  const [users, setUsers] = useState([])
  const [counters, setCounters] = useState([])
  const [sessions, setSessions] = useState([])
  const [logs, setLogs] = useState([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [loading, setLoading] = useState(false)

  const [userModal, setUserModal] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [userForm, setUserForm] = useState({
    username: '',
    employee_id: '',
    full_name: '',
    password: '',
    role: 'biller',
    assigned_counter_id: '',
    permissions: { ...Object.fromEntries(Object.keys(BILLER_PERM_LABELS).map((k) => [k, true])) },
  })

  const [counterModal, setCounterModal] = useState(false)
  const [counterForm, setCounterForm] = useState({ name: '', code: '', location: '', assigned_biller_id: '' })

  const [resetModal, setResetModal] = useState(null)
  const [resetPwd, setResetPwd] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [uRes, cRes, sRes, lRes] = await Promise.all([
        authFetch(`/api/admin/users?q=${encodeURIComponent(search)}&role=${encodeURIComponent(roleFilter)}`),
        authFetch('/api/admin/counters'),
        authFetch('/api/admin/sessions'),
        authFetch('/api/admin/audit-logs?limit=100'),
      ])
      if (uRes.ok) setUsers((await uRes.json()).users || [])
      if (cRes.ok) setCounters((await cRes.json()).counters || [])
      if (sRes.ok) setSessions((await sRes.json()).sessions || [])
      if (lRes.ok) setLogs((await lRes.json()).logs || [])
    } finally {
      setLoading(false)
    }
  }, [search, roleFilter])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const openCreateUser = () => {
    setEditingUser(null)
    setUserForm({
      username: '',
      employee_id: '',
      full_name: '',
      password: '',
      role: 'biller',
      assigned_counter_id: counters[0]?.id || '',
      permissions: { ...Object.fromEntries(Object.keys(BILLER_PERM_LABELS).map((k) => [k, true])) },
    })
    setUserModal(true)
  }

  const openEditUser = (u) => {
    setEditingUser(u)
    setUserForm({
      username: u.username,
      employee_id: u.employee_id,
      full_name: u.full_name,
      password: '',
      role: u.role,
      assigned_counter_id: u.assigned_counter_id || '',
      permissions: { ...Object.fromEntries(Object.keys(BILLER_PERM_LABELS).map((k) => [k, true])), ...(u.permissions || {}) },
    })
    setUserModal(true)
  }

  const saveUser = async (e) => {
    e.preventDefault()
    try {
      if (editingUser) {
        const res = await authFetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            full_name: userForm.full_name,
            role: userForm.role,
            assigned_counter_id: userForm.role === 'biller' ? userForm.assigned_counter_id || null : null,
            permissions: userForm.role === 'admin' ? { '*': true } : userForm.permissions,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.detail || 'Failed to update user')
        toast.success('User updated')
      } else {
        const res = await authFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            username: userForm.username,
            employee_id: userForm.employee_id,
            full_name: userForm.full_name,
            password: userForm.password,
            role: userForm.role,
            assigned_counter_id: userForm.role === 'biller' ? userForm.assigned_counter_id || null : null,
            permissions: userForm.role === 'admin' ? { '*': true } : userForm.permissions,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.detail || 'Failed to create user')
        toast.success('User created')
      }
      setUserModal(false)
      loadAll()
    } catch (err) {
      toast.error('Error', err.message)
    }
  }

  const toggleUserActive = async (u) => {
    try {
      const res = await authFetch(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Failed')
      toast.success(u.is_active ? 'User deactivated' : 'User activated')
      loadAll()
    } catch (err) {
      toast.error('Error', err.message)
    }
  }

  const doResetPassword = async (e) => {
    e.preventDefault()
    if (!resetModal) return
    try {
      const res = await authFetch(`/api/admin/users/${resetModal.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password: resetPwd }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Failed')
      toast.success('Password reset', `Active sessions for ${resetModal.username} were revoked.`)
      setResetModal(null)
      setResetPwd('')
      loadAll()
    } catch (err) {
      toast.error('Error', err.message)
    }
  }

  const saveCounter = async (e) => {
    e.preventDefault()
    try {
      const res = await authFetch('/api/admin/counters', {
        method: 'POST',
        body: JSON.stringify(counterForm),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Failed to create counter')
      toast.success('Counter created')
      setCounterModal(false)
      setCounterForm({ name: '', code: '', location: '', assigned_biller_id: '' })
      loadAll()
    } catch (err) {
      toast.error('Error', err.message)
    }
  }

  const toggleCounterActive = async (c) => {
    const res = await authFetch(`/api/admin/counters/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !c.is_active }),
    })
    if (res.ok) {
      toast.success(c.is_active ? 'Counter deactivated' : 'Counter activated')
      loadAll()
    }
  }

  const revokeSession = async (id) => {
    const res = await authFetch(`/api/admin/sessions/${id}/revoke`, { method: 'POST' })
    if (res.ok) {
      toast.success('Session revoked')
      loadAll()
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Users, Counters & Security')}
        subtitle={t('Manage Admin/Biller accounts, counter assignments, active sessions, and audit logs')}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadAll} disabled={loading}>
              {t('Refresh')}
            </Button>
            {tab === 'users' && (
              <Button variant="primary" size="sm" icon={Plus} onClick={openCreateUser}>
                {t('Add User')}
              </Button>
            )}
            {tab === 'counters' && (
              <Button variant="primary" size="sm" icon={Plus} onClick={() => setCounterModal(true)}>
                {t('Add Counter')}
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'users', label: `Users (${users.length})`, icon: Users },
          { id: 'counters', label: `Counters (${counters.length})`, icon: Monitor },
          { id: 'sessions', label: `Sessions (${sessions.filter((s) => s.is_active).length} active)`, icon: Shield },
          { id: 'audit', label: `Audit Logs (${logs.length})`, icon: KeyRound },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12px] font-semibold transition ${
                tab === item.id
                  ? 'bg-brand-800 text-gold-400'
                  : 'border border-pos-border bg-pos-surface text-pos-text-secondary hover:text-pos-text-main'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'users' && (
        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search username, employee ID, or name…')}
              className="input max-w-xs"
            />
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="input w-40">
              <option value="">All roles</option>
              <option value="admin">Admin</option>
              <option value="biller">Biller</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-pos-border text-[11px] uppercase text-pos-text-muted">
                  <th className="py-2 pr-3">Employee</th>
                  <th className="py-2 pr-3">Username / ID</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Counter</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-pos-border/60">
                    <td className="py-2.5 pr-3 font-medium text-pos-text-main">{u.full_name}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11.5px] text-pos-text-secondary">
                      {u.username} · {u.employee_id}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={u.role === 'admin' ? 'gold' : 'neutral'}>{u.role}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-pos-text-secondary">{u.assigned_counter_id || '—'}</td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={u.is_active ? 'success' : 'danger'}>{u.is_active ? 'Active' : 'Disabled'}</Badge>
                    </td>
                    <td className="py-2.5 text-right space-x-1">
                      <Button variant="secondary" size="sm" onClick={() => openEditUser(u)}>Edit</Button>
                      <Button variant="secondary" size="sm" onClick={() => setResetModal(u)}>Reset Pwd</Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={u.is_active ? UserX : UserCheck}
                        onClick={() => toggleUserActive(u)}
                      >
                        {u.is_active ? 'Disable' : 'Enable'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'counters' && (
        <div className="card p-4 overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-pos-border text-[11px] uppercase text-pos-text-muted">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Location</th>
                <th className="py-2 pr-3">Assigned Biller</th>
                <th className="py-2 pr-3">Active Sessions</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {counters.map((c) => (
                <tr key={c.id} className="border-b border-pos-border/60">
                  <td className="py-2.5 pr-3 font-mono font-semibold">{c.code}</td>
                  <td className="py-2.5 pr-3 font-medium">{c.name}</td>
                  <td className="py-2.5 pr-3 text-pos-text-secondary">{c.location || '—'}</td>
                  <td className="py-2.5 pr-3 text-pos-text-secondary">{c.assigned_biller_id || 'Unassigned'}</td>
                  <td className="py-2.5 pr-3">{c.active_sessions || 0}</td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={c.is_active ? 'success' : 'danger'}>{c.is_active ? 'Active' : 'Disabled'}</Badge>
                  </td>
                  <td className="py-2.5 text-right">
                    <Button variant="secondary" size="sm" onClick={() => toggleCounterActive(c)}>
                      {c.is_active ? 'Disable' : 'Enable'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'sessions' && (
        <div className="card p-4 overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-pos-border text-[11px] uppercase text-pos-text-muted">
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">App / Role</th>
                <th className="py-2 pr-3">Counter</th>
                <th className="py-2 pr-3">IP</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="border-b border-pos-border/60">
                  <td className="py-2.5 pr-3 font-medium">{s.username} ({s.full_name})</td>
                  <td className="py-2.5 pr-3">{s.app_type} · {s.role}</td>
                  <td className="py-2.5 pr-3">{s.counter_id || '—'}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{s.ip_address || '—'}</td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'Active' : 'Ended'}</Badge>
                  </td>
                  <td className="py-2.5 text-right">
                    {s.is_active && (
                      <Button variant="secondary" size="sm" icon={Trash2} onClick={() => revokeSession(s.id)}>
                        Revoke
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card p-4 overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr className="border-b border-pos-border text-[11px] uppercase text-pos-text-muted">
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2">IP</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-pos-border/60">
                  <td className="py-2 pr-3 font-mono text-[11px] text-pos-text-secondary">{l.created_at?.slice(0, 19).replace('T', ' ')}</td>
                  <td className="py-2 pr-3">{l.username || 'system'} ({l.role || '—'})</td>
                  <td className="py-2 pr-3 font-mono text-[11.5px]">{l.action}</td>
                  <td className="py-2 pr-3 text-pos-text-secondary">{l.target_type ? `${l.target_type}:${l.target_id}` : '—'}</td>
                  <td className="py-2 font-mono text-[11px]">{l.ip_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title={editingUser ? 'Edit User' : 'Create User'} size="md">
        <form onSubmit={saveUser} className="space-y-3">
          {!editingUser && (
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="input" required placeholder="Username" value={userForm.username} onChange={(e) => setUserForm((f) => ({ ...f, username: e.target.value }))} />
              <input className="input" required placeholder="Employee ID (e.g. EMP-003)" value={userForm.employee_id} onChange={(e) => setUserForm((f) => ({ ...f, employee_id: e.target.value }))} />
            </div>
          )}
          <input className="input" required placeholder="Full name" value={userForm.full_name} onChange={(e) => setUserForm((f) => ({ ...f, full_name: e.target.value }))} />
          {!editingUser && (
            <input className="input" type="password" required minLength={6} placeholder="Initial password (min 6 chars)" value={userForm.password} onChange={(e) => setUserForm((f) => ({ ...f, password: e.target.value }))} />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <select className="input" value={userForm.role} onChange={(e) => setUserForm((f) => ({ ...f, role: e.target.value }))}>
              <option value="biller">Biller</option>
              <option value="admin">Admin</option>
            </select>
            {userForm.role === 'biller' && (
              <select className="input" value={userForm.assigned_counter_id} onChange={(e) => setUserForm((f) => ({ ...f, assigned_counter_id: e.target.value }))}>
                <option value="">No counter</option>
                {counters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
                ))}
              </select>
            )}
          </div>
          {userForm.role === 'biller' && (
            <div className="rounded-lg border border-pos-border p-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase text-pos-text-muted">Biller Permissions</p>
              <div className="grid grid-cols-2 gap-1.5 text-[12px]">
                {Object.entries(BILLER_PERM_LABELS).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(userForm.permissions?.[k])}
                      onChange={(e) => setUserForm((f) => ({ ...f, permissions: { ...f.permissions, [k]: e.target.checked } }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setUserModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm">{editingUser ? 'Save' : 'Create'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={counterModal} onClose={() => setCounterModal(false)} title="Create Counter" size="sm">
        <form onSubmit={saveCounter} className="space-y-3">
          <input className="input" required placeholder="Counter name (e.g. Counter 2)" value={counterForm.name} onChange={(e) => setCounterForm((f) => ({ ...f, name: e.target.value }))} />
          <input className="input" required placeholder="Code (e.g. C2)" value={counterForm.code} onChange={(e) => setCounterForm((f) => ({ ...f, code: e.target.value }))} />
          <input className="input" placeholder="Location (optional)" value={counterForm.location} onChange={(e) => setCounterForm((f) => ({ ...f, location: e.target.value }))} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setCounterModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm">Create</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(resetModal)} onClose={() => setResetModal(null)} title={`Reset Password: ${resetModal?.username || ''}`} size="sm">
        <form onSubmit={doResetPassword} className="space-y-3">
          <input className="input" type="password" required minLength={6} placeholder="New password (min 6 chars)" value={resetPwd} onChange={(e) => setResetPwd(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setResetModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm">Reset Password</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
