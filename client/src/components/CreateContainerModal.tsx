import { useState } from 'react';
import { X, Plus, Trash2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { authenticatedFetch } from '../utils/apiClient';

interface PortMapping {
  hostPort: string;
  containerPort: string;
  protocol: 'tcp' | 'udp';
}

interface VolumeMapping {
  hostPath: string;
  containerPath: string;
  readOnly: boolean;
}

interface EnvVar {
  key: string;
  value: string;
}

interface CreateContainerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateContainerModal({ isOpen, onClose, onCreated }: CreateContainerModalProps) {
  const [image, setImage] = useState('');
  const [name, setName] = useState('');
  const [restartPolicy, setRestartPolicy] = useState('no');
  const [network, setNetwork] = useState('');
  const [ports, setPorts] = useState<PortMapping[]>([{ hostPort: '', containerPort: '', protocol: 'tcp' }]);
  const [volumes, setVolumes] = useState<VolumeMapping[]>([{ hostPath: '', containerPath: '', readOnly: false }]);
  const [envVars, setEnvVars] = useState<EnvVar[]>([{ key: '', value: '' }]);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const addPort = () => setPorts([...ports, { hostPort: '', containerPort: '', protocol: 'tcp' }]);
  const removePort = (i: number) => setPorts(ports.filter((_, idx) => idx !== i));
  const updatePort = (i: number, field: keyof PortMapping, value: string) =>
    setPorts(ports.map((p, idx) => idx === i ? { ...p, [field]: value } : p));

  const addVolume = () => setVolumes([...volumes, { hostPath: '', containerPath: '', readOnly: false }]);
  const removeVolume = (i: number) => setVolumes(volumes.filter((_, idx) => idx !== i));
  const updateVolume = (i: number, field: keyof VolumeMapping, value: string | boolean) =>
    setVolumes(volumes.map((v, idx) => idx === i ? { ...v, [field]: value } : v));

  const addEnv = () => setEnvVars([...envVars, { key: '', value: '' }]);
  const removeEnv = (i: number) => setEnvVars(envVars.filter((_, idx) => idx !== i));
  const updateEnv = (i: number, field: keyof EnvVar, value: string) =>
    setEnvVars(envVars.map((e, idx) => idx === i ? { ...e, [field]: value } : e));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!image.trim()) {
      toast.error('Image name is required');
      return;
    }

    setLoading(true);
    try {
      const payload: any = {
        image: image.trim(),
        ports: ports.filter(p => p.hostPort && p.containerPort),
        volumes: volumes.filter(v => v.hostPath && v.containerPath),
        env: envVars.filter(e => e.key).map(e => `${e.key}=${e.value}`),
        restartPolicy: restartPolicy !== 'no' ? restartPolicy : undefined,
      };
      if (name.trim()) payload.name = name.trim();
      if (network.trim()) payload.network = network.trim();

      const res = await authenticatedFetch('/api/containers/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create container');
      }

      toast.success('Container created and started!');
      onCreated();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create container');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "w-full bg-secondary border border-transparent focus:border-primary focus:outline-none rounded-lg px-3 py-2 text-sm";
  const labelClass = "block text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-xl font-bold">Crear Contenedor</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-secondary transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form id="create-container-form" onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5 flex-1">
          {/* Basic */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Imagen <span className="text-red-500">*</span></label>
              <input className={inputClass} placeholder="nginx:alpine" value={image} onChange={e => setImage(e.target.value)} required />
            </div>
            <div>
              <label className={labelClass}>Nombre del contenedor</label>
              <input className={inputClass} placeholder="mi-contenedor" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Política de reinicio</label>
              <select className={inputClass} value={restartPolicy} onChange={e => setRestartPolicy(e.target.value)}>
                <option value="no">No reiniciar</option>
                <option value="always">Siempre</option>
                <option value="unless-stopped">A menos que se detenga</option>
                <option value="on-failure">En caso de fallo</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Red (network)</label>
              <input className={inputClass} placeholder="bridge" value={network} onChange={e => setNetwork(e.target.value)} />
            </div>
          </div>

          {/* Ports */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className={labelClass}>Puertos</label>
              <button type="button" onClick={addPort} className="text-xs flex items-center gap-1 text-primary hover:text-primary/80 transition-colors">
                <Plus className="w-3 h-3" /> Añadir
              </button>
            </div>
            <div className="space-y-2">
              {ports.map((p, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <input className={inputClass} placeholder="Host" value={p.hostPort} onChange={e => updatePort(i, 'hostPort', e.target.value)} />
                  <span className="text-muted-foreground text-sm">:</span>
                  <input className={inputClass} placeholder="Contenedor" value={p.containerPort} onChange={e => updatePort(i, 'containerPort', e.target.value)} />
                  <select className="bg-secondary rounded-lg px-2 py-2 text-sm border border-transparent focus:border-primary focus:outline-none" value={p.protocol} onChange={e => updatePort(i, 'protocol', e.target.value)}>
                    <option value="tcp">tcp</option>
                    <option value="udp">udp</option>
                  </select>
                  <button type="button" onClick={() => removePort(i)} className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Volumes */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className={labelClass}>Volúmenes</label>
              <button type="button" onClick={addVolume} className="text-xs flex items-center gap-1 text-primary hover:text-primary/80 transition-colors">
                <Plus className="w-3 h-3" /> Añadir
              </button>
            </div>
            <div className="space-y-2">
              {volumes.map((v, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <input className={inputClass} placeholder="Ruta host" value={v.hostPath} onChange={e => updateVolume(i, 'hostPath', e.target.value)} />
                  <span className="text-muted-foreground text-sm">:</span>
                  <input className={inputClass} placeholder="Ruta contenedor" value={v.containerPath} onChange={e => updateVolume(i, 'containerPath', e.target.value)} />
                  <label className="flex items-center gap-1 text-xs text-muted-foreground whitespace-nowrap">
                    <input type="checkbox" checked={v.readOnly} onChange={e => updateVolume(i, 'readOnly', e.target.checked)} />
                    ro
                  </label>
                  <button type="button" onClick={() => removeVolume(i)} className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Env Vars */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className={labelClass}>Variables de entorno</label>
              <button type="button" onClick={addEnv} className="text-xs flex items-center gap-1 text-primary hover:text-primary/80 transition-colors">
                <Plus className="w-3 h-3" /> Añadir
              </button>
            </div>
            <div className="space-y-2">
              {envVars.map((e, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <input className={inputClass} placeholder="CLAVE" value={e.key} onChange={ev => updateEnv(i, 'key', ev.target.value)} />
                  <span className="text-muted-foreground text-sm">=</span>
                  <input className={inputClass} placeholder="valor" value={e.value} onChange={ev => updateEnv(i, 'value', ev.target.value)} />
                  <button type="button" onClick={() => removeEnv(i)} className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="flex justify-end gap-3 p-5 border-t">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-sm transition-colors">
            Cancelar
          </button>
          <button type="submit" form="create-container-form" disabled={loading} className="px-5 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Creando...' : 'Crear contenedor'}
          </button>
        </div>
      </div>
    </div>
  );
}
