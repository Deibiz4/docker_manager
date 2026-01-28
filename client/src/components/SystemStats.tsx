import { Activity, HardDrive, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../utils/apiClient';

interface SystemStatsProps {
    containers: any[];
}

interface Stats {
    cpu: string;
    memory: {
        usage: number;
        limit: number;
        percent: string;
    };
}

export default function SystemStats({ containers }: SystemStatsProps) {
    const [totalStats, setTotalStats] = useState({ cpu: 0, memUsage: 0, memLimit: 0 });

    const runningContainers = containers.filter(c => c.State === 'running');
    const totalContainers = containers.length;

    useEffect(() => {
        if (runningContainers.length === 0) {
            setTotalStats({ cpu: 0, memUsage: 0, memLimit: 0 });
            return;
        }

        const fetchAllStats = async () => {
            try {
                const statsPromises = runningContainers.map(c =>
                    authenticatedFetch(`/api/containers/${c.Id}/stats`)
                        .then(res => res.json())
                        .catch(() => null)
                );

                const allStats = await Promise.all(statsPromises);
                const validStats = allStats.filter(s => s !== null) as Stats[];

                const totals = validStats.reduce((acc, stat) => {
                    return {
                        cpu: acc.cpu + parseFloat(stat.cpu),
                        memUsage: acc.memUsage + stat.memory.usage,
                        // We take the max limit found, as usually containers report Host RAM
                        // If we sum them, we get Host RAM * N containers
                        memLimit: Math.max(acc.memLimit, stat.memory.limit)
                    };
                }, { cpu: 0, memUsage: 0, memLimit: 0 });

                setTotalStats(totals);
            } catch (error) {
                console.error('Error fetching system stats:', error);
            }
        };

        fetchAllStats();
        const interval = setInterval(fetchAllStats, 5000); // Update every 5 seconds

        return () => clearInterval(interval);
    }, [containers]);

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    };

    const memPercent = totalStats.memLimit > 0 ? (totalStats.memUsage / totalStats.memLimit) * 100 : 0;

    return (
        <div className="bg-card border rounded-xl p-6 shadow-sm mb-6">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                    <Server className="w-6 h-6 text-primary" />
                    <div>
                        <h2 className="text-lg font-semibold">System Overview</h2>
                        <p className="text-sm text-muted-foreground">
                            {runningContainers.length} of {totalContainers} containers running
                        </p>
                    </div>
                </div>
            </div>

            {runningContainers.length === 0 ? (
                <div className="text-center py-4 text-muted-foreground">
                    No containers running
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* CPU */}
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <Activity className="w-4 h-4 text-blue-500" />
                            <span className="text-sm font-medium">Total CPU Usage</span>
                        </div>
                        <div className="flex justify-between text-sm mb-2">
                            <span className="text-muted-foreground">Combined usage</span>
                            <span className="font-semibold text-lg">{totalStats.cpu.toFixed(2)}%</span>
                        </div>
                        <div className="h-3 bg-secondary rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-blue-500 to-blue-400 transition-all duration-500"
                                style={{ width: `${Math.min(totalStats.cpu, 100)}%` }}
                            />
                        </div>
                    </div>

                    {/* Memory */}
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <HardDrive className="w-4 h-4 text-green-500" />
                            <span className="text-sm font-medium">Total Memory Usage</span>
                        </div>
                        <div className="flex justify-between text-sm mb-2">
                            <span className="text-muted-foreground">
                                {formatBytes(totalStats.memUsage)} / {formatBytes(totalStats.memLimit)}
                            </span>
                            <span className="font-semibold text-lg">{memPercent.toFixed(1)}%</span>
                        </div>
                        <div className="h-3 bg-secondary rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-green-500 to-green-400 transition-all duration-500"
                                style={{ width: `${Math.min(memPercent, 100)}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}


