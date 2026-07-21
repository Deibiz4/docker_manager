import { useState, useEffect } from 'react';
import { HardDrive, Plus, Trash2, RefreshCw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { authenticatedFetch } from '../utils/apiClient';

interface DockerVolume {
    Name: string;
    Driver: string;
    Mountpoint: string;
    CreatedAt: string;
    Scope: string;
    Labels: { [key: string]: string } | null;
}

export default function VolumeManagement() {
    const [volumes, setVolumes] = useState<DockerVolume[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [newName, setNewName] = useState('');
    const [newDriver, setNewDriver] = useState('local');
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        fetchVolumes();
    }, []);

    const fetchVolumes = async () => {
        setLoading(true);
        try {
            const res = await authenticatedFetch('/api/volumes');
            const data = await res.json();
            setVolumes(data.Volumes || data || []);
        } catch (error) {
            console.error('Error fetching volumes:', error);
            toast.error('Failed to load volumes');
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async () => {
        if (!newName.trim()) {
            toast.error('Please enter a volume name');
            return;
        }

        setCreating(true);
        try {
            const res = await authenticatedFetch('/api/volumes', {
                method: 'POST',
                body: JSON.stringify({ name: newName, driver: newDriver })
            });

            const data = await res.json();

            if (res.ok) {
                toast.success('Volume created successfully');
                setNewName('');
                setNewDriver('local');
                fetchVolumes();
            } else {
                toast.error(`Error: ${data.error}`);
            }
        } catch (error: any) {
            toast.error(`Failed to create volume: ${error.message}`);
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async (name: string) => {
        if (!confirm(`Are you sure you want to delete volume "${name}"?`)) {
            return;
        }

        try {
            const res = await authenticatedFetch(`/api/volumes/${name}`, {
                method: 'DELETE'
            });

            if (res.ok) {
                toast.success('Volume deleted successfully');
                fetchVolumes();
            } else {
                const data = await res.json();
                toast.error(`Error: ${data.error}`);
            }
        } catch (error: any) {
            toast.error(`Failed to delete volume: ${error.message}`);
        }
    };

    const filteredVolumes = volumes.filter(vol =>
        vol.Name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        vol.Driver.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <HardDrive className="w-8 h-8 text-primary" />
                    <div>
                        <h2 className="text-2xl font-bold">Docker Volumes</h2>
                        <p className="text-sm text-muted-foreground">{volumes.length} volumes</p>
                    </div>
                </div>
                <button
                    onClick={fetchVolumes}
                    className="p-2 bg-secondary rounded-lg hover:bg-secondary/80 transition-colors"
                    title="Refresh"
                >
                    <RefreshCw className="w-5 h-5" />
                </button>
            </div>

            {/* Create Section */}
            <div className="bg-card rounded-xl border p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Plus className="w-5 h-5 text-primary" />
                    Create New Volume
                </h3>
                <div className="flex gap-2">
                    <input
                        type="text"
                        placeholder="Volume name"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="flex-1 bg-secondary px-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                        disabled={creating}
                    />
                    <input
                        type="text"
                        placeholder="Driver"
                        value={newDriver}
                        onChange={(e) => setNewDriver(e.target.value)}
                        className="w-32 bg-secondary px-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                        disabled={creating}
                    />
                    <button
                        onClick={handleCreate}
                        disabled={creating}
                        className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity font-medium disabled:opacity-50 flex items-center gap-2"
                    >
                        <Plus className="w-4 h-4" />
                        {creating ? 'Creating...' : 'Create'}
                    </button>
                </div>
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                    type="text"
                    placeholder="Search volumes..."
                    className="w-full bg-secondary pl-10 pr-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            {/* Volumes Table */}
            <div className="bg-card rounded-xl border overflow-hidden">
                {loading ? (
                    <div className="p-8 text-center text-muted-foreground">Loading volumes...</div>
                ) : filteredVolumes.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">No volumes found</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-secondary/50 border-b">
                                <tr>
                                    <th className="text-left p-3 text-sm font-semibold">Name</th>
                                    <th className="text-left p-3 text-sm font-semibold">Driver</th>
                                    <th className="text-left p-3 text-sm font-semibold">Mountpoint</th>
                                    <th className="text-left p-3 text-sm font-semibold">Created</th>
                                    <th className="text-right p-3 text-sm font-semibold">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredVolumes.map((volume) => (
                                    <tr key={volume.Name} className="border-b hover:bg-secondary/30 transition-colors">
                                        <td className="p-3 text-sm font-medium font-mono">{volume.Name}</td>
                                        <td className="p-3 text-sm">
                                            <span className="px-2 py-1 bg-primary/10 text-primary rounded text-xs font-mono">
                                                {volume.Driver}
                                            </span>
                                        </td>
                                        <td className="p-3 text-sm text-muted-foreground font-mono truncate max-w-xs" title={volume.Mountpoint}>
                                            {volume.Mountpoint}
                                        </td>
                                        <td className="p-3 text-sm text-muted-foreground">
                                            {volume.CreatedAt ? new Date(volume.CreatedAt).toLocaleDateString() : 'N/A'}
                                        </td>
                                        <td className="p-3">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    onClick={() => handleDelete(volume.Name)}
                                                    className="p-1.5 rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500/20 transition-colors"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
