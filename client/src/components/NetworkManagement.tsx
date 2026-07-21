import { useState, useEffect } from 'react';
import { Network, Plus, Trash2, RefreshCw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { authenticatedFetch } from '../utils/apiClient';

interface IPAMConfig {
    Subnet?: string;
    Gateway?: string;
}

interface DockerNetwork {
    Id: string;
    Name: string;
    Driver: string;
    Scope: string;
    IPAM: {
        Config: IPAMConfig[];
    };
    Containers: { [key: string]: any } | null;
    Internal: boolean;
    Created: string;
}

export default function NetworkManagement() {
    const [networks, setNetworks] = useState<DockerNetwork[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [newName, setNewName] = useState('');
    const [newDriver, setNewDriver] = useState('bridge');
    const [newSubnet, setNewSubnet] = useState('');
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        fetchNetworks();
    }, []);

    const fetchNetworks = async () => {
        setLoading(true);
        try {
            const res = await authenticatedFetch('/api/networks');
            const data = await res.json();
            setNetworks(data || []);
        } catch (error) {
            console.error('Error fetching networks:', error);
            toast.error('Failed to load networks');
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async () => {
        if (!newName.trim()) {
            toast.error('Please enter a network name');
            return;
        }

        setCreating(true);
        try {
            const body: any = { name: newName, driver: newDriver };
            if (newSubnet.trim()) {
                body.subnet = newSubnet.trim();
            }

            const res = await authenticatedFetch('/api/networks', {
                method: 'POST',
                body: JSON.stringify(body)
            });

            const data = await res.json();

            if (res.ok) {
                toast.success('Network created successfully');
                setNewName('');
                setNewDriver('bridge');
                setNewSubnet('');
                fetchNetworks();
            } else {
                toast.error(`Error: ${data.error}`);
            }
        } catch (error: any) {
            toast.error(`Failed to create network: ${error.message}`);
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (!confirm(`Are you sure you want to delete network "${name}"?`)) {
            return;
        }

        try {
            const res = await authenticatedFetch(`/api/networks/${id}`, {
                method: 'DELETE'
            });

            if (res.ok) {
                toast.success('Network deleted successfully');
                fetchNetworks();
            } else {
                const data = await res.json();
                toast.error(`Error: ${data.error}`);
            }
        } catch (error: any) {
            toast.error(`Failed to delete network: ${error.message}`);
        }
    };

    const filteredNetworks = networks.filter(net =>
        net.Name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        net.Driver.toLowerCase().includes(searchQuery.toLowerCase()) ||
        net.Id.substring(0, 12).toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getSubnet = (network: DockerNetwork): string => {
        if (network.IPAM && network.IPAM.Config && network.IPAM.Config.length > 0) {
            return network.IPAM.Config[0].Subnet || '-';
        }
        return '-';
    };

    const getContainerCount = (network: DockerNetwork): number => {
        return Object.keys(network.Containers || {}).length;
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <Network className="w-8 h-8 text-primary" />
                    <div>
                        <h2 className="text-2xl font-bold">Docker Networks</h2>
                        <p className="text-sm text-muted-foreground">{networks.length} networks</p>
                    </div>
                </div>
                <button
                    onClick={fetchNetworks}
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
                    Create New Network
                </h3>
                <div className="flex gap-2 flex-wrap">
                    <input
                        type="text"
                        placeholder="Network name"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="flex-1 min-w-[200px] bg-secondary px-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                        disabled={creating}
                    />
                    <select
                        value={newDriver}
                        onChange={(e) => setNewDriver(e.target.value)}
                        className="w-32 bg-secondary px-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                        disabled={creating}
                    >
                        <option value="bridge">bridge</option>
                        <option value="host">host</option>
                        <option value="overlay">overlay</option>
                        <option value="macvlan">macvlan</option>
                        <option value="none">none</option>
                    </select>
                    <input
                        type="text"
                        placeholder="Subnet (optional, e.g., 172.28.0.0/16)"
                        value={newSubnet}
                        onChange={(e) => setNewSubnet(e.target.value)}
                        className="w-64 bg-secondary px-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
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
                    placeholder="Search networks..."
                    className="w-full bg-secondary pl-10 pr-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            {/* Networks Table */}
            <div className="bg-card rounded-xl border overflow-hidden">
                {loading ? (
                    <div className="p-8 text-center text-muted-foreground">Loading networks...</div>
                ) : filteredNetworks.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">No networks found</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-secondary/50 border-b">
                                <tr>
                                    <th className="text-left p-3 text-sm font-semibold">Name</th>
                                    <th className="text-left p-3 text-sm font-semibold">ID</th>
                                    <th className="text-left p-3 text-sm font-semibold">Driver</th>
                                    <th className="text-left p-3 text-sm font-semibold">Scope</th>
                                    <th className="text-left p-3 text-sm font-semibold">IPAM Subnet</th>
                                    <th className="text-left p-3 text-sm font-semibold">Containers</th>
                                    <th className="text-right p-3 text-sm font-semibold">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredNetworks.map((network) => (
                                    <tr key={network.Id} className="border-b hover:bg-secondary/30 transition-colors">
                                        <td className="p-3 text-sm font-medium">{network.Name}</td>
                                        <td className="p-3 text-xs font-mono text-muted-foreground">
                                            {network.Id.substring(0, 12)}
                                        </td>
                                        <td className="p-3 text-sm">
                                            <span className="px-2 py-1 bg-primary/10 text-primary rounded text-xs font-mono">
                                                {network.Driver}
                                            </span>
                                        </td>
                                        <td className="p-3 text-sm text-muted-foreground capitalize">{network.Scope}</td>
                                        <td className="p-3 text-sm text-muted-foreground font-mono">
                                            {getSubnet(network)}
                                        </td>
                                        <td className="p-3 text-sm">
                                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                                                getContainerCount(network) > 0
                                                    ? 'bg-green-500/10 text-green-600'
                                                    : 'bg-secondary text-muted-foreground'
                                            }`}>
                                                {getContainerCount(network)}
                                            </span>
                                        </td>
                                        <td className="p-3">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    onClick={() => handleDelete(network.Id, network.Name)}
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
