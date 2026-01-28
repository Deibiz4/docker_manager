import { useState, useEffect } from 'react';
import { X, Plus, Trash2, Save, AlertTriangle } from 'lucide-react';
import { authenticatedFetch } from '../utils/apiClient';

interface EditModalProps {
    container: any;
    isOpen: boolean;
    onClose: () => void;
    onSave: (id: string, updates: any) => Promise<void>;
}

export default function EditModal({ container, isOpen, onClose, onSave }: EditModalProps) {
    const [ports, setPorts] = useState<{ ip: string; privatePort: string; publicPort: string; type: string }[]>([]);
    const [envVars, setEnvVars] = useState<{ key: string; value: string }[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<'ports' | 'env'>('ports');

    useEffect(() => {
        if (container) {
            // Parse Ports
            const containerPorts = new Set<string>();
            const uniquePorts: any[] = [];

            container.Ports.forEach((p: any) => {
                if (p.PublicPort) {
                    const key = `${p.PublicPort}:${p.PrivatePort}/${p.Type}`;
                    if (!containerPorts.has(key)) {
                        containerPorts.add(key);
                        uniquePorts.push({
                            ip: p.IP || '0.0.0.0',
                            privatePort: p.PrivatePort.toString(),
                            publicPort: p.PublicPort.toString(),
                            type: p.Type
                        });
                    }
                }
            });
            setPorts(uniquePorts);

            // Parse Env Vars
            if (container.Env) {
                const parsedEnv = container.Env.map((e: string) => {
                    const [key, ...rest] = e.split('=');
                    return { key, value: rest.join('=') };
                });
                setEnvVars(parsedEnv);
            } else {
                // Fetch inspect data if env is missing
                authenticatedFetch(`/api/containers/${container.Id}/inspect`)
                    .then(res => res.json())
                    .then(data => {
                        const parsedEnv = data.Config.Env ? data.Config.Env.map((e: string) => {
                            const [key, ...rest] = e.split('=');
                            return { key, value: rest.join('=') };
                        }) : [];
                        setEnvVars(parsedEnv);
                    })
                    .catch(console.error);
            }
        }
    }, [container, isOpen]);

    const handleAddPort = () => {
        setPorts([...ports, { ip: '0.0.0.0', privatePort: '', publicPort: '', type: 'tcp' }]);
    };

    const handleRemovePort = (index: number) => {
        setPorts(ports.filter((_, i) => i !== index));
    };

    const handlePortChange = (index: number, field: string, value: string) => {
        const newPorts = [...ports];
        (newPorts[index] as any)[field] = value;
        setPorts(newPorts);
    };

    const handleAddEnv = () => {
        setEnvVars([...envVars, { key: '', value: '' }]);
    };

    const handleRemoveEnv = (index: number) => {
        setEnvVars(envVars.filter((_, i) => i !== index));
    };

    const handleEnvChange = (index: number, field: 'key' | 'value', value: string) => {
        const newEnv = [...envVars];
        newEnv[index][field] = value;
        setEnvVars(newEnv);
    };

    const handleSave = async () => {
        setLoading(true);
        const portBindings: any = {};

        ports.forEach(p => {
            if (p.privatePort && p.publicPort) {
                const key = `${p.privatePort}/${p.type}`;
                portBindings[key] = [{ HostPort: p.publicPort }];
            }
        });

        const envArray = envVars
            .filter(e => e.key)
            .map(e => `${e.key}=${e.value}`);

        await onSave(container.Id, {
            PortBindings: portBindings,
            Env: envArray
        });
        setLoading(false);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-card text-card-foreground rounded-xl w-full max-w-2xl shadow-xl border flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center p-6 border-b flex-shrink-0">
                    <h2 className="text-xl font-bold">Edit Container: {container?.Names[0]}</h2>
                    <button onClick={onClose} className="p-1 hover:bg-secondary rounded-full">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex border-b flex-shrink-0">
                    <button
                        className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'ports' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground hover:bg-secondary/50'}`}
                        onClick={() => setActiveTab('ports')}
                    >
                        Ports
                    </button>
                    <button
                        className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'env' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground hover:bg-secondary/50'}`}
                        onClick={() => setActiveTab('env')}
                    >
                        Environment Variables
                    </button>
                </div>

                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                    {activeTab === 'ports' ? (
                        <div className="space-y-4">
                            {ports.map((port, i) => (
                                <div key={i} className="flex gap-2 items-center">
                                    <div className="flex-1">
                                        <label className="text-xs text-muted-foreground block mb-1">Host Port</label>
                                        <input
                                            type="text"
                                            value={port.publicPort}
                                            onChange={(e) => handlePortChange(i, 'publicPort', e.target.value)}
                                            className="w-full bg-secondary rounded px-3 py-2 text-sm border border-transparent focus:border-primary focus:outline-none"
                                            placeholder="8080"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <label className="text-xs text-muted-foreground block mb-1">Container Port</label>
                                        <input
                                            type="text"
                                            value={port.privatePort}
                                            onChange={(e) => handlePortChange(i, 'privatePort', e.target.value)}
                                            className="w-full bg-secondary rounded px-3 py-2 text-sm border border-transparent focus:border-primary focus:outline-none"
                                            placeholder="80"
                                        />
                                    </div>
                                    <div className="w-24">
                                        <label className="text-xs text-muted-foreground block mb-1">Type</label>
                                        <select
                                            value={port.type}
                                            onChange={(e) => handlePortChange(i, 'type', e.target.value)}
                                            className="w-full bg-secondary rounded px-3 py-2 text-sm border border-transparent focus:border-primary focus:outline-none"
                                        >
                                            <option value="tcp">TCP</option>
                                            <option value="udp">UDP</option>
                                        </select>
                                    </div>
                                    <button
                                        onClick={() => handleRemovePort(i)}
                                        className="mt-5 p-2 text-red-500 hover:bg-red-500/10 rounded"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                            <button
                                onClick={handleAddPort}
                                className="flex items-center gap-2 text-sm text-primary hover:text-primary/80"
                            >
                                <Plus className="w-4 h-4" /> Add Port
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {envVars.map((env, i) => (
                                <div key={i} className="flex gap-2 items-center">
                                    <div className="flex-1">
                                        <label className="text-xs text-muted-foreground block mb-1">Key</label>
                                        <input
                                            type="text"
                                            value={env.key}
                                            onChange={(e) => handleEnvChange(i, 'key', e.target.value)}
                                            className="w-full bg-secondary rounded px-3 py-2 text-sm border border-transparent focus:border-primary focus:outline-none font-mono"
                                            placeholder="MY_VAR"
                                        />
                                    </div>
                                    <div className="flex-[2]">
                                        <label className="text-xs text-muted-foreground block mb-1">Value</label>
                                        <input
                                            type="text"
                                            value={env.value}
                                            onChange={(e) => handleEnvChange(i, 'value', e.target.value)}
                                            className="w-full bg-secondary rounded px-3 py-2 text-sm border border-transparent focus:border-primary focus:outline-none font-mono"
                                            placeholder="value"
                                        />
                                    </div>
                                    <button
                                        onClick={() => handleRemoveEnv(i)}
                                        className="mt-5 p-2 text-red-500 hover:bg-red-500/10 rounded"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                            <button
                                onClick={handleAddEnv}
                                className="flex items-center gap-2 text-sm text-primary hover:text-primary/80"
                            >
                                <Plus className="w-4 h-4" /> Add Variable
                            </button>
                        </div>
                    )}

                    <div className="bg-yellow-500/10 text-yellow-600 p-4 rounded-lg flex gap-3 text-sm mt-6">
                        <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                        <p>
                            Saving changes will <strong>recreate</strong> this container.
                            The original image will be used, and data in non-persistent volumes may be lost.
                        </p>
                    </div>
                </div>

                <div className="p-6 border-t bg-secondary/20 flex justify-end gap-3 rounded-b-xl flex-shrink-0">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 hover:bg-secondary rounded-lg transition-colors font-medium"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={loading}
                        className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity flex items-center gap-2 font-medium disabled:opacity-50"
                    >
                        {loading ? 'Recreating...' : (
                            <>
                                <Save className="w-4 h-4" /> Save & Recreate
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
