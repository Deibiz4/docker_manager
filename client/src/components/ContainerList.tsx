import { useEffect, useState } from 'react';
import { Box, Play, Square, RefreshCw, Trash2, Server, Settings, FileText, Search, Moon, Sun, Terminal, FileCode, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import EditModal from './EditModal';
import LogsModal from './LogsModal';
import TerminalModal from './TerminalModal';
import ComposeModal from './ComposeModal';
import ContainerStats from './ContainerStats';
import SystemStats from './SystemStats';
import ImageManagement from './ImageManagement';
import { authenticatedFetch } from '../utils/apiClient';

interface Container {
    Id: string;
    Names: string[];
    Image: string;
    State: string;
    Status: string;
    Ports: { IP?: string; PrivatePort: number; PublicPort?: number; Type: string }[];
    Labels: { [key: string]: string };
    Mounts: { Type: string; Source: string; Destination: string }[];
}

interface ContainerGroup {
    name: string;
    containers: Container[];
}

export default function ContainerList() {
    const [containers, setContainers] = useState<Container[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingContainer, setEditingContainer] = useState<Container | null>(null);
    const [logsContainer, setLogsContainer] = useState<Container | null>(null);
    const [terminalContainer, setTerminalContainer] = useState<Container | null>(null);
    const [composeProject, setComposeProject] = useState<string | null>(null);
    const [currentView, setCurrentView] = useState<'containers' | 'images'>('containers');

    // Theme State
    const [theme, setTheme] = useState<'light' | 'dark'>(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('theme') as 'light' | 'dark' || 'light';
        }
        return 'light';
    });

    // Search & Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'running' | 'exited'>('all');

    const fetchContainers = async () => {
        try {
            const res = await authenticatedFetch('/api/containers');
            const data = await res.json();
            setContainers(data);
        } catch (error) {
            console.error('Error fetching containers:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    useEffect(() => {
        fetchContainers();
        const interval = setInterval(fetchContainers, 5000);
        return () => clearInterval(interval);
    }, []);

    const toggleTheme = () => {
        setTheme(theme === 'light' ? 'dark' : 'light');
    };

    const handleAction = async (id: string, action: string) => {
        try {
            await fetch(`http://localhost:3002/api/containers/${id}/${action}`, { method: 'POST' });
            toast.success(`Container ${action}ed successfully`);
            fetchContainers();
        } catch (error) {
            console.error(`Error ${action} container:`, error);
            toast.error(`Failed to ${action} container`);
        }
    };

    const handleSaveEdit = async (id: string, updates: any) => {
        try {
            await fetch(`http://localhost:3002/api/containers/${id}/update`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updates)
            });
            toast.success('Container updated successfully');
            fetchContainers();
            setEditingContainer(null);
        } catch (error) {
            console.error('Error updating container:', error);
            toast.error('Failed to update container');
        }
    };

    const handleGroupAction = async (groupContainers: Container[], action: string) => {
        for (const container of groupContainers) {
            if (action === 'start' && container.State !== 'running') {
                await handleAction(container.Id, 'start');
            } else if (action === 'stop' && container.State === 'running') {
                await handleAction(container.Id, 'stop');
            }
        }
    };

    // Filter Logic
    const filteredContainers = containers.filter(container => {
        const matchesSearch =
            container.Names[0].toLowerCase().includes(searchQuery.toLowerCase()) ||
            container.Image.toLowerCase().includes(searchQuery.toLowerCase()) ||
            container.Id.substring(0, 12).includes(searchQuery.toLowerCase());

        const matchesStatus = statusFilter === 'all' || container.State === statusFilter;

        return matchesSearch && matchesStatus;
    });

    // Grouping Logic (Applied to filtered results)
    const groupedContainers: ContainerGroup[] = filteredContainers.reduce((acc: ContainerGroup[], container) => {
        const project = container.Labels['com.docker.compose.project'] || 'Standalone';
        const group = acc.find(g => g.name === project);
        if (group) {
            group.containers.push(container);
        } else {
            acc.push({ name: project, containers: [container] });
        }
        return acc;
    }, []).sort((a, b) => {
        if (a.name === 'Standalone') return 1;
        if (b.name === 'Standalone') return -1;
        return a.name.localeCompare(b.name);
    });

    if (loading) return <div className="text-center p-10">Loading containers...</div>;

    return (
        <div className="container mx-auto p-6 space-y-8 min-h-screen">
            <EditModal
                container={editingContainer}
                isOpen={!!editingContainer}
                onClose={() => setEditingContainer(null)}
                onSave={handleSaveEdit}
            />
            <LogsModal
                container={logsContainer}
                isOpen={!!logsContainer}
                onClose={() => setLogsContainer(null)}
            />
            <TerminalModal
                container={terminalContainer}
                isOpen={!!terminalContainer}
                onClose={() => setTerminalContainer(null)}
            />
            <ComposeModal
                projectName={composeProject}
                isOpen={!!composeProject}
                onClose={() => setComposeProject(null)}
            />

            <SystemStats containers={containers} />

            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold flex items-center gap-3">
                        <Server className="w-8 h-8" /> Docker Manager
                    </h1>
                    <div className="flex gap-2 mt-2">
                        <button
                            onClick={() => setCurrentView('containers')}
                            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${currentView === 'containers'
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-secondary hover:bg-secondary/80'
                                }`}
                        >
                            <Box className="w-4 h-4" />
                            Containers
                        </button>
                        <button
                            onClick={() => setCurrentView('images')}
                            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${currentView === 'images'
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-secondary hover:bg-secondary/80'
                                }`}
                        >
                            <Package className="w-4 h-4" />
                            Images
                        </button>
                    </div>
                </div>

                {/* Search & Filter Bar */}
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <div className="relative flex-1 md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <input
                            type="text"
                            placeholder="Search containers..."
                            className="w-full bg-secondary pl-9 pr-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <div className="flex bg-secondary p-1 rounded-lg">
                        <button
                            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${statusFilter === 'all' ? 'bg-background shadow text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                            onClick={() => setStatusFilter('all')}
                        >
                            All
                        </button>
                        <button
                            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${statusFilter === 'running' ? 'bg-background shadow text-green-500' : 'text-muted-foreground hover:text-green-500'}`}
                            onClick={() => setStatusFilter('running')}
                        >
                            Running
                        </button>
                        <button
                            className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${statusFilter === 'exited' ? 'bg-background shadow text-red-500' : 'text-muted-foreground hover:text-red-500'}`}
                            onClick={() => setStatusFilter('exited')}
                        >
                            Stopped
                        </button>
                    </div>

                    <button
                        onClick={toggleTheme}
                        className="p-2 bg-secondary rounded-lg hover:bg-secondary/80 transition-colors"
                        title="Toggle Theme"
                    >
                        {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                    </button>

                    <button
                        onClick={fetchContainers}
                        className="p-2 bg-secondary rounded-lg hover:bg-secondary/80 transition-colors hidden md:block"
                        title="Refresh List"
                    >
                        <RefreshCw className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Conditional View Rendering */}
            {currentView === 'images' ? (
                <ImageManagement />
            ) : (
                <>
                    {/* Container Groups */}
                    <div className="grid gap-8">
                        {groupedContainers.length === 0 ? (
                            <div className="text-center py-10 text-muted-foreground">
                                <p>No containers found matching your criteria.</p>
                                <button
                                    onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
                                    className="mt-2 text-primary hover:underline text-sm"
                                >
                                    Clear filters
                                </button>
                            </div>
                        ) : groupedContainers.map(group => (
                            <div key={group.name} className="space-y-4">
                                <div className="flex items-center justify-between border-b pb-2">
                                    <h2 className="text-xl font-semibold flex items-center gap-2">
                                        <Box className="w-5 h-5 text-primary" />
                                        {group.name}
                                        <span className="text-xs font-normal text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                                            {group.containers.length}
                                        </span>
                                        {group.name !== 'Standalone' && (
                                            <button
                                                onClick={() => setComposeProject(group.name)}
                                                className="ml-2 p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                                                title="View docker-compose.yml"
                                            >
                                                <FileCode className="w-4 h-4" />
                                            </button>
                                        )}
                                    </h2>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => handleGroupAction(group.containers, 'start')}
                                            className="text-xs bg-green-500/10 text-green-600 px-2 py-1 rounded hover:bg-green-500/20 transition-colors"
                                        >
                                            Start All
                                        </button>
                                        <button
                                            onClick={() => handleGroupAction(group.containers, 'stop')}
                                            className="text-xs bg-yellow-500/10 text-yellow-600 px-2 py-1 rounded hover:bg-yellow-500/20 transition-colors"
                                        >
                                            Stop All
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {group.containers.map(container => (
                                        <div
                                            key={container.Id}
                                            className={`bg-card rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group ${(container.Labels?.['docker-manager.self'] === 'true' ||
                                                container.Labels?.['docker-manager.protected'] === 'true')
                                                ? 'border-2'
                                                : 'border'
                                                }`}
                                            style={(container.Labels?.['docker-manager.self'] === 'true' ||
                                                container.Labels?.['docker-manager.protected'] === 'true')
                                                ? { borderColor: '#ef4444' }
                                                : undefined}
                                        >
                                            <div className="p-4">
                                                <div className="flex justify-between items-start mb-3">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <h3 className="font-semibold text-lg truncate pr-2" title={container.Names[0].replace('/', '')}>
                                                                {container.Names[0].replace('/', '')}
                                                            </h3>
                                                            {(container.Labels?.['docker-manager.self'] === 'true' ||
                                                                container.Labels?.['docker-manager.protected'] === 'true') && (
                                                                    <span className="px-2 py-0.5 bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold rounded uppercase border border-blue-500/30 flex-shrink-0">
                                                                        SELF
                                                                    </span>
                                                                )}
                                                        </div>
                                                        <div className="flex items-center gap-2 mt-1">
                                                            <div className={`w-2 h-2 rounded-full ${container.State === 'running' ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                                            <span className="text-xs text-muted-foreground capitalize">{container.State} ({container.Status})</span>
                                                            {(container as any).State?.Health?.Status && (
                                                                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${(container as any).State.Health.Status === 'healthy' ? 'bg-green-500/20 text-green-600' :
                                                                    (container as any).State.Health.Status === 'unhealthy' ? 'bg-red-500/20 text-red-600' :
                                                                        'bg-yellow-500/20 text-yellow-600'
                                                                    }`}>
                                                                    {(container as any).State.Health.Status}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex gap-1">
                                                        <div className="p-1.5 rounded-lg bg-secondary text-xs font-mono text-muted-foreground">
                                                            {container.Id.substring(0, 12)}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="text-sm text-muted-foreground space-y-2 mb-4">
                                                    <p className="flex items-center gap-2">
                                                        <Box className="w-4 h-4" />
                                                        <span className="truncate" title={container.Image}>{container.Image}</span>
                                                    </p>
                                                    <div className="flex flex-wrap gap-1">
                                                        {container.Ports.filter(p => p.PublicPort).map((port, i) => {
                                                            const url = `http://localhost:${port.PublicPort}`;
                                                            return (
                                                                <a
                                                                    key={i}
                                                                    href={url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="bg-secondary hover:bg-primary/20 px-1.5 py-0.5 rounded text-xs text-secondary-foreground hover:text-primary transition-colors cursor-pointer"
                                                                    title={`Open ${url}`}
                                                                >
                                                                    {port.PublicPort}:{port.PrivatePort}
                                                                </a>
                                                            );
                                                        })}
                                                    </div>

                                                    {/* Stats Section */}
                                                    <div className="mt-3 pt-3 border-t">
                                                        <ContainerStats containerId={container.Id} isRunning={container.State === 'running'} />
                                                    </div>

                                                    {/* Volumes Section */}
                                                    {container.Mounts && container.Mounts.length > 0 && (
                                                        <div className="mt-3 pt-3 border-t">
                                                            <p className="text-xs font-semibold mb-2 flex items-center gap-1 opacity-70">
                                                                <span className="font-bold">Volumes</span>
                                                            </p>
                                                            <div className="space-y-1">
                                                                {container.Mounts.map((mount, idx) => (
                                                                    <div key={idx} className="text-xs bg-secondary/50 p-1.5 rounded flex flex-col gap-0.5" title={mount.Source}>
                                                                        <div className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                                                                            <span className={`px-1 rounded text-[9px] font-bold ${mount.Type === 'bind' ? 'bg-blue-500/10 text-blue-500' : 'bg-orange-500/10 text-orange-500'}`}>
                                                                                {mount.Type === 'bind' ? 'BIND' : 'VOL'}
                                                                            </span>
                                                                            <span className="truncate flex-1">{mount.Source}</span>
                                                                        </div>
                                                                        <div className="text-[10px] pl-8 truncate opacity-60">
                                                                            ↳ {mount.Destination}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex gap-2 border-t pt-4">
                                                    <button
                                                        onClick={() => handleAction(container.Id, 'start')}
                                                        disabled={container.State === 'running'}
                                                        className="flex-1 flex justify-center items-center py-2 rounded-lg bg-green-500/10 text-green-600 hover:bg-green-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                        title="Start"
                                                    >
                                                        <Play className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleAction(container.Id, 'restart')}
                                                        disabled={container.State !== 'running'}
                                                        className="flex-1 flex justify-center items-center py-2 rounded-lg bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                        title="Restart"
                                                    >
                                                        <RefreshCw className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleAction(container.Id, 'stop')}
                                                        disabled={container.State !== 'running'}
                                                        className="flex-1 flex justify-center items-center py-2 rounded-lg bg-yellow-500/10 text-yellow-600 hover:bg-yellow-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                        title="Stop"
                                                    >
                                                        <Square className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => setLogsContainer(container)}
                                                        className="flex-1 flex justify-center items-center py-2 rounded-lg bg-purple-500/10 text-purple-600 hover:bg-purple-500/20 transition-colors"
                                                        title="View Logs"
                                                    >
                                                        <FileText className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => setTerminalContainer(container)}
                                                        disabled={container.State !== 'running'}
                                                        className="flex-1 flex justify-center items-center py-2 rounded-lg bg-gray-500/10 text-gray-600 hover:bg-gray-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                        title="Open Terminal (>_)"
                                                    >
                                                        <Terminal className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => setEditingContainer(container)}
                                                        className="flex-1 flex justify-center items-center py-2 rounded-lg bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 transition-colors"
                                                        title="Edit"
                                                    >
                                                        <Settings className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            if (confirm('Are you sure you want to remove this container?')) {
                                                                handleAction(container.Id, 'remove');
                                                            }
                                                        }}
                                                        className="flex-1 flex justify-center items-center py-2 rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500/20 transition-colors"
                                                        title="Remove"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
