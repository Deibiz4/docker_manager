import { Activity, HardDrive } from 'lucide-react';
import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../utils/apiClient';

interface ContainerStatsProps {
    containerId: string;
    isRunning: boolean;
}

interface Stats {
    cpu: string;
    memory: {
        usage: number;
        limit: number;
        percent: string;
    };
    network: {
        input: number;
        output: number;
    };
}

export default function ContainerStats({ containerId, isRunning }: ContainerStatsProps) {
    const [stats, setStats] = useState<Stats | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isRunning) {
            setStats(null);
            return;
        }

        const fetchStats = async () => {
            setLoading(true);
            try {
                const res = await authenticatedFetch(`/api/containers/${containerId}/stats`);
                const data = await res.json();
                setStats(data);
            } catch (error) {
                console.error('Error fetching stats:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchStats();
        const interval = setInterval(fetchStats, 3000); // Update every 3 seconds

        return () => clearInterval(interval);
    }, [containerId, isRunning]);

    if (!isRunning) {
        return (
            <div className="text-xs text-muted-foreground italic">
                Container stopped
            </div>
        );
    }

    if (loading && !stats) {
        return <div className="text-xs text-muted-foreground">Loading stats...</div>;
    }

    if (!stats) return null;

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    };

    return (
        <div className="space-y-2 text-xs">
            {/* CPU */}
            <div className="flex items-center gap-2">
                <Activity className="w-3 h-3 text-blue-500" />
                <div className="flex-1">
                    <div className="flex justify-between mb-1">
                        <span className="text-muted-foreground">CPU</span>
                        <span className="font-medium">{stats.cpu}%</span>
                    </div>
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                        <div
                            className="h-full bg-blue-500 transition-all duration-300"
                            style={{ width: `${Math.min(parseFloat(stats.cpu), 100)}%` }}
                        />
                    </div>
                </div>
            </div>

            {/* Memory */}
            <div className="flex items-center gap-2">
                <HardDrive className="w-3 h-3 text-green-500" />
                <div className="flex-1">
                    <div className="flex justify-between mb-1">
                        <span className="text-muted-foreground">RAM</span>
                        <span className="font-medium">
                            {formatBytes(stats.memory.usage)} / {formatBytes(stats.memory.limit)}
                        </span>
                    </div>
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                        <div
                            className="h-full bg-green-500 transition-all duration-300"
                            style={{ width: `${Math.min(parseFloat(stats.memory.percent), 100)}%` }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
