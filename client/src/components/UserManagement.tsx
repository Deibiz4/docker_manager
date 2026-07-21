import { useEffect, useState } from 'react';
import { Users, Trash2, Shield, Eye, Wrench, Plus, Loader2, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { authenticatedFetch } from '../utils/apiClient';

interface User {
  username: string;
  role: 'admin' | 'operator' | 'viewer';
  createdAt?: string;
}

const ROLE_CONFIG = {
  admin:    { label: 'Admin',    icon: Shield,  color: 'text-red-500',    bg: 'bg-red-500/10'   },
  operator: { label: 'Operador', icon: Wrench,   color: 'text-blue-500',   bg: 'bg-blue-500/10'  },
  viewer:   { label: 'Visor',    icon: Eye,      color: 'text-green-500',  bg: 'bg-green-500/10' },
};

export default function UserManagement() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'operator' | 'viewer'>('operator');

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await authenticatedFetch('/api/users');
      if (!res.ok) throw new Error('Failed to fetch users');
      setUsers(await res.json());
    } catch (err: any) {
      toast.error(err.message || 'Error loading users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword.trim()) {
      toast.error('Usuario y contraseña son obligatorios');
      return;
    }
    setCreating(true);
    try {
      const res = await authenticatedFetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newUsername.trim(), password: newPassword, role: newRole }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create user');
      }
      toast.success(`Usuario '${newUsername}' creado`);
      setNewUsername('');
      setNewPassword('');
      setNewRole('operator');
      setShowForm(false);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || 'Error al crear usuario');
    } finally {
      setCreating(false);
    }
  };

  const handleChangeRole = async (username: string, role: string) => {
    try {
      const res = await authenticatedFetch(`/api/users/${username}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update role');
      }
      toast.success(`Rol de '${username}' actualizado`);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || 'Error al cambiar rol');
    }
  };

  const handleDeleteUser = async (username: string) => {
    if (!confirm(`¿Eliminar el usuario '${username}'? Esta acción no se puede deshacer.`)) return;
    try {
      const res = await authenticatedFetch(`/api/users/${username}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete user');
      }
      toast.success(`Usuario '${username}' eliminado`);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar usuario');
    }
  };

  const inputClass = "w-full bg-card border border-border focus:border-primary focus:outline-none rounded-lg px-3 py-2 text-sm";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          Gestión de Usuarios
        </h2>
        <div className="flex gap-2">
          <button onClick={fetchUsers} className="p-2 bg-secondary rounded-lg hover:bg-secondary/80 transition-colors" title="Actualizar">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nuevo usuario
          </button>
        </div>
      </div>

      {/* Create User Form */}
      {showForm && (
        <form onSubmit={handleCreateUser} className="bg-card rounded-xl border p-4 space-y-3">
          <p className="text-sm font-semibold">Crear nuevo usuario</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              className={inputClass}
              placeholder="Nombre de usuario"
              value={newUsername}
              onChange={e => setNewUsername(e.target.value)}
              required
            />
            <input
              className={inputClass}
              placeholder="Contraseña (mín. 6 caracteres)"
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              required
            />
            <select
              className={inputClass}
              value={newRole}
              onChange={e => setNewRole(e.target.value as 'admin' | 'operator' | 'viewer')}
            >
              <option value="operator">Operador</option>
              <option value="viewer">Visor</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-sm transition-colors">
              Cancelar
            </button>
            <button type="submit" disabled={creating} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold transition-colors disabled:opacity-60 flex items-center gap-2">
              {creating && <Loader2 className="w-3 h-3 animate-spin" />}
              {creating ? 'Creando...' : 'Crear usuario'}
            </button>
          </div>
        </form>
      )}

      {/* User List */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          Cargando usuarios...
        </div>
      ) : users.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">No hay usuarios registrados.</div>
      ) : (
        <div className="grid gap-3">
          {users.map(user => {
            const cfg = ROLE_CONFIG[user.role] ?? ROLE_CONFIG.viewer;
            const RoleIcon = cfg.icon;
            return (
              <div key={user.username} className="bg-card rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${cfg.bg}`}>
                    <RoleIcon className={`w-5 h-5 ${cfg.color}`} />
                  </div>
                  <div>
                    <p className="font-semibold">{user.username}</p>
                    {user.createdAt && (
                      <p className="text-xs text-muted-foreground">
                        Creado: {new Date(user.createdAt).toLocaleDateString('es-ES')}
                      </p>
                    )}
                  </div>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color} border border-current/20`}>
                    {cfg.label}
                  </span>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <select
                    className="text-sm bg-secondary rounded-lg px-2 py-1.5 border border-transparent focus:border-primary focus:outline-none"
                    value={user.role}
                    onChange={e => handleChangeRole(user.username, e.target.value)}
                  >
                    <option value="viewer">Visor</option>
                    <option value="operator">Operador</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button
                    onClick={() => handleDeleteUser(user.username)}
                    className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                    title="Eliminar usuario"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
